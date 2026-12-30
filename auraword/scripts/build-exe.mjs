// One-click Windows EXE build. The user only runs BUILD_EXE.bat; this script does the work.
//   node scripts/build-exe.mjs [--final] [--bundle] [--no-open] [--force-install] [--force-frontend] [--dry-run] [--no-pause]
// Result: <repo>/artifacts/windows/AuraWord.exe (+ BUILD-INFO.json, SHA256 and per-stage timings).
// What it deliberately does NOT do on every run: npm ci, icon generation, cargo clean, installers (NSIS/MSI), the test suite (see scripts/full-qa.mjs).
import { spawnSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkNodeVersion,
  checkRequiredNodeModules,
  checkVersions,
  evaluateBuildProvenance,
  fastProfileEnv,
  finalProfileEnv,
  fingerprintTree,
  fmtMs,
  hasVersionResource,
  inspectPE,
  parseVersionResource,
  planSteps,
  publishExeAtomic,
  readProvenance,
  readStamp,
  sha256Buf,
  sha256File,
  verifyBuiltExeProvenance,
  writeProvenance,
  writeStamp,
} from "./lib/build-exe-lib.mjs";

const args = new Set(process.argv.slice(2));
const FINAL = args.has("--final"), BUNDLE = args.has("--bundle"), DRY = args.has("--dry-run"), NO_OPEN = args.has("--no-open") || !!process.env.CI;
const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = fs.existsSync(path.join(appDir, "..", "INSTALLER.bat")) || fs.existsSync(path.join(appDir, "..", "BUILD_EXE.bat"))
  ? path.resolve(appDir, "..")
  : appDir;
const outDir = path.join(repoRoot, "artifacts", "windows");
const isWin = process.platform === "win32";
const timings = [];
const log = (m = "") => console.log(m);
const step = (n, t) => log(`\n[${n}] ${t}`);
class BuildError extends Error { constructor(msg, hint) { super(msg); this.hint = hint; } }

function run(cmd, a, o = {}) {
  const r = spawnSync(cmd, a, { cwd: o.cwd ?? appDir, stdio: o.capture ? ["ignore", "pipe", "pipe"] : "inherit", shell: o.shell ?? false, env: { ...process.env, ...(o.env ?? {}) }, encoding: "utf8", windowsHide: true });
  return { code: r.status ?? (r.error ? 127 : 1), out: ((r.stdout ?? "") + (r.stderr ?? "")).trim(), error: r.error };
}
// npm / cargo are .cmd shims or exes on Windows: shell:true only for the npm shim, everything is launched with cwd (no paths on the command line → spaces/Cyrillic are safe)
const npm = (a, o = {}) => run(isWin ? "npm.cmd" : "npm", a, { ...o, shell: isWin });
async function timed(name, fn) { const t = Date.now(); try { return await fn(); } finally { timings.push({ stage: name, ms: Date.now() - t }); } }

function prepareToolchainPath() {
  // rustup installs into %USERPROFILE%\.cargo\bin; it is on PATH for new shells, but not necessarily for the one that started this script
  const cargoBin = path.join(os.homedir(), ".cargo", "bin");
  if (fs.existsSync(cargoBin) && !(process.env.PATH ?? process.env.Path ?? "").toLowerCase().includes(cargoBin.toLowerCase())) process.env.PATH = cargoBin + path.delimiter + (process.env.PATH ?? process.env.Path ?? "");
}

function readLockJson(lockPath) {
  try {
    return JSON.parse(fs.readFileSync(lockPath, "utf8"));
  } catch {
    return null;
  }
}

function checkPrerequisites(lockJson) {
  const found = {};
  const nodeCheck = checkNodeVersion(process.versions.node, lockJson);
  if (!nodeCheck.ok) {
    throw new BuildError(
      nodeCheck.message,
      "Установите совместимый Node.js LTS (например 22.13+ или 24.x) с https://nodejs.org/ и запустите INSTALLER.bat снова."
    );
  }
  found.node = process.versions.node;
  const n = npm(["--version"], { capture: true });
  if (n.code !== 0) throw new BuildError("npm не найден или не запускается.", "Переустановите Node.js LTS (npm входит в комплект): https://nodejs.org/");
  found.npm = n.out.split(/\r?\n/).pop();
  const c = run("cargo", ["--version"], { capture: true }), rc = run("rustc", ["-vV"], { capture: true });
  if (c.code !== 0 || rc.code !== 0) throw new BuildError("Rust (cargo / rustc) не найден.", "Установите Rust: https://rustup.rs/ (при запросе выберите профиль по умолчанию), затем перезапустите INSTALLER.bat.");
  found.cargo = c.out; found.rustc = /^release:\s*(.+)$/m.exec(rc.out)?.[1] ?? "?";
  const host = /^host:\s*(.+)$/m.exec(rc.out)?.[1] ?? "";
  found.host = host;
  if (isWin && !/x86_64-pc-windows-msvc/.test(host)) throw new BuildError(`Активная цепочка Rust — «${host}», нужна x86_64-pc-windows-msvc.`, "Выполните в терминале один раз: rustup default stable-x86_64-pc-windows-msvc");
  if (isWin) {
    // MSVC Build Tools (linker + Windows SDK). vswhere ships with Visual Studio Installer / Build Tools.
    const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    const vswhere = path.join(pf86, "Microsoft Visual Studio", "Installer", "vswhere.exe");
    let vs = "";
    if (fs.existsSync(vswhere)) {
      const v = run(vswhere, ["-latest", "-products", "*", "-requires", "Microsoft.VisualStudio.Component.VC.Tools.x86.x64", "-property", "installationPath"], { capture: true });
      if (v.code === 0) vs = v.out;
    }
    if (!vs) throw new BuildError("Не найдены Microsoft C++ Build Tools (компонент «Разработка классических приложений на C++» / MSVC v143 + Windows SDK).", "Скачайте «Build Tools for Visual Studio» с https://visualstudio.microsoft.com/visual-cpp-build-tools/ и отметьте «Разработка классических приложений на C++».");
    found.msvc = vs;
  }
  return found;
}

function locateTargetDir() {
  const defaultTarget = path.join(appDir, "target");
  const envTarget = process.env.CARGO_TARGET_DIR;
  if (envTarget) return path.resolve(appDir, envTarget);
  const cargoCfg = [
    path.join(appDir, ".cargo", "config.toml"),
    path.join(appDir, ".cargo", "config"),
    path.join(os.homedir(), ".cargo", "config.toml"),
    path.join(os.homedir(), ".cargo", "config"),
  ].some((p) => {
    try {
      return fs.existsSync(p) && /target-dir/i.test(fs.readFileSync(p, "utf8"));
    } catch {
      return false;
    }
  });
  if (!cargoCfg) return defaultTarget;
  const meta = run("cargo", ["metadata", "--format-version", "1", "--no-deps"], { capture: true });
  let target = defaultTarget;
  if (meta.code === 0) {
    try { target = JSON.parse(meta.out.slice(meta.out.indexOf("{"))).target_directory ?? target; } catch { /* keep default */ }
  }
  return target;
}

function locateExe(targetDir) {
  return path.join(targetDir, "release", isWin ? "auraword.exe" : "auraword");
}

async function main() {
  const t0 = Date.now();
  const profile = FINAL ? "final" : "fast";
  log("==============================================================");
  log(` AuraWord — сборка EXE ${FINAL ? "(ФИНАЛЬНАЯ: LTO, медленно)" : "(быстрая, инкрементальная)"}${BUNDLE ? " + установщики" : ""}`);
  log("==============================================================");
  log(` Проект : ${appDir}`);
  log(` Результат: ${path.join(outDir, "AuraWord.exe")}`);
  if (!isWin && !DRY) throw new BuildError("EXE для Windows можно собрать только в Windows.", "Запустите INSTALLER.bat на Windows 10/11 (или используйте --dry-run для проверки плана).");

  step("1/7", "Проверка версий и инструментов");
  const ver = checkVersions(appDir);
  if (!ver.ok) throw new BuildError(ver.message, "Приведите версии в package.json, src-tauri/tauri.conf.json и src-tauri/Cargo.toml к одному значению.");
  const lock = path.join(appDir, "package-lock.json");
  const lockJson = readLockJson(lock);
  prepareToolchainPath();
  const tools = await timed("prerequisites", () => {
    try {
      return checkPrerequisites(lockJson);
    } catch (e) {
      if (DRY && e instanceof BuildError) {
        log(`  (dry-run) ${e.message}`);
        return {};
      }
      throw e;
    }
  });
  log(`  версия приложения: ${ver.pkg}`);
  for (const [k, v] of Object.entries(tools)) log(`  ${k}: ${v}`);

  // ---- state → plan ------------------------------------------------------------------------------------------------------------------------------------
  const nm = path.join(appDir, "node_modules");
  const nmCheck = checkRequiredNodeModules(appDir);
  const tauriJs = nmCheck.tauriJs;
  const stamps = {
    install: path.join(nm, ".aw-install-stamp"),
    icons: path.join(appDir, "src-tauri", "icons", ".aw-icon-stamp"),
    frontend: path.join(appDir, "dist", ".aw-frontend-stamp"),
  };
  const lockExists = fs.existsSync(lock);
  const pkgPath = path.join(appDir, "package.json");
  const lockHash = (lockExists ? sha256File(lock) : sha256File(pkgPath)) + "|node" + process.versions.node.split(".")[0];
  const iconSrc = path.join(appDir, "desktop", "make-icon.mjs");
  const iconSourceHash = fs.existsSync(iconSrc) ? sha256File(iconSrc) : "none";
  const frontendHash = await timed("fingerprint", () =>
    fingerprintTree(appDir, ["src", "index.html", "vite.config.ts", "tsconfig.json", "package.json", "package-lock.json"])
  );
  const rustHash = fingerprintTree(appDir, [
    "Cargo.toml",
    "Cargo.lock",
    "crates/auraword-core/Cargo.toml",
    "crates/auraword-core/src",
    "src-tauri/Cargo.toml",
    "src-tauri/build.rs",
    "src-tauri/src",
    "src-tauri/tauri.conf.json",
    "src-tauri/capabilities",
  ]);
  const buildInputsHash = sha256Buf(Buffer.from(JSON.stringify({
    version: ver.pkg,
    profile,
    bundle: BUNDLE,
    node: process.versions.node,
    frontendHash,
    rustHash,
    iconSourceHash,
  })));
  const plan = planSteps({
    nodeModulesPresent: nmCheck.nodeModulesPresent,
    tauriCliPresent: nmCheck.tauriCliPresent,
    missingPackages: nmCheck.missing,
    lockHash,
    installedLockHash: readStamp(stamps.install),
    iconsPresent: fs.existsSync(path.join(appDir, "src-tauri", "icons", "icon.ico")),
    iconSourceHash,
    iconStampHash: readStamp(stamps.icons),
    distPresent: fs.existsSync(path.join(appDir, "dist", "index.html")),
    frontendHash,
    frontendStampHash: readStamp(stamps.frontend),
  });
  if (args.has("--force-install") && !plan.steps.includes("npm-install")) { plan.steps.unshift("npm-install"); plan.why["npm-install"] = "--force-install"; }
  if (args.has("--force-frontend") && !plan.steps.includes("frontend")) { plan.steps.splice(plan.steps.indexOf("tauri-build"), 0, "frontend"); plan.why.frontend = "--force-frontend"; }
  log("\n  План (кэш):");
  for (const k of ["npm-install", "icons", "frontend", "tauri-build"]) log(`   ${plan.steps.includes(k) ? "▶ выполнить" : "✓ пропустить"}  ${k.padEnd(12)} — ${plan.why[k]}`);
  if (DRY) {
    log(`  fingerprint frontend: ${frontendHash.slice(0, 12)}…`);
    log(`  fingerprint rust:     ${rustHash.slice(0, 12)}…`);
    log("\n(dry-run) Сборка не запускалась.");
    return;
  }

  // ---- 2 npm ---------------------------------------------------------------------------------------------------------------------------------------------
  step("2/7", "Зависимости npm");
  if (plan.steps.includes("npm-install")) {
    await timed(lockExists ? "npm ci" : "npm install", () => {
      if (!lockExists) log("  package-lock.json не найден — использую npm install");
      const cmd = lockExists ? "ci" : "install";
      const baseFlags = lockExists
        ? [cmd, "--no-audit", "--no-fund", "--no-progress"]
        : [cmd, "--no-audit", "--no-fund", "--no-progress", "--prefer-online"];
      let r = npm(baseFlags);
      if (r.code !== 0) {
        log(`  первая попытка npm ${cmd} не удалась — повторяю с обновлением метаданных через registry.npmjs.org`);
        r = npm([cmd, "--no-audit", "--no-fund", "--no-progress", "--prefer-online", "--registry=https://registry.npmjs.org/"]);
      }
      if (r.code !== 0) {
        throw new BuildError(
          `npm ${cmd} завершился с ошибкой (см. вывод выше).`,
          "Проверьте интернет-соединение и доступ к registry.npmjs.org. Если ошибка ETARGET / устаревший кэш npm — выполните в терминале: npm cache clean --force, затем снова запустите INSTALLER.bat."
        );
      }
    });
    const postLockHash = (fs.existsSync(lock) ? sha256File(lock) : sha256File(pkgPath)) + "|node" + process.versions.node.split(".")[0];
    writeStamp(stamps.install, postLockHash);
  } else log(`  пропущено (node_modules соответствует ${lockExists ? "package-lock.json" : "package.json"})`);
  const postNmCheck = checkRequiredNodeModules(appDir);
  if (!postNmCheck.ok) {
    throw new BuildError(
      `Зависимости npm неполны после установки: ${postNmCheck.missing.join(", ") || "нет @tauri-apps/cli или vite"}.`,
      "Удалите папку node_modules и запустите INSTALLER.bat снова."
    );
  }

  // ---- 3 icons -------------------------------------------------------------------------------------------------------------------------------------------
  step("3/7", "Иконки приложения");
  if (plan.steps.includes("icons")) {
    await timed("icons", () => {
      const r = npm(["run", "icons"]);
      if (r.code !== 0) throw new BuildError("Не удалось создать иконки (npm run icons).", "Смотрите вывод выше.");
    });
    writeStamp(stamps.icons, iconSourceHash);
  } else log("  пропущено (иконки актуальны)");

  // ---- 4 frontend ----------------------------------------------------------------------------------------------------------------------------------------
  step("4/7", "Интерфейс (Vite)");
  if (plan.steps.includes("frontend")) {
    await timed("frontend", () => {
      const viteBin = path.join(nm, "vite", "bin", "vite.js");
      const r = fs.existsSync(viteBin) ? run(process.execPath, [viteBin, "build"]) : npm(["run", "build"]);
      if (r.code !== 0) throw new BuildError("Сборка интерфейса (vite build) завершилась с ошибкой.", "Исправьте ошибки TypeScript/Vite из вывода выше.");
    });
    writeStamp(stamps.frontend, frontendHash);
  } else log("  пропущено (dist актуален)");

  // ---- 5 tauri / cargo -----------------------------------------------------------------------------------------------------------------------------------
  step("5/7", `Tauri + Cargo (${FINAL ? "final: LTO, codegen-units=1" : "fast: incremental, без LTO, 16 codegen-units"})`);
  const targetDir = locateTargetDir();
  const prev = locateExe(targetDir);
  const provPath = path.join(targetDir, "aw-build-provenance.json");
  const prevExists = fs.existsSync(prev);
  const prevSha = prevExists ? sha256File(prev) : null;
  const provDecision = evaluateBuildProvenance({
    prevExists,
    prevSha256: prevSha,
    provenance: readProvenance(provPath),
    currentInputsHash: buildInputsHash,
    currentVersion: ver.pkg,
    currentProfile: profile,
    currentBundle: BUNDLE,
  });
  // When inputs changed, delete ONLY the final executable (never target/ incremental cache)
  // so Cargo must produce a fresh linked binary and a stale EXE cannot slip through.
  if (prevExists && !provDecision.canReuseVerifiedExe) {
    log(`  удаляю прежний выходной бинарник для доказательства свежести (${provDecision.reason})`);
    fs.rmSync(prev, { force: true });
  } else if (provDecision.canReuseVerifiedExe) {
    log(`  provenance: ${provDecision.reason}`);
  }
  const override = path.join(targetDir, "aw-tauri-override.json");
  fs.mkdirSync(path.dirname(override), { recursive: true });
  fs.writeFileSync(override, JSON.stringify({ build: { beforeBuildCommand: "" } })); // the frontend step above already ran (or was proven up to date)
  const tauriArgs = [tauriJs, "build", "--ci", "-c", override, ...(BUNDLE ? [] : ["--no-bundle"])];
  try {
    await timed("tauri build", () => {
      const jobs = String(Math.max(1, os.cpus().length));
      const baseEnv = FINAL ? finalProfileEnv() : fastProfileEnv();
      const buildEnv = { ...baseEnv, CARGO_BUILD_JOBS: process.env.CARGO_BUILD_JOBS || jobs };
      const r = run(process.execPath, tauriArgs, { env: buildEnv });
      if (r.code !== 0) throw new BuildError(`tauri build завершился с кодом ${r.code}.`, "Ошибка компиляции Rust или упаковки — см. вывод выше. Старый AuraWord.exe в artifacts/windows НЕ тронут.");
    });
  } finally {
    // Remove current-run temporary staging files while preserving node_modules and Cargo target/ incremental cache
    try { fs.rmSync(override, { force: true }); } catch { /* ignore */ }
    if (fs.existsSync(outDir)) {
      for (const entry of fs.readdirSync(outDir)) {
        if (entry.endsWith(".tmp")) {
          try { fs.rmSync(path.join(outDir, entry), { force: true }); } catch { /* ignore */ }
        }
      }
    }
  }

  // ---- 6 verify ------------------------------------------------------------------------------------------------------------------------------------------
  step("6/7", "Проверка результата");
  const built = locateExe(targetDir);
  const builtExists = fs.existsSync(built);
  const sha = builtExists ? sha256File(built) : null;
  const provCheck = verifyBuiltExeProvenance({
    builtExists,
    builtSha256: sha,
    canReuseVerifiedExe: provDecision.canReuseVerifiedExe,
    prevSha256: prevSha,
  });
  if (!provCheck.ok) {
    throw new BuildError(provCheck.error, "Проверьте вывод компиляции Cargo; ранее опубликованный AuraWord.exe не изменён.");
  }
  if (provCheck.reused) {
    log("  примечание: бинарник не изменился (входные данные совпадают, Cargo подтвердил актуальность)");
  }
  const st = fs.statSync(built);
  const buf = fs.readFileSync(built);
  const pe = inspectPE(buf);
  if (!pe.ok) throw new BuildError("Файл не является корректным x64 GUI PE-образом:\n  - " + pe.errors.join("\n  - "), "Сборка повреждена, результат не опубликован.");
  const vr = parseVersionResource(buf);
  if (!hasVersionResource(buf, ver.pkg)) {
    throw new BuildError(
      `В настоящем ресурсе RT_VERSION / VS_VERSIONINFO отсутствует версия ${ver.pkg} или продукт AuraWord (${vr.ok ? `ProductName=${vr.strings.ProductName ?? "?"}, ProductVersion=${vr.strings.ProductVersion ?? "?"}, FileVersion=${vr.strings.FileVersion ?? "?"}` : vr.error}).`,
      "Удалите auraword/target/release/auraword.exe и повторите сборку."
    );
  }
  log(`  PE: x64, GUI, секций ${pe.info.sections}, образ ${(pe.info.sizeOfImage / 1048576).toFixed(1)} МБ`);
  log(`  RT_VERSION: ProductName=${vr.strings.ProductName}, ProductVersion=${vr.strings.ProductVersion ?? vr.strings.FileVersion}, размер ${(st.size / 1048576).toFixed(1)} МБ`);
  log(`  SHA-256: ${sha}`);

  // ---- 7 publish -----------------------------------------------------------------------------------------------------------------------------------------
  step("7/7", "Публикация в artifacts/windows");
  let commit = "";
  const g = run("git", ["rev-parse", "HEAD"], { cwd: repoRoot, capture: true });
  if (g.code === 0) commit = g.out;
  const builtAtUtc = new Date().toISOString();
  const provenance = {
    schemaVersion: 1,
    product: "AuraWord",
    version: ver.pkg,
    profile,
    bundle: BUNDLE,
    frontendHash,
    rustHash,
    iconSourceHash,
    buildInputsHash,
    exeSha256: sha,
    exeSize: st.size,
    builtAtUtc,
  };
  const info = {
    product: "AuraWord",
    version: ver.pkg,
    profile,
    bundle: BUNDLE,
    commit: commit || null,
    builtAtUtc,
    sha256: sha,
    sizeBytes: st.size,
    reusedVerifiedBinary: provCheck.reused,
    provenance: { frontendHash, rustHash, buildInputsHash },
    versionInfo: {
      productName: vr.strings.ProductName ?? null,
      productVersion: vr.strings.ProductVersion ?? null,
      fileVersion: vr.strings.FileVersion ?? null,
      productVersionFixed: vr.productVersionFixed ?? null,
      fileVersionFixed: vr.fileVersionFixed ?? null,
    },
    pe: pe.info,
    tools,
    cache: plan.why,
    timingsMs: Object.fromEntries(timings.map((t) => [t.stage, t.ms])),
    totalMs: Date.now() - t0,
  };
  let dest;
  try {
    dest = publishExeAtomic({ builtPath: built, outDir, expectedSha256: sha, info });
  } catch (e) {
    throw new BuildError(`Не удалось опубликовать EXE в ${outDir}: ${e.code ?? e.message}`, "Закройте запущенный AuraWord.exe и проверьте свободное место на диске. Предыдущая версия сохранена.");
  }
  writeProvenance(provPath, provenance);
  if (BUNDLE) log(`  установщики: ${path.join(path.dirname(built), "bundle")}`);

  log("\n==============================================================");
  log(` ГОТОВО: ${dest}`);
  log(` Время: ${fmtMs(Date.now() - t0)}   (${timings.map((t) => `${t.stage} ${fmtMs(t.ms)}`).join(", ") || "всё из кэша"})`);
  log("==============================================================");
  log(" Это сборка БЕЗ полного набора тестов. Полная проверка: node scripts/full-qa.mjs");
  if (!NO_OPEN && isWin) { try { spawn("explorer.exe", [`/select,${dest}`], { detached: true, stdio: "ignore" }).unref(); } catch { /* the folder is only a convenience */ } }
}

main().catch((e) => {
  log("\n==============================================================");
  log(" СБОРКА НЕ УДАЛАСЬ");
  log("==============================================================");
  log(` Причина: ${e.message}`);
  if (e.hint) log(` Что делать: ${e.hint}`);
  if (!(e instanceof BuildError)) log(e.stack);
  log(" Ранее собранный artifacts/windows/AuraWord.exe (если был) не изменён.");
  process.exit(1);
});
