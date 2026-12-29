# AW-005 HALO — Windows Installer & Uninstaller Audit

## 1. Configuration Changes

### `src-tauri/tauri.conf.json`
- Added `"startMenuFolder": "AuraWord"` under NSIS configuration so Start Menu shortcuts live in a predictable folder.
- Confirmed per-user NSIS target installs to `%LOCALAPPDATA%\Programs\AuraWord`.
- Confirmed `frontendDist` points to `../dist` (compiled assets only; no source tree bundling).

### `src-tauri/installer/hooks.nsh`
- **Pre-install process guard (`NSIS_HOOK_PREINSTALL`):** Checks for running `auraword.exe` with an `MB_RETRYCANCEL` loop (`IDRETRY` retries, `IDCANCEL` aborts cleanly) instead of failing mid-overwrite.
- **Pre-uninstall process guard (`NSIS_HOOK_PREUNINSTALL`):** Strengthened with the same `MB_RETRYCANCEL` retry loop before deleting installed files.
- **Clean Uninstall registry ownership:** Removed manual writes duplicating Tauri's `DisplayName`, `Publisher`, and `DisplayVersion`, and removed `DeleteRegKey` on the Uninstall key so Windows Apps & Features entries are never duplicated or corrupted.
- **Shortcuts:** Clean Desktop and Start Menu shortcut handling inside `AuraWord` folder.
- **User-data safety:** Documents, templates, settings, and AutoRecover live outside the install directory (`%APPDATA%\app.auraword.desktop`, `%LOCALAPPDATA%\app.auraword.desktop`). Uninstall prompt defaults to **NO** (`MB_DEFBUTTON2`) so user data is preserved by default across upgrades and uninstalls.

### `scripts/win/install-test.ps1`
- Tightened `Find-Exe` to verify the exact path `%LOCALAPPDATA%\Programs\AuraWord\auraword.exe`.
- Runs `scripts/package-audit.mjs` against the live `$installDir` after install to fail on forbidden dev/build files.
- Added optional `-PreviousInstaller` parameter to test clean in-place upgrades preserving user data.

## 2. Automated Static Audit Results

| Check | Command | Result |
|-------|---------|--------|
| Installer config test | `node scripts/installer-config-test.mjs` | **PASS — 29 checks, 0 failures** |
| Package manifest & config audit | `node scripts/package-audit.mjs` | **PASS — 11 passed, 0 failed** |

## 3. Windows Execution Status (Honest)

| Test | Status | Reason |
|------|--------|--------|
| `cargo tauri build` / NSIS `.exe` compilation | **BLOCKED** | No `rustc`/`cargo` or Windows NSIS (`makensis`) in Linux container |
| MSI build | **BLOCKED** | Requires Windows WiX toolset |
| Live install/uninstall (`scripts/win/install-test.ps1`) | **BLOCKED** | Requires Windows host |
| Upgrade test (`-PreviousInstaller`) | **BLOCKED** | Requires Windows host + prior AW-004 installer |
| Staged install directory hygiene check | **BLOCKED** | Requires built Windows install directory |
| Authenticode code signing | **NOT TESTED** | No signing certificate configured |
