# AW-006 Installer UI Spec, Temp Cleanup & Package Manifest

## GUI Installer & GUI Uninstaller (`src-tauri/installer/installer.nsi`)

- **Default per-machine x64 install directory**: `%ProgramFiles%\AuraWord` (`InstallDir "$PROGRAMFILES64\${PRODUCTNAME}"`), `installMode: "perMachine"`, `RequestExecutionLevel admin`, `SetRegView 64`, `SetShellVarContext all`.
- **Registry metadata (64-bit `HKLM`)**:
  - `HKLM\Software\AuraWord Project\AuraWord\InstallDir`
  - `HKLM\Software\Microsoft\Windows\CurrentVersion\Uninstall\AuraWord`: `DisplayName`, `Publisher`, `DisplayVersion`, `InstallLocation`, `UninstallString`, `QuietUninstallString`, `DisplayIcon`, `EstimatedSize`, `NoModify`, `NoRepair`.
  - `.docx` `OpenWithProgids` under `HKLM\Software\Classes` (never overrides the user's default `.docx` handler).
- **Installer wizard pages (MUI2 + `nsDialogs`, Fluent palette `#f5f5f5` / `#ffffff` / `#0f6cbd` / `#242424` / `#616161` / `#e0e0e0`, Segoe UI)**:
  1. WebView2 Runtime presence check (informational only; never bundles or removes WebView2).
  2. Language selector (`Russian`, `English`, skipped in silent mode).
  3. Welcome (branded `sidebar.bmp`).
  4. License (`../../LICENSE`, Apache-2.0).
  5. Directory selection (`$PROGRAMFILES64\AuraWord`).
  6. Options (`nsDialogs` checkboxes: Start Menu shortcut, Desktop shortcut, `.docx` `OpenWithProgids`, Launch after install).
  7. Progress (`instfiles`, details hidden).
  8. Finish (optional launch).
  - **Rollback (`.onInstFailed`)**: cleans `$TEMP\AuraWord`; on a fresh failed install also removes partial binaries, shortcuts, and `HKLM` keys.
- **Uninstaller wizard pages (MUI2 + `nsDialogs`)**:
  1. Welcome / Confirm (`un.onInit` runs silent running-process guard from `hooks.nsh`).
  2. Cleanup Options (`nsDialogs`):
     - Single unchecked checkbox: **«Удалить настройки и кэш AuraWord»** (removes `%APPDATA%\app.auraword.desktop` and `%LOCALAPPDATA%\app.auraword.desktop` only when explicitly enabled).
     - Explicit notice: user `.docx` documents and Microsoft Edge WebView2 Runtime are **never** deleted.
  3. Progress (`un.instfiles`, details hidden).
  4. Finish + deferred hidden self-cleanup of `uninstall.exe` and empty `$INSTDIR` via `ShellExecuteW(..., SW_HIDE)`.

### Hooks (`src-tauri/installer/hooks.nsh`)

`installer.nsi` is the single source of truth for shortcuts, `HKLM` registry writes, theme, rollback, and uninstall options. `hooks.nsh` contains only silent (`nsExec::ExecToStack`, no visible console window) running-process guards for `NSIS_HOOK_PREINSTALL` and `NSIS_HOOK_PREUNINSTALL`.

## Temporary File Cleanup

- `crates/auraword-core/src/fileio.rs`: `cleanup_stale_app_temp(dir, max_age_secs)` (skips `.lock` and `.awrec`, ignores unreadable entries).
- `src-tauri/src/main.rs`: calls `cleanup_stale_app_temp` on startup for `app_local_data_dir()/Temp` with a 7-day threshold.
- `installer.nsi`: cleans only `$TEMP\AuraWord` on install success, install rollback, and uninstall; never deletes broad `$TEMP`, `$DOCUMENTS`, or WebView2.
- `scripts/build-exe.mjs`: deletes current-run temporary `aw-tauri-override.json` and stray `*.tmp` staging files in `finally`, while preserving `node_modules` and Cargo `target/` incremental cache.

## Package Hygiene (`scripts/package-audit.mjs`)

- Enforces strict recursive allowlist (`requiredFiles` + `allowedOptionalPatterns`) in addition to `forbiddenPatterns`.
- Prints SHA256 hashes for every file in an audited staging/install directory.
- Validates `tauri.conf.json` (`perMachine`), `package-manifest.json` (`nsisPerMachine` + `msiPerMachine`), `LICENSE`, `installer.nsi`, and `hooks.nsh`.

## Verification Status

- `scripts/installer-config-test.mjs` & `scripts/package-audit.mjs`: structural validation runs on Linux/Node.
- `makensis` compilation, Windows EXE/NSIS/MSI builds, GUI screenshots, and `scripts/win/install-test.ps1`: **`BLOCKED`** on Linux (verified only in Windows CI).
