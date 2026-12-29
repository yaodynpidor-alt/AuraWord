// Pure helpers for scripts/build-exe.mjs (no side effects at import time, so they can be unit-tested on any OS).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const sha256Buf = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
export const sha256File = (p) => sha256Buf(fs.readFileSync(p));

/** Fingerprint of a set of files / directories by relative path + size + mtime (cheap: no content reads). Used to decide whether the frontend must be rebuilt. */
export function fingerprintTree(root, entries, { ignore = /(^|[\\/])(node_modules|dist|target|\.git)([\\/]|$)/ } = {}) {
  const h = crypto.createHash("sha256");
  const walk = (rel) => {
    const abs = path.join(root, rel);
    let st;
    try { st = fs.statSync(abs); } catch { h.update(`missing:${rel}\n`); return; }
    if (st.isDirectory()) {
      for (const n of fs.readdirSync(abs).sort()) { const r = path.join(rel, n); if (!ignore.test(r)) walk(r); }
    } else h.update(`${rel.replace(/\\/g, "/")}|${st.size}|${Math.floor(st.mtimeMs)}\n`);
  };
  for (const e of entries) walk(e);
  return h.digest("hex");
}

export const readStamp = (p) => { try { return fs.readFileSync(p, "utf8").trim(); } catch { return null; } };
export const writeStamp = (p, v) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, v + "\n"); };

/** Decide which heavy steps are needed. Pure function of the observed state → easy to test. */
export function planSteps(s) {
  const steps = [];
  const why = {};
  if (!s.nodeModulesPresent) { steps.push("npm-install"); why["npm-install"] = "node_modules отсутствует"; }
  else if (!s.tauriCliPresent) { steps.push("npm-install"); why["npm-install"] = "локальный Tauri CLI не найден"; }
  else if (s.lockHash !== s.installedLockHash) { steps.push("npm-install"); why["npm-install"] = "package-lock.json изменился"; }
  else why["npm-install"] = "пропущено: node_modules соответствует package-lock.json";

  if (!s.iconsPresent || s.iconSourceHash !== s.iconStampHash) { steps.push("icons"); why.icons = s.iconsPresent ? "изменился desktop/make-icon.mjs" : "иконки ещё не созданы"; }
  else why.icons = "пропущено: иконки актуальны";

  if (!s.distPresent || s.frontendHash !== s.frontendStampHash) { steps.push("frontend"); why.frontend = s.distPresent ? "изменились исходники интерфейса" : "dist отсутствует"; }
  else why.frontend = "пропущено: dist актуален (исходники не менялись)";
  steps.push("tauri-build"); why["tauri-build"] = "cargo сам пересобирает только изменившиеся крейты (incremental)";
  return { steps, why };
}

/** PE/COFF structural inspection of an .exe image. Never throws; returns { ok, errors, info }. */
export function inspectPE(buf) {
  const errors = [], info = {};
  const need = (c, m) => { if (!c) errors.push(m); return c; };
  if (!need(buf.length > 1024, "файл слишком мал для PE-образа")) return { ok: false, errors, info };
  if (!need(buf.readUInt16LE(0) === 0x5a4d, "нет сигнатуры MZ")) return { ok: false, errors, info };
  const peOff = buf.readUInt32LE(0x3c);
  if (!need(peOff > 0 && peOff + 24 < buf.length, "некорректный e_lfanew")) return { ok: false, errors, info };
  if (!need(buf.readUInt32LE(peOff) === 0x00004550, "нет сигнатуры PE\\0\\0")) return { ok: false, errors, info };
  const machine = buf.readUInt16LE(peOff + 4), nSections = buf.readUInt16LE(peOff + 6), optSize = buf.readUInt16LE(peOff + 20), chars = buf.readUInt16LE(peOff + 22);
  info.machine = "0x" + machine.toString(16); info.sections = nSections;
  need(machine === 0x8664, `архитектура ${info.machine}, ожидалась x64 (0x8664)`);
  need(nSections >= 3 && nSections <= 96, `подозрительное число секций: ${nSections}`);
  need((chars & 0x0002) !== 0, "образ не помечен как исполняемый (IMAGE_FILE_EXECUTABLE_IMAGE)");
  need((chars & 0x2000) === 0, "образ помечен как DLL");
  const opt = peOff + 24;
  if (need(optSize >= 70 && opt + optSize <= buf.length, "повреждён Optional Header")) {
    const magic = buf.readUInt16LE(opt);
    need(magic === 0x20b, "Optional Header не PE32+");
    info.subsystem = buf.readUInt16LE(opt + 68);
    need(info.subsystem === 2, `подсистема ${info.subsystem}, для GUI-приложения ожидалась 2 (WINDOWS_GUI)`);
    info.sizeOfImage = buf.readUInt32LE(opt + 56);
  }
  // section table must lie inside the file and raw data must not point past EOF
  const st = opt + optSize; const names = [];
  for (let i = 0; i < nSections; i++) {
    const o = st + i * 40;
    if (o + 40 > buf.length) { errors.push("таблица секций выходит за пределы файла"); break; }
    const name = buf.toString("latin1", o, o + 8).replace(/\0+$/, ""); names.push(name);
    const rawSize = buf.readUInt32LE(o + 16), rawPtr = buf.readUInt32LE(o + 20);
    if (rawSize && rawPtr + rawSize > buf.length) errors.push(`секция ${name} обрезана (файл усечён?)`);
  }
  info.sectionNames = names;
  need(names.includes(".text"), "нет секции .text");
  need(names.includes(".rsrc"), "нет секции ресурсов .rsrc (иконка / сведения о версии)");
  return { ok: errors.length === 0, errors, info };
}

/** Does the PE image carry the expected product version string (UTF-16LE in the VERSIONINFO resource)? */
export function hasVersionResource(buf, version, product = "AuraWord") {
  const u16 = (s) => Buffer.from(s, "utf16le");
  return buf.includes(u16(version)) && buf.includes(u16(product));
}

/** package.json / tauri.conf.json / src-tauri/Cargo.toml must agree, otherwise the EXE could be labelled with a stale version. */
export function checkVersions(appDir) {
  const pkg = JSON.parse(fs.readFileSync(path.join(appDir, "package.json"), "utf8")).version;
  const tauri = JSON.parse(fs.readFileSync(path.join(appDir, "src-tauri", "tauri.conf.json"), "utf8")).version;
  const cargo = /^version\s*=\s*"([^"]+)"/m.exec(fs.readFileSync(path.join(appDir, "src-tauri", "Cargo.toml"), "utf8"))?.[1];
  const ok = pkg === tauri && tauri === cargo;
  return { ok, pkg, tauri, cargo, message: ok ? "" : `версии не совпадают: package.json=${pkg}, tauri.conf.json=${tauri}, src-tauri/Cargo.toml=${cargo}` };
}

export const fmtMs = (ms) => (ms < 1000 ? `${Math.round(ms)} мс` : ms < 60000 ? `${(ms / 1000).toFixed(1)} с` : `${Math.floor(ms / 60000)} мин ${Math.round((ms % 60000) / 1000)} с`);

/** Environment overrides for the fast (incremental) release profile. They affect ONLY this build; Cargo.toml's [profile.release] (LTO, 1 codegen unit) is untouched and
 *  is what `--final` uses. */
export function fastProfileEnv() {
  return { CARGO_INCREMENTAL: "1", CARGO_PROFILE_RELEASE_INCREMENTAL: "true", CARGO_PROFILE_RELEASE_LTO: "off", CARGO_PROFILE_RELEASE_CODEGEN_UNITS: "16" };
}
export function finalProfileEnv() {
  return { CARGO_INCREMENTAL: "0", CARGO_PROFILE_RELEASE_INCREMENTAL: "false" };
}
