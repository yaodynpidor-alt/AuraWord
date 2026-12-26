# AURAWORD_DOCX_COMPATIBILITY

Реализация: `src/docx/write.ts`, `src/docx/read.ts`. Проверка: `tests/docx.test.ts` (round-trip в jsdom), `tests/e2e*.mjs` (в реальном Chromium). **Открытие результата в Microsoft Word не проверялось** (Word недоступен в среде) — совместимость заявляется только на уровне соответствия схеме и повторного чтения самим AuraWord.

| Элемент OOXML | Чтение | Запись | Примечания |
|---|---|---|---|
| Абзацы, runs, `rPr` (шрифт, размер, b/i/u/strike, цвет, заливка, sub/sup, caps) | ✅ | ✅ | Подчёркивание: single/double/dotted/dash/wave |
| `pPr` (jc, ind, spacing, shd, keepNext, pageBreakBefore, pBdr top/bottom) | ✅ | ✅ | Рамки абзаца — только пара верх/низ |
| Стили (`styles.xml`), `basedOn`, `next`, docDefaults | ✅ | ✅ | Стили таблиц: Table Grid/Normal Table |
| Нумерация (`numbering.xml`), многоуровневые списки | ✅ | ✅ | bullet/decimal/letter/roman; отдельный abstractNum на список |
| Таблицы: `gridSpan`, `vMerge`, ширины, границы, заливка, `tblHeader`, высота строк, `vAlign`, направление текста | ✅ | ✅ | Стили оформления сохраняются как прямое форматирование |
| Изображения inline/anchor, `srcRect` (обрезка), поворот, обтекание square/top-bottom/behind/front | ✅ | ✅ | Tight/Through читаются как Square |
| Фигуры (`wps`, prstGeom rect/roundRect/ellipse/triangle/…), текст в фигуре | ✅ | ✅ | Не проверено в Word; прочие prst → rect + запись в «unsupported» |
| Диаграммы | 🟡 | 🟡 | Пишется картинка PNG + данные в `descr` (`AURAOBJ:`); при чтении файлов AuraWord диаграмма восстанавливается редактируемой; DrawingML-диаграммы Word не отображаются |
| SmartArt, WordArt, Ink | 🟡 | 🟡 | Как диаграммы (картинка + данные). Позиция чернил не сохраняется |
| Уравнения OMML (`m:f`, `m:rad`, `m:sSup/sSub/sSubSup`, `m:nary`, `m:d`, `m:m`, `m:acc`, `m:func`) | ✅ | ✅ | Прочие OMML-конструкции читаются как текст |
| Разделы (`sectPr`): размер, ориентация, поля, колонки, `titlePg`, `pgNumType`, тип | ✅ | ✅ | Только «следующая страница» в раскладке |
| Колонтитулы default/first/even, поля PAGE/NUMPAGES | ✅ | ✅ | Наследование «как в предыдущем» при чтении раскрывается копированием |
| Сноски/концевые сноски | ✅ | ✅ | |
| Комментарии, ответы, resolved (`commentsExtended`) | ✅ | ✅ | |
| Исправления `w:ins`/`w:del` (автор, дата) | ✅ | ✅ | `rPrChange`, `pPrChange`, `moveFrom/To` не поддержаны (записываются в unsupported) |
| Гиперссылки, закладки | ✅ | ✅ | Перекрёстная ссылка = внутренняя гиперссылка |
| Поля: PAGE, NUMPAGES, DATE, SEQ, MERGEFIELD, CITATION, REF… | ✅ | ✅ | Простые и сложные (`fldChar`); результат хранится как текст |
| Оглавление / библиография / указатель как блочные поля | ✅ | ✅ | Word обновит оглавление по `TOC \o "1-3" \h \z \u` |
| Свойства документа `core.xml`, `app.xml` | ✅ | ✅ | |
| Фон страницы `w:background` | ✅ | ✅ | |
| Водяной знак, рамки страницы, нумерация строк (отображение), эффекты текста | ❌ | ❌ | Не сохраняются |
| Content controls (`w:sdt`) | 🟡 | ❌ | Читается содержимое; пишется как обычный текст |
| Тема (`theme1.xml`), `fontTable`, `webSettings` | 🟡 | 🟡 | Сохраняются как есть при пересохранении файла, открытого в AuraWord |
| Неизвестные элементы | — | — | Не теряются молча: имена попадают в `doc.unsupported` и показываются в File → Info и в уведомлении при открытии; но **в файл не возвращаются** (кроме перечисленных частей) |
| VML (`w:pict`), OLE (`w:object`), DrawingML-диаграммы, SmartArt-диаграммы Word | ❌ | ❌ | Заменяются текстовой меткой «[unsupported …]» |
| Защита документа | ❌ | ❌ | Защита действует только внутри AuraWord |
