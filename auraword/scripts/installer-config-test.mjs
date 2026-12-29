// Validates Tauri NSIS branded installer configuration, BMP artwork dimensions/format, and safe per-machine x64 install/uninstall hooks.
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
check("nsis installMode perMachine", () => assert.equal(nsis?.installMode, "perMachine"));
check("nsis Russian + English languages", () => {
  assert.ok(Array.isArray(nsis?.languages));
  assert.ok(nsis.languages.includes("Russian"));
  assert.ok(nsis.languages.includes("English"));
});
check("nsis displayLanguageSelector true", () => assert.equal(nsis?.displayLanguageSelector, true));
check("nsis startMenuFolder is AuraWord", () => assert.equal(nsis?.startMenuFolder, "AuraWord"));
check("nsis header/uninstallerHeader/sidebar/hooks/template configured", () => {
  assert.equal(nsis?.headerImage, "installer/header.bmp");
  assert.equal(nsis?.uninstallerHeaderImage, "installer/uninstaller-header.bmp");
  assert.equal(nsis?.sidebarImage, "installer/sidebar.bmp");
  assert.equal(nsis?.installerHooks, "installer/hooks.nsh");
  assert.equal(nsis?.template, "installer/installer.nsi");
  assert.equal(nsis?.uninstallerIcon, "icons/icon.ico");
  assert.equal(conf.bundle?.licenseFile, "../../LICENSE");
});

check("LICENSE exists", () => assert.ok(fs.existsSync(path.resolve(tauriDir, conf.bundle.licenseFile))));
checkBmp("installer/header.bmp", 150, 57);
checkBmp("installer/uninstaller-header.bmp", 150, 57);
checkBmp("installer/sidebar.bmp", 164, 314);

const nsiPath = path.join(tauriDir, "installer/installer.nsi");
const nsi = fs.readFileSync(nsiPath, "utf8");
check("installer.nsi uses per-machine x64 Program Files, admin elevation, 64-bit HKLM", () => {
  assert.match(nsi, /!include\s+"MUI2\.nsh"/);
  assert.match(nsi, /!include\s+"nsDialogs\.nsh"/);
  assert.match(nsi, /InstallDir\s+"\$PROGRAMFILES64\\\$\{PRODUCTNAME\}"/);
  assert.match(nsi, /RequestExecutionLevel\s+admin/);
  assert.match(nsi, /SetRegView\s+64/);
  assert.match(nsi, /SetShellVarContext\s+all/);
  assert.match(nsi, /InstallDirRegKey\s+HKLM\s+"\$\{APP_REG_KEY\}"\s+"InstallDir"/);
  assert.match(nsi, /WriteRegStr\s+HKLM\s+"\$\{UNINST_KEY\}"\s+"QuietUninstallString"/);
  assert.match(nsi, /WriteRegDWORD\s+HKLM\s+"\$\{UNINST_KEY\}"\s+"EstimatedSize"/);
  assert.match(nsi, /WriteRegStr\s+HKLM\s+"Software\\Classes\\\.docx\\OpenWithProgids"\s+"AuraWord\.Document"/);
});
check("installer.nsi uses MUI2 + nsDialogs Fluent theme, single unchecked uninstall data checkbox, rollback, hidden self-cleanup", () => {
  assert.match(nsi, /CreateFont\s+\$FontTitle\s+"Segoe UI"/);
  assert.match(nsi, /SetCtlColors/);
  assert.match(nsi, /Page\s+custom\s+InstallOptionsPageCreate/);
  assert.match(nsi, /UninstPage\s+custom\s+un\.CleanupOptionsPageCreate/);
  assert.match(nsi, /Function\s+\.onInstFailed/);
  assert.match(nsi, /StrCpy\s+\$UnOptCleanData\s+\$\{BST_UNCHECKED\}/);
  assert.match(nsi, /Удалить настройки и кэш AuraWord/);
  assert.match(nsi, /ShellExecuteW/);
  assert.doesNotMatch(nsi, /\$LOCALAPPDATA\\Programs/);
  assert.doesNotMatch(nsi, /RMDir\s+\/r\s+"\$DOCUMENTS/i);
  assert.doesNotMatch(nsi, /RMDir\s+\/r\s+"\$TEMP"\s*$/im);
  assert.doesNotMatch(nsi, /RMDir\s+\/r\s+"\$APPDATA"\s*$/im);
});

const hooksPath = path.join(tauriDir, "installer/hooks.nsh");
const hooks = fs.readFileSync(hooksPath, "utf8");
check("hooks defines silent PREINSTALL and PREUNINSTALL process guards only", () => {
  assert.match(hooks, /!macro\s+NSIS_HOOK_PREINSTALL/);
  assert.match(hooks, /!macro\s+NSIS_HOOK_PREUNINSTALL/);
  assert.match(hooks, /IDRETRY\s+aw_preinst_check/);
  assert.match(hooks, /IDRETRY\s+aw_preuninst_check/);
  assert.match(hooks, /IDCANCEL\s+aw_preuninst_abort/);
  assert.match(hooks, /nsExec::ExecToStack/);
  assert.match(hooks, /IfSilent\s+aw_preinst_abort/);
  assert.match(hooks, /IfSilent\s+aw_preuninst_abort/);
});
check("hooks does not duplicate shortcuts, HKCU/Uninstall registry writes, or conflicting MessageBox prompts", () => {
  assert.doesNotMatch(hooks, /CreateShortCut/);
  assert.doesNotMatch(hooks, /WriteRegStr[^\n]*"HKCU"/);
  assert.doesNotMatch(hooks, /WriteRegStr[^\n]*"DisplayName"/);
  assert.doesNotMatch(hooks, /MB_YESNO/);
  assert.doesNotMatch(hooks, /RMDir\s+\/r\s+"\$DOCUMENTS/i);
  assert.doesNotMatch(hooks, /RMDir\s+\/r\s+"\$APPDATA"\s*$/im);
});

const manifestPath = path.join(tauriDir, "installer/package-manifest.json");
check("package-manifest.json exists and specifies exact per-machine install path", () => {
  assert.ok(fs.existsSync(manifestPath));
  const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(m.defaultInstallDir?.nsisPerMachine, "%PROGRAMFILES%\\AuraWord");
  assert.equal(m.defaultInstallDir?.msiPerMachine, "%PROGRAMFILES%\\AuraWord");
  assert.equal(m.defaultInstallDir?.nsisPerUser, undefined);
  assert.ok(m.requiredFiles.includes("auraword.exe"));
  assert.ok(m.forbiddenPatterns.includes("node_modules/**"));
});

console.log(`Installer config test: ${pass} checks, 0 failures`);
