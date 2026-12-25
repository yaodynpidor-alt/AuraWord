# AuraWord reference map — Stage 0

**Date:** 2026-12-25
**Branch:** `arena/46455f6b-auraword`
**Evidence status:** seven uploaded images were reopened and inspected. No verified AuraWord 8/10 baseline was found.

This document is an evidence map, not a claim of Word compatibility or visual parity. The uploaded images are reference material for the requested Ribbon work; they are not screenshots of the native AuraWord executable.

## A — Available reference images

All paths below refer to the original uploads in `/tmp/arena-coding-uploads/`. The images are deliberately not copied into the repository or presented as application output.

| ID | Original image | Dimensions | Observed content |
|---|---|---:|---|
| R1 | `Снимок экрана 2026-12-25 174551.png` | 1916×904 | **Ссылки / References**: footnote and endnote commands, show/update/delete note commands, and citations/bibliography commands. |
| R2 | `Снимок экрана 2026-12-25 174556.png` | 1918×742 | **Макет / Layout**: Page Setup (margins, orientation, size, columns, breaks, line numbers), Paragraph (indents and spacing), and Page Background (borders and page color). |
| R3 | `Снимок экрана 2026-12-25 174607.png` | 1895×734 | **Вставка / Insert**: Pages, Tables, Illustrations, Links, Header/Footer, Symbols, and other visible insertion commands. |
| R4 | `Снимок экрана 2026-12-25 174611.png` | 1909×744 | **Главная / Home**: Clipboard, Font, Paragraph, Styles, and Editing groups over a blank A4 page with a caret. |
| R5 | `Снимок экрана 2026-12-25 174616.png` | 1912×744 | **Рецензирование / Review**: proofing, language/translation, comments, and tracking/revision commands. |
| R6 | `Снимок экрана 2026-12-25 174620.png` | 1915×738 | **Справка / Help**: Help, support, feedback, special-features, and what's-new commands. |
| R7 | `Снимок экрана 2026-12-25 174623.png` | 1919×740 | **Вид / View**: document views, zoom, and Show commands. |

### SHA-256 of the inspected uploads

```text
f6a58b656c6c53cbfd23eda98f6251aa0e83a8569c8c91b0c63aca3186834426  R1
9c412669192aaed5fc807b7f09ddac90340f39aa0d70a08b4ef83f647717bdb0  R2
6a904516f478d888668d230ae487eda8f4ae6ef43e9cc81ea7e0179e82d75a5c  R3
ec474b468bd5142ff15e7a0ad2f2ffbec98d990f8f05ffee31a3f1ac966ebbb5  R4
d3f930d4f96bf2cbfd2a7af924c5d32451b0489193a387bd2e21f18580ce2e0a  R5
847d5f5e57599bbebaa4e44ab4a0d25b01a62fe87bf54585a2e1152d7a5bf8f0  R6
47a1192b690020f5d3785e831676de657093d4c920e0ee5ae4e058fcfa3cc9ae  R7
```

### What the images actually show

The common chrome identifies a **Microsoft Word for the web / Microsoft 365** interface, including the Microsoft 365 app launcher, `Document 1`, Microsoft 365 purchase/share elements, and the web-oriented command bar. The images do not show a standalone Windows AuraWord window, a Windows desktop title bar/QAT, or a verified AuraWord build.

Consequently, these images can guide **tab names, command-group inventory, and UX investigation**. They cannot establish pixel parity with Microsoft Word desktop, prove that a native desktop feature works, or identify the requested 8/10 implementation.

## B — Missing reference and baseline evidence

The following items are explicitly **missing**, not inferred or recreated:

- No screenshot set, commit, tag, branch, PR, or historical report explicitly identifies an **AuraWord 8/10 version**.
- No genuine screenshot of the standalone native AuraWord `.exe` is available in the repository or uploaded set.
- No matching Microsoft Word desktop reference set is available for the requested primary visual mode (Windows 10/11, 1920×1080, DPI 100%, light theme, A4, Print Layout, Zoom 100%).
- No equivalent references for the **Design / Конструктор** and **Mailings / Рассылки** tabs are present in the seven uploads.
- No 1366×768, 2560×1440, DPI 125%/150%, or dark-theme reference set is available.
- Historical reports mention `artifacts/ui/*.png`; those paths are not present in the working tree, and the inspected git history did not supply a usable baseline screenshot set.
- No Windows/Wine runtime or independent Windows launch/screenshot evidence is available in this environment.

These gaps block visual acceptance and any 8/10 rating. They do not justify inventing images, copying mockups into the evidence set, or treating cross-compilation as runtime validation.

## C — How references will be used

1. **Native target remains unchanged:** C++20, Win32, Direct2D, and DirectWrite, launched as a standalone Windows `.exe`; no browser, WebView, localhost, HTTP server, Node.js, or Python is used as the application interface.
2. **One defect at a time:** each implementation step names one concrete component and records its own tests and verification boundary. The document model, editor, and OOXML code are not rewritten as part of a visual change.
3. **Reference hierarchy:** the seven uploads are UX/command-inventory references only. Historical `src/components` web code is also UX evidence, not the shipping native interface. Neither is an AuraWord 8/10 baseline.
4. **Visual acceptance gate:** a real launched application, genuine screenshot, and comparison at matching window size and DPI are required. Cross-compiled PE inspection, source inspection, HTML, and hand-drawn layouts are not substitutes.
5. **Stage mapping:** Home/Insert/Layout/References/Review/View/Help references can inform the corresponding native Ribbon steps. Missing tabs and missing baseline variants remain open items rather than being silently omitted.

**Stage 0 conclusion:** reference review is complete for the seven available uploads, but the baseline and runtime evidence needed for visual acceptance are unavailable. No parity or score claim is made.
