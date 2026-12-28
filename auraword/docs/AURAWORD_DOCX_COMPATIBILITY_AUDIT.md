# AuraWord — аудит совместимости DOCX / OOXML

> Метод: чтение `docxRead.ts` / `docxWrite.ts` / `docx.ts` / `opcKeep.ts` / `comments.ts`, `grep` по обращениям к частям, запуск тестов. Стандарты: [ECMA-376](https://ecma-international.org/publications-and-standards/standards/ecma-376/) (5-е издание: Part 1 2016, Part 2 OPC 2021, Part 3 MCE 2015, Part 4 2016); расширения Word — [MS-DOCX](https://learn.microsoft.com/en-us/openspecs/office_standards/ms-docx/a396bd32-6b3a-419a-b2d5-b01a8dec35b7). **Проверка в Microsoft Word Desktop не выполнялась; XSD-валидация не выполнялась (нет xmllint, не подключена к CI).** Все «OK» ниже = «круговой путь AuraWord и структурные проверки».
> Связанные: [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md) · [ARCHITECTURE_AUDIT](AURAWORD_ARCHITECTURE_AUDIT.md) · [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md) · [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md) · [TEST_MATRIX](AURAWORD_TEST_MATRIX.md) · [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md)

## 1. Общая политика
* Экспорт — нативный WordprocessingML (altChunk-экспорт удалён из приложения; `buildDocxLegacy` оставлен только для старых тестов). При сбое записи — ошибка, а не тихая деградация.
* **Импорт**: нативный читатель; при исключении — **запасной путь mammoth, который молча теряет форматирование** ([DOCX-006](AURAWORD_IMPLEMENTATION_PLAN.md#docx-006)).
* **Неизвестные части**: самодостаточные части сохраняются (DOCX-001, ниже), остальные — **явно перечисляются пользователю при открытии**; сообщение «сохранено с потерями» при записи.

## 2. Части пакета (OPC)
| Часть | Чтение | Запись | Сохранение при Open→Save | Ограничения |
|---|---|---|---|---|
| `[Content_Types].xml` | разбирается для сохранения частей | генерируется заново (+ Override для сохранённых/комментариев) | пересобирается | Default для медиа по используемым расширениям |
| `_rels/.rels` | custom-properties | officeDocument, core, app + `rIdK*` для сохранённых | сохранённые связи переносятся | |
| `word/document.xml` | абзацы, runs, таблицы, списки, рисунки, гиперссылки, закладки, комментарии, `w:ins`/`w:del`, сноски, OMML, wps/wpg, SmartArt | то же | пересобирается из DOM | `w:pict`/`w:object` → «unsupported» (считается и сообщается); `mc:AlternateContent` читается только как DrawingML-фигура |
| `word/styles.xml` | обращение единичное (читаются имена стилей для заголовков/списков; полнота **не аудирована**) | **фиксированный `STYLES_XML`** | **стили источника НЕ сохраняются** | пользовательские стили Word теряются ([DOCX-003](AURAWORD_IMPLEMENTATION_PLAN.md#docx-003)) |
| `word/numbering.xml` | да (списки) | цикл decimal/lowerLetter/lowerRoman + bullets | пересобирается | `abstractNum` из Word приводятся к 3 уровням цикла ([HOME-006](AURAWORD_IMPLEMENTATION_PLAN.md#home-006)) |
| `word/settings.xml` | **не читается** (0 обращений) | фиксированный (`defaultTabStop`, `characterSpacingControl`, `footnotePr/endnotePr`, `compat 15`, `displayBackgroundShape` при цвете страницы) | **теряется** (в т.ч. `documentProtection`, `trackRevisions`, `evenAndOddHeaders`, `compat`) | DOCX-003, [REV-003](AURAWORD_IMPLEMENTATION_PLAN.md#rev-003) |
| `word/header*.xml`, `footer*.xml` | **только `default`** | один `default` | first/even колонтитулы **теряются** | [SECT-002](AURAWORD_IMPLEMENTATION_PLAN.md#sect-002) |
| `word/footnotes.xml`, `endnotes.xml` | да | да (separator/continuationSeparator) | пересобирается | позиция «внизу страницы» — не по компоновке |
| `word/comments.xml`, `commentsExtended.xml` | **да (DOCX-002)** | **да** | пересобирается | `commentsIds/commentsExtensible` (Word 365) не пишутся и **теряются**; ответы — через `commentsExtended`; без неё ответы показываются отдельными комментариями |
| `word/theme/theme1.xml` | сохраняется | не создаётся | **сохраняется без изменений** (DOCX-001) | темы не применяются ([DESIGN-001](AURAWORD_IMPLEMENTATION_PLAN.md#design-001)) |
| `word/fontTable.xml`, `webSettings.xml`, `people.xml`, `glossary/*` | сохраняются | — | **сохраняются** | |
| `customXml/*` (+ itemProps, `_rels`) | сохраняется транзитивно | — | **сохраняется** | привязка `w:dataBinding` не работает ([DEV-003](AURAWORD_IMPLEMENTATION_PLAN.md#dev-003)) |
| `docProps/core.xml`, `app.xml` | да | да | пересобираются | `app.xml`: Pages/Words/Characters/Lines — приблизительные |
| `docProps/custom.xml` | сохраняется | — | **сохраняется** | не редактируется ([FILE-011](AURAWORD_IMPLEMENTATION_PLAN.md#file-011)) |
| `word/media/*` | используется при чтении рисунков | пишутся по использованию | пересобираются | форматы: определяются по data-URL; EMF/WMF/TIFF не проверялись |
| `word/diagrams/*` | SmartArt | SmartArt | неизменённый Word-SmartArt — **байт-в-байт** (`imp`) | см. [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md) |
| `word/charts/*`, `embeddings/*`, `activeX/*`, `ink/*` | **не читаются** | — | **теряются** (перечисляются пользователю) | [CHART-001](AURAWORD_IMPLEMENTATION_PLAN.md#chart-001), [DOCX-004](AURAWORD_IMPLEMENTATION_PLAN.md#docx-004) |
| `word/vbaProject.bin` (.docm) | **не читается** | — | **теряется** (сообщается как «макросы») | политика: VBA не поддерживается ([DEV-004](AURAWORD_IMPLEMENTATION_PLAN.md#dev-004)) |
| `word/printerSettings/*`, `docProps/thumbnail` | — | — | теряются (безопасно) | |
| `word/people.xml` и прочие неизвестные `word/*` | если связаны с документом допустимыми типами — сохраняются; иначе перечисляются | | | allowlist типов связей в `opcKeep.ts` |

Политика сохранения (`opcKeep.ts`): разрешённые типы связей — `custom-properties` (корень); `theme`, `fontTable`, `webSettings`, `customXml`, `people`, `glossaryDocument` (документ); транзитивно по `.rels` сохранённых частей; content type берётся из исходного пакета (Override или Default); части, которые AuraWord пересоздаёт, никогда не перезаписываются.

## 3. Разметка WordprocessingML
| Область | Импорт | Экспорт | Тесты | Ограничения |
|---|---|---|---|---|
| Абзацы/runs/форматирование | b,i,u,strike,sub/sup,color,shd/highlight,sz,rFonts,caps/smallCaps | то же | docx-format (18) | двойное зачёркивание, виды подчёркивания, spacing/scale/kern/position не поддержаны |
| Абзацные свойства | jc, ind, spacing, bidi, pBdr, shd, keepNext/keepLines/pageBreakBefore, widowControl | то же | docx-format | `tabs` пишутся (2 обращения), читаются — **нет**; `outlineLvl`, `contextualSpacing` отсутствуют |
| Списки | numPr → ol/ul, уровни, start | numbering.xml | docx-roundtrip (54) | 3-уровневый цикл форматов |
| Таблицы | gridSpan, vMerge, shd, ширины, valign | tblGrid, gridSpan, vMerge, `cantSplit` | docx-roundtrip | **нет tblStylePr/tblLook/tblHeader**; единственный стиль `TableGrid`; вложенные таблицы не аудировались |
| Изображения | wp:inline, wp:anchor (чтение — как inline/shape), extent, descr | **только wp:inline** | docx-roundtrip | нет crop (`a:srcRect`), эффектов, wrapTight/Through/TopAndBottom |
| Гиперссылки/закладки | `w:hyperlink` r:id/anchor, `bookmarkStart` (DOCX-005) | то же; имя закладки → `bmName` (≤40, буквы/цифры/_ ) | pagesetup (15) | якоря заголовков (TOC `#h-…`) закладок не получают; `bookmarkEnd` в чтении игнорируется (закладка — точка, не диапазон) |
| Поля | `fldSimple` + сложные (`fldChar` — **только в колонтитулах** через `fields.ts`) | PAGE, NUMPAGES, SECTION, SECTIONPAGES, DATE, TIME, FILENAME, TITLE, AUTHOR, SAVEDATE, CREATEDATE, SUBJECT, KEYWORDS, COMMENTS (колонтитулы) | fields-test | в теле читается только кэш текста (0 обращений к `fldChar` в `docxRead.ts`); TOC/REF/SEQ/MERGEFIELD не поддержаны ([REF-001](AURAWORD_IMPLEMENTATION_PLAN.md#ref-001)) |
| Комментарии | да, диапазоны + ответы + resolved | да | comments (29) | нет `w15:person`/`commentsIds`; мультиабзацные тексты — как абзацы без форматирования |
| Исправления | `w:ins`/`w:del` → `<ins/del class=tc>` | `w:ins`/`w:del` (id, author=**AuraWord**, date=сейчас) | docx-roundtrip | автор/дата источника **не сохраняются**; нет `rPrChange/pPrChange/moveFrom/moveTo/tblPrChange` (0 обращений) |
| Разделы | **последний** `sectPr`: pgSz, pgMar, cols(num≤3), pgBorders, lnNumType, background | один `sectPr` в конце | pagesetup | **нет** нескольких разделов, типов разрывов, `titlePg`, `pgNumType`, `vAlign`, `textDirection` ([SECT-001](AURAWORD_IMPLEMENTATION_PLAN.md#sect-001)) |
| Content controls | `w:sdt` → содержимое как обычный текст | **не пишутся** | — | теряются тег/заголовок/тип ([DEV-001](AURAWORD_IMPLEMENTATION_PLAN.md#dev-001)) |
| Формулы | `m:oMath`/`m:oMathPara` → AST, нераспознанное — сырой OMML | OMML | math-test | сверка с Word не проводилась |
| Фигуры/WordArt/группы | wps/wpg, AlternateContent | wps/wpg (+ 3D `scene3d/sp3d`) | shapes-docx | нет adj-маркеров, VML-фигур (`w:pict`) |
| Диаграммы (ChartML) | нет | нет | — | **MISSING**, части теряются и перечисляются |
| Встроенные объекты (OLE) | нет | нет | — | теряются |

## 4. Исправления совместимости в этой сессии
| ID | Что | Доказательство |
|---|---|---|
| DOCX-001 | Сохранение theme/fontTable/webSettings/customXml/custom.xml/people/glossary + отчёт о потерях | `opc-keep-test.ts` (29): байтовое равенство, content types, relationships, нет висячих ссылок, идемпотентность |
| DOCX-002 | `comments.xml` + `commentsExtended.xml` + якоря диапазонов | `comments-test.ts` (29); схема `CT_CommentEx` (paraId/paraIdParent/done) сверена со страницей MS-DOCX |
| DOCX-005 | `w:cols num`, `w:background` + `displayBackgroundShape`, `w:pgBorders`, `w:lnNumType`, закладки, Unicode-идентификаторы | `pagesetup-test.ts` (15): порядок элементов `sectPr` по схеме |

Регрессия, найденная и устранённая в ходе работы: изменение формата ссылок на закладки сломало `docx-roundtrip` («hyperlinks restored»); исправлено в коде (префикс `bm-` только при наличии закладки с таким именем), тест **не менялся**.

## 5. Точные ограничения (кратко)
**Импорт:** один раздел; колонтитулы default; стили/настройки источника игнорируются; поля тела — как текст; `w:pict`/OLE/диаграммы — потери с отчётом; автор/дата ревизий не читаются.
**Экспорт:** фиксированные стили/настройки; один `sectPr`; изображения только inline; одна форма таблицы; ревизии с автором «AuraWord»; нет `w:sdt`, нет TOC-поля, нет `w:tabs`-чтения.
**Не проверено:** открытие в Word (все объекты), XSD-валидность, поведение при повреждённых/мутированных пакетах сверх проверок Zip Slip/Zip Bomb (Rust).

## 6. Тестовые документы
Автогенерируемые тестом: `docs/qa-2026/format-sample.docx`, `roundtrip-sample.docx` (из прежних сессий) и временные пакеты в `scripts/*-test.ts`. Файлов, созданных в Word, в репозитории **нет**; «Word-подобные» пакеты в `opc-keep-test.ts` собраны вручную из пакета AuraWord и **не являются файлами Word**.
