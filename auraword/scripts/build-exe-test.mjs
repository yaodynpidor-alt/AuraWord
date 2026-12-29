// Tests for the one-click build tooling that can be verified without Windows:
// PE + RT_VERSION/VS_VERSIONINFO parsing, content-hash fingerprinting, Node.js engine checks,
// node_modules integrity, cache planning, provenance model, atomic publish, launcher hygiene.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  checkNodeVersion,
  checkRequiredNodeModules,
  checkVersions,
  evaluateBuildProvenance,
  fastProfileEnv,
  finalProfileEnv,
  fingerprintTree,
  hasVersionResource,
  inspectPE,
  parseVersionResource,
  planSteps,
  publishExeAtomic,
  sha256Buf,
  sha256File,
  verifyBuiltExeProvenance,
} from "./lib/build-exe-lib.mjs";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.resolve(appDir, "..");
let passed = 0;
let failed = 0;
const t = (name, fn) => {
  try {
    fn();
    passed++;
    console.log("PASS", name);
  } catch (e) {
    failed++;
    console.log("FAIL", name, "\n   ", e.message.split("\n")[0]);
  }
};

const align4 = (n) => (n + 3) & ~3;
const pad4 = (buf) => {
  const pad = align4(buf.length) - buf.length;
  return pad ? Buffer.concat([buf, Buffer.alloc(pad)]) : buf;
};
const u16z = (s) => Buffer.from(s + "\0", "utf16le");

function makeVersionNode(key, valueBuf, type, children = []) {
  const keyBuf = u16z(key);
  const headAndKey = pad4(Buffer.concat([Buffer.alloc(6), keyBuf]));
  const body = valueBuf ? pad4(valueBuf) : Buffer.alloc(0);
  const kids = Buffer.concat(children.map((c, i) => (i < children.length - 1 ? pad4(c) : c)));
  const out = Buffer.concat([headAndKey, body, kids]);
  out.writeUInt16LE(out.length, 0);
  const wVal = valueBuf ? (type === 1 ? valueBuf.length / 2 : valueBuf.length) : 0;
  out.writeUInt16LE(wVal, 2);
  out.writeUInt16LE(type, 4);
  return out;
}

function buildVSVersionInfo({ version = "0.2.0", product = "AuraWord", fixedVersion = version, fixedSig = 0xfeef04bd } = {}) {
  const [maj = 0, min = 0, pat = 0, bld = 0] = fixedVersion.split(".").map((n) => Number(n) || 0);
  const fixed = Buffer.alloc(52);
  fixed.writeUInt32LE(fixedSig >>> 0, 0);
  fixed.writeUInt32LE(0x00010000, 4);
  fixed.writeUInt32LE((maj << 16) | min, 8);
  fixed.writeUInt32LE((pat << 16) | bld, 12);
  fixed.writeUInt32LE((maj << 16) | min, 16);
  fixed.writeUInt32LE((pat << 16) | bld, 20);
  const strNodes = [
    makeVersionNode("ProductName", u16z(product), 1),
    makeVersionNode("ProductVersion", u16z(version), 1),
    makeVersionNode("FileVersion", u16z(version), 1),
  ];
  const strTable = makeVersionNode("040904B0", null, 1, strNodes);
  const strFileInfo = makeVersionNode("StringFileInfo", null, 1, [strTable]);
  return makeVersionNode("VS_VERSION_INFO", fixed, 0, [strFileInfo]);
}

function buildRsrcSection(rsrcRva, versionBlock) {
  if (!versionBlock) return Buffer.alloc(0x200);
  // 3-level resource directory: root (type=16) -> name (id=1) -> lang (id=1033) -> dataEntry -> versionBlock
  const dataOff = 0x80;
  const total = align4(dataOff + versionBlock.length);
  const buf = Buffer.alloc(Math.max(0x200, total));
  const writeDir = (off, id, isDir, nextOff) => {
    buf.writeUInt16LE(0, off + 12); // named
    buf.writeUInt16LE(1, off + 14); // id count
    buf.writeUInt32LE(id >>> 0, off + 16);
    buf.writeUInt32LE(((isDir ? 0x80000000 : 0) | nextOff) >>> 0, off + 20);
  };
  writeDir(0x00, 16, true, 0x18); // RT_VERSION
  writeDir(0x18, 1, true, 0x30); // resource ID 1
  writeDir(0x30, 1033, false, 0x48); // language 0x0409
  // IMAGE_RESOURCE_DATA_ENTRY at 0x48
  buf.writeUInt32LE(rsrcRva + dataOff, 0x48);
  buf.writeUInt32LE(versionBlock.length, 0x4c);
  versionBlock.copy(buf, dataOff);
  return buf;
}

/** Minimal but structurally valid x64 GUI PE with .text/.rdata/.rsrc and optional real RT_VERSION resource. */
function fakePE({
  machine = 0x8664,
  subsystem = 2,
  dll = false,
  truncate = false,
  sections = [".text", ".rdata", ".rsrc"],
  version = "0.2.0",
  product = "AuraWord",
  includeVersionResource = true,
  decoyStringsOutside = false,
  fixedVersion = version,
  fixedSig = 0xfeef04bd,
} = {}) {
  const peOff = 0x80;
  const optSize = 240;
  const nSec = sections.length;
  const rawStart = 0x400;
  const secAlign = 0x1000;
  const rsrcIndex = sections.indexOf(".rsrc");
  const rsrcRva = rsrcIndex >= 0 ? (rsrcIndex + 1) * secAlign : 0;
  const versionBlock = includeVersionResource && rsrcIndex >= 0 ? buildVSVersionInfo({ version, product, fixedVersion, fixedSig }) : null;
  const rsrcData = rsrcIndex >= 0 ? buildRsrcSection(rsrcRva, versionBlock) : null;
  const secBuffers = sections.map((n) => (n === ".rsrc" ? rsrcData : Buffer.alloc(0x200)));
  const decoy = decoyStringsOutside ? Buffer.concat([u16z(product), u16z(version)]) : Buffer.alloc(0);
  if (decoyStringsOutside && sections.includes(".rdata")) {
    decoy.copy(secBuffers[sections.indexOf(".rdata")], 0x10);
  }
  const totalSecBytes = secBuffers.reduce((a, b) => a + b.length, 0);
  const buf = Buffer.alloc(rawStart + totalSecBytes + decoy.length + 16);
  buf.write("MZ", 0, "latin1");
  buf.writeUInt32LE(peOff, 0x3c);
  buf.writeUInt32LE(0x4550, peOff);
  buf.writeUInt16LE(machine, peOff + 4);
  buf.writeUInt16LE(nSec, peOff + 6);
  buf.writeUInt16LE(optSize, peOff + 20);
  buf.writeUInt16LE(0x0002 | (dll ? 0x2000 : 0), peOff + 22);
  const opt = peOff + 24;
  buf.writeUInt16LE(0x20b, opt);
  buf.writeUInt32LE(0x10000, opt + 56);
  buf.writeUInt16LE(subsystem, opt + 68);
  buf.writeUInt32LE(16, opt + 108); // NumberOfRvaAndSizes
  if (rsrcIndex >= 0) {
    buf.writeUInt32LE(rsrcRva, opt + 112 + 16); // DataDirectory[2].VirtualAddress
    buf.writeUInt32LE(rsrcData.length, opt + 112 + 20); // DataDirectory[2].Size
  }
  let rawCursor = rawStart;
  sections.forEach((n, i) => {
    const o = opt + optSize + i * 40;
    const data = secBuffers[i];
    buf.write(n, o, "latin1");
    buf.writeUInt32LE(data.length, o + 8); // VirtualSize
    buf.writeUInt32LE((i + 1) * secAlign, o + 12); // VirtualAddress
    buf.writeUInt32LE(data.length, o + 16); // SizeOfRawData
    buf.writeUInt32LE(rawCursor, o + 20); // PointerToRawData
    data.copy(buf, rawCursor);
    rawCursor += data.length;
  });
  if (decoyStringsOutside) decoy.copy(buf, rawCursor);
  return truncate ? buf.subarray(0, rawStart + 10) : buf;
}

// ---- PE structure tests --------------------------------------------------------------------------------------------------------------------------------
t("PE: valid x64 GUI image accepted", () => {
  const r = inspectPE(fakePE());
  assert.ok(r.ok, r.errors.join("; "));
  assert.equal(r.info.subsystem, 2);
});
t("PE: not MZ rejected", () => assert.ok(!inspectPE(Buffer.alloc(4096, 1)).ok));
t("PE: x86 image rejected", () => assert.match(inspectPE(fakePE({ machine: 0x14c })).errors.join(), /x64/));
t("PE: console subsystem rejected for a GUI app", () => assert.match(inspectPE(fakePE({ subsystem: 3 })).errors.join(), /подсистема/));
t("PE: DLL rejected", () => assert.match(inspectPE(fakePE({ dll: true })).errors.join(), /DLL/));
t("PE: truncated file rejected (section data past EOF)", () => assert.ok(!inspectPE(fakePE({ truncate: true })).ok));
t("PE: missing .rsrc rejected", () => assert.match(inspectPE(fakePE({ sections: [".text", ".rdata", ".data"] })).errors.join(), /rsrc/));
t("PE: empty / tiny file rejected without throwing", () => {
  assert.ok(!inspectPE(Buffer.alloc(0)).ok);
  assert.ok(!inspectPE(Buffer.from("MZ")).ok);
});

// ---- Scenario J: Real PE RT_VERSION / VS_VERSIONINFO checks --------------------------------------------------------------------------------------------
t("Scenario J: real RT_VERSION/VS_VERSIONINFO parsed and matched", () => {
  const buf = fakePE({ version: "0.2.0", product: "AuraWord" });
  const parsed = parseVersionResource(buf);
  assert.ok(parsed.ok, parsed.error);
  assert.equal(parsed.strings.ProductName, "AuraWord");
  assert.equal(parsed.strings.ProductVersion, "0.2.0");
  assert.equal(parsed.productVersionFixed, "0.2.0.0");
  assert.ok(hasVersionResource(buf, "0.2.0", "AuraWord"));
});
t("Scenario J: missing RT_VERSION rejected", () => {
  const buf = fakePE({ includeVersionResource: false });
  assert.ok(!parseVersionResource(buf).ok);
  assert.ok(!hasVersionResource(buf, "0.2.0", "AuraWord"));
});
t("Scenario J: wrong version rejected", () => {
  assert.ok(!hasVersionResource(fakePE({ version: "0.1.9" }), "0.2.0", "AuraWord"));
  assert.ok(!hasVersionResource(fakePE({ version: "0.2.0", fixedVersion: "0.1.9" }), "0.2.0", "AuraWord"));
});
t("Scenario J: wrong product name rejected", () => {
  assert.ok(!hasVersionResource(fakePE({ version: "0.2.0", product: "OtherApp" }), "0.2.0", "AuraWord"));
});
t("Scenario J: corrupt VS_FIXEDFILEINFO signature rejected", () => {
  assert.ok(!hasVersionResource(fakePE({ fixedSig: 0xdeadbeef }), "0.2.0", "AuraWord"));
});
t("Scenario J: decoy UTF-16LE strings outside RT_VERSION do NOT pass", () => {
  const buf = fakePE({ includeVersionResource: false, decoyStringsOutside: true, version: "0.2.0", product: "AuraWord" });
  assert.ok(buf.includes(Buffer.from("AuraWord", "utf16le")));
  assert.ok(buf.includes(Buffer.from("0.2.0", "utf16le")));
  assert.ok(!hasVersionResource(buf, "0.2.0", "AuraWord"));
});

// ---- Scenarios A, B, C, D, F, G: cache planning + provenance model -------------------------------------------------------------------------------------
const base = {
  nodeModulesPresent: true,
  tauriCliPresent: true,
  missingPackages: [],
  lockHash: "L1",
  installedLockHash: "L1",
  iconsPresent: true,
  iconSourceHash: "I1",
  iconStampHash: "I1",
  distPresent: true,
  frontendHash: "F1",
  frontendStampHash: "F1",
};
t("Scenario A: first run (no node_modules, icons, dist) → npm ci + icons + frontend + tauri-build", () => {
  assert.deepEqual(
    planSteps({ ...base, nodeModulesPresent: false, tauriCliPresent: false, iconsPresent: false, distPresent: false, installedLockHash: null, iconStampHash: null, frontendStampHash: null }).steps,
    ["npm-install", "icons", "frontend", "tauri-build"]
  );
});
t("Scenario B: warm rebuild with nothing changed skips npm/icons/frontend and accepts verified unchanged EXE", () => {
  assert.deepEqual(planSteps(base).steps, ["tauri-build"]);
  const prov = { version: "0.2.0", profile: "fast", bundle: false, buildInputsHash: "IN1", exeSha256: "SHA1" };
  const decision = evaluateBuildProvenance({ prevExists: true, prevSha256: "SHA1", provenance: prov, currentInputsHash: "IN1", currentVersion: "0.2.0", currentProfile: "fast", currentBundle: false });
  assert.ok(decision.canReuseVerifiedExe);
  const verify = verifyBuiltExeProvenance({ builtExists: true, builtSha256: "SHA1", canReuseVerifiedExe: decision.canReuseVerifiedExe, prevSha256: "SHA1" });
  assert.ok(verify.ok && verify.reused);
});
t("Scenario B (stale rejection): if inputs changed, identical old EXE is rejected", () => {
  const prov = { version: "0.2.0", profile: "fast", bundle: false, buildInputsHash: "IN1", exeSha256: "SHA1" };
  const decision = evaluateBuildProvenance({ prevExists: true, prevSha256: "SHA1", provenance: prov, currentInputsHash: "IN2", currentVersion: "0.2.0", currentProfile: "fast", currentBundle: false });
  assert.ok(!decision.canReuseVerifiedExe);
  const verify = verifyBuiltExeProvenance({ builtExists: true, builtSha256: "SHA1", canReuseVerifiedExe: decision.canReuseVerifiedExe, prevSha256: "SHA1" });
  assert.ok(!verify.ok);
});
t("Scenario C: one frontend file changed → frontend + cargo only (no npm ci, no icons)", () => {
  assert.deepEqual(planSteps({ ...base, frontendHash: "F2" }).steps, ["frontend", "tauri-build"]);
});
t("Scenario D: one Rust file changed → frontend/npm/icons skipped, provenance invalidated", () => {
  assert.deepEqual(planSteps(base).steps, ["tauri-build"]);
  const prov = { version: "0.2.0", profile: "fast", bundle: false, buildInputsHash: "RUST_V1", exeSha256: "SHA1" };
  const decision = evaluateBuildProvenance({ prevExists: true, prevSha256: "SHA1", provenance: prov, currentInputsHash: "RUST_V2", currentVersion: "0.2.0", currentProfile: "fast", currentBundle: false });
  assert.ok(!decision.canReuseVerifiedExe);
  const verify = verifyBuiltExeProvenance({ builtExists: true, builtSha256: "SHA2", canReuseVerifiedExe: false, prevSha256: "SHA1" });
  assert.ok(verify.ok && !verify.reused);
});
t("Scenario F: corrupted node_modules (missing package despite valid stamp) triggers npm-install", () => {
  const p = planSteps({ ...base, missingPackages: ["jszip"] });
  assert.ok(p.steps.includes("npm-install"));
  assert.match(p.why["npm-install"], /jszip/);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "aw-nm-"));
  try {
    fs.writeFileSync(path.join(d, "package.json"), JSON.stringify({ dependencies: { jszip: "^3.10.2" }, devDependencies: { vite: "^7.3.7", "@tauri-apps/cli": "^2.13.1" } }));
    fs.mkdirSync(path.join(d, "node_modules", "vite"), { recursive: true });
    fs.writeFileSync(path.join(d, "node_modules", "vite", "package.json"), "{}");
    fs.mkdirSync(path.join(d, "node_modules", "@tauri-apps", "cli"), { recursive: true });
    fs.writeFileSync(path.join(d, "node_modules", "@tauri-apps", "cli", "package.json"), "{}");
    fs.writeFileSync(path.join(d, "node_modules", "@tauri-apps", "cli", "tauri.js"), "");
    const chk = checkRequiredNodeModules(d);
    assert.ok(!chk.ok);
    assert.deepEqual(chk.missing, ["jszip"]);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});
t("Scenario G: lock file changed → npm ci", () => assert.ok(planSteps({ ...base, lockHash: "L2" }).steps.includes("npm-install")));
t("plan: icon generator changed → icons regenerated", () => assert.ok(planSteps({ ...base, iconSourceHash: "I2" }).steps.includes("icons")));

// ---- Scenario E: content-hash fingerprint detects same-size & restored-mtime edits --------------------------------------------------------------------
t("fingerprint: stable when nothing changes, changes when a file is touched / added / deleted", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "aw-fp-"));
  try {
    fs.mkdirSync(path.join(d, "src"));
    fs.writeFileSync(path.join(d, "src", "a.ts"), "1");
    const a = fingerprintTree(d, ["src"]);
    assert.equal(fingerprintTree(d, ["src"]), a);
    fs.writeFileSync(path.join(d, "src", "a.ts"), "12");
    const b = fingerprintTree(d, ["src"]);
    assert.notEqual(b, a);
    fs.writeFileSync(path.join(d, "src", "b.ts"), "x");
    const c = fingerprintTree(d, ["src"]);
    assert.notEqual(c, b);
    fs.rmSync(path.join(d, "src", "b.ts"));
    assert.equal(fingerprintTree(d, ["src"]), b);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});
t("Scenario E: fingerprint detects content change with identical byte length and restored mtime", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "aw-fp-same-"));
  try {
    fs.mkdirSync(path.join(d, "src"));
    const p = path.join(d, "src", "index.ts");
    const fixedTime = new Date("2025-01-01T00:00:00.000Z");
    fs.writeFileSync(p, "const x = 1111;");
    fs.utimesSync(p, fixedTime, fixedTime);
    const before = fingerprintTree(d, ["src"]);
    fs.writeFileSync(p, "const x = 2222;");
    fs.utimesSync(p, fixedTime, fixedTime);
    const after = fingerprintTree(d, ["src"]);
    assert.equal(fs.statSync(p).size, 15);
    assert.equal(Math.floor(fs.statSync(p).mtimeMs), Math.floor(fixedTime.getTime()));
    assert.notEqual(after, before);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

// ---- Scenario H: Node.js version boundary checks against package-lock.json -----------------------------------------------------------------------------
t("Scenario H: Node.js version check enforces package-lock.json engine constraints", () => {
  const lockJson = JSON.parse(fs.readFileSync(path.join(appDir, "package-lock.json"), "utf8"));
  for (const bad of ["18.20.0", "19.9.0", "20.0.0", "20.18.9", "21.7.3", "22.0.0", "22.11.9", "22.12.0", "23.1.0"]) {
    assert.ok(!checkNodeVersion(bad, lockJson).ok, `expected Node ${bad} to be rejected`);
  }
  for (const good of ["20.19.0", "20.19.5", "22.13.0", "22.24.0", "24.0.0", "25.1.0"]) {
    assert.ok(checkNodeVersion(good, lockJson).ok, `expected Node ${good} to be accepted`);
  }
});

// ---- Scenario I: atomic publication preserves previous EXE on failure ----------------------------------------------------------------------------------
t("Scenario I: failed publication / checksum mismatch leaves previous AuraWord.exe intact and cleans .new", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "aw-pub-"));
  try {
    const outDir = path.join(d, "artifacts");
    const built = path.join(d, "auraword.exe");
    fs.mkdirSync(outDir, { recursive: true });
    const oldContent = Buffer.from("OLD-GOOD-EXE");
    fs.writeFileSync(path.join(outDir, "AuraWord.exe"), oldContent);
    fs.writeFileSync(built, Buffer.from("NEW-EXE"));
    assert.throws(() => publishExeAtomic({ builtPath: built, outDir, expectedSha256: "wrong-sha", info: null }));
    assert.deepEqual(fs.readFileSync(path.join(outDir, "AuraWord.exe")), oldContent);
    assert.ok(!fs.existsSync(path.join(outDir, "AuraWord.exe.new")));
    const goodSha = sha256Buf(Buffer.from("NEW-EXE"));
    publishExeAtomic({ builtPath: built, outDir, expectedSha256: goodSha, info: { version: "0.2.0" } });
    assert.equal(sha256File(path.join(outDir, "AuraWord.exe")), goodSha);
    assert.ok(!fs.existsSync(path.join(outDir, "AuraWord.exe.new")));
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

// ---- Version consistency & profiles --------------------------------------------------------------------------------------------------------------------
t("versions: package.json / tauri.conf.json / Cargo.toml agree in this repo", () => {
  const v = checkVersions(appDir);
  assert.ok(v.ok, v.message);
});
t("versions: mismatch is detected", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "aw-ver-"));
  try {
    fs.mkdirSync(path.join(d, "src-tauri"));
    fs.writeFileSync(path.join(d, "package.json"), '{"version":"1.0.0"}');
    fs.writeFileSync(path.join(d, "src-tauri", "tauri.conf.json"), '{"version":"1.0.1"}');
    fs.writeFileSync(path.join(d, "src-tauri", "Cargo.toml"), '[package]\nversion = "1.0.0"\n');
    assert.ok(!checkVersions(d).ok);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});
t("profiles: fast = incremental, no LTO; final = LTO untouched (Cargo.toml) and non-incremental", () => {
  const f = fastProfileEnv();
  const n = finalProfileEnv();
  assert.equal(f.CARGO_PROFILE_RELEASE_LTO, "off");
  assert.equal(f.CARGO_INCREMENTAL, "1");
  assert.equal(n.CARGO_INCREMENTAL, "0");
  assert.ok(!("CARGO_PROFILE_RELEASE_LTO" in n));
  assert.match(fs.readFileSync(path.join(appDir, "Cargo.toml"), "utf8"), /lto = true/);
});

// ---- Launcher hygiene ----------------------------------------------------------------------------------------------------------------------------------
for (const name of ["BUILD_EXE.bat", "BUILD_INSTALLERS.bat", "FULL_QA.bat"]) {
  const raw = fs.readFileSync(path.join(repo, name));
  const s = raw.toString("latin1");
  t(`${name}: CRLF line endings, pure ASCII`, () => {
    assert.ok(!/[^\r]\n/.test(s), "LF-only line found");
    assert.ok(raw.every((b) => b < 128), "non-ASCII byte");
  });
  t(`${name}: location-independent, no hard-coded user paths, does not clean/reinstall, keeps window open on failure`, () => {
    assert.match(s, /%~dp0/);
    assert.match(s, /pushd "%APP%"/);
    assert.ok(!/[A-Z]:\\Users\\/i.test(s));
    assert.ok(!/npm ci|cargo clean|rmdir|rd \/s|del \/s/i.test(s));
    assert.match(s, /:fail[\s\S]*pause/);
    assert.match(s, /errorlevel/i);
    assert.match(s, /exit \/b 1/);
    assert.ok(!/^\s*\(.*%(ROOT|APP|SCRIPT)%/m.test(s), "path variable expanded inside a parenthesised block (breaks on 'Program Files (x86)')");
  });
}
t("FULL_QA.bat: distinguishes exit code 2 (BLOCKED) from exit code 1 (FAIL)", () => {
  const s = fs.readFileSync(path.join(repo, "FULL_QA.bat"), "latin1");
  assert.match(s, /"%RC%"=="2"\s+goto\s+:blocked/i);
  assert.match(s, /:blocked[\s\S]*BLOCKED[\s\S]*exit \/b 2/i);
});
t("build-exe.mjs: uses local Tauri CLI with --no-bundle, provenance verification, and atomic publish", () => {
  const s = fs.readFileSync(path.join(appDir, "scripts", "build-exe.mjs"), "utf8");
  assert.match(s, /--no-bundle/);
  assert.ok(!/cargo["'],\s*\[["']clean/.test(s));
  assert.match(s, /plan\.steps\.includes\("npm-install"\)/);
  assert.match(s, /plan\.steps\.includes\("icons"\)/);
  assert.match(s, /evaluateBuildProvenance/);
  assert.match(s, /verifyBuiltExeProvenance/);
  assert.match(s, /publishExeAtomic/);
  assert.ok(!/st\.mtimeMs\s*<\s*tStart/.test(s), "contradictory mtime check must be removed");
});
t("build-exe.mjs --dry-run runs and prints the cache plan (exit 0)", () => {
  const r = spawnSync(process.execPath, [path.join(appDir, "scripts", "build-exe.mjs"), "--dry-run"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /План \(кэш\)/);
  assert.match(r.stdout, /tauri-build/);
  assert.match(r.stdout, /fingerprint frontend:/);
});

console.log(`build tooling: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
