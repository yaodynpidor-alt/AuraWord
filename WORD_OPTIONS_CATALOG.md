# Word Options Catalog

File ▸ Options dialog of Word for Microsoft 365 for Windows. Categories
(DOC, S5): **General, Display, Proofing, Save, Language, Accessibility,
Advanced, Customize Ribbon, Quick Access Toolbar, Add-ins, Trust Center**
(11 in current builds; Accessibility category is newer). Each setting below
names the behavior it changes (prompt requirement §3.13). Evidence: DOC
[officials prose + training descriptions]. Settings marked † need APP-round
verification of exact label/default.

## General
- User Interface options: Office theme (Colorful/Dark Gray/Black/White/Use system setting), background pattern, show mini toolbar on selection, enable Live Preview, screen-tip style (show feature descriptions / names only / don't show), coalesce ribbon.
- Personalize: user name, initials (used for comments/revisions authorship).
- Startup options: open start screen when Word starts, show the document when opening Word (legacy behavior variants†).
- Web options button (Advanced ▸ Web Options lives here in some builds†).
- Store settings (roaming/AutoRecover-independent identity) toggles.

## Display
- Show these formatting marks always: tabs, spaces, paragraph marks, optional breaks, hidden text, text boundaries; Show all formatting marks. (→ on-screen ¶ display; Ctrl+Shift+8 master switch)
- Show document content: draw text box borders/gridlines, picture placeholders, smart tag markers, field shading (never/always/when selected), field codes vs results (Alt+F9), Bookmarks (show as [ ]/hidden), drawing canvas with background.
- Show measurement in units of: inch/cm/mm/pt/pica; character unit options for non-Latin scripts.
- Page display options: text boundaries, text-box vs canvas.
- Always show: clear formatting, formatting marks on.
- Printing options: print background colors/images, print document properties, print drawing objects (charts/pictures/shapes), print field codes, print hidden text, update fields before printing, update links before printing.
- Collapse the ribbon by default†.

## Proofing
- AutoCorrect Options button → 4 tabs (AutoCorrect entries list, AutoFormat as You Type, AutoFormat, Math AutoCorrect): two initial capitals, capitalize first letter of sentence/table cell, Tidy up after writing/typing, automatic bulleted/numbered lists, border lines, replace text as you type (entries table, exceptions), smart quotes, ordinals (1st), fractions, hyphen: dash conversion, "direct URL" hyperlink conversion, math symbols by name.
- When correcting spelling/grammar in Word: Ignore words in ALL CAPS†, ignore words containing numbers, ignore Internet/file addresses; custom dictionaries (edit/manage list), hide spelling errors in this document only, mark grammar errors as you type, check grammar with spelling, use contextual spelling, suggestions above/below, writing style (Conciseness/Formality/Clarity/… toggles in Editor).
- Editor behavior options (older: "writing style" grammar rules dialog).

## Save
- Save documents: Save files in this format (default save format dropdown: .docx/.doc/.odt/.rtf/.txt…), Save AutoRecover information every N minutes (1–120), Keep the last AutoRecovered version if I close without saving (≤4 days), default file location, default personal templates location.
- Offline editing options: copy remotely stored files to computer + update on save; server drafts location†.
- Preserve fidelity when sharing this document (per-document embed fonts, data merging†).
- Cache calendar items (Outlook-shared setting†).

## Language
- Choose display language (UI), Help language, ScreenTip language; "Set as Default" for Office languages.
- Editing languages list: add languages, "Set as Default" (changes proofing language for new text + dictionary defaults), proofing languages checkboxes (Dictionary/Thesaurus/Hyphenation available after install), Not in dictionary check†.
- Translation options (enable mini translator with blue screen tips, translate selected text).

## Accessibility (newer category)
- Accessibility checker status & reminders ("Keep accessibility checker on and receive reminders"), alt text authoring prompts ("Write alt text for me" AI features where licensed†), reading order/display aids†. Behavior: affects Reminders in status bar + prompts on insert.

## Advanced (subsections; the largest category)
Editing options: when selecting, select whole word; allow text to be dragged and dropped; confirm conversions at open; smart cut and paste (settings: paste within same doc adds spacing/paragraph-mark styles; paste between docs merge formatting; adjust sentence/word spacing); use smart quotes (Ctrl+'); auto keyboard switch/match font language; "Typing replaces selection"; overtype mode (Insert key behavior + status-bar toggle); allow Accented Letters in Uppercase; Suggestions from the main dictionary only; Show AutoCorrect options buttons; enable/disable automatic hyperlink creation.
Cut, copy, and paste: Paste within this document / Between documents / Between documents when style definitions conflict (Keep Source/Merge/Keep Text Only/Picture…), Insert/paste pictures as (Inline/Square…), Smart Cut and Paste settings button, Show Paste Options buttons on paste, Use smarter cut and paste.
Image size and quality: Default resolution (PPI) for new images; Do not compress images in file; Discard editing data (per document†).
Chart options (display of chart data labels†).
Display: show picture placeholders, show field codes instead of their results (overrides Alt+F9 default), always show clear formatting, show bookmarks, show smart tags (recognizers), show text boundaries, draw gridlines, field shading, units, "Show all formatting marks" jump.
Print: print in background, update fields/links before printing, print drawing objects, use draft quality, print selections only†, reverse print order (collate from last page).
Save (advanced): prompt before saving Normal template, create backup copy (.wbk), allow background saves, save form data as delimited text, save checked-out files to server/computer copy, embed fonts (embed only characters used / all) per document, data merge prompt, "Save smart tags as XML"† (legacy).
Compatibility options (per-document w:compat settings list — dozens of numbered flags; affects layout quirks for older Word versions).
Layout options: widow/orphan control default, keep following paragraphs together default†, use table cell margins default, tab stop default (0.5"), Snap objects to grid†, show gridlines, kerning for fonts below size.
Document content: smart tag recognizers toggles (dates, names, places… library), show smart tags.
General: confirm conversion at open, enable/disable "Provide feedback with sounds", update automatic links at open, mail recipient behavior, recent documents count (Options ▸ Advanced recent-docs spin exists in some builds†), "Enable background smart tags", Service options (online collaboration), Web Options button → Browser/Page/Encoding/Fonts/Pictures tabs (HTML save fidelity!).
Web Options dialog: General (browsers, monitor pixels), Browsers (encoding/target browser), Files (link/save behaviors), Pictures (VML vs standard), Encoding, Fonts (font substitution table for HTML).

## Customize Ribbon
- Choose commands from (Popular Commands / Commands Not in the Ribbon / All Commands / Macros / Office Menu): two-pane editor; main tabs and tool tabs checkboxes; New Tab, New Group, Rename, Remove; built-in groups locked (can add custom groups, cannot edit built-in group contents); Reset (reset tab / reset all customization); Import/Export customization (.exportedUI file).
- Behavior: changes apply immediately, persist per-user (roaming).

## Quick Access Toolbar
- Choose commands from list; add/remove/reorder; commands above/below ribbon; Touch/Mouse mode switch; "For all documents (default)" vs per-document customization; Reset default QAT.

## Add-ins
- Manage: COM Add-ins / Word Add-ins / Disabled Items / Automation servers — Go… dialogs; Active Application Add-ins / Inactive / Document-related / Disabled lists; Document Recovery add-in entries.

## Trust Center
- Trusted Publishers, Trusted Locations (add/remove paths, allow subfolders, network locations), Trusted Documents (clear list), Protected View (enable for Internet files / potentially unsafe locations / Outlook attachments), Add-in Catalog trust, Macro Settings (disable all macros with notification [default] / disable all except digitally signed / disable unsigned with notification / enable all — not recommended), ActiveX Settings (prompt without restrictions / safe for initialization with restrictions / disable all controls w/o notification except…), Message Bar (show warnings, never show if blocked), Privacy Options (sign-in optional data, send personal info for improved experience toggles, download diagnostic full/minimal), External Content (default prompt/block for linked data types, automatic update of links), File Block Settings (per-format internal restriction open/save — PDF/older formats), Protected View exceptions.

Defaults note: Microsoft publishes defaults only implicitly; exact default
checked-state of every Advanced checkbox requires the APP round (reading
the dialog) or the downloadable "Word default settings" references. This
catalog records *what each setting changes* (behavior), which is the
testable requirement; defaults get pinned in APP round and stored in
`WORD_VISUAL_SPEC.md`/settings fixtures.
