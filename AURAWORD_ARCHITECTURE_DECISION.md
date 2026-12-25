# AuraWord Architecture Decision

**Date:** 2026-12-25
**Status:** **APPROVED — C++20 native Windows direction (user approval, 2026-12-25)**
**Research:** `AURAWORD_TECH_RESEARCH.md`
**Canonical comparison:** `AURAWORD_TECH_STACK_COMPARISON.md` (ten weighted criteria)

## Research mandate

The user requested an independent investigation before final architecture approval. The investigation therefore did not anchor on the initially proposed languages or frameworks. It considered documentation, real processors, libraries, UI frameworks, maturity, licenses, integration limits, and the prototypes possible in this environment. The best-supported option may differ from the initial variants.

The sequence was **research → explicit user approval → implementation**. The user explicitly approved option A on 2026-12-25; implementation and Word verification gates remain.

## Findings that materially affect the decision

- No reviewed library or UI framework supplies a turnkey Word-desktop-compatible editor with full pagination, SmartArt/OMML editing, complete DOCX preservation, and a Word-grade Ribbon. A custom document/layout engine is required in every candidate.
- Microsoft documents DirectWrite shaping, glyph metrics, measuring modes, and a Direct2D glyph-rendering path for application-owned layout. This supports DirectWrite/Direct2D as a technical basis, but does not prove that Office uses a particular implementation or that DirectWrite alone gives Word pagination parity.
- A third-party Oxi article reports measurements suggesting GDI-compatible metric quantization in parts of Word's layout. It is not official documentation or proof for every Word build/font. It motivates a Windows oracle rather than a hard-coded assumption.
- WPF has a Ribbon control; Fluent.Ribbon is an established MIT-licensed Office-like WPF library. Microsoft's WinUI migration guidance does not list a first-party WPF Ribbon equivalent and points to CommandBar or experimental Community Toolkit Labs. Win2D for WinUI 3 is marked work in progress.
- The Open XML SDK is MIT-licensed and provides low-level OPC/Open XML APIs, not a high-level editor or pagination engine. Its README documents large working-set risk for ZIP packages on .NET Core/.NET 5+.
- Real processors use different languages and licenses: LibreOffice is primarily MPL-2.0 with other distribution licenses; ONLYOFFICE SDKJS is AGPL-3.0; Calligra and AbiWord have GPL-2.0 license files; WordCraft and zavora-docx are MIT OR Apache-2.0. Repository presence alone does not establish Word parity.
- WordCraft's own parity document labels readiness and effort as estimates and says real-document page-by-page comparison is absent. zavora-docx explicitly omits several required object types from its PDF/PNG renderer. Neither was built or independently validated here.

## Options and weighted result

The ten-criterion matrix is maintained in `AURAWORD_TECH_STACK_COMPARISON.md`. Its relative weights total 31; scores are engineering judgments, not benchmarks.

| Option | Weighted score / 5 | Interpretation |
|---|---:|---|
| A — C++20 + Win32 + Direct2D/DirectWrite | **4.258** | Narrow leader: direct layout/metric/rendering control, but the largest custom shell effort. A Windows cross-compile now passes; runtime and Word validation do not. |
| F — C++ core + C# WPF shell | **4.097** | Close fallback: WPF/Fluent.Ribbon reduces UI work, while a bridge adds runtime and synchronization costs. |
| B — C# WPF custom canvas | **4.065** | Credible pure-WPF alternative with Fluent.Ribbon and Open XML SDK; custom pagination and interop remain. |
| E — Rust + Win32 | **4.032** | Strong theoretical native control; no Windows/Rust prototype or complete editor dependency validated here. |
| C — WinUI 3 | 3.742 | Modern UI options, but Ribbon/Win2D integration limits and Windows App SDK servicing remain. |
| D — Qt 6 | 2.968 | Custom engine possible, but Qt text/layout boundaries and licensing/integration costs remain. |

The close scores are intentional. If Ribbon delivery/time-to-shell dominates, F or B may be the better product choice. If direct Windows control and a single native runtime dominate, A or E is preferable. The user must choose with that trade-off visible.

## Approved direction

The approved shape is:

- **`native/core/`**: portable C++20 document model, editor transactions, layout traits, and OOXML package/preservation code.
- **`native/desktop/`** (Windows-only): Win32 shell, DirectWrite measurement, Direct2D rendering, native dialogs/printing, and a command-driven native Ribbon.
- A `Measurer` trait with a DirectWrite production backend on Windows and deterministic test/headless backends. No approximate backend may be labelled Word-exact.
- A real Word oracle harness on Windows with pinned Word build, fonts, DOCX fixtures, line/page positions, and paired screenshots/PDF output.
- Only registered commands with real handlers are exposed. Unimplemented catalog entries remain unregistered and are reported as limitations.

The current tree contains a portable core, tests, CMake configuration, and Windows shell source. Portable tests and a Windows cross-compile/link pass; the shell has not been run on Windows and Word verification remains open. The Rust workspace and web application remain frozen references; their presence is not evidence that either was compiled or validated in this session.

## Approval gates

Before claiming implementation milestones or Word compatibility, require:

1. Windows shell compile (cross-compile passed) and Windows runtime smoke test (still required);
2. real DOCX import/export and preservation tests;
3. large-document and complex-table/object scenarios;
4. DirectWrite measurement tests against known font metrics;
5. Word-opened-file verification and paired pagination evidence;
6. no placeholder/dead controls and no silent unknown-part loss.

If the Windows prototype or Ribbon effort invalidates A, re-evaluate F/B using the same ten criteria rather than silently changing direction.

## Accepted costs and mitigations for A

| Cost | Mitigation |
|---|---|
| Custom Ribbon framework | Build command-registry-first; expose only implemented commands; compare F/B if this becomes the schedule blocker. |
| No Open XML SDK in the C++ core | Keep an explicit OPC/OOXML layer and preservation tests; evaluate a library only through a compatibility prototype. |
| C++ development velocity | Small modules, C++20, tests-first, and no exceptions across module boundaries. |
| Windows runtime is unavailable in this sandbox | Keep the shell thin over the tested core; retain the successful Windows cross-compile as build evidence, but require a Windows runtime smoke test before P0 exit. |
| Exact Word pagination | Treat metric quantization as a research hypothesis; keep status `NOT_VERIFIED_IN_WORD` until paired Word evidence exists. |

## What happens to existing code

| Asset | Disposition |
|---|---|
| Portable C++ core (`native/core`, `native/tests`) | Current prototype; keep and test. It is not a completed Word engine. |
| Rust workspace (`crates/`) | Frozen reference/design material; not built or shipped in this session. |
| Web app (`src/`) | Frozen UX/feature reference; not the shipping native UI. |
| Feature catalog and parity documents | Remain stack-independent requirements; update verification status honestly. |

## Non-goals and invariants

No web-view UI in the shipping product. No fake commands. No silent part loss in DOCX. Macros must remain inert/preserved and never executed. The architecture choice does not remove any functional requirement from the feature catalog.
