// Validates Tauri NSIS branded installer configuration, BMP artwork dimensions/format, and safe uninstall hooks.
// Does NOT run NSIS itself (requires Windows/makensis) — validates repo artifacts structurally.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const tauriDir = path.resolve(here, "../src-tauri");
const confPath = path.join(tauriDir, "tauri.conf.json");

let pass = 0;
const check = (name, fn) => {
  fn();
  pass++;
};

function checkBmp(relPath, expectedW, expectedH) {
  const full = path.join(tauriDir, relPath);
  check(`${relPath} exists`, () => assert.ok(fs.existsSync(full), `missing ${full}`));
  const buf = fs.readFileSync(full);
  check(`${relPath} BM magic`, () => assert.equal(buf.toString("ascii", 0, 2), "BM"));
  const w = buf.readInt32LE(18);
  const h = buf.readInt32LE(22);
  const bpp = buf.readUInt16LE(28);
  const compression = buf.readUInt32LE(30);
  const expectedRowStride = Math.ceil((expectedW * 3) / 4) * 4;
  const expectedSize = 54 + expectedRowStride * expectedH;
  check(`${relPath} dimensions ${expectedW}x${expectedH}`, () => {
    assert.equal(w, expectedW);
    assert.equal(Math.abs(h), expectedH);
  });
  check(`${relPath} 24-bit uncompressed BI_RGB`, () => {
    assert.equal(bpp, 24);
    assert.equal(compression, 0);
  });
  check(`${relPath} exact BMP byte size ${expectedSize}`, () => {
    assert.equal(buf.length, expectedSize);
  });
}

const conf = JSON.parse(fs.readFileSync(confPath, "utf8"));
check("tauri.conf productName", () => assert.equal(conf.productName, "AuraWord"));
check("tauri.conf publisher", () => assert.ok(conf.bundle?.publisher));
check("tauri.conf descriptions", () => {
  assert.ok(conf.bundle?.shortDescription);
  assert.ok(conf.bundle?.longDescription);
});
check("tauri.conf copyright & license", () => {
  assert.ok(conf.bundle?.copyright);
  assert.ok(conf.bundle?.license);
});

const nsis = conf.bundle?.windows?.nsis;
check("nsis installMode currentUser", () => assert.equal(nsis?.installMode, "currentUser"));
check("nsis Russian + English languages", () => {
  assert.ok(Array.isArray(nsis?.languages));
  assert.ok(nsis.languages.includes("Russian"));
  assert.ok(nsis.languages.includes("English"));
});
check("nsis displayLanguageSelector true", () => assert.equal(nsis?.displayLanguageSelector, true));
check("nsis startMenuFolder is AuraWord", () => assert.equal(nsis?.startMenuFolder, "AuraWord"));
check("nsis header/sidebar/hooks configured", () => {
  assert.equal(nsis?.headerImage, "installer/header.bmp");
  assert.equal(nsis?.sidebarImage, "installer/sidebar.bmp");
  assert.equal(nsis?.installerHooks, "installer/hooks.nsh");
});

checkBmp("installer/header.bmp", 150, 57);
checkBmp("installer/sidebar.bmp", 164, 314);

const hooksPath = path.join(tauriDir, "installer/hooks.nsh");
const hooks = fs.readFileSync(hooksPath, "utf8");
check("hooks defines PREINSTALL", () => assert.match(hooks, /!macro\s+NSIS_HOOK_PREINSTALL/));
check("hooks defines POSTINSTALL", () => assert.match(hooks, /!macro\s+NSIS_HOOK_POSTINSTALL/));
check("hooks defines PREUNINSTALL", () => assert.match(hooks, /!macro\s+NSIS_HOOK_PREUNINSTALL/));
check("hooks defines POSTUNINSTALL", () => assert.match(hooks, /!macro\s+NSIS_HOOK_POSTUNINSTALL/));
check("hooks loops running-process check with Retry/Cancel", () => {
  assert.match(hooks, /IDRETRY\s+aw_preinst_check/);
  assert.match(hooks, /IDRETRY\s+aw_preuninst_check/);
  assert.match(hooks, /IDCANCEL\s+aw_preuninst_abort/);
});
check("hooks creates Start Menu and Desktop shortcuts", () => {
  assert.match(hooks, /CreateShortCut\s+"\$SMPROGRAMS\\AuraWord\\AuraWord\.lnk"/);
  assert.match(hooks, /CreateShortCut\s+"\$DESKTOP\\AuraWord\.lnk"/);
});
check("hooks removes shortcuts on uninstall", () => {
  assert.match(hooks, /Delete\s+"\$DESKTOP\\AuraWord\.lnk"/);
  assert.match(hooks, /Delete\s+"\$SMPROGRAMS\\AuraWord\\AuraWord\.lnk"/);
});
check("hooks defaults uninstall data prompt to NO", () => {
  assert.match(hooks, /MB_YESNO\|MB_ICONQUESTION\|MB_DEFBUTTON2/);
  assert.match(hooks, /IDYES\s+aw_remove_appdata\s+IDNO\s+aw_keep_appdata/);
});
check("hooks never deletes $DOCUMENTS or broad $APPDATA", () => {
  assert.doesNotMatch(hooks, /RMDir\s+\/r\s+"\$DOCUMENTS/i);
  assert.doesNotMatch(hooks, /RMDir\s+\/r\s+"\$APPDATA"\s*$/im);
});

const manifestPath = path.join(tauriDir, "installer/package-manifest.json");
check("package-manifest.json exists and specifies exact per-user install path", () => {
  assert.ok(fs.existsSync(manifestPath));
  const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(m.defaultInstallDir?.nsisPerUser, "%LOCALAPPDATA%\\Programs\\AuraWord");
  assert.ok(m.requiredFiles.includes("auraword.exe"));
  assert.ok(m.forbiddenPatterns.includes("node_modules/**"));
});

console.log(`Installer config test: ${pass} checks, 0 failures`);

