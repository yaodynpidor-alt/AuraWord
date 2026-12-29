# Итоговый отчёт: AuraWord SmartArt Revamp

- **Дата:** 2026-12-29T17:47:19.601Z
- **Репозиторий / среда:** в рабочей директории отсутствует `.git` (`NO_GIT`); Rust (`cargo`) и внешние офисные приложения отсутствуют.
- **Область изменений:** только подсистема SmartArt (`src/smartart/*`, `src/docx.ts`, `src/docxRead.ts`, `scripts/smartart-opc-test.ts`, `docs/smartart/*`).

## Что реально исправлено в коде
1. **ECMA-376 OPC связи:** `drawingN.xml` теперь регистрируется в `word/diagrams/_rels/dataN.xml.rels` (а не в `document.xml.rels`); чтение `readPartRel` приоритетно использует `dataN.xml.rels` с fallback на старый формат.
2. **Привязка фигур к данным:** `dsp:sp/@modelId` основных фигур ссылается на соответствующий `dgm:pt/@modelId` в `dataN.xml`.
3. **Экспорт без мусорных плейсхолдеров:** добавлен `exportMode`, отфильтрованы пустые буллеты (`•  [Текст]` больше не попадает в DOCX `<a:t>`), убрана поддельная иконка-заглушка, в `hierPic` добавлен fallback с инициалами (`avatarInitials`).
4. **Исправления геометрии, порядка чтения и связей макетов:** `stackedList` (родитель сверху, карточка-подложка, clamp без выхода за границы), `process1` (змейка с разворотами), `process2`, `procArrows`, `chevron1`/`closedChevron`, `hierMulti` (ортогональные линии между столбцами), `arrConv`/`arrDiv` (шина ко всем карточкам в 2-колоночном режиме), `picCallout` (выносные линии), `radial*`/`circleRel` (лимит лучей без потери данных).
5. **Честные названия, лимиты и UX:** переименованы `pie` и `vennStacked`, настроены реальные `max` для `altFlow`, `stepUp`, `stepDown`, `equation1`, `equationV`, `chevron*`, `cycle*`, `venn*`, `pic*` и т.д. (скрытые узлы сохраняются в `data1.xml`), обновлены бейджи `word-mapped` («не проверено в Word»), добавлено удаление пустой строки в Text Pane по `Delete` (в дополнение к `Backspace`), добавлены `LAYOUT_ALIASES` и `migrateLayoutId()`.

## Результаты проверок (после финального исправления `stackedList`)
- `smartart-test.ts`: **12 294 / 12 294** (0 ошибок)
- `smartart-compat-test.ts`: **1 034 / 1 034** (0 ошибок)
- `smartart-format-test.ts`: **419 / 419** (0 ошибок)
- `smartart-roundtrip-test.ts`: **78 / 78** (0 ошибок)
- `smartart-opc-test.ts`: **164 / 164** (0 ошибок)
- `smartart-audit.ts --strict`: **EXIT 0** (`hard failures: 0`, `duplicate-geometry groups: 0`, `soft findings: 27`, `minFontLong<9: 16`)
- Реальный Chromium (`smartart-capture.ts`): **78 / 78** макетов (390 панелей), `oob = 0`, `overflow = 0`, `default >= 9px: 78/78`, `all 5 panels >= 9px: 48/78`

## Обновлённые документы
- [SMARTART_REVAMP_AUDIT.md](SMARTART_REVAMP_AUDIT.md) — 78 макетов, 4 критерия, решения KEEP/REDESIGN и миграция.
- [SMARTART_WORD_PARITY_MATRIX.md](SMARTART_WORD_PARITY_MATRIX.md) — 26 `word-mapped` (не проверено в Word) + 52 `custom-auraword`.
- [SMARTART_INTEROP_MATRIX.md](SMARTART_INTEROP_MATRIX.md) — OPC-фиксы + честная матрица `NOT_TESTED` по 5 внешним редакторам.
- [AW_SMARTART_78_REPORT.md](AW_SMARTART_78_REPORT.md) и [per-layout-results.json](per-layout-results.json) — свежие данные Chromium и аудита.

## Невыполненные внешние проверки и ограничения
- В Linux-контейнере отсутствуют **Microsoft Word Desktop, LibreOffice, ONLYOFFICE, Google Docs, Collabora** — все статусы внешней совместимости честно оставлены `NOT_TESTED`.
- Отсутствует `cargo` (Rust toolchain) — пересборка Rust/Tauri в этой среде невозможна.
- Известное замечание на стресс-панелях: у `cycleSeg` при 8 длинных RU-строках шрифт падает до `5.0px` (помечен `REDESIGN`).