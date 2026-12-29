// One-click Windows EXE build. The user only runs BUILD_EXE.bat; this script does the work.
//   node scripts/build-exe.mjs [--final] [--bundle] [--no-open] [--force-install] [--force-frontend] [--dry-run] [--no-pause]
// Result: <repo>/artifacts/windows/AuraWord.exe (+ BUILD-INFO.json, SHA256 and per-stage timings).
// What it deliberately does NOT do on every run: npm ci, icon generation, cargo clean, installers (NSIS/MSI), the test suite (see scripts/full-qa.mjs).
import { spawnSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkVersions, fastProfileEnv, finalProfileEnv, fingerprintTree, fmtMs, hasVersionResource, inspectPE, planSteps, readStamp, sha256File, writeStamp } from "./lib/build-exe-lib.mjs";

const args = new Set(process.argv.slice(2));
const FINAL = args.has("--final"), BUNDLE = args.has("--bundle"), DRY = args.has("--dry-run"), NO_OPEN = args.has("--no-open") || !!process.env.CI;
const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = fs.existsSync(path.join(appDir, "..", "BUILD_EXE.bat")) ? path.resolve(appDir, "..") : appDir;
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

function checkPrerequisites() {
  const found = {};
  const major = +process.versions.node.split(".")[0];
  if (major < 18) throw new BuildError(`Node.js ${process.versions.node} слишком старый (нужен 18 или новее).`, "Установите LTS с https://nodejs.org/ и запустите BUILD_EXE.bat снова.");
  found.node = process.versions.node;
  const n = npm(["--version"], { capture: true });
  if (n.code !== 0) throw new BuildError("npm не найден или не запускается.", "Переустановите Node.js LTS (npm входит в комплект): https://nodejs.org/");
  found.npm = n.out.split(/\r?\n/).pop();
  const c = run("cargo", ["--version"], { capture: true }), rc = run("rustc", ["-vV"], { capture: true });
  if (c.code !== 0 || rc.code !== 0) throw new BuildError("Rust (cargo / rustc) не найден.", "Установите Rust: https://rustup.rs/ (при запросе выберите профиль по умолчанию), затем перезапустите BUILD_EXE.bat.");
  found.cargo = c.out; found.rustc = /^release:\s*(.+)$/m.exec(rc.out)?.[1] ?? "?";
  const host = /^host:\s*(.+)$/m.exec(rc.out)?.[1] ?? "";
  found.host = host;
  if (isWin && !/x86_64-pc-windows-msvc/.test(host)) throw new BuildError(`Активная цепочка Rust — «${host}», нужна x86_64-pc-windows-msvc.`, "Выполните в терминале один раз: rustup default stable-x86_64-pc-windows-msvc");
  if (isWin) {
    // MSVC Build Tools (linker + Windows SDK). vswhere ships with Visual Studio Installer / Build Tools.
    const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    const vswhere = path.join(pf86, "Microsoft Visual Studio", "Installer", "vswhere.exe");
    let vs = "";
    if (fs.existsSync(vswhere)) { const v = run(vswhere, ["-latest", "-products", "*", "-requires", "Microsoft.VisualStudio.Component.VC.Tools.x86.x64", "-property", "installationPath"], { capture: true }); if (v.code === 0) vs = v.out; }
    if (!vs) throw new BuildError("Не найдены Microsoft C++ Build Tools (компонент «Разработка классических приложений на C++» / MSVC v143 + Windows SDK).", "Скачайте «Build Tools for Visual Studio» с https://visualstudio.microsoft.com/visual-cpp-build-tools/ и отметьте «Разработка классических приложений на C++».");
    found.msvc = vs;
  }
  return found;
}

function locateExe() {
  const meta = run("cargo", ["metadata", "--format-version", "1", "--no-deps"], { capture: true });
  let target = path.join(appDir, "target");
  if (meta.code === 0) { try { target = JSON.parse(meta.out.slice(meta.out.indexOf("{"))).target_directory ?? target; } catch { /* keep default */ } }
  return path.join(target, "release", isWin ? "auraword.exe" : "auraword");
}

async function main() {
  const t0 = Date.now();
  log("==============================================================");
  log(` AuraWord — сборка EXE ${FINAL ? "(ФИНАЛЬНАЯ: LTO, медленно)" : "(быстрая, инкрементальная)"}${BUNDLE ? " + установщики" : ""}`);
  log("==============================================================");
  log(` Проект : ${appDir}`);
  log(` Результат: ${path.join(outDir, "AuraWord.exe")}`);
  if (!isWin && !DRY) throw new BuildError("EXE для Windows можно собрать только в Windows.", "Запустите BUILD_EXE.bat на Windows 10/11 (или используйте --dry-run для проверки плана).");

  step("1/7", "Проверка версий и инструментов");
  const ver = checkVersions(appDir);
  if (!ver.ok) throw new BuildError(ver.message, "Приведите версии в package.json, src-tauri/tauri.conf.json и src-tauri/Cargo.toml к одному значению.");
  prepareToolchainPath();
  const tools = await timed("prerequisites", () => { try { return checkPrerequisites(); } catch (e) { if (DRY && e instanceof BuildError) { log(`  (dry-run) ${e.message}`); return {}; } throw e; } });
  log(`  версия приложения: ${ver.pkg}`);
  for (const [k, v] of Object.entries(tools)) log(`  ${k}: ${v}`);

  // ---- state → plan ------------------------------------------------------------------------------------------------------------------------------------
  const lock = path.join(appDir, "package-lock.json");
  const nm = path.join(appDir, "node_modules");
  const tauriJs = path.join(nm, "@tauri-apps", "cli", "tauri.js");
  const stamps = { install: path.join(nm, ".aw-install-stamp"), icons: path.join(appDir, "src-tauri", "icons", ".aw-icon-stamp"), frontend: path.join(appDir, "dist", ".aw-frontend-stamp") };
  const lockHash = sha256File(lock) + "|node" + process.versions.node.split(".")[0];
  const iconSrc = path.join(appDir, "desktop", "make-icon.mjs");
  const iconSourceHash = fs.existsSync(iconSrc) ? sha256File(iconSrc) : "none";
  const frontendHash = fingerprintTree(appDir, ["src", "index.html", "vite.config.ts", "tsconfig.json", "package.json", "package-lock.json"]);
  const plan = planSteps({
    nodeModulesPresent: fs.existsSync(path.join(nm, "vite")), tauriCliPresent: fs.existsSync(tauriJs), lockHash, installedLockHash: readStamp(stamps.install),
    iconsPresent: fs.existsSync(path.join(appDir, "src-tauri", "icons", "icon.ico")), iconSourceHash, iconStampHash: readStamp(stamps.icons),
    distPresent: fs.existsSync(path.join(appDir, "dist", "index.html")), frontendHash, frontendStampHash: readStamp(stamps.frontend),
  });
  if (args.has("--force-install") && !plan.steps.includes("npm-install")) { plan.steps.unshift("npm-install"); plan.why["npm-install"] = "--force-install"; }
  if (args.has("--force-frontend") && !plan.steps.includes("frontend")) { plan.steps.splice(plan.steps.indexOf("tauri-build"), 0, "frontend"); plan.why.frontend = "--force-frontend"; }
  log("\n  План (кэш):");
  for (const k of ["npm-install", "icons", "frontend", "tauri-build"]) log(`   ${plan.steps.includes(k) ? "▶ выполнить" : "✓ пропустить"}  ${k.padEnd(12)} — ${plan.why[k]}`);
  if (DRY) { log("\n(dry-run) Сборка не запускалась."); return; }

  // ---- 2 npm ---------------------------------------------------------------------------------------------------------------------------------------------
  step("2/7", "Зависимости npm");
  if (plan.steps.includes("npm-install")) {
    await timed("npm ci", () => { const r = npm(["ci", "--no-audit", "--no-fund", "--prefer-offline"]); if (r.code !== 0) throw new BuildError("npm ci завершился с ошибкой (см. вывод выше).", "Проверьте интернет-соединение (нужно только для первой установки) и доступ к npm registry."); });
    writeStamp(stamps.install, lockHash);
  } else log("  пропущено (node_modules соответствует package-lock.json)");
  if (!fs.existsSync(tauriJs)) throw new BuildError("Локальный Tauri CLI (@tauri-apps/cli) не найден после установки.", "Удалите папку node_modules и запустите BUILD_EXE.bat снова.");

  // ---- 3 icons -------------------------------------------------------------------------------------------------------------------------------------------
  step("3/7", "Иконки приложения");
  if (plan.steps.includes("icons")) {
    await timed("icons", () => { const r = npm(["run", "icons"]); if (r.code !== 0) throw new BuildError("Не удалось создать иконки (npm run icons).", "Смотрите вывод выше."); });
    writeStamp(stamps.icons, iconSourceHash);
  } else log("  пропущено (иконки актуальны)");

  // ---- 4 frontend ----------------------------------------------------------------------------------------------------------------------------------------
  step("4/7", "Интерфейс (Vite)");
  if (plan.steps.includes("frontend")) {
    await timed("frontend", () => { const r = npm(["run", "build"]); if (r.code !== 0) throw new BuildError("Сборка интерфейса (vite build) завершилась с ошибкой.", "Исправьте ошибки TypeScript/Vite из вывода выше."); });
    writeStamp(stamps.frontend, frontendHash);
  } else log("  пропущено (dist актуален)");

  // ---- 5 tauri / cargo -----------------------------------------------------------------------------------------------------------------------------------
  step("5/7", `Tauri + Cargo (${FINAL ? "final: LTO, codegen-units=1" : "fast: incremental, без LTO, 16 codegen-units"})`);
  const prev = locateExe(); const prevMtime = fs.existsSync(prev) ? fs.statSync(prev).mtimeMs : 0;
  const override = path.join(appDir, "target", "aw-tauri-override.json");
  fs.mkdirSync(path.dirname(override), { recursive: true });
  fs.writeFileSync(override, JSON.stringify({ build: { beforeBuildCommand: "" } })); // the frontend step above already ran (or was proven up to date)
  const tauriArgs = [tauriJs, "build", "--ci", "-c", override, ...(BUNDLE ? [] : ["--no-bundle"])];
  const tStart = Date.now();
  await timed("tauri build", () => { const r = run(process.execPath, tauriArgs, { env: FINAL ? finalProfileEnv() : fastProfileEnv() }); if (r.code !== 0) throw new BuildError(`tauri build завершился с кодом ${r.code}.`, "Ошибка компиляции Rust или упаковки — см. вывод выше. Старый AuraWord.exe в artifacts/windows НЕ тронут."); });

  // ---- 6 verify ------------------------------------------------------------------------------------------------------------------------------------------
  step("6/7", "Проверка результата");
  const built = locateExe();
  if (!fs.existsSync(built)) throw new BuildError(`Ожидаемый файл не найден: ${built}`, "Tauri сообщил об успехе, но EXE не создан — это ошибка сборки, старый файл не используется.");
  const st = fs.statSync(built);
  if (st.mtimeMs < tStart - 2000) throw new BuildError(`Найденный EXE старше текущей сборки (${new Date(st.mtimeMs).toISOString()}) — это не результат этого запуска.`, "Cargo не обновил бинарник; запустите BUILD_EXE.bat с параметром --force-frontend или проверьте вывод компилятора.");
  if (prevMtime && st.mtimeMs === prevMtime) log("  примечание: бинарник не изменился (Cargo: ничего пересобирать не нужно)");
  const buf = fs.readFileSync(built);
  const pe = inspectPE(buf);
  if (!pe.ok) throw new BuildError("Файл не является корректным x64 GUI PE-образом:\n  - " + pe.errors.join("\n  - "), "Сборка повреждена, результат не опубликован.");
  if (!hasVersionResource(buf, ver.pkg)) throw new BuildError(`В ресурсах EXE нет версии ${ver.pkg}/названия AuraWord — бинарник не соответствует текущей версии приложения.`, "Удалите auraword/target/release/auraword.exe и повторите сборку.");
  const sha = sha256File(built);
  log(`  PE: x64, GUI, секций ${pe.info.sections}, образ ${(pe.info.sizeOfImage / 1048576).toFixed(1)} МБ`);
  log(`  версия ${ver.pkg} найдена в ресурсах, размер ${(st.size / 1048576).toFixed(1)} МБ`);
  log(`  SHA-256: ${sha}`);

  // ---- 7 publish -----------------------------------------------------------------------------------------------------------------------------------------
  step("7/7", "Публикация в artifacts/windows");
  fs.mkdirSync(outDir, { recursive: true });
  const dest = path.join(outDir, "AuraWord.exe"), tmp = dest + ".new";
  fs.copyFileSync(built, tmp);
  if (sha256File(tmp) !== sha) { fs.rmSync(tmp, { force: true }); throw new BuildError("Контрольная сумма копии не совпала с оригиналом.", "Проверьте свободное место на диске."); }
  try { fs.renameSync(tmp, dest); } catch (e) { fs.rmSync(tmp, { force: true }); throw new BuildError(`Не удалось заменить ${dest}: ${e.code ?? e.message}`, "Закройте запущенный AuraWord.exe и повторите. Предыдущая версия сохранена."); }
  let commit = ""; const g = run("git", ["rev-parse", "HEAD"], { cwd: repoRoot, capture: true }); if (g.code === 0) commit = g.out;
  const info = { product: "AuraWord", version: ver.pkg, profile: FINAL ? "final" : "fast", commit: commit || null, builtAtUtc: new Date().toISOString(), sha256: sha, sizeBytes: st.size, pe: pe.info, tools, cache: plan.why, timingsMs: Object.fromEntries(timings.map((t) => [t.stage, t.ms])), totalMs: Date.now() - t0 };
  fs.writeFileSync(path.join(outDir, "BUILD-INFO.json"), JSON.stringify(info, null, 2));
  fs.writeFileSync(path.join(outDir, "AuraWord.exe.sha256"), `${sha}  AuraWord.exe\n`);
  if (BUNDLE) log(`  установщики: ${path.join(path.dirname(built), "bundle")}`);

  log("\n==============================================================");
  log(` ГОТОВО: ${dest}`);
  log(` Время: ${fmtMs(Date.now() - t0)}   (${timings.map((t) => `${t.stage} ${fmtMs(t.ms)}`).join(", ") || "всё из кэша"})`);
  log("==============================================================");
  log(" Это сборка БЕЗ полного набора тестов. Полная проверка: FULL_QA.bat");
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
