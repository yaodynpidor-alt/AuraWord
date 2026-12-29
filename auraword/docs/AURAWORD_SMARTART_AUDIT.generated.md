# SmartArt: автоматический геометрический аудит (AW-006, сгенерировано scripts/smartart-audit.ts)

Проверяется геометрия `resolve()` (SVG-модель) и OOXML-части (`dataN.xml`, `layoutN.xml`, `drawingN.xml`) во ВСЕХ сценариях: `min`, `mid`, `max`, средний RU, длинный RU (`max long`), немецкий составной текст (DE), пустой текст и вложенность. Порог читаемости: **≥ 9 px** во всех сценариях (в т.ч. `max long`, `medium-ru`, `long-de`). Это НЕ проверка в Microsoft Word Desktop (она отмечена `NOT TESTED` до запуска на Windows/Word).

- Макетов всего: **78** (с сопоставлением `wordId`: **26**, пользовательских AuraWord: **52**).
- Макетов с дефектами: **20**; без дефектов в модели: **58**.
- Макетов с `minFontLong < 9 px`: **18**.
- Допустимое пересечение фигур (поимённо): venn1, vennLinear, vennStacked, radialVenn, target1.
- Геометрически совпадающих групп (при 3 узлах): нет.

| Категория | Макет (id) | Фигур (мин–макс) | Шрифт мин (коротк./ср./длин./DE) | Мед./макс. | Стр. | Зап. | Дефекты | Результат |
|---|---|---|---|---|---|---|---|---|
| list | Простой блочный список (`default`) | 1–99 | 29.1/26/11.6/12 px | 26/32 | 5 | 96% | — | OK (модель) |
| list | Горизонтальный маркированный список (`hList1`) | 1–99 | 18/19.6/11.6/12.6 px | 19.3/32 | 4 | 92% | — | OK (модель) |
| list | Вертикальный маркированный список (`vList2`) | 1–99 | 9.8/18.9/13.9/17.4 px | 18.1/26.1 | 3 | 75% | — | OK (модель) |
| list | Вертикальный блочный список (`vList5`) | 1–99 | 12.5/18/10.1/12 px | 18/32 | 3 | 88% | — | OK (модель) |
| list | Вертикальный список с рамками (`list1`) | 1–99 | 11.7/11.7/9.7/10.7 px | 11.7/18 | 3 | 100% | — | OK (модель) |
| list | Сгруппированный список (`lProcess2`) | 1–99 | 13.3/13.1/10.1/11.6 px | 15.3/32 | 3 | 88% | — | OK (модель) |
| list | Список с линиями (`LinedList`) | 1–99 | 15.3/13.2/10.2/12.2 px | 15.3/21.7 | 4 | 0% | — | OK (модель) |
| list | Табличный список (`tableList`) | 1–99 | 13/19.4/10.9/12.4 px | 15.5/27.9 | 4 | 88% | — | OK (модель) |
| list | Составной список (`stackedList`) | 1–99 | 13/19.9/11.4/12.9 px | 15.5/27.9 | 4 | 88% | — | OK (модель) |
| list | Вертикальный список шевронов (`chevron2`) | 1–99 | 12.5/15.7/9.8/12.7 px | 16.3/25.2 | 3 | 88% | — | OK (модель) |
| list | Список с квадратным акцентом (`sqAccent`) | 1–99 | 10/20.2/13.3/17.7 px | 17.7/21.7 | 4 | 91% | — | OK (модель) |
| list | Список с трапециями (`trapList`) | 1–99 | 18/22.5/13/10.5 px | 20.9/32 | 5 | 86% | — | OK (модель) |
| list | Вертикальный изогнутый список (`vCurved`) | 1–99 | 19.4/20.2/11.9/14.7 px | 19.4/21.7 | 3 | 75% | — | OK (модель) |
| process | Простой процесс (`process1`) | 1–99 | 16/17.5/12.5/11.5 px | 17.5/32 | 5 | 72% | — | OK (модель) |
| process | Вертикальный процесс (`process2`) | 1–99 | 14.5/27.5/14.4/19 px | 19/31.7 | 4 | 80% | — | OK (модель) |
| process | Чередующийся поток (`altFlow`) | 1–99 | 13/18/10/12 px | 18/32 | 6 | 56% | — | OK (модель) |
| process | Простой процесс из шевронов (`chevron1`) | 1–99 | 18/15/12/10 px | 18/32 | 5 | 86% | — | OK (модель) |
| process | Замкнутый процесс из шевронов (`closedChevron`) | 1–99 | 18/15/12/10 px | 18/32 | 5 | 86% | — | OK (модель) |
| process | Непрерывный блочный процесс (`hProcess9`) | 1–99 | 21.5/14.5/9/9.5 px | 14.5/32 | 8 | 39% | — | OK (модель) |
| process | Процесс из возрастающих стрелок (`incArrows`) | 1–99 | 26/17.5/10/11.5 px | 17.5/32 | 9 | 94% | — | OK (модель) |
| process | Непрерывный стрелочный процесс (`contArrow`) | 1–99 | 15/18.5/10.5/12.5 px | 18/32 | 10 | 1% | — | OK (модель) |
| process | Процесс со стрелками (`procArrows`) | 1–99 | 13/17.5/11/11.5 px | 17.5/32 | 9 | 67% | — | OK (модель) |
| process | Простая шкала времени (`timeline`) | 1–99 | 18/19/11.5/9 px | 18/32 | 8 | 2% | — | OK (модель) |
| process | Шкала времени с круглыми акцентами (`timelineCircle`) | 1–99 | 18/18.5/10.5/12 px | 18/32 | 8 | 57% | — | OK (модель) |
| process | Восходящий процесс (`stepUp`) | 1–99 | 29/19.5/11/9 px | 19.5/32 | 6 | 55% | — | OK (модель) |
| process | Нисходящий процесс (`stepDown`) | 1–99 | 29/19.5/11/9 px | 19.5/32 | 6 | 55% | — | OK (модель) |
| process | Простой изогнутый процесс (`snake1`) | 1–99 | 16.5/22/9.5/10 px | 18/32 | 5 | 96% | — | OK (модель) |
| process | Повторяющийся изогнутый процесс (`snake2`) | 1–99 | 10.5/10.2/9/6.5 px | 10.5/32 | 6 | 66% | small-text-long | FAIL: German compound text shrinks to 6.5px (<9px floor) |
| process | Простое уравнение (`equation1`) | 1–99 | 27.2/13/9.7/9 px | 13/32 | 6 | 64% | — | OK (модель) |
| process | Вертикальное уравнение (`equationV`) | 1–99 | 26.7/11.2/9.7/7 px | 11.2/32 | 6 | 62% | small-text-long | FAIL: German compound text shrinks to 7.0px (<9px floor) |
| cycle | Простой цикл (`cycle2`) | 1–99 | 13.3/9/5/5.5 px | 9/32 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 5.5px (<9px floor) |
| cycle | Текстовый цикл (`cycle1`) | 1–99 | 13.3/9/5/5.5 px | 9/32 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 5.5px (<9px floor) |
| cycle | Блочный цикл (`cycleBlock`) | 1–99 | 15.7/9.2/6/6 px | 9.2/32 | 5 | 26% | small-text-long | FAIL: max-long RU text shrinks to 6.0px (<9px floor); German compound text shrinks to 6.0px (<9px floor) |
| cycle | Ненаправленный цикл (`cycleNon`) | 1–99 | 13.3/9/5/5.5 px | 9/32 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 5.5px (<9px floor) |
| cycle | Непрерывный цикл (`cycleCont`) | 1–99 | 13.3/9/5/5.5 px | 9/32 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 5.5px (<9px floor) |
| cycle | Разнонаправленный цикл (`cycleMulti`) | 1–99 | 13.3/9/5/5.5 px | 9/32 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 5.5px (<9px floor) |
| cycle | Сегментированный цикл (`cycleSeg`) | 1–7 | 18.1/16.7/6.5/11.2 px | 16.7/27.2 | 4 | 58% | small-text-long | FAIL: max-long RU text shrinks to 6.5px (<9px floor) |
| cycle | Простая круговая диаграмма (`pie`) | 1–7 | 20.4/17.4/7.5/11.4 px | 17.4/29.9 | 5 | 88% | small-text-long | FAIL: max-long RU text shrinks to 7.5px (<9px floor) |
| cycle | Простая радиальная (`radial1`) | 1–99 | 17.8/13/7/9 px | 17.8/31.5 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 7.0px (<9px floor) |
| cycle | Расходящаяся радиальная (`radialDiv`) | 1–99 | 15/10/5.5/6.5 px | 15/28 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 5.5px (<9px floor); German compound text shrinks to 6.5px (<9px floor) |
| cycle | Радиальная диаграмма Венна (`radialVenn`) | 1–99 | 15.8/10.8/6.5/7 px | 15.8/32 | 6 | 39% | small-text-long | FAIL: max-long RU text shrinks to 6.5px (<9px floor); German compound text shrinks to 7.0px (<9px floor) |
| hierarchy | Организационная диаграмма (`orgChart1`) | 1–99 | 16.1/19.7/11.7/9.2 px | 17.1/31.7 | 5 | 65% | — | OK (модель) |
| hierarchy | Иерархия (`hierarchy1`) | 1–99 | 15.1/19.2/11.7/12.7 px | 17.1/31.7 | 5 | 65% | — | OK (модель) |
| hierarchy | Организационная диаграмма с должностями (`orgNameTitle`) | 1–99 | 11.1/14.3/10.8/9.3 px | 11.1/20.3 | 3 | 65% | — | OK (модель) |
| hierarchy | Организационная диаграмма с полукругами (`orgHalf`) | 1–99 | 13.4/16.3/11.3/9.3 px | 14.4/26.3 | 4 | 59% | — | OK (модель) |
| hierarchy | Иерархия с круглыми рисунками (`hierPic`) | 1–99 | 10.6/14.5/11.5/9.5 px | 13.1/29 | 5 | 50% | — | OK (модель) |
| hierarchy | Иерархия с подписями уровней (`hierLabeled`) | 1–99 | 16.1/19.7/11.7/9.2 px | 17.1/31.7 | 5 | 65% | — | OK (модель) |
| hierarchy | Горизонтальная иерархия (`hierH`) | 1–99 | 9/19.2/11.7/12.7 px | 11.7/31.7 | 5 | 73% | — | OK (модель) |
| hierarchy | Горизонтальная организационная диаграмма (`hierHOrg`) | 1–99 | 9/19.7/11.7/9.2 px | 9.2/31.7 | 5 | 73% | — | OK (модель) |
| hierarchy | Горизонтальная иерархия с подписями (`hierHLab`) | 1–99 | 9/19.7/11.7/9.2 px | 9.2/31.7 | 5 | 73% | — | OK (модель) |
| hierarchy | Горизонтальная многоуровневая иерархия (`hierMulti`) | 1–99 | 9/15/9/15 px | 15/17.8 | 1 | 84% | — | OK (модель) |
| relationship | Баланс (`balance1`) | 2–2 | 18/30/25/13.5 px | 27.5/32 | 6 | 53% | — | OK (модель) |
| relationship | Воронка (`funnel1`) | 2–5 | 20.9/14/12/9 px | 14/20.9 | 6 | 40% | — | OK (модель) |
| relationship | Шестерёнки (`gear1`) | 1–3 | 18.7/14.4/7.5/9.4 px | 14.4/32 | 5 | 58% | small-text-long | FAIL: max-long RU text shrinks to 7.5px (<9px floor) |
| relationship | Противоположные стрелки (`arrOpp`) | 2–2 | 15/31/22/29.5 px | 30.3/32 | 4 | 80% | — | OK (модель) |
| relationship | Сходящиеся стрелки (`arrConv`) | 2–99 | 20.6/18.1/12.1/10.5 px | 18.1/23.2 | 6 | 59% | — | OK (модель) |
| relationship | Расходящиеся стрелки (`arrDiv`) | 2–99 | 20.6/18.1/12.1/10.5 px | 18.1/23.2 | 6 | 59% | — | OK (модель) |
| relationship | Стрелки противовеса (`arrCounter`) | 2–2 | 18/31.5/31.5/14.5 px | 31.5/32 | 8 | 80% | — | OK (модель) |
| relationship | Простая диаграмма Венна (`venn1`) | 1–7 | 20.4/12.4/7.5/8.5 px | 12.4/32 | 5 | 89% | small-text-long | FAIL: max-long RU text shrinks to 7.5px (<9px floor); German compound text shrinks to 8.5px (<9px floor) |
| relationship | Линейная диаграмма Венна (`vennLinear`) | 1–7 | 18.4/13.5/6.5/9 px | 13.5/32 | 5 | 67% | small-text-long | FAIL: max-long RU text shrinks to 6.5px (<9px floor) |
| relationship | Составная диаграмма Венна (`vennStacked`) | 1–6 | 19.8/12/8/8 px | 12/32 | 6 | 150% | small-text-long | FAIL: max-long RU text shrinks to 8.0px (<9px floor); German compound text shrinks to 8.0px (<9px floor) |
| relationship | Простая мишень (`target1`) | 1–6 | 23.2/21.7/14.2/16.2 px | 21.7/23.2 | 3 | 122% | — | OK (модель) |
| relationship | Круговая связь (`circleRel`) | 1–99 | 14.6/9.9/5/6.5 px | 14.6/32 | 6 | 32% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 6.5px (<9px floor) |
| relationship | Сходящаяся радиальная (`radialConv`) | 1–99 | 15.9/9.4/6.5/6 px | 15.9/23.7 | 6 | 22% | small-text-long | FAIL: max-long RU text shrinks to 6.5px (<9px floor); German compound text shrinks to 6.0px (<9px floor) |
| matrix | Простая матрица (`matrix3`) | 1–4 | 18/32/25.5/16.5 px | 25.5/32 | 5 | 85% | — | OK (модель) |
| matrix | Матрица с заголовком (`matrix1`) | 1–5 | 26.5/26.5/24/19.5 px | 26.5/26.5 | 4 | 94% | — | OK (модель) |
| matrix | Сетка (`matrix2`) | 1–4 | 18/32/26/17 px | 26/32 | 5 | 89% | — | OK (модель) |
| matrix | Циклическая матрица (`matrixCycle`) | 1–4 | 32/30/18.5/15 px | 30/32 | 4 | 60% | — | OK (модель) |
| pyramid | Простая пирамида (`pyramid1`) | 1–8 | 16.8/17.1/10.3/10.6 px | 16.8/32 | 3 | 100% | — | OK (модель) |
| pyramid | Перевёрнутая пирамида (`pyramidInv`) | 1–8 | 16.8/17.1/10.3/10.6 px | 16.8/32 | 3 | 100% | — | OK (модель) |
| pyramid | Сегментированная пирамида (`pyramidSeg`) | 1–6 | 22.3/25.5/13.8/17 px | 22.3/32 | 3 | 54% | — | OK (модель) |
| pyramid | Список-пирамида (`pyramidList`) | 1–8 | 16.4/24.9/12.9/19.4 px | 17.9/32 | 2 | 100% | — | OK (модель) |
| picture | Список с акцентными рисунками (`picAccent`) | 1–99 | 19.9/20.2/12.4/13.2 px | 19.9/31.7 | 3 | 83% | — | OK (модель) |
| picture | Рисунки с подписями (`picCaption`) | 1–99 | 24.3/16.3/9.8/9.3 px | 16.3/26.3 | 5 | 79% | — | OK (модель) |
| picture | Круглые рисунки с подписями (`picCaptionCircle`) | 1–99 | 24.3/16.3/9.8/9.3 px | 16.3/26.3 | 5 | 39% | — | OK (модель) |
| picture | Изогнутый список с рисунками (`picBend`) | 1–99 | 21/18/8/9 px | 18/32 | 4 | 18% | small-text-long | FAIL: max-long RU text shrinks to 8.0px (<9px floor) |
| picture | Круглый рисунок с выносками (`picCallout`) | 1–99 | 9.6/18.6/9.6/14.6 px | 14.6/20.1 | 3 | 79% | — | OK (модель) |
| picture | Рисунки с заголовками (`picTitled`) | 1–99 | 23.3/15.3/9.3/9.3 px | 15.3/24.8 | 5 | 98% | — | OK (модель) |
