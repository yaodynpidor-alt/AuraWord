# AW-005 HALO — Production Package Manifest

Machine-readable policy: [`src-tauri/installer/package-manifest.json`](../src-tauri/installer/package-manifest.json)  
Automated verifier: [`scripts/package-audit.mjs`](../scripts/package-audit.mjs)

## 1. Install Locations & User Data Separation

| Scope | Path |
|-------|------|
| NSIS per-user default install dir | `%LOCALAPPDATA%\Programs\AuraWord` |
| MSI per-machine default install dir | `%PROGRAMFILES%\AuraWord` |
| User data / settings / AutoRecover | `%APPDATA%\app.auraword.desktop`, `%LOCALAPPDATA%\app.auraword.desktop` |

User documents, templates, settings, and AutoRecover data **must never** be stored inside the installation directory.

## 2. Installed Directory Allowlist

Frontend assets are embedded directly into `auraword.exe` by Tauri v2 release builds (`frontendDist: "../dist"`). Only runtime binaries, the uninstaller, optional WebView2 loader, license notices, and packaged runtime resources belong in the installation directory:

- **Required:** `auraword.exe`
- **Allowed optional:** `uninstall.exe`, `WebView2Loader.dll`, `LICENSE*`, `NOTICE*`, `THIRD_PARTY_NOTICES*`, `resources/**`

## 3. Forbidden Development & Build Artifacts

`scripts/package-audit.mjs` fails if any of the following appear in the staged/installed directory:
- Directories: `src/**`, `src-tauri/**`, `crates/**`, `node_modules/**`, `target/**`, `tests/**`, `scripts/**`, `docs/**`, `Reference/**`, `schemas/**`, `.git/**`, `.github/**`
- Extensions: `*.zip`, `*.map`, `*.pdb`, `*.rs`, `*.ts`, `*.tsx`, `*.log`
- Dev config files: `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`

## 4. Audit Verification

```bash
node scripts/package-audit.mjs
# On Windows after install:
node scripts/package-audit.mjs "$env:LOCALAPPDATA\Programs\AuraWord"
```

Static audit result in this container: **11 passed, 0 failed**. Live Windows directory audit: **BLOCKED** (requires Windows build).
