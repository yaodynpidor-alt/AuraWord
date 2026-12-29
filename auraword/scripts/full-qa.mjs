// Full QA runner (separate from the fast EXE build). Runs every check that CAN run on this machine and reports the rest as BLOCKED - never as PASS.
//   node scripts/full-qa.mjs [--installer <path>] [--only <substring>]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = fs.existsSync(path.join(appDir, "..", "BUILD_EXE.bat")) ? path.resolve(appDir, "..") : appDir;
const isWin = process.platform === "win32";
const argv = process.argv.slice(2);
const only = argv.includes("--only") ? argv[argv.indexOf("--only") + 1] : null;
const installer = argv.includes("--installer") ? argv[argv.indexOf("--installer") + 1] : null;
const cargoBin = path.join(os.homedir(), ".cargo", "bin");
if (fs.existsSync(cargoBin)) process.env.PATH = cargoBin + path.delimiter + process.env.PATH;

const has = (cmd, a = ["--version"]) => spawnSync(cmd, a, { encoding: "utf8", shell: isWin && cmd === "npm", windowsHide: true }).status === 0;
const hasCargo = has("cargo"), hasPwsh = has(isWin ? "powershell" : "pwsh", ["-NoProfile", "-Command", "$PSVersionTable.PSVersion.Major"]);
const npmCmd = isWin ? "npm.cmd" : "npm";
const exe = path.join(repoRoot, "artifacts", "windows", "AuraWord.exe");

/** each check: { name, run: () => {status, detail} } */
const sh = (cmd, args, o = {}) => () => {
  const r = spawnSync(cmd, args, { cwd: o.cwd ?? appDir, encoding: "utf8", shell: isWin && cmd.endsWith(".cmd"), windowsHide: true, maxBuffer: 1 << 28 });
  const tail = ((r.stdout ?? "") + (r.stderr ?? "")).trim().split(/\r?\n/).slice(-6).join("\n");
  return { status: r.status === 0 ? "PASS" : "FAIL", detail: tail };
};
const blocked = (why) => () => ({ status: "BLOCKED", detail: why });
const checks = [
  ["frontend: typecheck", sh(npmCmd, ["run", "typecheck"])],
  ["frontend: unit tests (DOCX/OPC/REV/IMG/SmartArt/paste/…)", sh(npmCmd, ["run", "test:unit"])],
  ["build tooling: BUILD_EXE / PE / cache-plan tests", sh(npmCmd, ["run", "test:build-exe"])],
  ["frontend: production build", sh(npmCmd, ["run", "build"])],
  ["guard: real project in dist", sh(npmCmd, ["run", "guard", "--", "--dist"])],
  ["guard regression test", sh(npmCmd, ["run", "test:guard"])],
  ["binary-check primitives", sh(npmCmd, ["run", "test:binary"])],
  ["e2e: files", sh(npmCmd, ["run", "test:e2e"])],
  ["shell test", sh(npmCmd, ["run", "test:shell"])],
  ["OOXML XSD validation (local schemas)", sh(npmCmd, ["run", "test:xsd"])],
  ["SmartArt strict audit (known-defect baseline)", sh(npmCmd, ["run", "audit:smartart"])],
  ["rust: cargo fmt --check", hasCargo ? sh("cargo", ["fmt", "--all", "--", "--check"]) : blocked("cargo/rustc not installed on this machine")],
  ["rust: cargo check --workspace", hasCargo ? sh("cargo", ["check", "--workspace"]) : blocked("cargo/rustc not installed on this machine")],
  ["rust: cargo test --workspace", hasCargo ? sh("cargo", ["test", "--workspace"]) : blocked("cargo/rustc not installed on this machine")],
  ["rust: cargo clippy (all targets, all features)", hasCargo ? sh("cargo", ["clippy", "--workspace", "--all-targets", "--all-features"]) : blocked("cargo/rustc not installed on this machine")],
  ["windows: PowerShell parser on scripts/win/*.ps1", hasPwsh ? () => {
    const files = fs.readdirSync(path.join(appDir, "scripts", "win")).filter((f) => f.endsWith(".ps1"));
    const bad = [];
    for (const f of files) {
      const p = path.join(appDir, "scripts", "win", f).replace(/'/g, "''");
      const r = spawnSync(isWin ? "powershell" : "pwsh", ["-NoProfile", "-Command", `$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${p}',[ref]$t,[ref]$e); if($e -and $e.Count){ $e | ForEach-Object { '${f}: ' + $_.Message + ' @' + $_.Extent.StartLineNumber }; exit 1 }`], { encoding: "utf8", windowsHide: true });
      if (r.status !== 0) bad.push((r.stdout || r.stderr).trim());
    }
    return bad.length ? { status: "FAIL", detail: bad.join("\n") } : { status: "PASS", detail: `${files.length} script(s) parse without errors` };
  } : blocked("no PowerShell (powershell.exe / pwsh) on this machine")],
  ["windows: EXE smoke (open DOCX, edit, save, restart)", isWin && fs.existsSync(exe) ? sh("node", ["scripts/exe-smoke.mjs", exe, path.join(repoRoot, "artifacts", "qa", "smoke"), "build-output"]) : blocked(isWin ? "artifacts/windows/AuraWord.exe not built yet (run BUILD_EXE.bat)" : "not a Windows machine")],
  ["windows: installer install/uninstall", isWin && installer && hasPwsh ? sh("powershell", ["-NoProfile", "-File", "scripts/win/install-test.ps1", "-Kind", /\.msi$/i.test(installer) ? "msi" : "nsis", "-Installer", installer, "-BuiltExe", exe, "-Out", path.join(repoRoot, "artifacts", "qa", "installer")]) : blocked("needs Windows + an installer passed with --installer <file> (build one with BUILD_INSTALLERS.bat)")],
];

const results = [];
for (const [name, fn] of checks) {
  if (only && !name.includes(only)) {
    results.push({ name, status: "NOT RUN", detail: `skipped by --only ${only}`, ms: 0 });
    continue;
  }
  process.stdout.write(`▶ ${name} … `);
  const t = Date.now(); const r = fn(); const ms = Date.now() - t;
  console.log(`${r.status} (${(ms / 1000).toFixed(1)}s)`);
  if (r.status !== "PASS") console.log(r.detail.split("\n").map((l) => "    " + l).join("\n"));
  results.push({ name, ...r, ms });
}
const count = (s) => results.filter((r) => r.status === s).length;
const summary = { pass: count("PASS"), fail: count("FAIL"), blocked: count("BLOCKED"), notRun: count("NOT RUN") };
console.log("\n──────────────── QA SUMMARY ────────────────");
for (const r of results) console.log(`${r.status.padEnd(8)} ${r.name}`);
console.log(`PASS ${summary.pass}   FAIL ${summary.fail}   BLOCKED ${summary.blocked}   NOT RUN ${summary.notRun}  (BLOCKED = cannot run in this environment, NOT a pass and NOT a fail)`);
const out = path.join(repoRoot, "artifacts", "qa"); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "qa-report.json"), JSON.stringify({ at: new Date().toISOString(), platform: `${os.platform()} ${os.release()}`, node: process.version, summary, results }, null, 2));
process.exit(summary.fail ? 1 : summary.blocked ? 2 : 0);
