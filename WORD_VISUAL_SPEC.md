# Word Visual Spec

**Evidence status: DOC-only.** No installed Word was available in the
research environment (Linux sandbox, 2026-12-25), so *no pixel was measured
on the real application this round*. Everything below is either (a) taken
from Microsoft's published help imagery/descriptions (S1 ribbon KeyTips
screenshot, S4/S6 layout descriptions), or (b) the widely-published
Microsoft 365 Fluent UI conventions. Items needing APP measurement are
marked **[MEASURE]** and must be replaced with numbers from the screenshot
protocol before any "visual parity" percentage is claimed.

## Reference viewport (target for APP round)
1920×1080, Windows scaling 100% (then 125/150/200%), Word maximized,
Current Channel 2611, default light theme (Office Colorful), ribbon fully
expanded, blank document, then filled document; repeat for dark theme,
narrow window (~1100px), each ribbon tab, Backstage, Options dialogs,
contextual tabs. Screenshot set per master prompt §4.1.

## Layout structure (DOC-known skeleton)

```
┌ Title bar (app icon · doc title · QAT buttons · ribbon display options · min/max/close) ┐
├ Tabs row (File Home Insert Draw Design Layout References Mailings Review View Help)     │
├ Ribbon (groups side by side, group label bottom-center, dialog launcher ┘)              │
├ Ruler (horizontal; vertical in Print Layout)                                             │
├ Canvas: pages centered on gray work area (#F3F2F1-ish), page shadow                     │
├ Status bar (page/words/proofing/language/view-btns/zoom slider+%)                       │
└─────────────────────────────────────────────────────────────────────────────────────────┘
```

## Design tokens — DOC-known values & [MEASURE] list

| Token | Value / note | Evidence |
|---|---|---|
| App accent (Word blue) | Word identity color `#185ABD` historically (app tile/accent); ribbon active-tab underline and selection accents derive from theme accent1 | DOC (well-known MS branding; verify in APP) |
| Title bar / ribbon background (light Colorful) | White to very light gray gradient in classic builds; flat white in current Fluent builds **[MEASURE]** | DOC |
| Work area (canvas backdrop) | Light gray `#F3F2F1` family **[MEASURE]** | DOC |
| Page surface | White `#FFFFFF`, subtle drop shadow, gap between pages ~ [MEASURE] px at 100% zoom | DOC |
| Default document font | Calibri 11 body / Calibri Light headings under Office theme; default paragraph spacing 0pt before / 8pt after (Word 2013+ template), line spacing 1.08 (multiple) in Normal.dotm defaults | DOC (template defaults published by Microsoft) |
| UI font | Segoe UI family (Segoe UI Variable in newer builds); ribbon labels ~9pt equivalent → 12px at 96dpi **[MEASURE]** | DOC |
| Ribbon height (expanded) | ~ 150–170px incl. tabs row **[MEASURE]** | DOC |
| Title bar height | ~32px at 100% (Windows) **[MEASURE]** | DOC |
| Status bar height | ~22–26px **[MEASURE]** | DOC |
| Group label | 9px gray text bottom-center of group; group separator vertical hairline | DOC |
| Dialog launcher | 11×11px diagonal arrow glyph bottom-right of group | DOC |
| Corner radius | Fluent: small radius (4px) windows/dialogs/buttons hover states **[MEASURE]** | DOC |
| Selection color | Theme accent tinted highlight (light blue overlay) **[MEASURE]** | DOC |
| Comment/revision colors | Insertions underlined/colored per author palette; comment balloons right-margin | DOC |
| Dark theme | Background #2B2B2B-ish canvas pages stay white unless "dark mode for document" enabled (Options ▸ General ▸ Dark mode [MEASURE]) | DOC |
| Focus rectangle | Dotted/2px accent outline on focused ribbon control | DOC |
| Hover/pressed | Fluent subtle fill darkening, 0%[MEASURE] animations minimal | DOC |

## Screens to capture in APP round (checklist mapped to §4)

1. Word start window (no document) — Start screen w/ recent + templates.
2. Blank doc; filled doc (paragraphs, heading, table, image, chart, SmartArt, equation, footnote, comment+revision visible).
3. Every ribbon tab (expanded + narrow-width collapsed states).
4. Every contextual tab (table/pic/shape/chart/SmartArt/header-footer/equation).
5. Backstage: Home/New/Open/Info/Save As/Print (preview)/Export/Options.
6. Every Options category; Font/Paragraph/Page Setup dialogs; Insert Table grid; galleries (SmartArt picker, Chart dialog, Table Styles, Themes).
7. Comments pane + balloon; Reviewing Pane; Navigation Pane; Editor pane.
8. Print preview; Read Mode; Outline; Draft views.
9. Light + dark themes; 100/125/150/200% scaling.
10. States: hover, pressed, selected tab, disabled button, mixed formatting (bold indeterminate), focus ring, error/warning dialogs, unsaved-changes prompt.

## Visual acceptance method (for APP round)

Same-viewport screenshots Word vs AuraWord → pixel diff + SSIM per screen →
report: % identical pixels, largest-diff regions annotated, concrete token
changes (font size, spacing, color) listed. No percentage may be published
without the paired images in `AURAWORD_VISUAL_QA.md`.

## AuraWord current visual state (for contrast)

- Web app: CSS ribbon approximation (see AURAWORD_VISUAL_QA.md) — measured
  only against itself, never against Word pixels.
- Desktop shell v0: plain Win32 window, GDI text draw, no ribbon at all.
  Visual parity work starts only after the APP screenshot set exists.
