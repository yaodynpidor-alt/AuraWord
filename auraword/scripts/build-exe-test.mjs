// Tests for the one-click build tooling that can be verified without Windows: PE inspection, cache planning, version consistency, launcher hygiene.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkVersions, fastProfileEnv, finalProfileEnv, fingerprintTree, hasVersionResource, inspectPE, planSteps } from "./lib/build-exe-lib.mjs";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.resolve(appDir, "..");
let passed = 0, failed = 0;
const t = (name, fn) => { try { fn(); passed++; console.log("PASS", name); } catch (e) { failed++; console.log("FAIL", name, "\n   ", e.message.split("\n")[0]); } };

/** minimal but structurally valid x64 GUI PE with .text/.rdata/.rsrc */
function fakePE({ machine = 0x8664, subsystem = 2, dll = false, truncate = false, sections = [".text", ".rdata", ".rsrc"], version = "0.2.0" } = {}) {
  const peOff = 0x80, optSize = 240, nSec = sections.length, hdrEnd = peOff + 24 + optSize + 40 * nSec;
  const rawStart = 0x400, rawSize = 0x200;
  const ver = Buffer.concat([Buffer.from("AuraWord", "utf16le"), Buffer.from(version, "utf16le")]);
  const buf = Buffer.alloc(rawStart + rawSize * nSec + ver.length + 16);
  buf.write("MZ", 0, "latin1"); buf.writeUInt32LE(peOff, 0x3c);
  buf.writeUInt32LE(0x4550, peOff); buf.writeUInt16LE(machine, peOff + 4); buf.writeUInt16LE(nSec, peOff + 6);
  buf.writeUInt16LE(optSize, peOff + 20); buf.writeUInt16LE(0x0002 | (dll ? 0x2000 : 0), peOff + 22);
  const opt = peOff + 24; buf.writeUInt16LE(0x20b, opt); buf.writeUInt32LE(0x10000, opt + 56); buf.writeUInt16LE(subsystem, opt + 68);
  sections.forEach((n, i) => { const o = opt + optSize + i * 40; buf.write(n, o, "latin1"); buf.writeUInt32LE(rawSize, o + 16); buf.writeUInt32LE(rawStart + i * rawSize, o + 20); });
  ver.copy(buf, rawStart + rawSize * nSec);
  void hdrEnd;
  return truncate ? buf.subarray(0, rawStart + 10) : buf;
}

t("PE: valid x64 GUI image accepted", () => { const r = inspectPE(fakePE()); assert.ok(r.ok, r.errors.join("; ")); assert.equal(r.info.subsystem, 2); });
t("PE: not MZ rejected", () => assert.ok(!inspectPE(Buffer.alloc(4096, 1)).ok));
t("PE: x86 image rejected", () => assert.match(inspectPE(fakePE({ machine: 0x14c })).errors.join(), /x64/));
t("PE: console subsystem rejected for a GUI app", () => assert.match(inspectPE(fakePE({ subsystem: 3 })).errors.join(), /подсистема/));
t("PE: DLL rejected", () => assert.match(inspectPE(fakePE({ dll: true })).errors.join(), /DLL/));
t("PE: truncated file rejected (section data past EOF)", () => assert.ok(!inspectPE(fakePE({ truncate: true })).ok));
t("PE: missing .rsrc rejected", () => assert.match(inspectPE(fakePE({ sections: [".text", ".rdata", ".data"] })).errors.join(), /rsrc/));
t("PE: empty / tiny file rejected without throwing", () => { assert.ok(!inspectPE(Buffer.alloc(0)).ok); assert.ok(!inspectPE(Buffer.from("MZ")).ok); });
t("version resource: matching version found, stale version not", () => { assert.ok(hasVersionResource(fakePE({ version: "0.2.0" }), "0.2.0")); assert.ok(!hasVersionResource(fakePE({ version: "0.1.9" }), "0.2.0")); });

const base = { nodeModulesPresent: true, tauriCliPresent: true, lockHash: "L1", installedLockHash: "L1", iconsPresent: true, iconSourceHash: "I1", iconStampHash: "I1", distPresent: true, frontendHash: "F1", frontendStampHash: "F1" };
t("plan: nothing changed → only cargo (incremental) runs; no npm ci, no icons, no frontend", () => assert.deepEqual(planSteps(base).steps, ["tauri-build"]));
t("plan: lock file changed → npm ci", () => assert.ok(planSteps({ ...base, lockHash: "L2" }).steps.includes("npm-install")));
t("plan: first run (no node_modules) → npm ci + icons + frontend", () => assert.deepEqual(planSteps({ ...base, nodeModulesPresent: false, iconsPresent: false, distPresent: false }).steps, ["npm-install", "icons", "frontend", "tauri-build"]));
t("plan: one frontend file changed → frontend + cargo only", () => assert.deepEqual(planSteps({ ...base, frontendHash: "F2" }).steps, ["frontend", "tauri-build"]));
t("plan: icon generator changed → icons regenerated", () => assert.ok(planSteps({ ...base, iconSourceHash: "I2" }).steps.includes("icons")));

t("fingerprint: stable when nothing changes, changes when a file is touched / added", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "aw-fp-")); fs.mkdirSync(path.join(d, "src")); fs.writeFileSync(path.join(d, "src", "a.ts"), "1");
  const a = fingerprintTree(d, ["src"]), b = fingerprintTree(d, ["src"]); assert.equal(a, b);
  fs.writeFileSync(path.join(d, "src", "a.ts"), "12"); assert.notEqual(fingerprintTree(d, ["src"]), a);
  const c = fingerprintTree(d, ["src"]); fs.writeFileSync(path.join(d, "src", "b.ts"), "x"); assert.notEqual(fingerprintTree(d, ["src"]), c);
  fs.rmSync(d, { recursive: true, force: true });
});
t("versions: package.json / tauri.conf.json / Cargo.toml agree in this repo", () => { const v = checkVersions(appDir); assert.ok(v.ok, v.message); });
t("versions: mismatch is detected", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "aw-ver-")); fs.mkdirSync(path.join(d, "src-tauri"));
  fs.writeFileSync(path.join(d, "package.json"), '{"version":"1.0.0"}'); fs.writeFileSync(path.join(d, "src-tauri", "tauri.conf.json"), '{"version":"1.0.1"}'); fs.writeFileSync(path.join(d, "src-tauri", "Cargo.toml"), '[package]\nversion = "1.0.0"\n');
  assert.ok(!checkVersions(d).ok); fs.rmSync(d, { recursive: true, force: true });
});
t("profiles: fast = incremental, no LTO; final = LTO untouched (Cargo.toml) and non-incremental", () => {
  const f = fastProfileEnv(), n = finalProfileEnv();
  assert.equal(f.CARGO_PROFILE_RELEASE_LTO, "off"); assert.equal(f.CARGO_INCREMENTAL, "1"); assert.equal(n.CARGO_INCREMENTAL, "0"); assert.ok(!("CARGO_PROFILE_RELEASE_LTO" in n));
  assert.match(fs.readFileSync(path.join(appDir, "Cargo.toml"), "utf8"), /lto = true/);
});

for (const name of ["BUILD_EXE.bat", "BUILD_INSTALLERS.bat", "FULL_QA.bat"]) {
  const raw = fs.readFileSync(path.join(repo, name));
  const s = raw.toString("latin1");
  t(`${name}: CRLF line endings, pure ASCII`, () => { assert.ok(!/[^\r]\n/.test(s), "LF-only line found"); assert.ok(raw.every((b) => b < 128), "non-ASCII byte"); });
  t(`${name}: location-independent, no hard-coded user paths, does not clean/reinstall, keeps window open on failure`, () => {
    assert.match(s, /%~dp0/); assert.match(s, /pushd "%APP%"/); assert.ok(!/[A-Z]:\\Users\\/i.test(s)); assert.ok(!/npm ci|cargo clean|rmdir|rd \/s|del \/s/i.test(s));
    assert.match(s, /:fail[\s\S]*pause/); assert.match(s, /errorlevel/i); assert.match(s, /exit \/b 1/);
    assert.ok(!/^\s*\(.*%(ROOT|APP|SCRIPT)%/m.test(s), "path variable expanded inside a parenthesised block (breaks on 'Program Files (x86)')");
  });
}
t("build-exe.mjs: uses local Tauri CLI with --no-bundle, never cargo clean / npm ci unconditionally / icons unconditionally", () => {
  const s = fs.readFileSync(path.join(appDir, "scripts", "build-exe.mjs"), "utf8");
  assert.match(s, /--no-bundle/); assert.ok(!/cargo["'],\s*\[["']clean/.test(s)); assert.match(s, /plan\.steps\.includes\("npm-install"\)/); assert.match(s, /plan\.steps\.includes\("icons"\)/); assert.match(s, /node_modules.*@tauri-apps.*cli.*tauri\.js|"@tauri-apps", "cli", "tauri\.js"/s);
  assert.match(s, /older than this build|старше текущей сборки/); assert.match(s, /\.new/); // stale-EXE guard + copy-then-rename publication
});
t("build-exe.mjs --dry-run runs and prints the cache plan (exit 0)", () => {
  const r = spawnSync(process.execPath, [path.join(appDir, "scripts", "build-exe.mjs"), "--dry-run"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /План \(кэш\)/); assert.match(r.stdout, /tauri-build/);
});
console.log(`build tooling: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
