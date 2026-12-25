# AuraWord — матрица функций

Статусы: **Implemented** (реально работает и проверено вручную/сценарием Playwright, указано в Verification), **Partial**, **Planned**, **Unsupported**. Категории: A — Native Offline, B — OS/Browser Integrated, C — Cloud, D — Proprietary-limited.
Автоматические тесты: `npm test` (node:test + tsx, `tests/unit/` — DOCX prepare/augment, полный round-trip через html-to-docx+mammoth, mail merge, уравнения, диаграммы); проверки UI — ручные и сценарий `tests/ui/e2e.mjs` (Playwright, запускается вручную против `next start -p 3100`). Verification «E2E» = подтверждено этим сценарием; «Manual» = проверено вручную в браузере/кодом без автоматического теста; «—» = не проверялось. **Важно:** пометка «Manual» означает лишь, что функция реализована в коде и проходит типизацию/сборку; в браузере за эту сессию автоматически проверены только строки с пометкой «E2E» (и перечисленные в FINAL_REPORT отдельные проверки). Остальные строки — непроверенный код (в т. ч. Format Painter, диалоги Font/Paragraph/Page Setup, линейка, печать), статус «Implemented» для них означает «реализовано, но не верифицировано».

| ID | Feature | Pri | Location | Shortcut | Status | Cat | Undo | DOCX | Verification | Limitations |
|---|---|---|---|---|---|---|---|---|---|---|
| DOC-01 | New document | P0 | File → Create | — (Ctrl+N зарезервирован браузером) | Implemented | A | n/a | n/a | Manual | Один документ в окне, многооконности нет |
| DOC-02 | Open from storage | P0 | File → Open | Ctrl+O | Implemented | A | n/a | n/a | E2E (reload) | Хранилище — БД, не файловая система |
| DOC-03 | Import .docx | P0 | File → Open/Home | — | Implemented | A | n/a | через mammoth + предобработку OOXML | Unit (docxPrepare, round-trip) | Параметры страницы, колонтитулы, комментарии, сноски, ревизии и закладки импортируются (см. AURAWORD_DOCX_COMPATIBILITY.md) |
| DOC-04 | Save / Save As | P0 | File, QAT | Ctrl+S / Ctrl+Shift+S | Implemented | A | n/a | n/a | E2E | Сообщение «Сохранён» только после ответа сервера; ошибки показываются |
| DOC-05 | Unsaved-changes guard | P0 | New/Open/Close | — | Implemented | A | n/a | n/a | Manual | Также `beforeunload` |
| DOC-06 | Crash recovery | P0 | автоматически | — | Implemented | B | n/a | n/a | Manual | localStorage; один слот восстановления |
| DOC-07 | Autosave | P0 | Options → Save | — | Implemented | A | n/a | n/a | Manual | Только для уже сохранённых документов |
| DOC-08 | Version history | P4 | File → Info | — | Partial | A | n/a | n/a | Manual | Снимок при каждом ручном Save; восстановление версий нет, только список |
| ED-01 | Typing, Unicode, RU/EN | P0 | editor | — | Implemented | B | Да | да | E2E | IME — штатно через браузер, отдельно не тестировался |
| ED-02 | Selection, navigation | P0 | editor | Home/End/Ctrl+стрелки и т. д. | Implemented | B | n/a | n/a | Manual | Нативное поведение браузера |
| ED-03 | Undo / Redo | P0 | QAT | Ctrl+Z / Ctrl+Y | Implemented | A | — | n/a | E2E (typing) | Снимки до 300 шагов; ввод объединяется по паузе 400 мс |
| ED-04 | Copy/Cut/Paste, plain text paste | P0 | Home → Clipboard | Ctrl+C/X/V, Ctrl+Shift+V | Implemented | B | Да | n/a | Manual | Кнопка «Вставить» требует разрешения Clipboard API; HTML очищается от скриптов |
| ED-05 | Format Painter | P0 | Home → Clipboard | — | Partial | A | Да | да | Manual | Переносит шрифт/размер/цвет/B/I/U/S/sub/sup; не переносит параграфные свойства. Двойной клик — многократно, Esc — выход |
| FMT-01 | Bold/Italic/Underline/Strike/Sub/Sup | P0 | Home → Font | Ctrl+B/I/U, Ctrl+=, Ctrl+Shift+= | Implemented | A | Да | да | E2E (bold) | Промежуточное (mixed) состояние кнопок **не** показывается |
| FMT-02 | Font family & size (pt, custom) | P0 | Home → Font | — | Implemented | A | Да | да | E2E (size) | Список шрифтов фиксированный; наличие шрифта в ОС не проверяется |
| FMT-03 | Font color / highlight | P0 | Home → Font | — | Implemented | A | Да | частично | Manual | Палитра: тема/стандартные/последние/другие |
| FMT-04 | Underline styles | P0 | Home → Font | — | Partial | A | Да | нет | Manual | Стили в DOCX теряются |
| FMT-05 | Change case | P1 | Home → Font | — | Implemented | A | Да | да | Manual | |
| FMT-06 | Text effects (shadow, outline, small caps…) | P2 | Home → Font | — | Partial | A | Да | нет | Manual | Только CSS, в DOCX не сохраняются |
| FMT-07 | Clear formatting | P0 | Home → Font | — | Implemented | A | Да | n/a | Manual | |
| PAR-01 | Alignment | P0 | Home → Paragraph | Ctrl+L/E/R/J | Implemented | A | Да | да | Manual | |
| PAR-02 | Bulleted/numbered lists, formats | P0 | Home → Paragraph | — | Implemented | A | Да | да | E2E | Многоуровневость — вложенные списки (Tab); отдельной модели многоуровневой нумерации нет |
| PAR-03 | Indents, spacing, line spacing | P0 | Home / Paragraph dialog | — | Implemented | A | Да | частично | Manual | exact/multiple |
| PAR-04 | Shading, borders (paragraph) | P1 | Home → Paragraph | — | Implemented | A | Да | частично | Manual | Нет диалога «Границы и заливка» с выбором толщины/цвета |
| PAR-05 | Show/Hide ¶ | P0 | Home → Paragraph | Ctrl+Shift+8 | Implemented | A | n/a | n/a | Manual | Только знак абзаца |
| PAR-06 | Sort paragraphs | P1 | Home → Paragraph | — | Implemented | A | Да | да | Manual | |
| STY-01 | Style gallery (Normal…Heading 9, Title, Quote, Caption) | P1 | Home → Styles | — | Partial | A | Да | частично | E2E (Heading 1) | Заголовки 1–6 → h1–h6 (экспортируются как Heading), 7–9 — визуальные p.aw-h7..h9. Title/Subtitle/Caption/Quote — визуально + inline-стили при экспорте. Создание/изменение/наследование пользовательских стилей — **нет** |
| PG-01 | Page model: size, orientation, margins | P0 | Layout / Page Setup | — | Implemented | A | Да | да | E2E, Manual, Unit (import sectPr) | Единые настройки на документ (нет секций); при импорте DOCX размер/ориентация/поля/колонки берутся из sectPr |
| PG-02 | Pagination | P0 | editor | — | Partial | A | n/a | n/a | E2E (60 абзацев → 4 стр.) | Блоки (абзац/пункт списка/строка таблицы) переносятся целиком, если помещаются на страницу; блок длиннее страницы пересекает границу. Нет контроля висячих строк. Колонки: страницы приблизительно |
| PG-03 | Page break / blank page | P0 | Insert → Pages | Ctrl+Enter | Implemented | A | Да | да | Manual | |
| PG-04 | Header / footer / page numbers | P1 | Insert | — | Partial | A | Да | да | Manual | Одинаковые для всех страниц; нет «первая страница»/«чётные-нечётные», нет редактирования на странице |
| PG-05 | Columns | P1 | Layout | — | Partial | A | Да | нет (в экспорте не передаются) | Manual | 1–3 колонки (CSS) |
| PG-06 | Sections | P1 | — | — | Planned | A | — | — | — | Нет |
| PG-07 | Rulers | P1 | View | — | Partial | A | Да | n/a | Manual | Горизонтальная с маркерами отступов (перетаскивание); вертикальной нет |
| PG-08 | Print / PDF | P1 | File → Print/Export | Ctrl+P | Partial | B | n/a | n/a | Manual | Через системный диалог браузера; CSS `@page`, поля, колонтитулы (Chrome 131+). Предпросмотр — копия документа в Backstage |
| FIND-01 | Find / Replace / Replace all | P0 | Home → Editing | Ctrl+F / Ctrl+H | Implemented | A | Да | n/a | E2E | Регистр, целое слово, подсветка (CSS Highlight API), результаты в панели |
| FIND-02 | Navigation pane (headings, pages, results) | P1 | View | — | Implemented | A | Да (перемещение разделов) | n/a | Manual | |
| TBL-01 | Insert table (grid picker / dialog) | P1 | Insert | — | Implemented | A | Да | да | E2E | |
| TBL-02 | Row/column insert/delete | P1 | Table Layout | — | Implemented | A | Да | да | Manual | |
| TBL-03 | Merge / split cells | P1 | Table Layout | — | Implemented | A | Да | да (gridSpan) | E2E (merge, DOCX gridSpan) | Разделение только ранее объединённых |
| TBL-04 | Borders, shading, styles, banded rows | P1 | Table Design | — | Implemented | A | Да | частично | Manual | 4 стиля |
| TBL-05 | Cell size, autofit, alignment, sort | P1 | Table Layout | — | Implemented | A | Да | частично | Manual | Формулы, повтор заголовка, направление текста, разделение таблицы — нет |
| IMG-01 | Insert picture (png/jpg/gif/bmp/webp/svg) | P1 | Insert | — | Implemented | A | Да | да | Manual | Хранится как data-URL в документе |
| IMG-02 | Resize, aspect lock, rotate, wrap, alt text | P1 | Picture Format | — | Partial | A | Да | размер — да; остальное нет | Manual | Обтекание: в тексте/слева/справа/по центру. Обрезки, «за текстом», позиции — нет |
| OBJ-01 | Shapes (line, rectangle, callout) | P2 | Insert | — | Partial | A | Да | частично | Manual | Это стилизованные блоки, не векторные фигуры |
| OBJ-02 | Charts, SmartArt, Equations, WordArt, Ink | P2 | Insert | — | Partial | A | Да | частично | Unit (chart/equation) | Диаграммы — inline SVG (bar/line/pie) с данными в data-атрибуте; в DOCX экспортируются таблицей данных. Уравнения — линейная запись (^, _, /, √) в HTML; в DOCX — sup/sub и дробь текстом. SmartArt — редактируемые HTML-блок-схемы (процесс/орг./цикл). Нативных OOXML chart/OMML/SmartArt, WordArt и Ink — нет |
| REF-01 | Table of contents (headings 1–3, page numbers, update) | P2 | References | — | Partial | A | Да | да (поле TOC fldSimple вокруг кэшированных записей) | Unit (docxAugment TOC) | Номера страниц из приблизительной пагинации |
| REF-02 | Captions (auto number) | P2 | References | — | Partial | A | Да | да (как абзац) | Manual | Нет списка иллюстраций |
| REF-03 | Footnotes/endnotes; citations/bibliography/index | P2 | References | — | Partial | A | Да | сноски — да (footnotes.xml/endnotes.xml) | Unit (prepare/augment/round-trip) | Сноски и концевые сноски: вставка в курсор, автоматическая перенумерация, DOCX round-trip. Цитирование, библиография, индекс, список иллюстраций — **нет** |
| LNK-01 | Hyperlinks / bookmarks / cross-references | P1 | Insert, References | Ctrl+K | Partial | A | Да | ссылки — да; закладки при импорте — да | Manual | Диалог перекрёстной ссылки на заголовок/закладку/название/сноску вставляет внутреннюю ссылку (#id). Закладки при экспорте в DOCX как w:bookmarkStart не записываются |
| REV-01 | Comments: create, reply, resolve, delete | P3 | Review | — | Implemented | A | Частично (текст — да, карточки — нет) | да (comments.xml, round-trip) | E2E (create + reload), Unit (round-trip) | При экспорте ответы добавляются в текст комментария отдельными абзацами; при импорте восстанавливаются span.aw-comment + карточки |
| REV-02 | Track Changes | P3 | Review | Ctrl+Shift+E | Implemented | A | Да | да (w:ins/w:del) | Unit (round-trip) | Отслеживаются ввод текста и удаления (beforeinput → ins.aw-ins/del.aw-del с автором/датой); форматирование, вставка из буфера и разрывы абзацев — не отслеживаются. Принять/отклонить текущее и все — да. Сравнение/объединение документов и защита — нет |
| REV-03 | Spell check toggle | P2 | Review | — | Partial | B | n/a | n/a | Manual | Словарь браузера; грамматика, тезаурус — нет |
| REV-04 | Word count dialog | P0 | Status bar / Review | — | Implemented | A | n/a | n/a | Manual | |
| VIEW-01 | Zoom (slider, dialog, fit width/page, Ctrl+wheel) | P0 | View / status bar | — | Implemented | A | n/a | n/a | Manual | |
| VIEW-02 | Dark / light / system theme | P0 | View, Options | — | Implemented | A | n/a | n/a | E2E (persist) | Документ остаётся белым |
| VIEW-03 | Read mode, Web layout, Outline, Draft, Split, side-by-side | P1 | View | — | Partial | A | n/a | n/a | Manual (код) | Разметка, Чтение (только просмотр), Веб (непрерывный поток), Структура (только заголовки) — да. Draft, Split, side-by-side — нет |
| DSN-01 | Page color, watermark, page border, doc font, paragraph spacing, themes | P2 | Design | — | Partial | A | Да | шрифт/страница — да; фон/подложка — нет | Manual (код) | Темы документа — пресеты (шрифт по умолчанию + цвет заголовков), хранятся в page JSON. Фон/подложка в DOCX не передаются |
| UI-01 | Command search | P0 | Title bar | — | Implemented | A | n/a | n/a | Manual | Ищет по реестру команд |
| UI-02 | Quick Access Toolbar (customisable) | P0 | Title bar / Options | — | Partial | A | n/a | n/a | Manual | Иконки только для Save/Undo/Redo, остальные — текст |
| UI-03 | Backstage (Home/New/Open/Info/Save/Save As/Print/Export/Close/Options) | P0 | File | — | Partial | A | n/a | n/a | E2E (скриншот) | Нет Share, Account, Feedback; шаблоны — 4 встроенных |
| UI-04 | Options dialog | P0 | File → Options | — | Partial | A | n/a | n/a | E2E (тема, persist) | Те же 11 категорий, что в Word, но содержат только реально работающие параметры; остальные не реализованы |
| UI-05 | Context tabs: Table Design/Layout, Picture Format | P1 | after selection | — | Implemented | A | Да | — | E2E | Остальные контекстные вкладки отсутствуют |
| UI-06 | Dialogs: Font, Paragraph, Page Setup, Zoom, Link, Symbol, Watermark, Language, Header/Footer, Table | P1 | various | — | Implemented | A | Да | — | Manual (Font/Paragraph/PageSetup — код, не E2E) | Предпросмотр шрифта и страницы есть; Table Properties и Image Layout отдельных диалогов нет |
| UI-07 | Adaptive ribbon (compact groups at narrow widths) | P1 | — | — | Planned | A | — | — | — | Лента прокручивается по горизонтали, группы не сворачиваются |
| UI-08 | Tooltips, ARIA labels, focus ring, dialog focus trap | P1 | all | — | Partial | A | n/a | n/a | Manual | |
| X-01 | Draw tab (ink) | P2 | — | — | Planned | A | — | — | — | |
| X-02 | Mailings (mail merge, envelopes, labels) | P4 | Рассылки | — | Partial | A | n/a | n/a | Unit (mailmerge) | Слияние: шаблон с {{Поле}} + CSV (; или ,) → отдельный документ на строку в хранилище (макс. 200). Конверты и этикетки — нет |
| X-03 | Developer tab, macros/VBA, content controls, add-ins | P4 | — | — | Unsupported | D | — | — | — | |
| X-04 | Co-authoring, cloud sync, Share, Account | P4 | — | — | Unsupported | C | — | — | — | Нет облачного сервиса; кнопок Share/Profile нет |
| X-05 | Windows `.exe` на Rust, ZIP-релиз | — | — | — | **Partial** | B | — | — | — | Код оболочки v0 написан (2026-12-25), но в среде нет Rust-тулчейна: `.exe` не собран и не запускался. См. раздел ниже |

## Rust desktop (добавлено 2026-12-25)

Workspace: `Cargo.toml` + `crates/`. Все крейты — только `std` (офлайн-сборка). Статусы ниже — про код в репозитории; верификация Rust заблокирована отсутствием тулчейна в среде (подробно — `AURAWORD_REPAIR_PLAN.md` §6, `AURAWORD_TEST_PLAN.md`).

| Компонент | Содержание | Статус | Проверка |
|---|---|---|---|
| `auraword-model` | Структурная модель: секции, абзацы/таблицы, стили, комментарии, сноски, заменяемые объекты (chart/diagram/OMML/image с raw XML), preserved parts/rels/content-types | Implemented (код) | Unit-тесты написаны, не запускались (нет cargo) |
| `auraword-editor` | Выбор, транзакции, undo/redo, Track Changes (параграфный уровень), форматирование символов/абзацев | Implemented (код) | Unit-тесты написаны, не запускались |
| `auraword-layout` | Измерение (trait), перенос строк, пагинация, таблицы, keep-with-next | Implemented (код) | Unit-тесты написаны, не запускались |
| `auraword-ooxml` | ZIP (inflate/deflate), XML DOM, импорт DOCX (стили/комментарии/сноски/секции/таблицы/поля/гиперссылки/ревизии/объекты), экспорт с побайтовым сохранением неизвестных частей | Implemented (код) | Integration-тесты round-trip написаны, не запускались; открытие в Word/LibreOffice не проверялось |
| `auraword-desktop` | Нативное Win32-окно (FFI): GDI-рендер, ввод с клавиатуры, IME (committed string), DPI, светлая/тёмная тема из реестра, Ctrl+S/O/Z/Y, сохранение в DOCX | Partial (shell v0) | Не компилировался (нет тулчейна); мышь, диалоги файлов, Ribbon, печать — нет (см. `AURAWORD_KNOWN_LIMITATIONS.md`) |

Веб-приложение (строки выше) сохраняется как рабочая реализация и эталон до прохождения parity-gate (`AURAWORD_REPAIR_PLAN.md` §5).
