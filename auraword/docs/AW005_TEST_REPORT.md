# AW-005 HALO — Test & Verification Report

## 1. Automated Tests Executed (`PASS`)

| Suite | Command | Result |
|-------|---------|--------|
| TypeScript check | `npm --prefix auraword run typecheck` | **PASS** — 0 errors |
| SmartArt strict audit | `cd auraword && npx tsx scripts/smartart-audit.ts --strict-all` | **PASS** — 78 layouts; 0 defects; 0 hard failures; 0 soft findings; 0 new vs baseline; 0 stale baseline; 0 duplicate-geometry groups |
| SmartArt compatibility | `cd auraword && npx tsx scripts/smartart-compat-test.ts` | **PASS** — 1034 checks, 0 failures (`54/78` distinct `layoutDef` bodies; `snake=24 lin=18 cycle=18 hier=10 matrix=4 pyra=4`) |
| ECMA-376 XSD validation | `cd auraword && npx tsx scripts/xsd-test.ts` | **PASS** — 14 passed, 0 failed (`wml.xsd` + all 312 SmartArt XML parts vs `dml-diagram.xsd` + negative tests) |
| Full unit test suite | `npm --prefix auraword run test:unit` | **PASS** — SmartArt geometry (12627/0), compat (1034/0), format (419/0), audit (78/0), round-trip (78/78), REV-01 (7/0), IMG-01 (12/0), OPC-01 (9/0), styles/settings (6/0), paste (7/0), math & shapes |
| Installer config test | `node auraword/scripts/installer-config-test.mjs` | **PASS** — 29 checks, 0 failures |
| Package manifest audit | `node auraword/scripts/package-audit.mjs` | **PASS** — 11 passed, 0 failed |
| Production web build | `npm --prefix auraword run build` | **PASS** — `dist/index.html 1,544.53 kB │ gzip: 449.74 kB` |

## 2. Headless Chromium Interactive Verification (`playwright-cli`, `1440×900`)

Console summary across the entire interactive flow: **Errors: 0, Warnings: 0**.

| Step | Verified Behavior | Capture | Result |
|------|-------------------|---------|--------|
| Initial editor load | Russian Word-style ribbon, clean layout, 0 errors | `.playwright-cli/r1-editor.png` | **PASS** |
| SmartArt insert dialog | Displays all 78 layouts across 8 categories with honest origin tag (`Сопоставлен с ID Word.`) and crisp thumbnails | `.playwright-cli/r1-sa-dialog.png` | **PASS** |
| Org chart + assistant | Inserted `Организационная диаграмма`, added assistant via `Добавить помощника`; Text Pane lists `↳ [Текст]` **after** regular siblings while SVG renders assistant **between** parent and children; `Добавить маркер` disabled | `.playwright-cli/r1-orgchart.png` | **PASS** |
| Incompatible layout switch warning | Previewing `Простая матрица` shows amber `<alert>` warning for depth (3 > 2) and unsupported assistants; applying preserves all 5 items as bullets in the single root quadrant and displays toast warning confirming zero data loss; `Добавить маркер` re-enabled | `.playwright-cli/r1-sa-warn.png`, `.playwright-cli/r1-hidden-warn.png` | **PASS** |

## 3. Generated DOCX Fixtures (`test-fixtures/aw005/`)

All 5 fixtures passed OPC relationship resolution checks. Hashes from [`test-fixtures/aw005/MANIFEST.json`](../test-fixtures/aw005/MANIFEST.json):

| File | Bytes | SmartArts | Rels | SHA-256 |
|------|------:|----------:|-----:|---------|
| `aw005-smartart-categories.docx` | 32906 | 5 | 31 | `553dfc3c02ad18eb2d58031bbc1b774cf414728a67d9d4aaf07ab69e14a09ec0` |
| `aw005-orgchart-assistant.docx` | 10980 | 1 | 11 | `344723b08d771d14c59a1798ffc2f340d6b298c19205eb370654b5c79695e07a` |
| `aw005-picture-smartart.docx` | 11332 | 1 | 13 | `417d58a2586c96d17f775c867d89d0a0528671fdecbede6f4ae8a1445b8afd65` |
| `aw005-matrix-hidden-node.docx` | 10756 | 1 | 11 | `59edc444a44d1d0baef720095d355b27796027a6e3f2240634df85df478bad44` |
| `aw005-custom-b5-hf.docx` | 5582 | 0 | 8 | `d5aa8353d1fd5eeb56a3053683e0abf489966f5cd987dd506aeac614530b612a` |

## 4. Blocked / Not Tested Matrix (Environment Limits)

| Check | Status | Reason |
|-------|--------|--------|
| `cargo test` / Rust desktop compilation | **BLOCKED** | `rustc`/`cargo` not installed in container |
| Windows NSIS `.exe` & MSI installer build | **BLOCKED** | Requires Windows / NSIS / WiX |
| `scripts/win/install-test.ps1` (install/upgrade/uninstall) | **BLOCKED** | Requires Windows host |
| Live installed-directory audit (`package-audit.mjs <dir>`) | **BLOCKED** | Requires Windows build output |
| Microsoft Word Desktop visual QA | **NOT TESTED** | Not installed in container |
| LibreOffice Writer visual QA | **NOT TESTED** | Not installed in container |
| ONLYOFFICE Desktop Editors visual QA | **NOT TESTED** | Not installed in container |
| Google Docs visual QA | **NOT TESTED** | Requires external browser/account |
| `npm run test:shell` (node Playwright) | **BLOCKED** | Bundled Playwright lacks revision 1260; replaced by global `playwright-cli` verification above |
