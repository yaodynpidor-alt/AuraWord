// Automated package hygiene & manifest audit for AuraWord (AW-005).
// Validates:
//   1. src-tauri/installer/package-manifest.json schema and forbidden/required rules
//   2. src-tauri/tauri.conf.json alignment (productName, identifier, installMode, startMenuFolder, frontendDist)
//   3. src-tauri/installer/hooks.nsh safety guarantees
//   4. Optional staged/installed directory check: node scripts/package-audit.mjs <dir>
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const manifestPath = path.join(root, "src-tauri/installer/package-manifest.json");
const confPath = path.join(root, "src-tauri/tauri.conf.json");
const hooksPath = path.join(root, "src-tauri/installer/hooks.nsh");

let pass = 0;
let fail = 0;
const check = (name, fn) => {
  try {
    fn();
    pass++;
    console.log(`PASS  ${name}`);
  } catch (e) {
    fail++;
    console.log(`FAIL  ${name} -- ${e instanceof Error ? e.message : String(e)}`);
  }
};

function globToRegex(pat) {
  const esc = pat.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "__DBL__").replace(/\*/g, "[^/]*").replace(/__DBL__/g, ".*");
  return new RegExp(`(^|/)${esc}$`, "i");
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const conf = JSON.parse(fs.readFileSync(confPath, "utf8"));
const hooks = fs.readFileSync(hooksPath, "utf8");

check("manifest schemaVersion === 1", () => assert.equal(manifest.schemaVersion, 1));
check("manifest productName matches tauri.conf.json", () => assert.equal(manifest.productName, conf.productName));
check("manifest identifier matches tauri.conf.json", () => assert.equal(manifest.identifier, conf.identifier));
check("manifest specifies exact per-user NSIS dir %LOCALAPPDATA%\\Programs\\AuraWord", () => {
  assert.equal(manifest.defaultInstallDir?.nsisPerUser, "%LOCALAPPDATA%\\Programs\\AuraWord");
});
check("manifest requires auraword.exe", () => assert.ok(manifest.requiredFiles.includes("auraword.exe")));
check("manifest forbids dev artifacts (node_modules, src, target, *.pdb, *.map, *.zip)", () => {
  for (const p of ["node_modules/**", "src/**", "target/**", "*.pdb", "*.map", "*.zip"]) {
    assert.ok(manifest.forbiddenPatterns.includes(p), `missing forbidden pattern: ${p}`);
  }
});
check("tauri.conf.json uses per-user NSIS and startMenuFolder=AuraWord", () => {
  assert.equal(conf.bundle?.windows?.nsis?.installMode, "currentUser");
  assert.equal(conf.bundle?.windows?.nsis?.startMenuFolder, "AuraWord");
});
check("tauri.conf.json points frontendDist to ../dist (no source tree bundling)", () => {
  assert.equal(conf.build?.frontendDist, "../dist");
});
check("hooks.nsh guards running process with retry loop on pre-install & pre-uninstall", () => {
  assert.match(hooks, /!macro\s+NSIS_HOOK_PREINSTALL/);
  assert.match(hooks, /!macro\s+NSIS_HOOK_PREUNINSTALL/);
  assert.match(hooks, /IDRETRY\s+aw_preuninst_check/);
  assert.match(hooks, /IDCANCEL\s+aw_preuninst_abort/);
});
check("hooks.nsh preserves user documents and defaults uninstall data prompt to NO", () => {
  assert.match(hooks, /MB_YESNO\|MB_ICONQUESTION\|MB_DEFBUTTON2/);
  assert.doesNotMatch(hooks, /RMDir\s+\/r\s+"\$DOCUMENTS/i);
});
check("hooks.nsh does not overwrite UninstallString or duplicate DisplayName/DisplayVersion", () => {
  assert.doesNotMatch(hooks, /WriteRegStr[^\n]*"DisplayName"/);
  assert.doesNotMatch(hooks, /WriteRegStr[^\n]*"DisplayVersion"/);
  assert.doesNotMatch(hooks, /DeleteRegKey[^\n]*\\Uninstall\\/);
});

const targetDir = process.argv[2];
if (targetDir) {
  const abs = path.resolve(targetDir);
  check(`target directory exists: ${abs}`, () => assert.ok(fs.existsSync(abs)));
  if (fs.existsSync(abs)) {
    const entries = [];
    const walk = (d, rel = "") => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) walk(path.join(d, e.name), r);
        else entries.push(r);
      }
    };
    walk(abs);
    const forbidRes = manifest.forbiddenPatterns.map((p) => ({ p, re: globToRegex(p) }));
    check("staged/installed dir contains all required files", () => {
      for (const req of manifest.requiredFiles) assert.ok(entries.some((e) => e.toLowerCase() === req.toLowerCase()), `missing ${req}`);
    });
    check("staged/installed dir contains zero forbidden dev/build files", () => {
      const bad = [];
      for (const e of entries) {
        for (const f of forbidRes) {
          if (f.re.test(e)) { bad.push(`${e} (matches ${f.p})`); break; }
        }
      }
      assert.equal(bad.length, 0, `forbidden files found:\n${bad.join("\n")}`);
    });
    console.log(`Audited ${entries.length} file(s) in ${abs}`);
  }
} else {
  console.log("INFO  No target directory passed — audited manifest, tauri.conf.json, and hooks.nsh only.");
  console.log("INFO  Live Windows staged install directory audit is BLOCKED in this environment (requires Windows build).");
}

console.log(`Package audit: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
