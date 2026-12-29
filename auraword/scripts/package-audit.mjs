// Automated package hygiene & manifest audit for AuraWord (AW-005).
// Validates:
//   1. src-tauri/installer/package-manifest.json schema and forbidden/required rules
//   2. src-tauri/tauri.conf.json alignment (productName, identifier, installMode, startMenuFolder, frontendDist)
//   3. src-tauri/installer/hooks.nsh safety guarantees
//   4. Optional staged/installed directory check: node scripts/package-audit.mjs <dir>
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const manifestPath = path.join(root, "src-tauri/installer/package-manifest.json");
const confPath = path.join(root, "src-tauri/tauri.conf.json");
const hooksPath = path.join(root, "src-tauri/installer/hooks.nsh");
const templatePath = path.join(root, "src-tauri/installer/installer.nsi");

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
  return new RegExp(pat.includes("/") ? `^${esc}$` : `(^|/)${esc}$`, "i");
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const conf = JSON.parse(fs.readFileSync(confPath, "utf8"));
const hooks = fs.readFileSync(hooksPath, "utf8");
const template = fs.existsSync(templatePath) ? fs.readFileSync(templatePath, "utf8") : "";

check("manifest schemaVersion === 1", () => assert.equal(manifest.schemaVersion, 1));
check("manifest productName matches tauri.conf.json", () => assert.equal(manifest.productName, conf.productName));
check("manifest identifier matches tauri.conf.json", () => assert.equal(manifest.identifier, conf.identifier));
check("manifest specifies exact per-user NSIS dir %LOCALAPPDATA%\\Programs\\AuraWord", () => {
  assert.equal(manifest.defaultInstallDir?.nsisPerUser, "%LOCALAPPDATA%\\Programs\\AuraWord");
});
check("manifest requires auraword.exe", () => assert.ok(manifest.requiredFiles.includes("auraword.exe")));
check("manifest defines allowedOptionalPatterns allowlist", () => {
  assert.ok(Array.isArray(manifest.allowedOptionalPatterns) && manifest.allowedOptionalPatterns.length >= 1);
});
check("manifest forbids dev artifacts (node_modules, src, target, *.pdb, *.map, *.zip)", () => {
  for (const p of ["node_modules/**", "src/**", "target/**", "*.pdb", "*.map", "*.zip"]) {
    assert.ok(manifest.forbiddenPatterns.includes(p), `missing forbidden pattern: ${p}`);
  }
});
check("tauri.conf.json uses per-user NSIS, custom template, and startMenuFolder=AuraWord", () => {
  assert.equal(conf.bundle?.windows?.nsis?.installMode, "currentUser");
  assert.equal(conf.bundle?.windows?.nsis?.startMenuFolder, "AuraWord");
  assert.equal(conf.bundle?.windows?.nsis?.template, "installer/installer.nsi");
});
check("tauri.conf.json points frontendDist to ../dist (no source tree bundling)", () => {
  assert.equal(conf.build?.frontendDist, "../dist");
});
check("tauri.conf.json licenseFile exists", () => {
  assert.ok(conf.bundle?.licenseFile, "missing licenseFile");
  const lic = path.resolve(root, "src-tauri", conf.bundle.licenseFile);
  assert.ok(fs.existsSync(lic), `licenseFile not found: ${lic}`);
});
check("installer.nsi defaults to $LOCALAPPDATA\\Programs\\${PRODUCTNAME} and uses nsDialogs GUI", () => {
  assert.match(template, /InstallDir\s+"\$LOCALAPPDATA\\Programs\\\$\{PRODUCTNAME\}"/);
  assert.match(template, /!include\s+"nsDialogs\.nsh"/);
  assert.match(template, /UninstPage\s+custom\s+un\.CleanupOptionsPageCreate/);
  assert.doesNotMatch(template, /RMDir\s+\/r\s+"\$TEMP"\s*$/im);
  assert.doesNotMatch(template, /RMDir\s+\/r\s+"\$APPDATA"\s*$/im);
  assert.doesNotMatch(template, /RMDir\s+\/r\s+"\$DOCUMENTS/i);
});
check("hooks.nsh guards running process with retry loop on pre-install & pre-uninstall", () => {
  assert.match(hooks, /!macro\s+NSIS_HOOK_PREINSTALL/);
  assert.match(hooks, /!macro\s+NSIS_HOOK_PREUNINSTALL/);
  assert.match(hooks, /IDRETRY\s+aw_preuninst_check/);
  assert.match(hooks, /IDCANCEL\s+aw_preuninst_abort/);
});
check("hooks.nsh cleans namespaced app temp only and preserves user documents", () => {
  assert.match(hooks, /\$LOCALAPPDATA\\app\.auraword\.desktop\\Temp/);
  assert.match(hooks, /\$TEMP\\AuraWord/);
  assert.doesNotMatch(hooks, /RMDir\s+\/r\s+"\$TEMP"\s*$/im);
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
    const reqSet = new Set(manifest.requiredFiles.map((f) => f.toLowerCase()));
    const allowRes = manifest.allowedOptionalPatterns.map((p) => ({ p, re: globToRegex(p) }));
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
    check("staged/installed dir obeys strict allowlist (requiredFiles + allowedOptionalPatterns)", () => {
      const extra = [];
      for (const e of entries) {
        if (reqSet.has(e.toLowerCase())) continue;
        if (allowRes.some((a) => a.re.test(e))) continue;
        extra.push(e);
      }
      assert.equal(extra.length, 0, `unexpected non-allowlisted files:\n${extra.join("\n")}`);
    });
    for (const e of entries) {
      const sha = crypto.createHash("sha256").update(fs.readFileSync(path.join(abs, e))).digest("hex");
      console.log(`HASH  ${sha}  ${e}`);
    }
    console.log(`Audited ${entries.length} file(s) in ${abs}`);
  }
} else {
  console.log("INFO  No target directory passed — audited manifest, tauri.conf.json, installer.nsi, and hooks.nsh only.");
  console.log("INFO  Live Windows staged install directory audit is BLOCKED in this environment (requires Windows build).");
}

console.log(`Package audit: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
