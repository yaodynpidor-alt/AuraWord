# Матрица паритета SmartArt с Microsoft Word Desktop

- **Дата:** 2026-12-29T17:47:19.601Z
- **Статус эталонов Word Desktop:** в текущей Linux-среде отсутствует Microsoft Word Desktop. Реальные эталонные DOCX/скриншоты из Word **отсутствуют** — ни один из 26 `word-mapped` макетов не объявлен проверенным в Word.
- **Честность `layoutXml`:** в `src/smartart/ooxml.ts` для `word-mapped` макетов явно указано, что определение является структурным приближением AuraWord и **не** верифицировано против `layoutDef`, созданного Word.
- **Честность UI:** в галерее SmartArt (`src/smartart/ui.tsx`) отображаются пометки «Сопоставлен с ID Word (не проверено в Word).» и «Пользовательский макет AuraWord.».

## 1. Сопоставленные с Word ID (26 макетов — NOT_TESTED в реальном Word)

| # | ID | Название | Категория | Назначенный `uniqueId` | Статус маппинга | Эталон Word | Приёмка |
|---:|---|---|---|---|---|---|---|
| 1 | `default` | Простой блочный список | `list` | `urn:microsoft.com/office/officeart/2005/8/layout/default` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 2 | `hList1` | Горизонтальный маркированный список | `list` | `urn:microsoft.com/office/officeart/2005/8/layout/hList1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 3 | `vList2` | Вертикальный маркированный список | `list` | `urn:microsoft.com/office/officeart/2005/8/layout/vList2` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 4 | `vList5` | Вертикальный блочный список | `list` | `urn:microsoft.com/office/officeart/2005/8/layout/vList5` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 5 | `list1` | Вертикальный список с рамками | `list` | `urn:microsoft.com/office/officeart/2005/8/layout/list1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 6 | `lProcess2` | Сгруппированный список | `list` | `urn:microsoft.com/office/officeart/2005/8/layout/lProcess2` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 7 | `LinedList` | Список с линиями | `list` | `urn:microsoft.com/office/officeart/2005/8/layout/LinedList` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 8 | `chevron2` | Вертикальный список шевронов | `list` | `urn:microsoft.com/office/officeart/2005/8/layout/chevron2` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 9 | `process1` | Простой процесс | `process` | `urn:microsoft.com/office/officeart/2005/8/layout/process1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 10 | `process2` | Вертикальный процесс | `process` | `urn:microsoft.com/office/officeart/2005/8/layout/process2` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 11 | `chevron1` | Простой процесс из шевронов | `process` | `urn:microsoft.com/office/officeart/2005/8/layout/chevron1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 12 | `hProcess9` | Непрерывный блочный процесс | `process` | `urn:microsoft.com/office/officeart/2005/8/layout/hProcess9` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 13 | `timeline` | Простая шкала времени | `process` | `urn:microsoft.com/office/officeart/2005/8/layout/hProcess11` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 14 | `stepUp` | Восходящий процесс | `process` | `urn:microsoft.com/office/officeart/2005/8/layout/StepUpProcess` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 15 | `cycle2` | Простой цикл | `cycle` | `urn:microsoft.com/office/officeart/2005/8/layout/cycle2` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 16 | `radial1` | Простая радиальная | `cycle` | `urn:microsoft.com/office/officeart/2005/8/layout/radial1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 17 | `orgChart1` | Организационная диаграмма | `hierarchy` | `urn:microsoft.com/office/officeart/2005/8/layout/orgChart1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 18 | `hierarchy1` | Иерархия | `hierarchy` | `urn:microsoft.com/office/officeart/2005/8/layout/hierarchy1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 19 | `hierH` | Горизонтальная иерархия | `hierarchy` | `urn:microsoft.com/office/officeart/2005/8/layout/hierarchy2` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 20 | `balance1` | Баланс | `relationship` | `urn:microsoft.com/office/officeart/2005/8/layout/balance1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 21 | `funnel1` | Воронка | `relationship` | `urn:microsoft.com/office/officeart/2005/8/layout/funnel1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 22 | `gear1` | Шестерёнки | `relationship` | `urn:microsoft.com/office/officeart/2005/8/layout/gear1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 23 | `venn1` | Простая диаграмма Венна | `relationship` | `urn:microsoft.com/office/officeart/2005/8/layout/venn1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 24 | `matrix3` | Простая матрица | `matrix` | `urn:microsoft.com/office/officeart/2005/8/layout/matrix3` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 25 | `matrix1` | Матрица с заголовком | `matrix` | `urn:microsoft.com/office/officeart/2005/8/layout/matrix1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |
| 26 | `pyramid1` | Простая пирамида | `pyramid` | `urn:microsoft.com/office/officeart/2005/8/layout/pyramid1` | `UNVERIFIED_IN_WORD` | `NOT_TESTED` | `NOT_ACCEPTED_UNVERIFIED_EXTERNAL` |

## 2. Пользовательские макеты AuraWord (52 макета — без прямого аналога в Word)

| # | ID | Название | Категория | `uniqueId` | Статус | Эталон Word | Классификация |
|---:|---|---|---|---|---|---|---|
| 1 | `tableList` | Табличный список | `list` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 2 | `stackedList` | Составной список | `list` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 3 | `sqAccent` | Список с квадратным акцентом | `list` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 4 | `trapList` | Список с трапециями | `list` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 5 | `vCurved` | Вертикальный изогнутый список | `list` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 6 | `altFlow` | Чередующийся поток | `process` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 7 | `closedChevron` | Замкнутый процесс из шевронов | `process` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 8 | `incArrows` | Процесс из возрастающих стрелок | `process` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 9 | `contArrow` | Непрерывный стрелочный процесс | `process` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 10 | `procArrows` | Процесс со стрелками | `process` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 11 | `timelineCircle` | Шкала времени с круглыми акцентами | `process` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 12 | `stepDown` | Нисходящий процесс | `process` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 13 | `snake1` | Простой изогнутый процесс | `process` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 14 | `snake2` | Повторяющийся изогнутый процесс | `process` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 15 | `equation1` | Простое уравнение | `process` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 16 | `equationV` | Вертикальное уравнение | `process` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 17 | `cycle1` | Текстовый цикл | `cycle` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 18 | `cycleBlock` | Блочный цикл | `cycle` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 19 | `cycleNon` | Ненаправленный цикл | `cycle` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 20 | `cycleCont` | Непрерывный цикл | `cycle` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 21 | `cycleMulti` | Разнонаправленный цикл | `cycle` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 22 | `cycleSeg` | Сегментированный цикл | `cycle` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 23 | `pie` | Составная круговая диаграмма | `cycle` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 24 | `radialDiv` | Расходящаяся радиальная | `cycle` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 25 | `radialVenn` | Радиальная диаграмма Венна | `cycle` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 26 | `orgNameTitle` | Организационная диаграмма с должностями | `hierarchy` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 27 | `orgHalf` | Организационная диаграмма с полукругами | `hierarchy` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 28 | `hierPic` | Иерархия с круглыми рисунками | `hierarchy` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 29 | `hierLabeled` | Иерархия с подписями уровней | `hierarchy` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 30 | `hierHOrg` | Горизонтальная организационная диаграмма | `hierarchy` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 31 | `hierHLab` | Горизонтальная иерархия с подписями | `hierarchy` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 32 | `hierMulti` | Горизонтальная многоуровневая иерархия | `hierarchy` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 33 | `arrOpp` | Противоположные стрелки | `relationship` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 34 | `arrConv` | Сходящиеся стрелки | `relationship` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 35 | `arrDiv` | Расходящиеся стрелки | `relationship` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 36 | `arrCounter` | Стрелки противовеса | `relationship` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 37 | `vennLinear` | Линейная диаграмма Венна | `relationship` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 38 | `vennStacked` | Вложенные круги (составной Венн) | `relationship` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 39 | `target1` | Простая мишень | `relationship` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 40 | `circleRel` | Круговая связь | `relationship` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 41 | `radialConv` | Сходящаяся радиальная | `relationship` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 42 | `matrix2` | Сетка | `matrix` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 43 | `matrixCycle` | Циклическая матрица | `matrix` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 44 | `pyramidInv` | Перевёрнутая пирамида | `pyramid` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 45 | `pyramidSeg` | Сегментированная пирамида | `pyramid` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 46 | `pyramidList` | Список-пирамида | `pyramid` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 47 | `picAccent` | Список с акцентными рисунками | `picture` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 48 | `picCaption` | Рисунки с подписями | `picture` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 49 | `picCaptionCircle` | Круглые рисунки с подписями | `picture` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 50 | `picBend` | Изогнутый список с рисунками | `picture` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 51 | `picCallout` | Круглый рисунок с выносками | `picture` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |
| 52 | `picTitled` | Рисунки с заголовками | `picture` | — | `NO_DIRECT_WORD_EQUIVALENT` | `N/A` | `CUSTOM_AURAWORD` |