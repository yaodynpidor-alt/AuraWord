// Pure helpers for scripts/build-exe.mjs (no side effects at import time, so they can be unit-tested on any OS).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const DEFAULT_NODE_RANGE = "^20.19.0 || ^22.13.0 || >=24.0.0";
export const sha256Buf = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
export const sha256File = (p) => sha256Buf(fs.readFileSync(p));

const DEFAULT_IGNORE = /(^|[\\/])(node_modules|dist|target|\.git)([\\/]|$)|(^|[\\/])\.aw-[^\\/]+-stamp$/;

/**
 * Deterministic content-based fingerprint of files / directories.
 * Reads file contents (not just size + mtime) so same-size edits with restored timestamps are always detected.
 */
export function fingerprintTree(root, entries, { ignore = DEFAULT_IGNORE } = {}) {
  const h = crypto.createHash("sha256");
  const walk = (rel) => {
    const norm = rel.replace(/\\/g, "/");
    const abs = path.join(root, rel);
    let st;
    try {
      st = fs.statSync(abs);
    } catch {
      h.update(`missing:${norm}\n`);
      return;
    }
    if (st.isDirectory()) {
      h.update(`dir:${norm}\n`);
      for (const n of fs.readdirSync(abs).sort()) {
        const r = path.join(rel, n);
        if (!ignore.test(r)) walk(r);
      }
    } else if (st.isFile()) {
      const data = fs.readFileSync(abs);
      const fh = sha256Buf(data);
      h.update(`file:${norm}|${data.length}|${fh}\n`);
    } else {
      h.update(`other:${norm}|${st.mode}\n`);
    }
  };
  for (const e of [...entries].sort()) walk(e);
  return h.digest("hex");
}

export const readStamp = (p) => {
  try {
    return fs.readFileSync(p, "utf8").trim();
  } catch {
    return null;
  }
};
export const writeStamp = (p, v) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, v + "\n");
};

export function readProvenance(p) {
  try {
    const raw = JSON.parse(fs.readFileSync(p, "utf8"));
    return raw && typeof raw === "object" ? raw : null;
  } catch {
    return null;
  }
}
export function writeProvenance(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = p + ".new";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n");
  fs.renameSync(tmp, p);
}

/** Parse a semver string like "22.13.0", "v20.19.1", "20.19", "20". Returns [major, minor, patch] or null. */
export function parseSemver(v) {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$/.exec(String(v ?? "").trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)];
}

function cmpSemver(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function satisfiesComparator(ver, token) {
  const t = token.trim();
  if (!t || t === "*") return true;
  if (t.startsWith("^")) {
    const raw = t.slice(1).trim();
    const parts = raw.split(".");
    const base = parseSemver(raw);
    if (!base) return false;
    if (cmpSemver(ver, base) < 0) return false;
    if (base[0] > 0) return ver[0] === base[0];
    if (parts.length > 1 && base[1] > 0) return ver[0] === 0 && ver[1] === base[1];
    return ver[0] === 0 && ver[1] === 0 && ver[2] === base[2];
  }
  if (t.startsWith("~")) {
    const base = parseSemver(t.slice(1).trim());
    if (!base) return false;
    return cmpSemver(ver, base) >= 0 && ver[0] === base[0] && ver[1] === base[1];
  }
  const op = /^(>=|<=|>|<|=)?\s*(.+)$/.exec(t);
  if (!op) return false;
  const operator = op[1] ?? "";
  const rhs = op[2].trim();
  const parts = rhs.split(".");
  const base = parseSemver(rhs);
  if (!base) return false;
  if (operator === ">=") return cmpSemver(ver, base) >= 0;
  if (operator === ">") return cmpSemver(ver, base) > 0;
  if (operator === "<=") return cmpSemver(ver, base) <= 0;
  if (operator === "<") return cmpSemver(ver, base) < 0;
  if (parts.length === 1) return ver[0] === base[0];
  if (parts.length === 2) return ver[0] === base[0] && ver[1] === base[1];
  return cmpSemver(ver, base) === 0;
}

/** Check whether a Node.js version string satisfies a semver range expression (supports ||, ^, ~, >=, >, <=, <, exact). */
export function satisfiesNodeRange(version, range) {
  const ver = parseSemver(version);
  if (!ver) return false;
  const branches = String(range).split("||").map((b) => b.trim()).filter(Boolean);
  if (!branches.length) return false;
  return branches.some((branch) => {
    const normalized = branch.replace(/(>=|<=|>|<|=|\^|~)\s+/g, "$1");
    const tokens = normalized.split(/\s+/).filter(Boolean);
    return tokens.every((tok) => satisfiesComparator(ver, tok));
  });
}

/** Extract unique engines.node constraints from parsed package-lock.json. */
export function collectLockNodeEngines(lockJson) {
  const map = new Map();
  const pkgs = lockJson?.packages;
  if (pkgs && typeof pkgs === "object") {
    for (const [name, entry] of Object.entries(pkgs)) {
      const range = entry?.engines?.node;
      if (typeof range === "string" && range.trim()) {
        const key = range.trim();
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(name || "<root>");
      }
    }
  }
  return [...map.entries()].map(([range, packages]) => ({ range, packages }));
}

/** Validate a Node.js version against all engines.node constraints in package-lock.json (or DEFAULT_NODE_RANGE). */
export function checkNodeVersion(version, lockJson = null) {
  const ver = parseSemver(version);
  if (!ver) {
    return { ok: false, version: String(version), failures: [{ range: DEFAULT_NODE_RANGE, packages: ["<node>"] }], message: `Не удалось разобрать версию Node.js: ${version}` };
  }
  const constraints = lockJson ? collectLockNodeEngines(lockJson) : [];
  if (!constraints.length) constraints.push({ range: DEFAULT_NODE_RANGE, packages: ["vite/jsdom"] });
  const failures = constraints.filter((c) => !satisfiesNodeRange(version, c.range));
  if (!failures.length) return { ok: true, version: String(version), failures: [], message: "" };
  const sample = failures[0];
  const pkgList = sample.packages.slice(0, 3).join(", ") + (sample.packages.length > 3 ? ` (+${sample.packages.length - 3})` : "");
  return {
    ok: false,
    version: String(version),
    failures,
    message: `Node.js ${version} не поддерживается зависимостями проекта (${pkgList} требует «${sample.range}»).`,
  };
}

/**
 * Verify that node_modules contains all packages declared in package.json (and critical CLI entrypoints).
 * Does not run npm; reports missing entries so planSteps can trigger recovery via npm ci.
 */
export function checkRequiredNodeModules(appDir) {
  const nm = path.join(appDir, "node_modules");
  const tauriJs = path.join(nm, "@tauri-apps", "cli", "tauri.js");
  const vitePkg = path.join(nm, "vite", "package.json");
  const nodeModulesPresent = fs.existsSync(nm) && fs.existsSync(vitePkg);
  const tauriCliPresent = fs.existsSync(tauriJs);
  const missing = [];
  if (fs.existsSync(nm)) {
    let pkgJson = {};
    try {
      pkgJson = JSON.parse(fs.readFileSync(path.join(appDir, "package.json"), "utf8"));
    } catch {
      pkgJson = {};
    }
    const required = new Set([
      ...Object.keys(pkgJson.dependencies ?? {}),
      ...Object.keys(pkgJson.devDependencies ?? {}),
    ]);
    for (const name of [...required].sort()) {
      if (!fs.existsSync(path.join(nm, name, "package.json"))) missing.push(name);
    }
  }
  return { ok: nodeModulesPresent && tauriCliPresent && missing.length === 0, nodeModulesPresent, tauriCliPresent, missing, tauriJs };
}

/** Decide which heavy steps are needed. Pure function of the observed state → easy to test. */
export function planSteps(s) {
  const steps = [];
  const why = {};
  const missing = Array.isArray(s.missingPackages) ? s.missingPackages : [];
  if (!s.nodeModulesPresent) {
    steps.push("npm-install");
    why["npm-install"] = "node_modules отсутствует или повреждена (нет vite)";
  } else if (!s.tauriCliPresent) {
    steps.push("npm-install");
    why["npm-install"] = "локальный Tauri CLI не найден";
  } else if (missing.length > 0) {
    steps.push("npm-install");
    const list = missing.slice(0, 4).join(", ") + (missing.length > 4 ? ` (+${missing.length - 4})` : "");
    why["npm-install"] = `повреждённая установка: отсутствуют пакеты (${list})`;
  } else if (s.lockHash !== s.installedLockHash) {
    steps.push("npm-install");
    why["npm-install"] = "package-lock.json изменился";
  } else {
    why["npm-install"] = "пропущено: node_modules соответствует package-lock.json";
  }

  if (!s.iconsPresent || s.iconSourceHash !== s.iconStampHash) {
    steps.push("icons");
    why.icons = s.iconsPresent ? "изменился desktop/make-icon.mjs" : "иконки ещё не созданы";
  } else {
    why.icons = "пропущено: иконки актуальны";
  }

  if (!s.distPresent || s.frontendHash !== s.frontendStampHash) {
    steps.push("frontend");
    why.frontend = s.distPresent ? "изменились исходники интерфейса" : "dist отсутствует";
  } else {
    why.frontend = "пропущено: dist актуален (исходники не менялись)";
  }
  steps.push("tauri-build");
  why["tauri-build"] = "cargo сам пересобирает только изменившиеся крейты (incremental)";
  return { steps, why };
}

/** Determine whether an existing target binary is proven fresh for the current inputs (so Cargo returning Fresh is valid). */
export function evaluateBuildProvenance({ prevExists, prevSha256, provenance, currentInputsHash, currentVersion, currentProfile, currentBundle }) {
  if (!prevExists || !prevSha256) return { canReuseVerifiedExe: false, reason: "предыдущий бинарник отсутствует" };
  if (!provenance || typeof provenance !== "object") return { canReuseVerifiedExe: false, reason: "нет manifest предыдущей сборки" };
  if (provenance.version !== currentVersion) return { canReuseVerifiedExe: false, reason: `версия изменилась (${provenance.version ?? "?"} → ${currentVersion})` };
  if (provenance.profile !== currentProfile) return { canReuseVerifiedExe: false, reason: `профиль изменился (${provenance.profile ?? "?"} → ${currentProfile})` };
  if (Boolean(provenance.bundle) !== Boolean(currentBundle)) return { canReuseVerifiedExe: false, reason: "режим упаковки изменился" };
  if (provenance.buildInputsHash !== currentInputsHash) return { canReuseVerifiedExe: false, reason: "входные данные сборки изменились" };
  if (provenance.exeSha256 !== prevSha256) return { canReuseVerifiedExe: false, reason: "SHA-256 существующего бинарника не совпадает с manifest" };
  return { canReuseVerifiedExe: true, reason: "входные данные и SHA-256 бинарника совпадают с предыдущей успешной сборкой" };
}

/** Validate the EXE produced/reused after `tauri build` completed with exit code 0. */
export function verifyBuiltExeProvenance({ builtExists, builtSha256, canReuseVerifiedExe, prevSha256 }) {
  if (!builtExists) return { ok: false, reused: false, error: "Ожидаемый EXE не найден после успешного завершения Tauri." };
  if (prevSha256 && builtSha256 === prevSha256) {
    if (canReuseVerifiedExe) return { ok: true, reused: true, error: "" };
    return { ok: false, reused: false, error: "Входные данные сборки изменились, но Cargo оставил прежний бинарник (SHA-256 не изменился)." };
  }
  return { ok: true, reused: false, error: "" };
}

/** Parse DOS + PE + section table metadata. Returns internal offsets needed by resource parser as well. */
function parsePECore(buf) {
  const errors = [];
  const info = {};
  const need = (c, m) => {
    if (!c) errors.push(m);
    return c;
  };
  if (!need(buf.length > 1024, "файл слишком мал для PE-образа")) return { ok: false, errors, info, sections: [] };
  if (!need(buf.readUInt16LE(0) === 0x5a4d, "нет сигнатуры MZ")) return { ok: false, errors, info, sections: [] };
  const peOff = buf.readUInt32LE(0x3c);
  if (!need(peOff > 0 && peOff + 24 < buf.length, "некорректный e_lfanew")) return { ok: false, errors, info, sections: [] };
  if (!need(buf.readUInt32LE(peOff) === 0x00004550, "нет сигнатуры PE\\0\\0")) return { ok: false, errors, info, sections: [] };
  const machine = buf.readUInt16LE(peOff + 4);
  const nSections = buf.readUInt16LE(peOff + 6);
  const optSize = buf.readUInt16LE(peOff + 20);
  const chars = buf.readUInt16LE(peOff + 22);
  info.machine = "0x" + machine.toString(16);
  info.sections = nSections;
  need(machine === 0x8664, `архитектура ${info.machine}, ожидалась x64 (0x8664)`);
  need(nSections >= 3 && nSections <= 96, `подозрительное число секций: ${nSections}`);
  need((chars & 0x0002) !== 0, "образ не помечен как исполняемый (IMAGE_FILE_EXECUTABLE_IMAGE)");
  need((chars & 0x2000) === 0, "образ помечен как DLL");
  const opt = peOff + 24;
  let pe32plus = false;
  let resDirRva = 0;
  let resDirSize = 0;
  if (need(optSize >= 70 && opt + optSize <= buf.length, "повреждён Optional Header")) {
    const magic = buf.readUInt16LE(opt);
    pe32plus = magic === 0x20b;
    need(pe32plus, "Optional Header не PE32+");
    info.subsystem = buf.readUInt16LE(opt + 68);
    need(info.subsystem === 2, `подсистема ${info.subsystem}, для GUI-приложения ожидалась 2 (WINDOWS_GUI)`);
    info.sizeOfImage = buf.readUInt32LE(opt + 56);
    const numDirOff = pe32plus ? opt + 108 : opt + 92;
    const ddOff = pe32plus ? opt + 112 : opt + 96;
    if (optSize >= (numDirOff - opt) + 4) {
      const numDirs = buf.readUInt32LE(numDirOff);
      // IMAGE_DIRECTORY_ENTRY_RESOURCE = 2 (each data directory is 8 bytes)
      if (numDirs > 2 && optSize >= (ddOff - opt) + 24) {
        resDirRva = buf.readUInt32LE(ddOff + 16);
        resDirSize = buf.readUInt32LE(ddOff + 20);
      }
    }
  }
  const st = opt + optSize;
  const sections = [];
  const names = [];
  for (let i = 0; i < nSections; i++) {
    const o = st + i * 40;
    if (o + 40 > buf.length) {
      errors.push("таблица секций выходит за пределы файла");
      break;
    }
    const name = buf.toString("latin1", o, o + 8).replace(/\0+$/, "");
    const virtualSize = buf.readUInt32LE(o + 8);
    const virtualAddress = buf.readUInt32LE(o + 12);
    const rawSize = buf.readUInt32LE(o + 16);
    const rawPtr = buf.readUInt32LE(o + 20);
    if (rawSize && rawPtr + rawSize > buf.length) errors.push(`секция ${name} обрезана (файл усечён?)`);
    names.push(name);
    sections.push({ name, virtualSize, virtualAddress, rawSize, rawPtr });
  }
  info.sectionNames = names;
  need(names.includes(".text"), "нет секции .text");
  need(names.includes(".rsrc"), "нет секции ресурсов .rsrc (иконка / сведения о версии)");
  return { ok: errors.length === 0, errors, info, sections, resDirRva, resDirSize };
}

/** PE/COFF structural inspection of an .exe image. Never throws; returns { ok, errors, info }. */
export function inspectPE(buf) {
  const r = parsePECore(buf);
  return { ok: r.ok, errors: r.errors, info: r.info };
}

function rvaToFileOffset(rva, sections, bufLen) {
  for (const s of sections) {
    const span = Math.max(s.virtualSize, s.rawSize);
    if (rva >= s.virtualAddress && rva < s.virtualAddress + span) {
      const delta = rva - s.virtualAddress;
      if (delta >= s.rawSize) return null;
      const off = s.rawPtr + delta;
      return off < bufLen ? { offset: off, section: s } : null;
    }
  }
  return null;
}

const align4 = (n) => (n + 3) & ~3;

function readUtf16Z(buf, start, end) {
  let pos = start;
  while (pos + 2 <= end) {
    if (buf.readUInt16LE(pos) === 0) return { text: buf.toString("utf16le", start, pos), next: pos + 2 };
    pos += 2;
  }
  return null;
}

/** Parse a binary VS_VERSIONINFO structure strictly. Never throws. */
export function parseVersionInfoBlock(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 40) return { ok: false, error: "VS_VERSIONINFO too small", strings: {} };
  const totalLen = buf.readUInt16LE(0);
  const valueLen = buf.readUInt16LE(2);
  const type = buf.readUInt16LE(4);
  if (totalLen < 40 || totalLen > buf.length) return { ok: false, error: "invalid VS_VERSIONINFO wLength", strings: {} };
  if (type !== 0) return { ok: false, error: "invalid VS_VERSIONINFO wType", strings: {} };
  const key = readUtf16Z(buf, 6, totalLen);
  if (!key || key.text !== "VS_VERSION_INFO") return { ok: false, error: "missing VS_VERSION_INFO key", strings: {} };
  let off = align4(key.next);
  let fileVersionFixed = null;
  let productVersionFixed = null;
  if (valueLen > 0) {
    if (valueLen < 52 || off + valueLen > totalLen) return { ok: false, error: "invalid VS_FIXEDFILEINFO size", strings: {} };
    const sig = buf.readUInt32LE(off);
    if (sig !== 0xfeef04bd) return { ok: false, error: "invalid VS_FIXEDFILEINFO signature", strings: {} };
    const fms = buf.readUInt32LE(off + 8);
    const fls = buf.readUInt32LE(off + 12);
    const pms = buf.readUInt32LE(off + 16);
    const pls = buf.readUInt32LE(off + 20);
    fileVersionFixed = `${(fms >>> 16) & 0xffff}.${fms & 0xffff}.${(fls >>> 16) & 0xffff}.${fls & 0xffff}`;
    productVersionFixed = `${(pms >>> 16) & 0xffff}.${pms & 0xffff}.${(pls >>> 16) & 0xffff}.${pls & 0xffff}`;
    off = align4(off + valueLen);
  }
  const strings = {};
  while (off + 6 <= totalLen) {
    const childLen = buf.readUInt16LE(off);
    const childEnd = off + childLen;
    if (childLen < 6 || childEnd > totalLen) return { ok: false, error: "corrupt child node in VS_VERSIONINFO", strings: {} };
    const childKey = readUtf16Z(buf, off + 6, childEnd);
    if (!childKey) return { ok: false, error: "unterminated child key in VS_VERSIONINFO", strings: {} };
    let cOff = align4(childKey.next);
    if (childKey.text === "StringFileInfo") {
      while (cOff + 6 <= childEnd) {
        const tblLen = buf.readUInt16LE(cOff);
        const tblEnd = cOff + tblLen;
        if (tblLen < 6 || tblEnd > childEnd) return { ok: false, error: "corrupt StringTable", strings: {} };
        const tblKey = readUtf16Z(buf, cOff + 6, tblEnd);
        if (!tblKey) return { ok: false, error: "unterminated StringTable key", strings: {} };
        let sOff = align4(tblKey.next);
        while (sOff + 6 <= tblEnd) {
          const strLen = buf.readUInt16LE(sOff);
          const strValWords = buf.readUInt16LE(sOff + 2);
          const strType = buf.readUInt16LE(sOff + 4);
          const strEnd = sOff + strLen;
          if (strLen < 6 || strEnd > tblEnd) return { ok: false, error: "corrupt String entry", strings: {} };
          const sKey = readUtf16Z(buf, sOff + 6, strEnd);
          if (!sKey) return { ok: false, error: "unterminated String key", strings: {} };
          const vOff = align4(sKey.next);
          if (strType === 1 && strValWords > 0) {
            const vBytes = Math.min(strValWords * 2, strEnd - vOff);
            const val = buf.toString("utf16le", vOff, vOff + vBytes).replace(/\0+$/, "");
            if (!(sKey.text in strings)) strings[sKey.text] = val;
          }
          sOff = align4(strEnd);
        }
        cOff = align4(tblEnd);
      }
    }
    off = align4(childEnd);
  }
  return { ok: true, error: "", fileVersionFixed, productVersionFixed, strings };
}

function readResourceEntries(buf, rsrcBase, rsrcEnd, dirOff) {
  if (dirOff < rsrcBase || dirOff + 16 > rsrcEnd) return null;
  const namedCount = buf.readUInt16LE(dirOff + 12);
  const idCount = buf.readUInt16LE(dirOff + 14);
  const total = namedCount + idCount;
  if (total > 1024 || dirOff + 16 + total * 8 > rsrcEnd) return null;
  const out = [];
  for (let i = 0; i < total; i++) {
    const eOff = dirOff + 16 + i * 8;
    const nameOrId = buf.readUInt32LE(eOff);
    const dataOrSub = buf.readUInt32LE(eOff + 4);
    out.push({
      isNamed: (nameOrId & 0x80000000) !== 0,
      id: nameOrId & 0x7fffffff,
      isDir: (dataOrSub & 0x80000000) !== 0,
      offset: dataOrSub & 0x7fffffff,
    });
  }
  return out;
}

/**
 * Structurally locate and parse RT_VERSION (type ID 16) inside the PE resource directory (.rsrc).
 * Never falls back to raw byte scanning across the file.
 */
export function parseVersionResource(buf) {
  const pe = parsePECore(buf);
  if (!pe.ok) return { ok: false, error: "invalid PE image", strings: {} };
  if (!pe.resDirRva || !pe.resDirSize) return { ok: false, error: "missing IMAGE_DIRECTORY_ENTRY_RESOURCE", strings: {} };
  const mapped = rvaToFileOffset(pe.resDirRva, pe.sections, buf.length);
  if (!mapped) return { ok: false, error: "resource directory RVA out of bounds", strings: {} };
  const rsrcBase = mapped.offset;
  const rsrcEnd = Math.min(buf.length, mapped.section.rawPtr + mapped.section.rawSize);
  const typeEntries = readResourceEntries(buf, rsrcBase, rsrcEnd, rsrcBase);
  if (!typeEntries) return { ok: false, error: "corrupt root resource directory", strings: {} };
  // RT_VERSION = 16
  const verType = typeEntries.find((e) => !e.isNamed && e.id === 16 && e.isDir);
  if (!verType) return { ok: false, error: "RT_VERSION resource not found", strings: {} };
  const nameEntries = readResourceEntries(buf, rsrcBase, rsrcEnd, rsrcBase + verType.offset);
  if (!nameEntries || !nameEntries.length) return { ok: false, error: "empty RT_VERSION name directory", strings: {} };
  for (const ne of nameEntries) {
    if (!ne.isDir) continue;
    const langEntries = readResourceEntries(buf, rsrcBase, rsrcEnd, rsrcBase + ne.offset);
    if (!langEntries) continue;
    for (const le of langEntries) {
      if (le.isDir) continue;
      const deOff = rsrcBase + le.offset;
      if (deOff < rsrcBase || deOff + 16 > rsrcEnd) continue;
      const dataRva = buf.readUInt32LE(deOff);
      const dataSize = buf.readUInt32LE(deOff + 4);
      if (dataSize < 40 || dataSize > 1 << 20) continue;
      const dataMapped = rvaToFileOffset(dataRva, pe.sections, buf.length);
      if (!dataMapped || dataMapped.offset + dataSize > buf.length) continue;
      const parsed = parseVersionInfoBlock(buf.subarray(dataMapped.offset, dataMapped.offset + dataSize));
      if (parsed.ok) return parsed;
    }
  }
  return { ok: false, error: "no valid VS_VERSIONINFO found in RT_VERSION", strings: {} };
}

function versionMatches(candidate, expected) {
  if (!candidate || !expected) return false;
  const c = String(candidate).trim();
  const e = String(expected).trim();
  if (c === e) return true;
  if (/^\d+\.\d+\.\d+$/.test(e) && c === `${e}.0`) return true;
  return false;
}

/** Does the PE image contain a real RT_VERSION / VS_VERSIONINFO resource matching expected version and product? */
export function hasVersionResource(buf, version, product = "AuraWord") {
  const r = parseVersionResource(buf);
  if (!r.ok) return false;
  const prodName = r.strings.ProductName?.trim();
  if (prodName !== product) return false;
  const prodVer = r.strings.ProductVersion?.trim();
  const fileVer = r.strings.FileVersion?.trim();
  const strOk = versionMatches(prodVer, version) || versionMatches(fileVer, version);
  if (!strOk) return false;
  if (prodVer && !versionMatches(prodVer, version)) return false;
  if (r.productVersionFixed && !versionMatches(r.productVersionFixed, version)) return false;
  return true;
}

/** package.json / tauri.conf.json / src-tauri/Cargo.toml must agree, otherwise the EXE could be labelled with a stale version. */
export function checkVersions(appDir) {
  const pkg = JSON.parse(fs.readFileSync(path.join(appDir, "package.json"), "utf8")).version;
  const tauri = JSON.parse(fs.readFileSync(path.join(appDir, "src-tauri", "tauri.conf.json"), "utf8")).version;
  const cargo = /^version\s*=\s*"([^"]+)"/m.exec(fs.readFileSync(path.join(appDir, "src-tauri", "Cargo.toml"), "utf8"))?.[1];
  const ok = pkg === tauri && tauri === cargo;
  return { ok, pkg, tauri, cargo, message: ok ? "" : `версии не совпадают: package.json=${pkg}, tauri.conf.json=${tauri}, src-tauri/Cargo.toml=${cargo}` };
}

/** Atomically copy verified built binary to artifacts/windows/AuraWord.exe without risking the previous copy. */
export function publishExeAtomic({ builtPath, outDir, expectedSha256, info }) {
  fs.mkdirSync(outDir, { recursive: true });
  const dest = path.join(outDir, "AuraWord.exe");
  const tmp = dest + ".new";
  try {
    fs.copyFileSync(builtPath, tmp);
    if (sha256File(tmp) !== expectedSha256) {
      throw new Error("Контрольная сумма копии не совпала с оригиналом.");
    }
    fs.renameSync(tmp, dest);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
  if (info) fs.writeFileSync(path.join(outDir, "BUILD-INFO.json"), JSON.stringify(info, null, 2));
  fs.writeFileSync(path.join(outDir, "AuraWord.exe.sha256"), `${expectedSha256}  AuraWord.exe\n`);
  return dest;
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
