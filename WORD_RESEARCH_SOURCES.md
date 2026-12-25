# Word Research Sources

Access date for all URLs: **2026-12-25** unless a publication date is given.
Evidence class: **P1** = Microsoft official (Support/Learn), **P2** = ECMA/ISO
standard or Microsoft SDK docs, **S** = reputable secondary (used only for
corroboration; never sole basis for a disputed claim).

## Primary sources actually consulted this round

| # | Source | URL | Class | Used for | Date info |
|---|---|---|---|---|---|
| S1 | Keyboard shortcuts in Word (full Windows tables incl. ribbon KeyTips/access keys, navigation, selection, editing, tables, review, references, mail merge/fields, languages, views, zoom, all F-keys) | https://support.microsoft.com/en-us/accessibility/word/keyboard-shortcuts-in-word | P1 | `WORD_SHORTCUTS_CATALOG.md` (chunk-verified 2026-12-25) | Living page; applies to Word for Microsoft 365 / 2024 / 2021 / 2019 / 2016 |
| S2 | Update history for Microsoft 365 Apps (listed by date) | https://learn.microsoft.com/en-us/officeupdates/update-history-microsoft365-apps-by-date | P1 | Target version/build/channel (`WORD_TARGET_ENVIRONMENT.md`) | Data through 2026-12-18 releases |
| S3 | Update History for Office Current Channel (Preview) | https://learn.microsoft.com/en-us/officeupdates/update-history-current-channel-preview | P1 | 2612 preview builds exist (2026-12-19) | Living page |
| S4 | Ribbon component model: groups/commands/tabs table, contextual tabs, customize-ribbon behavior | https://support.microsoft.com/en-us/office/... (ribbon overview & "Show the Ribbon" help, via search extract 2026-12-25) | P1 | `WORD_RIBBON_AND_DIALOG_CATALOG.md` tab/group structure | Living pages |
| S5 | Word Options categories (General, Display, Proofing, Save, Language, Accessibility, Advanced, Customize Ribbon, Quick Access Toolbar, Add-ins, Trust Center) and per-category scope | Microsoft Support "Word options" topics (search-verified 2026-12-25; category list corroborated by S6/S7) | P1 | `WORD_OPTIONS_CATALOG.md` | Living pages |

## Secondary sources consulted (corroboration only)

| # | Source | URL | Used for |
|---|---|---|---|
| S6 | Techdows — Microsoft Word Ribbon Basics (2026-09-26) | https://techdows.com/microsoft-word-ribbon-basics-word-for-beginners.html | Ribbon tab/group/command inventory cross-check; contextual tabs; Customize Ribbon rules (default groups not editable) |
| S7 | dummies.com — Microsoft Office 2019 Ribbon Tabs (2018-09-12) | https://www.dummies.com/article/technology/software/microsoft-products/general-microsoft/microsoft-office-2019-ribbon-tabs-255433/ | Stable historical tab/group mapping (Home…View + dialog launchers Ctrl+D, Alt+Ctrl+Shift+S) |
| S8 | Perkins School for the Blind — Understanding the Ribbon (2022-10-28) | https://www.perkins.org/resource/understanding-ribbon-microsoft-word-screen-reader-activities/ | Group names as announced by screen readers (accessibility grouping truth) |
| S9 | CustomGuide — Word Options Dialog Box (tutorial) | https://www.customguide.com/course/word/word-options-dialog-box | Per-option prose descriptions (General/Display/Proofing/Save/Advanced roles; Set As Default font flow) |
| S10 | itsourcecode — MS Word Ribbon 2026 guide (2026-11-11) | https://itsourcecode.com/ms-word/ms-word-ribbon-how-to-use-ms-word-ribbon/ | 2026 ribbon surface incl. possible Copilot tab; Draw tab availability |
| S11 | SmartScope — M365 2611 build 20625.20262 rolled back (2026-12-25) | https://smartscope.blog/en/blog/microsoft-365-version-2611-build-20625-20262-rolled-2026/ | 2612 build 20729.20116 posted 2026-12-24; rollback status |
| S12 | M365 Archive — build numbers by channel | https://m365archive.com/versions/ | LTSC 2024 2409/17932.21216; channel cross-check |

## Standards & SDK references (normative for OOXML work; cited, re-verified before implementation)

| # | Source | URL | Used for |
|---|---|---|---|
| S13 | ECMA-376 Office Open XML (Parts 1–4) | https://www.ecma-international.org/publications-and-standards/standards/ecma-376/ | `AURAWORD_OOXML_COVERAGE.md` element/part semantics |
| S14 | ISO/IEC 29500-1 | ISO catalogue (paywalled norms; ECMA text used as the accessible identical edition) | Same as above |
| S15 | Microsoft Open XML SDK documentation | https://learn.microsoft.com/en-us/office/open-xml/ | Part/relationship/content-type rules, validation expectations |
| S16 | WordprocessingML element reference (w: namespace) | https://learn.microsoft.com/en-us/openspecs/office_standards/ms-docx/ | `AURAWORD_OOXML_COVERAGE.md` per-element behavior |

## Research method notes (what was NOT done)

- No installed Word in this environment → zero APP-class observations.
- No screenshots were taken; visual metrics in `WORD_VISUAL_SPEC.md` are
  DOC-class (from Microsoft's published screenshots/help imagery and
  documented UI conventions), explicitly not measured pixels.
- Search was targeted per subsystem (ribbon, shortcuts, options, versions)
  rather than exhaustive crawling; the catalog marks granularity honestly:
  command-level for ribbon tabs, button-level for Home/Insert/etc. as
  documented, option-level for Options categories where sources enumerate
  options, and "documented in prose" where they don't.
- Next research round (requires Windows + Word): repeat S1–S5 checks
  against the live app, capture the §4.1 screenshot set, and upgrade
  DOC → APP evidence per item.
