# Word Target Environment

Date of research: **2026-12-25** (this document). All dates below are
publication/release dates of the sources, or the access date 2026-12-25.

## 1. Target product (fixed for this project)

| Attribute | Value | Source |
|---|---|---|
| Product | Microsoft Word for Windows Desktop, Microsoft 365 Apps | Microsoft Learn update history [1] |
| Channel | **Current Channel** (stable) | [1] |
| Version (current stable on 2026-12-25) | **2611** | [1] |
| Build (current stable on 2026-12-25) | **20625.20254**, released 2026-12-18 (available 2026-11-17) | [1] |
| Next version already posted | 2612, build 20729.20116 (2026-12-24, via secondary reporting [2]); Current Channel (Preview) 2612 builds listed on Learn [3] | [2][3] |
| Superseded/rolled-back build | 20625.20262 was posted 2026-12-21 and marked "Rolled back" [2] — **not** a target | [2] |
| Monthly Enterprise Channel (same date) | 2611 (20625.20254), end of service 2027-03-09 | [1] |
| Semi-Annual Enterprise Channel | 2611 (20625.20254) as Semi-Annual build track | [1] |
| Office LTSC 2024 (perpetual, for difference matrix) | Version 2409, build 17932.21216 (2026-12-08) | [4] |

[1] https://learn.microsoft.com/en-us/officeupdates/update-history-microsoft365-apps-by-date
[2] https://smartscope.blog/en/blog/microsoft-365-version-2611-build-20625-20262-rolled-2026/ (secondary; cross-checked against [1] existence of 2611/2612 builds)
[3] https://learn.microsoft.com/en-us/officeupdates/update-history-current-channel-preview
[4] https://m365archive.com/versions/ (secondary aggregator of Microsoft release data)

**Design target frozen as: Word for Microsoft 365 for Windows, Current
Channel, version 2611.** The 2612 rollout does not change the ribbon/command
surface relevant to this catalog; when 2612 becomes the stable Current build
the catalog must be re-validated against its release notes (tracked as a
research gap, §6).

## 2. Research environment (this sandbox)

| Attribute | Value |
|---|---|
| Host OS available to the agent | Linux sandbox (no Windows) |
| Installed Microsoft Word | **None. No live-app inspection was possible.** |
| Screen / DPI of this environment | Not applicable (headless text/tools only) |
| Browser | None available in sandbox (Playwright/Chromium absent); web research performed via search + page fetch tools |
| Network | Search/fetch tools + github.com endpoints; arbitrary downloads blocked |
| Rust toolchain | **Absent** (`cargo`/`rustc` not found; rustup unfetchable) — see AURAWORD_TEST_PLAN.md |
| Node.js | Present; web suite runs (13/13 on 2026-12-25) |

Consequence: every behavioral statement in the catalogs is marked
**DOC** (documented by Microsoft or reputable secondary sources) vs
**APP** (observed in the running application). In this research round,
**everything is DOC**; nothing is APP-verified. This is stated per-document
and must not be upgraded retroactively.

## 3. Reference environment for future APP verification (to be recorded then)

When a Windows machine with Word is available, record here before any
measurement: Word version/build/channel (File ▸ Account ▸ About Word),
bitness (32/64-bit), Windows edition + build, UI language, proofing
languages, display resolution and Windows scaling %, sign-in state,
license/subscription (Microsoft 365 Apps vs LTSC vs perpetual), connected
services (OneDrive/SharePoint availability), and whether Copilot/connected
experiences are enabled — because ribbon surface differs with them
(e.g. a Copilot tab appears in some 2026 builds [5]).

[5] https://itsourcecode.com/ms-word/ms-word-ribbon-how-to-use-ms-word-ribbon/ (secondary, 2026-11-11)

## 4. Platform-difference policy

- **Primary spec:** Word for Microsoft 365 for Windows (this document).
- **Difference matrices** (recorded where sources state them, never merged
  into the primary spec): Word for the web (reduced ribbon, no local file
  system/VBA/precise print), Word for Mac (Cmd-based shortcuts, different
  dialog layout, no COM add-ins), Office LTSC 2024 (no Microsoft 365
  cloud features, slower feature cadence), Office 2019/2021 perpetual.
- Platform-limited items are tagged `PLATFORM_LIMITED` in the parity matrix
  with the exact limitation.

## 5. What "target" does not include

- Microsoft 365 cloud services behavior (co-authoring presence, online
  templates/stock media, dictation service, Editor cloud grammar) —
  cataloged separately as service-dependent (§3.11/§3.9 of the master
  prompt) and **not** simulated locally.
- VBA execution environment. `.docm` handling is preservation-only.
- Any reverse-engineered internal implementation detail of Word. Only
  publicly documented behavior and the OOXML standard are used.

## 6. Open research gaps (honest list)

1. No first-hand screenshots or pixel measurements of the current build —
   visual spec (`WORD_VISUAL_SPEC.md`) is built from Microsoft's own
   published screenshots/descriptions and clearly-labeled typical metrics;
   APP measurement pending a Windows+Word machine.
2. Build 2612 (Current, from 2026-12-24) feature deltas not yet enumerated
   command-by-command; release notes to be diffed at next research round.
3. Some dialog option-level details (e.g. every Advanced ▸ Layout checkbox
   label) are documented from secondary training sources where Microsoft's
   pages describe behavior only in prose; flagged `DOC-2` (secondary) in
   `WORD_OPTIONS_CATALOG.md`.
4. Localized (non-English) command names: catalog uses English (US) names —
   Word's canonical reference; Russian UI names exist in the web app
   already but are out of scope for the target spec.
