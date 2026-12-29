# AW-004 Test Report

Environment: Linux container, `Node v22.24.0`, `npm 10.9.9`.

| Check / Suite | Command | Result | Details |
|---|---|---|---|
| TypeScript typecheck | `npm --prefix auraword run typecheck` | **PASS** | Exit code 0 |
| Full unit suite | `npm --prefix auraword run test:unit` | **PASS** | All suites passed (incl. SmartArt, revisions, anchors, OPC ledger, paste, round-trip) |
| SmartArt audit (strict ratchet) | `npm --prefix auraword run audit:smartart -- --strict` | **PASS** | 78 layouts; 29 flagged; 0 hard; 38 soft; 0 new; 0 stale |
| SmartArt core tests | `smartart-test.ts` / `smartart-compat-test.ts` / `smartart-format-test.ts` / `smartart-roundtrip-test.ts` | **PASS** | 12654/0, 708/0, 419/0, 78/78 |
| AW-004 Pagination & session | `tsx auraword/scripts/pagination-test.ts` | **PASS** | 40 checks, 0 failures |
| AW-004 DOCX round-trip + XSD | `tsx auraword/scripts/aw004-docx-test.ts` | **PASS** | 18 checks, 0 failures (8 OOXML parts valid vs ECMA-376) |
| ECMA-376 XSD validation | `npm --prefix auraword run test:xsd` | **PASS** | 12 passed, 0 failed |
| Build tooling & PE tests | `npm --prefix auraword run test:build-exe` | **PASS** | 38 passed, 0 failed |
| Branded NSIS installer config | `node auraword/scripts/installer-config-test.mjs` | **PASS** | 25 checks, 0 failures |
| Production frontend build | `npm --prefix auraword run build` | **PASS** | 437 modules, `dist/index.html` 1,525.38 kB (gzip 443.69 kB) |
| Project guard (source + dist) | `npm --prefix auraword run guard -- --dist` | **PASS** | 55 source + 1 built-UI files OK |
| Guard negative tests | `npm --prefix auraword run test:guard` | **PASS** | ALL PASSED |
| Binary header checks | `npm --prefix auraword run test:binary` | **PASS** | ALL PASSED |
| Audit docs cross-link check | `tsx auraword/scripts/gen-audit-docs.ts --check` | **PASS** | 7 docs OK, 191 features, 96 tasks |
| Rust workspace compile & unit tests | `cargo test --workspace` | **BLOCKED** | `cargo` and `rustc` are not installed in this Linux container |
| Playwright E2E & desktop shell | `test:e2e`, `test:shell` | **BLOCKED** | Chromium headless binary missing at `/ms-playwright/chromium_headless_shell-1260/...` |
| Windows NSIS/MSI installer build | `desktop:build` / `makensis` | **BLOCKED** | Windows / WebView2 / NSIS (`makensis`) not available in this Linux container |
| Real office app visual checks | MS Word / LibreOffice / ONLYOFFICE / Google Docs | **NOT TESTED** | External office suites unavailable in this container |

No blocked or unavailable check is reported as `PASS`.
