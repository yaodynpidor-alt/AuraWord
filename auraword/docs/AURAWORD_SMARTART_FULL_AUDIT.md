# AuraWord — полный аудит SmartArt

> Проверено: код `src/smartart/*` (model.ts, layouts.ts, ooxml.ts, render.ts, shapes.ts, useSmartArt.ts, ui.tsx, dom.ts), тесты `smartart-*.ts`, существующий отчёт `docs/AURAWORD_SMARTART_AUDIT.generated.md`. Дата источников Microsoft: проверено поиском в сессии. **Проверка в Microsoft Word Desktop не выполнялась (Word недоступен) — вся совместимость UNVERIFIED.**
> Связанные: [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md) · [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md) · [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md) · [TEST_MATRIX](AURAWORD_TEST_MATRIX.md) · [ARCHITECTURE_AUDIT](AURAWORD_ARCHITECTURE_AUDIT.md) · [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md)

## 1. Каталог
Эталон: страница Microsoft [Choose a SmartArt graphic](https://support.microsoft.com/en-us/office/graphics-visuals/choose-a-smartart-graphic) — галерея разделена на типы **All, List, Process, Cycle, Hierarchy, Relationship, Matrix, Pyramid, Picture, Office.com, Other** (Office.com — облачные; Other — пользовательские).

| Категория Word | Макетов в AuraWord | Идентификаторы AuraWord (`LayoutDef.id`) |
|---|---|---|
| List | 13 | default, hList1, vList2, vList5, list1, lProcess2, LinedList, tableList, stackedList, chevron2, sqAccent, trapList, vCurved |
| Process | 17 | process1, process2, altFlow, chevron1, closedChevron, hProcess9, incArrows, contArrow, procArrows, timeline, timelineCircle, stepUp, stepDown, snake1, snake2, equation1, equationV |
| Cycle | 11 | cycle2, cycle1, cycleBlock, cycleNon, cycleCont, cycleMulti, cycleSeg, pie, radial1, radialDiv, radialVenn |
| Hierarchy | 10 | orgChart1, hierarchy1, orgNameTitle, orgHalf, hierPic, hierLabeled, hierH, hierHOrg, hierHLab, hierMulti |
| Relationship | 13 | balance1, funnel1, gear1, arrOpp, arrConv, arrDiv, arrCounter, venn1, vennLinear, vennStacked, target1, circleRel, radialConv |
| Matrix | 4 | matrix3, matrix1, matrix2, matrixCycle |
| Pyramid | 4 | pyramid1, pyramidInv, pyramidSeg, pyramidList |
| Picture | 6 | picAccent, picCaption, picCaptionCircle, picBend, picCallout, picTitled |
| **Итого** | **78** | |

**Полнота каталога: неизвестна.** Число и список встроенных макетов Word в сессии получить не удалось (страница Microsoft перечисляет типы, но не полный список); утверждать «каталог полный» нельзя. По знанию автора Word содержит заметно больше макетов (особенно Picture и Relationship) — требуется сверка ([SA-001](AURAWORD_IMPLEMENTATION_PLAN.md#sa-001)).

## 2. Идентификаторы
* `layoutUrn(id)` (`ooxml.ts`): если у макета задан `wordId` → `urn:microsoft.com/office/officeart/2005/8/layout/<wordId>`, иначе **`urn:auraword/layout/<id>`**.
* **26 из 78** макетов имеют Word-идентификатор (подтверждено `smartart-format-test.ts`: «78 layouts, 26 with a Word uniqueId assigned (NOT verified in real Word)»). Остальные **52** получают собственный URN, который Word не знает как встроенный.
* Цвета и стили: `urn:microsoft.com/office/officeart/2005/8/colors/<ooxml>` и `/quickstyle/<ooxml>` — сопоставление через `schemeById(...).ooxml` / `styleById(...).ooxml`; значения не сверялись с эталонными файлами Word.
* **Риск:** Word при открытии использует `layoutDef` из файла (часть `layout{n}.xml`). Для 52 макетов с URN `urn:auraword/…` Word рассматривает макет как пользовательский; при смене макета в Word он не будет сопоставлен со встроенным.

## 3. Структура модели (`model.ts`)
`SAModel { v, uid, layout, colors, style, rtl, w, h, nodes: SANode[], imp?: SAImported }`.
`SANode { id, text, children[], fill, alpha, grad, line, lineW, dash, fx{shadow,glow,soft,reflection,bevel}, tx{…}, img, shape, asst }`.
* **Узлы/вложенность:** дерево произвольной глубины; ограничения по числу фигур первого уровня — `LayoutDef.min/max`.
* **Assistant:** флаг `asst` («Add Assistant»), только в layout'ах орг-диаграмм; пишется как `dgm:pt type="asst"`; отрисовка — отдельная «полоса» между родителем и обычными детьми.
* **Hanging layouts:** в каталоге нет макетов с названием/семантикой Word «Hanging» (есть горизонтальные иерархии `hierH*`). Соответствие не подтверждено → **MISSING/UNVERIFIED**.
* **Форматирование отдельных фигур:** заливка, прозрачность, градиент (2 стопа), линия/толщина/штрих, тень/свечение/мягкие края/отражение/фаска, текст, изменение формы (`shape`), рисунок (`img`).
* **RTL:** флаг `rtl` на уровне модели; в DrawingML — не сверялся.
* **Импорт Word-native:** `SAImported` хранит оригинальные части `data/layout/colors/quickStyle/drawing` и подпись `sig`; пока модель не изменена (`m.imp.sig === sigOf(m)`), **при сохранении записываются исходные части без изменений**. После правки — пересборка по собственным генераторам.

## 4. Экспорт и DrawingML (`ooxml.ts`, `docx.ts smartArtPart`)
Пишутся 5 частей: `data`, `layout`, `quickStyle`, `colors`, `drawing` (кэшированный рисунок, `dsp:drawing`) + отношения документа и `dataModelExt relId` на drawing; изображения фигур — в `word/media` с отношениями `word/diagrams/_rels/drawing{n}.xml.rels`; в документ встраивается `wp:inline` + `a:graphicData uri=…/diagram` (`dgm:relIds`).
* Тесты (`smartart-format-test.ts`, 419 проверок) проверяют: наличие частей, content types, relationships, uniqueId, ссылки; (`smartart-compat-test.ts`, 706) — совместимость структур и ограничения; (`smartart-test.ts`, 12 708) — геометрические инварианты всех 78 макетов (перекрытия, границы, шрифты).
* **Что НЕ доказано:** что Word откроет файл без «восстановления», что Word после пересчёта сохранит вид, что `drawing`-кэш корректен для всех макетов.

## 5. Обнаруженные проблемы
| ID | Проблема | Серьёзность | Задача |
|---|---|---|---|
| SA-P1 | `layoutDef` — **приблизительный**: из 78 макетов различных тел `layoutDef` только **44** (`smartart-compat-test`: «distinct layoutDef bodies: 44 of 78»; семейства алгоритмов snake=25 lin=17 cycle=18 hier=10 matrix=4 pyra=4). Word при пересчёте по такому layoutDef даст вид, отличный от AuraWord | Высокая | [SA-001](AURAWORD_IMPLEMENTATION_PLAN.md#sa-001) |
| SA-P2 | 52 макета с URN `urn:auraword/…` | Высокая | SA-001 |
| SA-P3 | Каталог не сверен с Word | Высокая | SA-001 |
| SA-P4 | Совместимость с Word не проверена ни разу (нет Word) | Высокая | [SA-002](AURAWORD_IMPLEMENTATION_PLAN.md#sa-002), [TEST-001](AURAWORD_IMPLEMENTATION_PLAN.md#test-001) |
| SA-P5 | Отчёт `AURAWORD_SMARTART_AUDIT.generated.md` фиксирует предупреждения читаемости: текст < 9 px в ряде макетов (например `vList5`, `list1`, `process1`, `chevron1`…), перекрытия фигур при max-числе узлов, переполнение текста при длинных подписях | Средняя | [SA-003](AURAWORD_IMPLEMENTATION_PLAN.md#sa-003) |
| SA-P6 | Text pane (область текста): повышение/понижение/перемещение узлов реализованы в UI; полнота относительно Word (режим «hidden text», лимиты, горячие клавиши) не сверена | Средняя | SA-003 |
| SA-P7 | RTL, рисунки (Picture-макеты), порядок слоёв в `drawing` не сверены | Средняя | [SA-004](AURAWORD_IMPLEMENTATION_PLAN.md#sa-004) |
| SA-P8 | Сохранение скрытого текста (`dgm:pt` без фигуры, Word «текст за пределами лимита») — в модели нет понятия скрытого узла; для Word-native файлов спасает только неизменённый путь `imp` | Средняя | SA-003 |
| SA-P9 | Привязка к обтеканию: SmartArt всегда `wp:inline` или anchor по `data-wrap`; параметры anchor не проверялись в Word | Низкая | [PIC-002](AURAWORD_IMPLEMENTATION_PLAN.md#pic-002) |

## 6. Исправления в этой сессии
Изменений в SmartArt-коде **нет** — вместо этого честно зафиксированы ограничения. Регрессия: все три smartart-набора по-прежнему проходят (12 708 / 706 / 419 проверок, 0 сбоев). Фиксируется важный вывод: зелёный `smartart-compat-test` доказывает самосогласованность, а не совместимость с Word.

## 7. Не входит в критерии (по условию задачи)
«Convert to Shapes» и анимация SmartArt — не стандартные функции SmartArt Word Desktop.

## 8. Как доказать совместимость (протокол, не выполнялся)
1. Сгенерировать DOCX по одному на макет (78 файлов) → открыть в Word Desktop → зафиксировать: открылся ли без восстановления, вид после «Reset Graphic».
2. Word → DOCX (по одному встроенному макету каждой категории) → AuraWord → сохранить без изменений → открыть в Word: части должны быть байтово равны (`imp`).
3. Править текст в AuraWord → сохранить → открыть в Word → «Reset Graphic» → сравнить геометрию.
Результат каждого шага до выполнения — **UNVERIFIED**.
