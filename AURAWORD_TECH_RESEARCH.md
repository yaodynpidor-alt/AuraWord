# AuraWord — independent technology research

**Date:** 2026-12-25
**Status:** research deliverable complete; the C++20 native Windows direction was explicitly approved on 2026-12-25. Windows/Word prototype verification remains an implementation gate.
**Companion matrix:** `AURAWORD_TECH_STACK_COMPARISON.md` is the canonical ten-criterion scorecard.

## Executive result

No reviewed library or UI framework provides a turnkey, Word-desktop-compatible word processor with pagination, SmartArt/OMML editing, complete DOCX preservation, and a Word-grade Ribbon. The approved architecture is a custom document/layout engine with **DirectWrite for Windows text measurement/shaping and Direct2D for rendering**, using **C++20 + Win32** for the native shell.

C#/.NET WPF with Fluent.Ribbon, the Open XML SDK, and a custom DirectWrite canvas is a credible alternative. A hybrid C++ core + WPF shell is the closest fallback when Ribbon delivery matters more than a single native runtime. Rust remains a valid language choice in principle; WordCraft and zavora-docx are real Rust projects, but their own documentation does not establish a validated drop-in Windows/Word engine for this product.

The user approved this direction on 2026-12-25. It is not a claim of Word parity, a Windows runtime smoke test, or a completed editor.

## Method and evidence boundaries

- **Official documentation** was used for API capabilities, integration limits, and licenses where available.
- **Real projects** were inspected through repositories, source documentation, releases, issues, and pull requests. Project-created performance/parity statements are labelled self-reported.
- **Third-party measurements** are treated as hypotheses or corroboration, not official Word documentation. In particular, Word for web measurements do not prove Word desktop behavior.
- The research-phase sandbox had g++ 12.2.0 with make and no Windows runtime, MSVC, .NET, Qt, Rust, Word, LibreOffice, or MinGW executable. A temporary Zig 0.17.1 cross-compiler was subsequently installed outside the repository for Windows compile/link verification.
- The portable C++ core was built and tested: **140 checks, 0 failures**. CLI `new`, `text`, `layout`, and `roundtrip` smoke tests passed. These results do not cover Windows runtime, real DirectWrite metrics, Rust, or real Word.
- `native/desktop/` and `native/CMakeLists.txt` now exist. Portable CMake and a Windows CMake cross-compile/link passed; Windows runtime and Word validation remain separate gates.

## Candidate inventory

The six application-level candidates in the weighted matrix are:

| ID | Candidate | Main integration boundary |
|---|---|---|
| A | C++20 + Win32 + Direct2D/DirectWrite, custom shell | Custom Ribbon and Windows shell; portable core can be tested on Linux. |
| B | C#/.NET + WPF + Fluent.Ribbon + Open XML SDK + custom DirectWrite canvas | Managed UI/interop; custom pagination still required. |
| C | C#/.NET + WinUI 3 + custom canvas + third-party Ribbon | Windows App SDK servicing, Win2D status, no first-party WPF Ribbon equivalent. |
| D | C++20 + Qt 6 + custom canvas | Qt text/layout model and dual licensing; must bypass high-level document pagination. |
| E | Rust + Win32 `windows` crate + custom UI | Native control is possible, but no Windows/Rust prototype was available. |
| F | C++ core + C# WPF shell over CLI/COM | Two runtimes and a synchronization/bridge boundary. |

WordCraft, zavora-docx, HarfBuzz, Open XML SDK, docx4j, PDFium, LibreOffice, ONLYOFFICE, Calligra, AbiWord, and commercial controls were also evaluated as projects or components. They are not hidden inside the candidate labels.

### Source audit of the Rust candidates

Shallow source checkouts were inspected at **WordCraft `18b29644beb1ee88259e7230d983c4156ef72e71`** and **zavora-docx `459bab954616144fee083468055075c19159911a`** on 2026-12-25.

- WordCraft's `crates/layout/Cargo.toml` depends on its own font/layout crates; `crates/fonts/Cargo.toml` declares `skrifa` and `harfrust`. The inspected layout/font manifests do not declare a DirectWrite dependency. Its UI manifest uses `egui`/`eframe` 0.37 and pinned `craft-libs` git dependencies, so it is not a validated DirectWrite Windows shell by inspection.
- zavora-docx's `crates/zavora-docx-layout/Cargo.toml` declares `fontdb`, `rustybuzz`, `ttf-parser`, and `unicode-linebreak`; its font source explicitly uses rustybuzz for shaping and ttf-parser for metrics. The inspected layout manifest does not declare a DirectWrite dependency.
- These are source-level integration findings, not proof that either project cannot be adapted. They do show that a Word-oracle measurement layer would still be necessary. `cargo` and `rustc` are absent, so neither project was compiled or tested here.

## Q1 — What is the best technology today?

There is no single suitable “Word engine” library in the reviewed options. The strongest technical basis is a layered custom implementation:

1. a document model with preservation of unmodelled OPC/OOXML parts;
2. an incremental line-breaking and pagination engine;
3. DirectWrite for Windows font shaping, glyph metrics, and final measurement;
4. Direct2D for glyph/vector rendering and printing;
5. a native shell whose visible commands have real handlers.

DirectWrite is a text layout/rendering API, not a paginated word processor. `RichEditBox`, WPF `FlowDocument`, `QTextEdit`, a browser canvas, and an HTML editor do not supply the required Word pagination and object model. The recommendation is therefore about the architecture, not about finding a magic dependency.

## Q2 — Best language and graphics/system APIs on Windows?

**Approved choice:** C++20, Win32, DirectWrite, and Direct2D.

Microsoft documents `IDWriteTextLayout`, `IDWriteTextRenderer::DrawGlyphRun`, and Direct2D `DrawGlyphRun` as the path for applications that perform their own layout [MS-D2D-DWrite](https://learn.microsoft.com/en-us/windows/win32/direct2d/direct2d-and-directwrite). DirectWrite documents OpenType shaping, font fallback, Bidi, line breaking, and measuring modes [MS-DWrite](https://learn.microsoft.com/en-us/windows/win32/directwrite/introducing-directwrite)[MS-Measuring](https://learn.microsoft.com/en-us/windows/win32/api/dcommon/ne-dcommon-dwrite_measuring_mode). C++ gives direct access to those APIs without a managed interop layer in the layout hot path.

**Credible alternative:** C#/.NET WPF with a custom glyph canvas, DirectWrite interop, Fluent.Ribbon, and Open XML SDK. WPF includes a Ribbon control and documents glyph-level rendering as the efficient custom-text path [MS-WPF-Ribbon](https://learn.microsoft.com/en-us/dotnet/api/system.windows.controls.ribbon.ribbon)[MS-WPF-Text](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/optimizing-performance-text). This is not dismissed; it is the strongest UI-delivery alternative.

**Rust:** E remains technically possible. WordCraft and zavora-docx show that Rust document engines are being built, but neither was built or validated here as a complete Windows/Word solution. The decision must be based on a prototype, not language loyalty or an unsupported claim that Rust is intrinsically unsuitable.

## Q3 — Specialized libraries for text, typography, pagination, DOCX/OOXML, and rendering?

| Need | Best-supported choice | Limitation and license |
|---|---|---|
| Windows text shaping and metrics | **DirectWrite** | Does not implement complete Word pagination; measuring mode and Word rules still need validation [MS-DWrite](https://learn.microsoft.com/en-us/windows/win32/directwrite/introducing-directwrite)[MS-Measuring](https://learn.microsoft.com/en-us/windows/win32/api/dcommon/ne-dcommon-dwrite_measuring_mode). |
| Portable shaping/headless tests | **HarfBuzz** | MIT; shaping only, no hinting. It does not make every backend identical to DirectWrite [HarfBuzz](https://github.com/harfbuzz/harfbuzz)[HarfBuzz-License](https://github.com/harfbuzz/harfbuzz/blob/main/COPYING). |
| OPC/OOXML manipulation in .NET | **Open XML SDK** | MIT; low-level package/markup APIs, not a high-level editor or layout engine. Its README documents large working-set risk for ZIP packages on .NET Core/.NET 5+ [OpenXML](https://github.com/dotnet/Open-XML-SDK)[OpenXML-License](https://github.com/dotnet/Open-XML-SDK/blob/main/LICENSE). |
| OOXML object model in Java | **docx4j** | Apache-2.0 Java/JAXB library; not a native C++ dependency or pagination engine [docx4j](https://github.com/plutext/docx4j). |
| Rust DOCX/layout/PDF | **zavora-docx** | MIT OR Apache-2.0; modular crates, but its own limitations omit charts, equations, shapes, text boxes, content controls, and comments from PDF/PNG rendering [zavora-docx](https://github.com/zavora-ai/zavora-docx). |
| Rust full editor reference | **WordCraft** | MIT OR Apache-2.0; substantial custom workspace, but its parity/readiness numbers are estimates and its stated target is Word for Mac, with no page-by-page real-document comparison [WordCraft](https://github.com/storytold/wordcraft)[WordCraft-Parity](https://github.com/storytold/wordcraft/blob/main/docs/target-app-parity.md). |
| PDF rendering/inspection | **PDFium** | Chromium's PDF library and build tooling; not an Office-to-PDF layout engine [PDFium](https://github.com/chromium/pdfium). |
| Image decoding | Windows **WIC** on the native path | Still requires object placement, cropping, wrapping, and preservation logic. |
| Word pagination | **No suitable general-purpose library found** | Must be implemented and checked against a Word oracle. |

A HarfBuzz backend may be useful behind a testable measurement trait for headless tests, but the Windows production path must be DirectWrite if that is the approved architecture. A deterministic approximation is not “exact” merely because it is deterministic.

## Q4 — Technologies for large documents, tables, images, and complex pages?

The required design is layered:

- **Document storage:** incremental/run-based editing or an equivalent structure, not repeated whole-document reconstruction.
- **Layout:** cached line/page results with invalidation at the edited range; explicit sections, columns, notes, tables, and floating objects.
- **Rendering:** render visible pages on demand rather than constructing one giant WPF document or HTML DOM for every edit.
- **Tables:** a real table model with row/cell geometry and page splitting; nested tables and merged cells need dedicated tests.
- **Images/objects:** decode images on demand and preserve original package payloads. Charts, shapes, SmartArt, OMML, and content controls need explicit editable models. Raw XML preservation is not a visual editor; unsupported features must be reported, never faked.
- **OOXML:** preserve unmodelled parts and relationships where possible and warn when a feature cannot be represented. Do not silently drop unknown parts.

Microsoft's WPF performance guidance distinguishes low-level glyph rendering from high-level `TextBlock`/`FlowDocument` [MS-WPF-Text](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/optimizing-performance-text). The Open XML SDK README separately documents large-package working-set concerns [OpenXML](https://github.com/dotnet/Open-XML-SDK). These are reasons to design incremental layout and package handling, not evidence that any framework handles large documents automatically.

## Q5 — Architectural approaches used by professional editors, and what is worth adopting?

| Project | Evidence reviewed | Worth adopting / caution |
|---|---|---|
| LibreOffice | Writer (`sw`), VCL, and drawing layers are visible in the real source tree; main license is MPL-2.0 with other distribution licenses [LibreOffice](https://github.com/LibreOffice/core)[LibreOffice-License](https://www.libreoffice.org/about-us/licenses/). | Separate model/layout/rendering and cache layout. The whole suite is not a reusable Word-compatible engine library. |
| ONLYOFFICE SDKJS/Document Server | Real editor/suite repositories; SDKJS license is AGPL-3.0 [ONLYOFFICE-SDKJS](https://github.com/ONLYOFFICE/sdkjs)[ONLYOFFICE-License](https://github.com/ONLYOFFICE/sdkjs/blob/master/LICENSE). | Useful integration reference, but copyleft and web-oriented integration need separate review. The fetched pages do not substantiate earlier Electron/Canvas/Node claims. |
| WordCraft | Rust workspace with doc/layout/docx/render/engine/UI crates and a command-driven engine [WordCraft-Cargo](https://github.com/storytold/wordcraft/blob/main/Cargo.toml). Its own parity document labels readiness/hours as estimates and targets Word for Mac [WordCraft-Parity](https://github.com/storytold/wordcraft/blob/main/docs/target-app-parity.md). | The layered/command-driven design is useful. It is not a validated drop-in Windows engine; no build or independent Word validation was performed here. |
| zavora-docx | Rust OPC/OOXML/layout/PDF library with permissive licensing [zavora-docx](https://github.com/zavora-ai/zavora-docx). Its own limitations list renderer omissions and tracked-change ID limitations. | Useful as a reference or a separately tested package/layout component, not a complete interactive Word-class editor. PR #8 reports some Word-open tests; that does not cover the required visual feature set or independent pagination parity [zavora-PR](https://github.com/zavora-ai/zavora-docx/pull/8). |
| Calligra and AbiWord | Real office-suite codebases with GPL-2.0 license files [Calligra](https://github.com/KDE/calligra)[Calligra-License](https://github.com/KDE/calligra/blob/master/COPYING)[AbiWord](https://github.com/AbiWord/abiword)[AbiWord-License](https://github.com/AbiWord/abiword/blob/master/COPYING). | Architecture references only; repository presence alone does not establish Word parity or current suitability. |
| WPF | Built-in Ribbon and low-level glyph APIs are documented [MS-WPF-Ribbon](https://learn.microsoft.com/en-us/dotnet/api/system.windows.controls.ribbon.ribbon)[MS-WPF-Text](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/optimizing-performance-text). | Adopt Ribbon/control separation and glyph-level rendering, but do not adopt `FlowDocument` as the pagination engine. |

The common design worth adopting is **model → editor/transactions → layout/cache → renderer → UI/commands**, with real command handlers and explicit preservation/error reporting.

## Q6 — Limitations, compatibility, and bottlenecks of each option?

| Option | Main strengths | Main limitations for this product |
|---|---|---|
| A: C++ Win32/D2D/DWrite | Direct Windows metrics/rendering; maximum layout control; no managed runtime in the hot path | Largest shell/Ribbon implementation effort; Windows cross-compile passes, but runtime/Word validation is not complete. |
| B: C# WPF custom canvas | Built-in Ribbon and Fluent.Ribbon (MIT); official low-level OOXML SDK; glyph-level rendering | Custom pagination and DirectWrite interop still required; .NET runtime and large-package behavior need testing. |
| C: WinUI 3 | Modern Windows UI and custom rendering possibilities | No first-party WPF Ribbon equivalent; Win2D for WinUI 3 is marked work in progress; `RichEditBox` is RTF/TOM-oriented, not a DOCX/Word engine [MS-RichEditBox](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/rich-edit-box)[Win2D](https://microsoft.github.io/Win2D/WinUI3/html/Introduction.htm)[MS-WinUI-Migration](https://learn.microsoft.com/en-us/windows/apps/windows-app-sdk/migrate-to-windows-app-sdk/wpf-patterns-winui3). |
| D: Qt 6 | Mature cross-platform toolkit; DirectWrite became the default Windows font backend in Qt 6.8 | `QTextDocument`/`QTextEdit` is not Word pagination; custom layout is still needed; Qt Community Edition has LGPL/GPL obligations, with commercial licensing as an alternative [Qt-6.8](https://doc.qt.io/qt-6/whatsnew68.html)[Qt-Document](https://doc.qt.io/qt-6/qtextdocument.html)[Qt-Licensing](https://www.qt.io/licensing/). |
| E: Rust Win32 | Native control and potentially small footprint | No Windows/Rust prototype or complete editor dependency was validated here; UI ecosystem work remains. |
| F: C++ core + WPF shell | Keeps a testable portable core and gets WPF Ribbon | Adds an interop boundary, two runtime/deployment surfaces, and synchronization cost. |
| WordCraft/zavora-docx as dependencies | Permissive licenses and real Rust engine code | Self-reported/limited parity and renderer coverage; not built or independently validated here. |
| Electron/browser-only editors | Fast UI development and existing JS editor ecosystems | Conflicts with the native-own-engine requirement; browser text layout/pagination is not Word desktop parity. ONLYOFFICE additionally has AGPL licensing risk. |
| Commercial controls | Can accelerate a product | Proprietary dependencies and license/cost review; they do not provide an own-engine, auditable implementation. Vendor claims are not independent benchmarks. |

The Avalonia variable-font issue #22971 was marked completed by PR #22974, so it must not be cited as a current open bug. Issue #21772 concerns gamma/contrast controls and its reported environment is macOS/Skia, not a Windows Word benchmark [Avalonia-22971](https://github.com/AvaloniaUI/Avalonia/issues/22971)[Avalonia-22974](https://github.com/AvaloniaUI/Avalonia/pull/22974)[Avalonia-21772](https://github.com/AvaloniaUI/Avalonia/issues/21772). Flutter's Impeller documentation says text layout/shaping still uses SkParagraph, which is a relevant integration limit rather than proof of a Word mismatch [Flutter-Impeller](https://github.com/flutter/engine/blob/main/impeller/docs/faq.md).

## Ten weighted criteria

The assignment's ten criteria and relative weights are preserved and normalized to integers (total 31). The full per-candidate scores and arithmetic are in `AURAWORD_TECH_STACK_COMPARISON.md`; the summary below uses the same numbers.

| # | Criterion | Weight | Decisive evidence needed |
|---:|---|---:|---|
| 1 | Large-document performance | 4 | Incremental layout/cache benchmark on a large real document. |
| 2 | Page/text rendering speed | 4 | Direct2D/WPF/Qt rendering benchmark; no benchmark was run here. |
| 3 | Typography precision | 4 | DirectWrite shaping/metrics and script/font coverage. |
| 4 | Full pagination control | 4 | Paired Word line/page positions, tables, notes, columns, and objects. |
| 5 | Tables/images/charts/shapes | 3 | Editable models, renderers, preservation, and unsupported-feature reporting. |
| 6 | Word-grade Ribbon UI | 3 | Real controls with implemented commands; Fluent.Ribbon is the WPF reference. |
| 7 | DPI/multi-monitor/Windows integration | 2 | PerMonitorV2, DPI changes, monitor-specific metrics, input/IME. |
| 8 | DOCX/OOXML | 3 | OPC preservation, schema coverage, round-trip and real Word-open tests. |
| 9 | RAM/CPU footprint | 2 | Measured idle/editing memory and CPU; numerical estimates are not accepted without measurement. |
| 10 | Evolvability/no architectural ceiling | 2 | Ability to add features without replacing the engine or accumulating unmanageable interop. |

Weighted results (score out of 5; numerator out of 155):

| Candidate | Numerator | Weighted score |
|---|---:|---:|
| A C++ Win32 | 132 | **4.258** |
| B WPF | 126 | **4.065** |
| C WinUI 3 | 116 | 3.742 |
| D Qt 6 | 92 | 2.968 |
| E Rust Win32 | 125 | 4.032 |
| F Hybrid | 127 | **4.097** |

These are decision-aid judgments, not measurements. A leads narrowly; F and B are close enough that the Ribbon/time-to-shell requirement can legitimately change the choice. The matrix does not prove Word compatibility.

## Typography and pagination: the decisive compatibility issue

DirectWrite supports `NATURAL`, `GDI_CLASSIC`, and `GDI_NATURAL` measuring modes. Microsoft documents natural metrics as resolution-independent and GDI-compatible metrics as display-resolution-dependent [MS-Measuring](https://learn.microsoft.com/en-us/windows/win32/api/dcommon/ne-dcommon-dwrite_measuring_mode). “Use DirectWrite” is therefore necessary but not sufficient: the application must choose and document the metric mode and reproduce Word's layout rules.

A third-party Oxi article reports controlled measurements suggesting component-wise integer quantization in parts of Word's GDI-compatible path, including table-cell and East Asian font cases [Oxi](https://oxi-dd65f4.gitlab.io/articles/word-pagination-gdi-rounding.html). This is useful evidence that natural DirectWrite metrics alone can wrap differently. It is not Microsoft documentation and not proof for every Word build, font version, or document setting. The correct response is a Windows measurement oracle with pinned fonts and Word versions, not blindly hard-coding those formulas.

The docxjs PR #245 reports browser/CSS pagination and line-spacing differences against **Word for the web**, and notes that desktop Word may differ [docxjs-PR](https://github.com/VolodymyrBaydalka/docxjs/pull/245). It is an open PR and not evidence of a mature pagination library. WordCraft's own layout documentation likewise does not establish page-for-page parity on real documents [WordCraft-Layout](https://github.com/storytold/wordcraft/blob/main/docs/layout-parity.md).

Until paired Word documents, fonts, line positions, and page positions are compared on Windows, the status remains **NOT_VERIFIED_IN_WORD** and pagination is **not pixel-exact**.

## Approved architecture and remaining gates

The approved direction is:

- `native/core/`: portable C++20 document model, editor transactions, layout traits, and OOXML package/preservation code.
- `native/desktop/` (Windows-only): Win32 shell, DirectWrite measurement, Direct2D rendering, native dialogs/printing, and a command-driven native Ribbon.
- A `Measurer` trait with a **DirectWrite production backend on Windows** and deterministic test/headless backends. No approximate backend may be labelled Word-exact.
- A real Word oracle harness on Windows: pinned Word build, fonts, DOCX fixtures, line/page positions, and paired screenshots/PDF output.
- Only registered commands with real handlers are exposed. Unimplemented catalog entries remain unregistered and are reported as limitations.

Before claiming implementation milestones, require:

1. Windows shell compile (cross-compile passed) and Windows runtime smoke test (still required);
2. real DOCX import/export and preservation tests;
3. large-document and complex-table/object scenarios;
4. DirectWrite measurement tests against known font metrics;
5. Word-opened-file verification and paired pagination evidence;
6. no placeholder/dead controls and no silent unknown-part loss.

If the Windows prototype or Ribbon effort invalidates A, re-evaluate F/B with the same criteria rather than silently changing the approved direction.

## Verification status of the current workspace

- `native`: `make test` — **140 checks, 0 failures** after the native editing/layout work.
- `make cli`: build succeeded; CLI new/text/layout/round-trip smoke tests passed using `/tmp/auraword-research-smoke.docx` and `/tmp/auraword-research-smoke-roundtrip.docx`.
- The registry now leaves clipboard-dependent Cut, fixed-colour Font Color, partial Clear Formatting, partial revision Accept/Reject, and unimplemented object insertion unadvertised.
- Portable CMake configure/build/CTest passed. A temporary Zig 0.17.1 cross-compiler also built and linked the Windows CMake desktop target for `x86_64-windows-gnu`; PE imports include `DWrite.dll` and `d2d1.dll`. These are portable tests and compile/link evidence only. They do **not** prove Windows runtime behavior, MSVC compatibility, real DirectWrite metrics, Word compatibility, visual parity, or full feature parity.

## Sources reviewed

All URLs below were read during this review on 2026-12-25 unless noted. Project-created claims are identified above as self-reported.

- [MS-D2D-DWrite](https://learn.microsoft.com/en-us/windows/win32/direct2d/direct2d-and-directwrite)
- [MS-DWrite](https://learn.microsoft.com/en-us/windows/win32/directwrite/introducing-directwrite)
- [MS-Measuring](https://learn.microsoft.com/en-us/windows/win32/api/dcommon/ne-dcommon-dwrite_measuring_mode)
- [MS-WPF-Ribbon](https://learn.microsoft.com/en-us/dotnet/api/system.windows.controls.ribbon.ribbon)
- [MS-WPF-Text](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/optimizing-performance-text)
- [MS-RichEditBox](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/rich-edit-box)
- [MS-WinUI-Migration](https://learn.microsoft.com/en-us/windows/apps/windows-app-sdk/migrate-to-windows-app-sdk/wpf-patterns-winui3)
- [Win2D](https://microsoft.github.io/Win2D/WinUI3/html/Introduction.htm)
- [Qt-Document](https://doc.qt.io/qt-6/qtextdocument.html)
- [Qt-6.8](https://doc.qt.io/qt-6/whatsnew68.html)
- [Qt-Licensing](https://www.qt.io/licensing/)
- [HarfBuzz](https://github.com/harfbuzz/harfbuzz)
- [HarfBuzz-License](https://github.com/harfbuzz/harfbuzz/blob/main/COPYING)
- [OpenXML](https://github.com/dotnet/Open-XML-SDK)
- [OpenXML-License](https://github.com/dotnet/Open-XML-SDK/blob/main/LICENSE)
- [docx4j](https://github.com/plutext/docx4j)
- [LibreOffice](https://github.com/LibreOffice/core)
- [LibreOffice-License](https://www.libreoffice.org/about-us/licenses/)
- [ONLYOFFICE-SDKJS](https://github.com/ONLYOFFICE/sdkjs)
- [ONLYOFFICE-License](https://github.com/ONLYOFFICE/sdkjs/blob/master/LICENSE)
- [Calligra](https://github.com/KDE/calligra)
- [Calligra-License](https://github.com/KDE/calligra/blob/master/COPYING)
- [AbiWord](https://github.com/AbiWord/abiword)
- [AbiWord-License](https://github.com/AbiWord/abiword/blob/master/COPYING)
- [Oxi](https://oxi-dd65f4.gitlab.io/articles/word-pagination-gdi-rounding.html)
- [docxjs-PR](https://github.com/VolodymyrBaydalka/docxjs/pull/245)
- [WordCraft](https://github.com/storytold/wordcraft)
- [WordCraft-Cargo](https://github.com/storytold/wordcraft/blob/main/Cargo.toml)
- [WordCraft-Parity](https://github.com/storytold/wordcraft/blob/main/docs/target-app-parity.md)
- [WordCraft-Layout](https://github.com/storytold/wordcraft/blob/main/docs/layout-parity.md)
- [zavora-docx](https://github.com/zavora-ai/zavora-docx)
- [zavora-Cargo](https://github.com/zavora-ai/zavora-docx/blob/main/Cargo.toml)
- [zavora-PR](https://github.com/zavora-ai/zavora-docx/pull/8)
- [Flutter-Impeller](https://github.com/flutter/engine/blob/main/impeller/docs/faq.md)
- [Avalonia-22971](https://github.com/AvaloniaUI/Avalonia/issues/22971)
- [Avalonia-22974](https://github.com/AvaloniaUI/Avalonia/pull/22974)
- [Avalonia-21772](https://github.com/AvaloniaUI/Avalonia/issues/21772)
- [PDFium](https://github.com/chromium/pdfium)
- [Fluent-Ribbon](https://github.com/fluentribbon/Fluent.Ribbon)
- [Fluent-Ribbon-License](https://github.com/fluentribbon/Fluent.Ribbon/blob/develop/License.txt)
- [TX-Text-Control](https://www.textcontrol.com/product/tx-text-control-dotnet-winforms/)
- [Aspose-Words](https://products.aspose.com/words/net/)
