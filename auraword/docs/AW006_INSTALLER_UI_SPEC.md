# AW-006 Installer UI Spec, Temp Cleanup & Package Manifest

## GUI Installer & GUI Uninstaller (`src-tauri/installer/installer.nsi`)

- **Default per-user install directory**: `$LOCALAPPDATA\Programs\AuraWord` (explicitly set via `InstallDir "$LOCALAPPDATA\Programs\${PRODUCTNAME}"`).
- **Installer wizard pages (MUI2 + `nsDialogs`)**:
  1. Language selector (`Russian`, `English`)
  2. Welcome (branded `sidebar.bmp`)
  3. License (`../../LICENSE`, Apache-2.0)
  4. Directory selection (`$LOCALAPPDATA\Programs\AuraWord`)
  5. Options (`nsDialogs` checkboxes: Start Menu shortcut, Desktop shortcut, `.docx` `OpenWithProgids`, Launch after install)
  6. Progress (`instfiles`)
  7. Finish (optional launch)
- **Uninstaller wizard pages (MUI2 + `nsDialogs`)**:
  1. Welcome / Confirm (`un.onInit` blocks uninstall if `auraword.exe` is running)
  2. Cleanup Options (`nsDialogs` checkboxes):
     - Runtime files, shortcuts, Uninstall entry — **required, checked & disabled**
     - App-owned temp & cache (`$LOCALAPPDATA\app.auraword.desktop\Temp`, `$TEMP\AuraWord`) — **checked by default**
     - Settings (`$APPDATA\app.auraword.desktop\settings.json`) — **unchecked by default**
     - AutoRecover (`$APPDATA\app.auraword.desktop\recovery`) — **unchecked by default**
     - Templates (`$APPDATA\app.auraword.desktop\templates`) — **unchecked by default**
     - Explicit notice: user `.docx` documents are **never** deleted.
  3. Progress (`un.instfiles`)
  4. Finish

Note: `installer.nsi` uses the graphical `nsDialogs` options page directly rather than invoking `NSIS_HOOK_POSTUNINSTALL`'s legacy `MessageBox`, avoiding duplicate prompts. `hooks.nsh` remains updated and verified for compatibility with Tauri's default hooks tests.

## Temporary File Cleanup

- `crates/auraword-core/src/fileio.rs`: added `cleanup_stale_app_temp(dir, max_age_secs)` (skips `.lock` and `.awrec`, ignores unreadable entries).
- `src-tauri/src/main.rs`: calls `cleanup_stale_app_temp` on startup for `app_local_data_dir()/Temp` with a 7-day threshold.
- `hooks.nsh` & `installer.nsi`: delete only namespaced `%LOCALAPPDATA%\app.auraword.desktop\Temp` and `%TEMP%\AuraWord`, never broad `$TEMP`, `$APPDATA`, or `$DOCUMENTS`.

## Package Hygiene (`scripts/package-audit.mjs`)

- Enforces strict recursive allowlist (`requiredFiles` + `allowedOptionalPatterns`) in addition to `forbiddenPatterns`.
- Prints SHA256 hashes for every file in an audited staging/install directory.
- Validates `tauri.conf.json`, `LICENSE`, `installer.nsi`, and `hooks.nsh`.

## Verification Status

- `installer-config-test.mjs` & `package-audit.mjs`: structural validation runs on Linux/Node.
- `makensis` compilation, Windows EXE/NSIS/MSI builds, GUI screenshots, and `scripts/win/install-test.ps1`: **`BLOCKED`** (no Windows/NSIS/`pwsh` in this environment).
