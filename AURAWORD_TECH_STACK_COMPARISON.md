# AuraWord technology stack comparison

**Date:** 2026-12-25
**Status:** independent investigation complete; option A was explicitly approved on 2026-12-25. Scores remain judgments, not Word verification.
**Canonical score matrix:** this file. `AURAWORD_TECH_RESEARCH.md` answers the six research questions and refers to this matrix rather than maintaining a second set of scores.

## Scope and scoring rules

The product requirement is a native Windows, Word-class editor with a high-fidelity document engine, not merely a DOCX converter. The candidates were selected from capabilities and real projects, not from the initially proposed language list.

Scores are **engineering judgments about fit for this product**, from 1 (weak) to 5 (strong). They are not benchmark results. In particular, a score for performance, pagination, or DOCX compatibility does not mean that the corresponding Windows prototype has been run. The evidence and unresolved gates are listed below.

The ten criteria use the relative weighting from the assignment comparison, normalized to integers to avoid fractions:

| # | Criterion | Relative weight |
|---:|---|---:|
| 1 | Large-document performance | 4 |
| 2 | Page/text rendering speed | 4 |
| 3 | Typography precision | 4 |
| 4 | Full pagination control | 4 |
| 5 | Tables, images, charts, and shapes | 3 |
| 6 | Word-grade Ribbon UI | 3 |
| 7 | DPI, multi-monitor, and Windows integration | 2 |
| 8 | DOCX/OOXML | 3 |
| 9 | RAM/CPU footprint | 2 |
| 10 | Evolvability/no architectural ceiling | 2 |
| | **Total** | **31** |

Weighted score = `sum(score × weight) / 31`. The maximum is 5.0. The numerator is also shown so the arithmetic can be checked without trusting the rounded totals.

## Candidates

- **A — C++20 + Win32 + Direct2D/DirectWrite:** portable C++ core and a custom Win32 shell.
- **B — C#/.NET + WPF + Fluent.Ribbon + Open XML SDK:** a custom paginated DirectWrite canvas; WPF document controls are not treated as the engine.
- **C — C#/.NET + WinUI 3:** Windows App SDK shell, custom canvas, and a third-party Ribbon if selected.
- **D — C++20 + Qt 6:** a custom canvas/engine; `QTextEdit`/`QTextDocument` is not assumed to provide Word pagination.
- **E — Rust + Win32 (`windows` crate):** a custom native application, independent of the frozen Rust reference code.
- **F — Hybrid C++ core + C# WPF shell:** a possible CLI/COM bridge, with WPF Ribbon and a custom DirectWrite canvas.

WordCraft and zavora-docx are evaluated separately as Rust editor/library projects in the research document. They are not silently equated with candidate E or treated as validated drop-in engines.

## Weighted matrix

| # | Criterion (weight) | A C++ Win32 | B WPF | C WinUI 3 | D Qt 6 | E Rust Win32 | F Hybrid |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | Large-document performance (4) | 4 | 3 | 3 | 3 | 4 | 4 |
| 2 | Page/text rendering speed (4) | 4 | 4 | 4 | 3 | 4 | 4 |
| 3 | Typography precision (4) | 5 | 5 | 5 | 4 | 5 | 5 |
| 4 | Full pagination control (4) | 5 | 4 | 4 | 2 | 5 | 4 |
| 5 | Tables/images/charts/shapes (3) | 4 | 4 | 3 | 3 | 4 | 4 |
| 6 | Word-grade Ribbon UI (3) | 2 | 5 | 2 | 2 | 2 | 5 |
| 7 | DPI/multi-monitor/Windows integration (2) | 5 | 5 | 5 | 4 | 4 | 5 |
| 8 | DOCX/OOXML (3) | 4 | 5 | 5 | 3 | 3 | 4 |
| 9 | RAM/CPU footprint (2) | 5 | 2 | 3 | 3 | 5 | 2 |
| 10 | Evolvability/no architectural ceiling (2) | 5 | 3 | 3 | 3 | 4 | 3 |
| | **Weighted numerator** | **132** | **126** | **116** | **92** | **125** | **127** |
| | **Weighted score / 5** | **4.258** | **4.065** | **3.742** | **2.968** | **4.032** | **4.097** |

### Why the scores are not contradictory

- **A leads narrowly**, because it has the most direct control over layout, Windows metrics, rendering, and deployment. It is not a claim that A is already faster or more compatible: Windows runtime and the Word oracle remain unvalidated.
- **F is a close second** because WPF/Fluent.Ribbon reduces UI work, but the bridge adds integration and footprint costs.
- **B is also credible** if Ribbon delivery and a managed development environment matter more than keeping one native runtime. It still needs a custom pagination engine and DirectWrite interop.
- **E is not rejected because Rust is undesirable.** It has strong theoretical native control, but no Windows/Rust prototype or complete editor dependency was validated in this sandbox.
- **C and D are not dismissed as frameworks.** Their high-level document controls do not solve this product's pagination problem; WinUI's Ribbon/Win2D integration and Qt's text/layout/licensing boundaries remain relevant.

## Per-criterion evidence and limits

1. **Large-document performance.** A custom incremental layout/cache is possible in every stack. A and E avoid a managed runtime in the layout hot path; F must pay a bridge cost unless layout results are kept native. B/C require a custom canvas rather than a giant high-level document control. D's `QTextDocument` is a formatted-text document API, not a Word pagination engine. No large-document benchmark was run, so these are capability judgments, not measured rankings [Qt-Document](https://doc.qt.io/qt-6/qtextdocument.html)[OpenXML](https://github.com/dotnet/Open-XML-SDK).
2. **Rendering speed.** Direct2D/DirectWrite provides a direct glyph-rendering path for A/E and through interop for B/C/F. WPF/WinUI also have native rendering underneath, but a custom paginated surface is required. Qt rendering depends on its backend and custom drawing. No rendering-speed benchmark was run [MS-D2D-DWrite](https://learn.microsoft.com/en-us/windows/win32/direct2d/direct2d-and-directwrite)[MS-WPF-Text](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/optimizing-performance-text).
3. **Typography precision.** Microsoft documents DirectWrite shaping, font fallback, Bidi, glyph metrics, and measuring modes. Direct use in A/E, or a DirectWrite canvas in B/C/F, avoids assuming that a UI framework's text layout is Word-compatible. Qt 6.8 uses DirectWrite as its default Windows font backend, but Qt still owns its layout model [MS-DWrite](https://learn.microsoft.com/en-us/windows/win32/directwrite/introducing-directwrite)[MS-Measuring](https://learn.microsoft.com/en-us/windows/win32/api/dcommon/ne-dcommon-dwrite_measuring_mode)[Qt-6.8](https://doc.qt.io/qt-6/whatsnew68.html).
4. **Pagination control.** No reviewed library supplies Word desktop pagination as a turnkey service. A/E/F permit the most direct implementation of line/page invalidation, tables, notes, columns, and floating objects. B/C can implement the same algorithms over a custom canvas, with interop overhead. D must bypass `QTextLayout` for Word-style pagination. All remain **NOT_VERIFIED_IN_WORD** [Oxi](https://oxi-dd65f4.gitlab.io/articles/word-pagination-gdi-rounding.html)[docxjs-PR](https://github.com/VolodymyrBaydalka/docxjs/pull/245)[WordCraft-Parity](https://github.com/storytold/wordcraft/blob/main/docs/target-app-parity.md).
5. **Complex objects.** Charts, SmartArt, OMML, shapes, text boxes, content controls, and images need explicit models and renderers. Direct2D/WIC helps with drawing/decoding but does not supply those models. zavora-docx explicitly does not draw several of these object types; WordCraft's broad feature claims are self-reported and not independently validated here [zavora-docx](https://github.com/zavora-ai/zavora-docx)[WordCraft](https://github.com/storytold/wordcraft).
6. **Ribbon UI.** WPF has a Ribbon control, and Fluent.Ribbon is an established MIT-licensed Office-like WPF library with releases and a showcase. B/F therefore score highest for UI delivery. Microsoft's WinUI migration guidance lists no first-party WPF Ribbon equivalent and points to CommandBar or experimental Community Toolkit Labs. A/E/D require a custom Ribbon; no fake controls should be exposed [MS-WPF-Ribbon](https://learn.microsoft.com/en-us/dotnet/api/system.windows.controls.ribbon.ribbon)[Fluent-Ribbon](https://github.com/fluentribbon/Fluent.Ribbon)[MS-WinUI-Migration](https://learn.microsoft.com/en-us/windows/apps/windows-app-sdk/migrate-to-windows-app-sdk/wpf-patterns-winui3).
7. **DPI and Windows integration.** Win32 PerMonitorV2 and XAML/WPF/WinUI provide the relevant platform mechanisms, but A/E must implement DPI change handling themselves. Qt handles scaling through its own abstractions and may introduce different rounding. This criterion concerns integration, not a claim of completed multi-monitor testing.
8. **DOCX/OOXML.** The Open XML SDK provides low-level OPC/Open XML APIs and is MIT-licensed, but it is not a high-level Word layout engine and its README documents large working-set risk for ZIP packages on .NET Core/.NET 5+. A/D/E need their own package code or a carefully evaluated library. F must keep two document models synchronized. The current C++ tests cover a partial round-trip, not full Word fidelity [OpenXML](https://github.com/dotnet/Open-XML-SDK)[OpenXML-License](https://github.com/dotnet/Open-XML-SDK/blob/main/LICENSE).
9. **Footprint.** Native A/E have the best potential for a small runtime footprint; B/C require the .NET runtime and F can require both sides. Qt has its own runtime. No memory or CPU numbers are asserted because none were measured here; the old draft's numerical estimates were removed.
10. **Evolvability.** A/E offer the fewest framework ceilings. B can be extended with a custom canvas but retains WPF/.NET constraints. C additionally depends on Windows App SDK servicing and, for Win2D, a work-in-progress integration. D has licensing and roadmap constraints. F permanently carries an interop boundary [Win2D](https://microsoft.github.io/Win2D/WinUI3/html/Introduction.htm)[Qt-Licensing](https://www.qt.io/licensing/).

## Real projects and libraries considered outside the six application stacks

| Project | Maturity/evidence | License | Integration limit relevant to AuraWord |
|---|---|---|---|
| LibreOffice | Large, long-running office suite with Writer/VCL/drawing layers | MPL-2.0 for the main codebase, with other licenses in the full distribution [LibreOffice-License](https://www.libreoffice.org/about-us/licenses/) | Useful architecture reference; not a reusable Word-compatible engine library. |
| ONLYOFFICE SDKJS/Document Server | Real collaborative editor/suite repositories | AGPL-3.0 [ONLYOFFICE-License](https://github.com/ONLYOFFICE/sdkjs/blob/master/LICENSE) | Copyleft and web-oriented integration require separate review; fetched pages do not prove the draft's Electron/Canvas/Node claims. |
| Calligra and AbiWord | Real office-suite codebases | GPL-2.0 [Calligra-License](https://github.com/KDE/calligra/blob/master/COPYING)[AbiWord-License](https://github.com/AbiWord/abiword/blob/master/COPYING) | Useful references, not evidence of Word desktop parity or a drop-in Windows engine. |
| WordCraft | Active Rust workspace with document/layout/DOCX/render/UI crates; version 0.22.0 and Rust 1.95 requirement | MIT OR Apache-2.0 [WordCraft-Cargo](https://github.com/storytold/wordcraft/blob/main/Cargo.toml) | Its own parity document labels readiness and effort as estimates, targets Word for Mac, and says real-document page-by-page comparison is absent. Not built here. |
| zavora-docx | Rust 0.2.0 workspace with OPC/OOXML/layout/PDF crates; Rust 1.94.1 requirement | MIT OR Apache-2.0 [zavora-Cargo](https://github.com/zavora-ai/zavora-docx/blob/main/Cargo.toml) | Its own limitations exclude charts, equations, shapes, text boxes, content controls, and comments from PDF/PNG rendering. PR #8 reports some Word-open tests, but that is project evidence, not independent verification here. |
| HarfBuzz | Established text-shaping library | MIT [HarfBuzz-License](https://github.com/harfbuzz/harfbuzz/blob/main/COPYING) | Shaping only, no hinting; not a paginated editor or a guarantee of Word metrics. |
| Open XML SDK | Official low-level .NET OPC/Open XML library | MIT [OpenXML-License](https://github.com/dotnet/Open-XML-SDK/blob/main/LICENSE) | Not a high-level editor/pagination engine; large-package working-set concern. |
| docx4j | Established Java/JAXB OOXML library | Apache-2.0 | Java runtime and no Word pagination engine. |
| TX Text Control / Aspose.Words | Commercial document/editor products with vendor documentation | Proprietary; license and cost require review | Useful product references, but not an own-engine/auditable implementation; no vendor performance claim was accepted as a benchmark. |

### Rust source-audit details

Shallow checkouts at WordCraft `18b29644beb1ee88259e7230d983c4156ef72e71` and zavora-docx `459bab954616144fee083468055075c19159911a` were inspected. WordCraft's inspected layout/font manifests use `skrifa`/`harfrust`, and its UI manifest uses `egui`/`eframe` plus pinned git dependencies. zavora-docx's layout manifest uses `fontdb`/`rustybuzz`/`ttf-parser`. Neither inspected layout manifest declares DirectWrite. Thus both would need a separate Windows measurement/oracle evaluation; neither was compiled here because `cargo` and `rustc` are unavailable.

## Prototype and verification status

- `g++ 12.2.0` and `make` are available in this Linux sandbox.
- `make test`: **140 checks, 0 failures** after the native editing/layout work.
- `make cli`: build succeeded. CLI `new`, `text`, `layout`, and `roundtrip` smoke tests succeeded on `/tmp/auraword-research-smoke.docx` and its round-trip copy.
- Portable CMake configure/build/CTest passed. A temporary Zig 0.17.1 toolchain also cross-compiled and linked the Windows CMake desktop target for `x86_64-windows-gnu`; PE imports include `DWrite.dll` and `d2d1.dll`.
- These results do not constitute a Windows runtime smoke test, MSVC build, real DirectWrite metric validation, Rust build, or real Word document validation.
- `native/desktop/` and `native/CMakeLists.txt` now exist. Windows runtime and Word verification remain implementation gates.
- No Windows, Word, LibreOffice, .NET, Qt, or Rust runtime/toolchain was available for runtime testing. No independent large-document, memory, rendering, or Word-pagination benchmark was possible.

## Approved direction and remaining gates

The user explicitly approved **A — C++20 + Win32 + Direct2D/DirectWrite** on 2026-12-25. **F** remains the strongest fallback when Ribbon delivery/time-to-shell dominates, and **B** remains the pure-WPF alternative; the approval does not silently switch to either fallback.

Before claiming P0 complete or Word compatibility, require a Windows runtime prototype that measures with DirectWrite, renders with Direct2D, opens/saves a real DOCX, and compares lines/pages against a pinned Word installation. If that prototype fails or Ribbon effort becomes the blocking constraint, re-evaluate F/B using the same ten criteria rather than silently changing direction.

See `AURAWORD_TECH_RESEARCH.md` for the six research answers, detailed project evidence, and source URLs.

## Sources

- [MS-D2D-DWrite](https://learn.microsoft.com/en-us/windows/win32/direct2d/direct2d-and-directwrite)
- [MS-DWrite](https://learn.microsoft.com/en-us/windows/win32/directwrite/introducing-directwrite)
- [MS-Measuring](https://learn.microsoft.com/en-us/windows/win32/api/dcommon/ne-dcommon-dwrite_measuring_mode)
- [MS-WPF-Ribbon](https://learn.microsoft.com/en-us/dotnet/api/system.windows.controls.ribbon.ribbon)
- [MS-WPF-Text](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/optimizing-performance-text)
- [MS-WinUI-Migration](https://learn.microsoft.com/en-us/windows/apps/windows-app-sdk/migrate-to-windows-app-sdk/wpf-patterns-winui3)
- [Fluent-Ribbon](https://github.com/fluentribbon/Fluent.Ribbon)
- [Fluent-Ribbon-License](https://github.com/fluentribbon/Fluent.Ribbon/blob/develop/License.txt)
- [Qt-Document](https://doc.qt.io/qt-6/qtextdocument.html)
- [Qt-6.8](https://doc.qt.io/qt-6/whatsnew68.html)
- [Qt-Licensing](https://www.qt.io/licensing/)
- [Win2D](https://microsoft.github.io/Win2D/WinUI3/html/Introduction.htm)
- [OpenXML](https://github.com/dotnet/Open-XML-SDK)
- [OpenXML-License](https://github.com/dotnet/Open-XML-SDK/blob/main/LICENSE)
- [HarfBuzz-License](https://github.com/harfbuzz/harfbuzz/blob/main/COPYING)
- [Oxi](https://oxi-dd65f4.gitlab.io/articles/word-pagination-gdi-rounding.html)
- [docxjs-PR](https://github.com/VolodymyrBaydalka/docxjs/pull/245)
- [WordCraft](https://github.com/storytold/wordcraft)
- [WordCraft-Cargo](https://github.com/storytold/wordcraft/blob/main/Cargo.toml)
- [WordCraft-Parity](https://github.com/storytold/wordcraft/blob/main/docs/target-app-parity.md)
- [zavora-docx](https://github.com/zavora-ai/zavora-docx)
- [zavora-Cargo](https://github.com/zavora-ai/zavora-docx/blob/main/Cargo.toml)
- [zavora-PR](https://github.com/zavora-ai/zavora-docx/pull/8)
- [LibreOffice-License](https://www.libreoffice.org/about-us/licenses/)
- [ONLYOFFICE-License](https://github.com/ONLYOFFICE/sdkjs/blob/master/LICENSE)
- [Calligra-License](https://github.com/KDE/calligra/blob/master/COPYING)
- [AbiWord-License](https://github.com/AbiWord/abiword/blob/master/COPYING)
- [TX-Text-Control](https://www.textcontrol.com/product/tx-text-control-dotnet-winforms/)
- [Aspose-Words](https://products.aspose.com/words/net/)
