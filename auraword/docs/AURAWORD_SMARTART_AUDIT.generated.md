# SmartArt: автоматический геометрический аудит (AW-006, сгенерировано scripts/smartart-audit.ts)

Проверяется геометрия `resolve()` (SVG-модель) и OOXML-части (`dataN.xml`, `layoutN.xml`, `drawingN.xml`) во ВСЕХ сценариях: `min`, `mid`, `max`, средний RU, длинный RU (`max long`), немецкий составной текст (DE), пустой текст и вложенность. Порог читаемости: **≥ 9 px** во всех сценариях (в т.ч. `max long`, `medium-ru`, `long-de`). Это НЕ проверка в Microsoft Word Desktop (она отмечена `NOT TESTED` до запуска на Windows/Word).

- Макетов всего: **78** (с сопоставлением `wordId`: **26**, пользовательских AuraWord: **52**).
- Макетов с дефектами: **18**; без дефектов в модели: **60**.
- Макетов с `minFontLong < 9 px`: **16**.
- Допустимое пересечение фигур (поимённо): venn1, vennLinear, vennStacked, radialVenn, target1.
- Геометрически совпадающих групп (при 3 узлах): нет.

| Категория | Макет (id) | Фигур (мин–макс) | Шрифт мин (коротк./ср./длин./DE) | Мед./макс. | Стр. | Зап. | Дефекты | Результат |
|---|---|---|---|---|---|---|---|---|
| list | Простой блочный список (`default`) | 1–99 | 19/19/11/11.5 px | 19/19 | 4 | 96% | — | OK (модель) |
| list | Горизонтальный маркированный список (`hList1`) | 1–99 | 14/19/11/12.5 px | 14.9/19 | 4 | 92% | — | OK (модель) |
| list | Вертикальный маркированный список (`vList2`) | 1–99 | 9.4/15.1/14.1/15.1 px | 15.1/19 | 3 | 75% | — | OK (модель) |
| list | Вертикальный блочный список (`vList5`) | 1–99 | 12.5/17.5/9.9/11.5 px | 15.9/19 | 3 | 88% | — | OK (модель) |
| list | Вертикальный список с рамками (`list1`) | 1–99 | 9/9/9/9 px | 9/14 | 3 | 100% | — | OK (модель) |
| list | Сгруппированный список (`lProcess2`) | 1–99 | 9.9/12.8/9.8/10.8 px | 11.5/19 | 3 | 88% | — | OK (модель) |
| list | Список с линиями (`LinedList`) | 1–99 | 11.5/13/9.5/12 px | 13/15 | 3 | 0% | — | OK (модель) |
| list | Табличный список (`tableList`) | 1–99 | 9.7/19/11/12.5 px | 11.7/19 | 4 | 88% | — | OK (модель) |
| list | Составной список (`stackedList`) | 1–99 | 9.7/19/11.5/12.5 px | 11.7/19 | 4 | 88% | — | OK (модель) |
| list | Вертикальный список шевронов (`chevron2`) | 1–99 | 12.5/15.5/10.1/12.5 px | 13.1/19 | 3 | 88% | — | OK (модель) |
| list | Список с квадратным акцентом (`sqAccent`) | 1–99 | 9.5/14/13/14 px | 14/14 | 4 | 91% | — | OK (модель) |
| list | Список с трапециями (`trapList`) | 1–99 | 10.8/17/10/10.5 px | 14/19 | 5 | 90% | — | OK (модель) |
| list | Вертикальный изогнутый список (`vCurved`) | 1–99 | 9.7/10/9.7/10 px | 11.1/14 | 3 | 73% | — | OK (модель) |
| process | Простой процесс (`process1`) | 1–99 | 15/17/12/11.5 px | 15/19 | 5 | 72% | — | OK (модель) |
| process | Вертикальный процесс (`process2`) | 1–99 | 14/19/14.4/19 px | 14.9/19 | 4 | 80% | — | OK (модель) |
| process | Чередующийся поток (`altFlow`) | 1–99 | 9.5/17.5/10/11.5 px | 15/19 | 6 | 56% | — | OK (модель) |
| process | Простой процесс из шевронов (`chevron1`) | 1–99 | 15/13.5/11/9 px | 15/19 | 5 | 68% | — | OK (модель) |
| process | Замкнутый процесс из шевронов (`closedChevron`) | 1–99 | 15/13.5/11/9 px | 15/19 | 5 | 68% | — | OK (модель) |
| process | Непрерывный блочный процесс (`hProcess9`) | 1–99 | 19/14/9/9 px | 14/19 | 8 | 47% | — | OK (модель) |
| process | Процесс из возрастающих стрелок (`incArrows`) | 1–99 | 19/16/9/10.5 px | 16/19 | 9 | 90% | — | OK (модель) |
| process | Непрерывный стрелочный процесс (`contArrow`) | 1–99 | 14/14/10/11 px | 14/14 | 10 | 60% | — | OK (модель) |
| process | Процесс со стрелками (`procArrows`) | 1–99 | 11.5/16/9.5/10.5 px | 15/19 | 8 | 59% | — | OK (модель) |
| process | Простая шкала времени (`timeline`) | 1–99 | 15/15/10.5/12 px | 15/15 | 8 | 2% | — | OK (модель) |
| process | Шкала времени с круглыми акцентами (`timelineCircle`) | 1–99 | 15/17.5/9.5/11.5 px | 15/19 | 8 | 52% | — | OK (модель) |
| process | Восходящий процесс (`stepUp`) | 1–99 | 19/18.5/10.5/12 px | 18.5/19 | 6 | 54% | — | OK (модель) |
| process | Нисходящий процесс (`stepDown`) | 1–99 | 19/18.5/10.5/12 px | 18.5/19 | 6 | 54% | — | OK (модель) |
| process | Простой изогнутый процесс (`snake1`) | 1–99 | 15/19/9/10 px | 15/19 | 4 | 96% | — | OK (модель) |
| process | Повторяющийся изогнутый процесс (`snake2`) | 1–99 | 10.5/10/9/6.5 px | 10.5/19 | 6 | 66% | small-text-long | FAIL: German compound text shrinks to 6.5px (<9px floor) |
| process | Простое уравнение (`equation1`) | 1–99 | 19/13/9.5/9 px | 13/19 | 6 | 64% | — | OK (модель) |
| process | Вертикальное уравнение (`equationV`) | 1–99 | 19/11/9.5/7 px | 11/19 | 6 | 62% | small-text-long | FAIL: German compound text shrinks to 7.0px (<9px floor) |
| cycle | Простой цикл (`cycle2`) | 1–99 | 12.7/9/5/5.5 px | 9/19 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 5.5px (<9px floor) |
| cycle | Текстовый цикл (`cycle1`) | 1–99 | 12.7/9/5/5.5 px | 9/14 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 5.5px (<9px floor) |
| cycle | Блочный цикл (`cycleBlock`) | 1–99 | 12.2/12.3/5.5/8.5 px | 12.2/19 | 5 | 27% | small-text-long | FAIL: max-long RU text shrinks to 5.5px (<9px floor); German compound text shrinks to 8.5px (<9px floor) |
| cycle | Ненаправленный цикл (`cycleNon`) | 1–99 | 12.7/9/5/5.5 px | 9/19 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 5.5px (<9px floor) |
| cycle | Непрерывный цикл (`cycleCont`) | 1–99 | 12.7/9/5/5.5 px | 9/19 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 5.5px (<9px floor) |
| cycle | Разнонаправленный цикл (`cycleMulti`) | 1–99 | 12.7/9/5/5.5 px | 9/19 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 5.5px (<9px floor) |
| cycle | Сегментированный цикл (`cycleSeg`) | 1–7 | 11.1/15.5/5/10.5 px | 11.1/19 | 4 | 58% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor) |
| cycle | Простая круговая диаграмма (`pie`) | 1–7 | 16.1/17/7.5/11.5 px | 16.1/19 | 5 | 88% | small-text-long | FAIL: max-long RU text shrinks to 7.5px (<9px floor) |
| cycle | Простая радиальная (`radial1`) | 1–99 | 14.9/13/7/9 px | 14.9/19 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 7.0px (<9px floor) |
| cycle | Расходящаяся радиальная (`radialDiv`) | 1–99 | 14/9.5/5.5/6.5 px | 14/19 | 6 | 31% | small-text-long | FAIL: max-long RU text shrinks to 5.5px (<9px floor); German compound text shrinks to 6.5px (<9px floor) |
| cycle | Радиальная диаграмма Венна (`radialVenn`) | 1–99 | 10.9/10.7/5/7 px | 10.9/19 | 6 | 44% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 7.0px (<9px floor) |
| hierarchy | Организационная диаграмма (`orgChart1`) | 1–99 | 14.3/19/11.5/9 px | 14.3/19 | 5 | 65% | — | OK (модель) |
| hierarchy | Иерархия (`hierarchy1`) | 1–99 | 14.3/18.5/11.5/12.5 px | 14.3/19 | 5 | 65% | — | OK (модель) |
| hierarchy | Организационная диаграмма с должностями (`orgNameTitle`) | 1–99 | 9/14.2/10.7/9.2 px | 9.2/15.7 | 3 | 65% | — | OK (модель) |
| hierarchy | Организационная диаграмма с полукругами (`orgHalf`) | 1–99 | 10.8/15.5/11/9 px | 10.8/19 | 4 | 59% | — | OK (модель) |
| hierarchy | Иерархия с круглыми рисунками (`hierPic`) | 1–99 | 10.5/14/11.5/9.5 px | 13/14 | 5 | 50% | — | OK (модель) |
| hierarchy | Иерархия с подписями уровней (`hierLabeled`) | 1–99 | 14.3/19/11.5/9 px | 14.3/19 | 5 | 65% | — | OK (модель) |
| hierarchy | Горизонтальная иерархия (`hierH`) | 1–99 | 9/18.5/11.5/12.5 px | 11.5/19 | 5 | 65% | — | OK (модель) |
| hierarchy | Горизонтальная организационная диаграмма (`hierHOrg`) | 1–99 | 9/19/11.5/9 px | 10.1/19 | 5 | 65% | — | OK (модель) |
| hierarchy | Горизонтальная иерархия с подписями (`hierHLab`) | 1–99 | 9/19/11.5/9 px | 10.1/19 | 5 | 65% | — | OK (модель) |
| hierarchy | Горизонтальная многоуровневая иерархия (`hierMulti`) | 1–99 | 9/13.7/13.7/13.7 px | 13.7/13.7 | 2 | 83% | — | OK (модель) |
| relationship | Баланс (`balance1`) | 2–2 | 15/19/19/13.5 px | 19/19 | 5 | 49% | — | OK (модель) |
| relationship | Воронка (`funnel1`) | 2–5 | 19/13/9/9 px | 13/19 | 6 | 33% | — | OK (модель) |
| relationship | Шестерёнки (`gear1`) | 1–3 | 19/19/9.5/9 px | 19/19 | 5 | 59% | — | OK (модель) |
| relationship | Противоположные стрелки (`arrOpp`) | 2–2 | 10/17.4/17.4/17.4 px | 17.4/17.4 | 4 | 57% | — | OK (модель) |
| relationship | Сходящиеся стрелки (`arrConv`) | 2–99 | 15.9/15.9/11.9/10.5 px | 15.9/17.9 | 6 | 59% | — | OK (модель) |
| relationship | Расходящиеся стрелки (`arrDiv`) | 2–99 | 15.9/15.9/11.9/10.5 px | 15.9/17.9 | 6 | 59% | — | OK (модель) |
| relationship | Стрелки противовеса (`arrCounter`) | 2–2 | 15/13.5/19/9 px | 17/19 | 9 | 70% | — | OK (модель) |
| relationship | Простая диаграмма Венна (`venn1`) | 1–7 | 17.1/10.5/7.5/7 px | 10.5/19 | 5 | 85% | small-text-long | FAIL: max-long RU text shrinks to 7.5px (<9px floor); German compound text shrinks to 7.0px (<9px floor) |
| relationship | Линейная диаграмма Венна (`vennLinear`) | 1–7 | 16/11/6.5/7.5 px | 11/19 | 8 | 67% | small-text-long | FAIL: max-long RU text shrinks to 6.5px (<9px floor); German compound text shrinks to 7.5px (<9px floor) |
| relationship | Составная диаграмма Венна (`vennStacked`) | 1–6 | 13.8/13.5/6.5/9 px | 13.5/19 | 5 | 150% | small-text-long | FAIL: max-long RU text shrinks to 6.5px (<9px floor) |
| relationship | Простая мишень (`target1`) | 1–6 | 14.9/14.9/12.4/14.9 px | 14.9/14.9 | 2 | 101% | — | OK (модель) |
| relationship | Круговая связь (`circleRel`) | 1–99 | 13.7/9.5/5/6.5 px | 13.7/19 | 6 | 32% | small-text-long | FAIL: max-long RU text shrinks to 5.0px (<9px floor); German compound text shrinks to 6.5px (<9px floor) |
| relationship | Сходящаяся радиальная (`radialConv`) | 1–99 | 13.3/9.5/6/6 px | 13.3/19 | 6 | 22% | small-text-long | FAIL: max-long RU text shrinks to 6.0px (<9px floor); German compound text shrinks to 6.0px (<9px floor) |
| matrix | Простая матрица (`matrix3`) | 1–4 | 15/19/19/16 px | 19/19 | 4 | 85% | — | OK (модель) |
| matrix | Матрица с заголовком (`matrix1`) | 1–5 | 19/19/19/19 px | 19/19 | 3 | 94% | — | OK (модель) |
| matrix | Сетка (`matrix2`) | 1–4 | 14/14/14/14 px | 14/14 | 4 | 89% | — | OK (модель) |
| matrix | Циклическая матрица (`matrixCycle`) | 1–4 | 19/19/17/13.5 px | 19/19 | 4 | 44% | — | OK (модель) |
| pyramid | Простая пирамида (`pyramid1`) | 1–8 | 13.4/17/10.4/10.5 px | 13.4/19 | 3 | 100% | — | OK (модель) |
| pyramid | Перевёрнутая пирамида (`pyramidInv`) | 1–8 | 13.4/17/10.4/10.5 px | 13.4/19 | 3 | 100% | — | OK (модель) |
| pyramid | Сегментированная пирамида (`pyramidSeg`) | 1–6 | 15/15/13.5/15 px | 15/15 | 2 | 49% | — | OK (модель) |
| pyramid | Список-пирамида (`pyramidList`) | 1–8 | 12.4/19/12.4/19 px | 15.7/19 | 2 | 100% | — | OK (модель) |
| picture | Список с акцентными рисунками (`picAccent`) | 1–99 | 15.3/19/11.8/13 px | 15.3/19 | 3 | 83% | — | OK (модель) |
| picture | Рисунки с подписями (`picCaption`) | 1–99 | 15/15/9.5/9 px | 15/15 | 5 | 79% | — | OK (модель) |
| picture | Круглые рисунки с подписями (`picCaptionCircle`) | 1–99 | 15/15/9.5/9 px | 15/15 | 5 | 39% | — | OK (модель) |
| picture | Изогнутый список с рисунками (`picBend`) | 1–99 | 15/15/9.5/9.5 px | 15/15 | 5 | 13% | — | OK (модель) |
| picture | Круглый рисунок с выносками (`picCallout`) | 1–99 | 9/15.5/9/14.5 px | 14.5/15.5 | 3 | 79% | — | OK (модель) |
| picture | Рисунки с заголовками (`picTitled`) | 1–99 | 19/15/9/9 px | 15/19 | 5 | 98% | — | OK (модель) |
