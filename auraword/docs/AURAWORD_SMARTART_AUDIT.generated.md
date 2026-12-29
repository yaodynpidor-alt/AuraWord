# SmartArt: автоматический геометрический аудит (сгенерировано scripts/smartart-audit.ts)

Проверяется геометрия, которую возвращает `resolve()` (SVG-модель): выход за холст, пересечение фигур, переполнение текстовых блоков при ЛЮБОМ размере шрифта, текст < 9 px, пересечение текстовых блоков, неизмеренный текст. Холст — размер по умолчанию `defaultModel` (576×360 px; порог 9 px ≈ 6.75 pt при 96 dpi), нестандартные размеры, RTL, стили/цвета и Picture-сценарии здесь не проверяются. Это НЕ проверка в реальном UI AuraWord и НЕ проверка в Word.

Макетов: 78; с дефектами: 37; без дефектов в модели: 41. Допустимое пересечение фигур задано поимённо для: venn1, vennLinear, vennStacked, radialVenn, target1 (общий regex по категориям удалён).

| Категория | Макет (id) | Фигур (мин–макс) | Мин. шрифт, коротк./длинный | Дефекты (виды) | Результат |
|---|---|---|---|---|---|
| list | Простой блочный список (`default`) | 1–99 | 29.1/11.6 px | — | нет дефектов в модельной геометрии |
| list | Горизонтальный маркированный список (`hList1`) | 1–99 | 13.5/5 px | — | нет дефектов в модельной геометрии |
| list | Вертикальный маркированный список (`vList2`) | 1–99 | 5.9/9.8 px | small-text | НЕ ОК: short text shrinks to 5.9px (<9px legibility floor) |
| list | Вертикальный блочный список (`vList5`) | 1–99 | 8/7 px | small-text | НЕ ОК: short text shrinks to 8.0px (<9px legibility floor) |
| list | Вертикальный список с рамками (`list1`) | 1–99 | 8/8 px | small-text | НЕ ОК: short text shrinks to 8.0px (<9px legibility floor) |
| list | Сгруппированный список (`lProcess2`) | 1–99 | 7/6 px | small-text | НЕ ОК: short text shrinks to 7.0px (<9px legibility floor) |
| list | Список с линиями (`LinedList`) | 1–99 | 8/8.3 px | small-text | НЕ ОК: short text shrinks to 8.0px (<9px legibility floor) |
| list | Табличный список (`tableList`) | 1–99 | 12.1/5 px | — | нет дефектов в модельной геометрии |
| list | Составной список (`stackedList`) | 1–99 | 13.1/5.1 px | — | нет дефектов в модельной геометрии |
| list | Вертикальный список шевронов (`chevron2`) | 1–99 | 8/5 px | text-overflow, small-text | НЕ ОК: max long: text overflows its box (needs 11.8px of 10.0px, font 5.0); short text shrinks to 8.0px (<9px legibility floor) |
| list | Список с квадратным акцентом (`sqAccent`) | 1–99 | 10/13.3 px | — | нет дефектов в модельной геометрии |
| list | Список с трапециями (`trapList`) | 1–99 | 10/6 px | — | нет дефектов в модельной геометрии |
| list | Вертикальный изогнутый список (`vCurved`) | 1–99 | 8.1/8.1 px | small-text | НЕ ОК: short text shrinks to 8.1px (<9px legibility floor) |
| process | Простой процесс (`process1`) | 1–99 | 7/5 px | text-overflow, small-text | НЕ ОК: max long: text overflows its box (needs 53.1px of 15.1px, font 5.0); short text shrinks to 7.0px (<9px legibility floor) |
| process | Вертикальный процесс (`process2`) | 1–99 | 7.9/5 px | text-overflow, small-text | НЕ ОК: max long: text overflows its box (needs 17.7px of 15.2px, font 5.0); short text shrinks to 7.9px (<9px legibility floor) |
| process | Чередующийся поток (`altFlow`) | 1–99 | 11.5/5 px | — | нет дефектов в модельной геометрии |
| process | Простой процесс из шевронов (`chevron1`) | 1–99 | 9/5 px | shape-overlap, text-overflow, small-text | НЕ ОК: mid(7): shapes overlap (chevron/chevron); max(12): shapes overlap (chevron/chevron); max long: text overflows its box (needs 53.1px of 22.1px, font 5.0) (+5) |
| process | Замкнутый процесс из шевронов (`closedChevron`) | 1–99 | 9/5 px | shape-overlap, text-overflow, small-text | НЕ ОК: mid(7): shapes overlap (homePlate/chevron); max(12): shapes overlap (homePlate/chevron); max long: text overflows its box (needs 35.4px of 22.1px, font 5.0) (+5) |
| process | Непрерывный блочный процесс (`hProcess9`) | 1–99 | 8/5 px | small-text | НЕ ОК: short text shrinks to 8.0px (<9px legibility floor) |
| process | Процесс из возрастающих стрелок (`incArrows`) | 1–99 | 10.5/6.5 px | shape-overlap | НЕ ОК: mid(7): shapes overlap (homePlate/homePlate); max(12): shapes overlap (homePlate/homePlate); max long: shapes overlap (homePlate/homePlate) (+1) |
| process | Непрерывный стрелочный процесс (`contArrow`) | 1–99 | 12.5/7.5 px | — | нет дефектов в модельной геометрии |
| process | Процесс со стрелками (`procArrows`) | 1–99 | 8.5/5 px | shape-overlap, text-overflow, small-text | НЕ ОК: mid(7): shapes overlap (homePlate/homePlate); max(12): shapes overlap (homePlate/homePlate); max long: text overflows its box (needs 53.1px of 38.8px, font 5.0) (+5) |
| process | Простая шкала времени (`timeline`) | 1–99 | 13/8 px | — | нет дефектов в модельной геометрии |
| process | Шкала времени с круглыми акцентами (`timelineCircle`) | 1–99 | 18/10 px | — | нет дефектов в модельной геометрии |
| process | Восходящий процесс (`stepUp`) | 1–99 | 10.9/5 px | text-overflow | НЕ ОК: max long: text overflows its box (needs 29.5px of 26.3px, font 5.0) |
| process | Нисходящий процесс (`stepDown`) | 1–99 | 10.9/5 px | text-overflow | НЕ ОК: max long: text overflows its box (needs 29.5px of 26.3px, font 5.0) |
| process | Простой изогнутый процесс (`snake1`) | 1–99 | 16.5/9.5 px | — | нет дефектов в модельной геометрии |
| process | Повторяющийся изогнутый процесс (`snake2`) | 1–99 | 10.5/8.7 px | — | нет дефектов в модельной геометрии |
| process | Простое уравнение (`equation1`) | 1–99 | 6.5/5 px | text-overflow, small-text | НЕ ОК: max long: text overflows its box (needs 59.0px of 17.5px, font 5.0); short text shrinks to 6.5px (<9px legibility floor) |
| process | Вертикальное уравнение (`equationV`) | 1–99 | 5/5 px | text-overflow, small-text | НЕ ОК: max(12): text overflows its box (needs 17.7px of 9.4px, font 5.0); max long: text overflows its box (needs 70.8px of 9.4px, font 5.0); short text shrinks to 5.0px (<9px legibility floor) |
| cycle | Простой цикл (`cycle2`) | 1–99 | 13.3/5 px | — | нет дефектов в модельной геометрии |
| cycle | Текстовый цикл (`cycle1`) | 1–99 | 13.3/5 px | — | нет дефектов в модельной геометрии |
| cycle | Блочный цикл (`cycleBlock`) | 1–99 | 15.7/6.2 px | — | нет дефектов в модельной геометрии |
| cycle | Ненаправленный цикл (`cycleNon`) | 1–99 | 13.3/5 px | — | нет дефектов в модельной геометрии |
| cycle | Непрерывный цикл (`cycleCont`) | 1–99 | 13.3/5 px | — | нет дефектов в модельной геометрии |
| cycle | Разнонаправленный цикл (`cycleMulti`) | 1–99 | 13.3/5 px | — | нет дефектов в модельной геометрии |
| cycle | Сегментированный цикл (`cycleSeg`) | 1–8 | 15.9/5.9 px | shape-overlap | НЕ ОК: mid(5): shapes overlap (path/path); max(8): shapes overlap (path/path); max long: shapes overlap (path/path) (+1) |
| cycle | Простая круговая диаграмма (`pie`) | 1–8 | 17.9/6.9 px | shape-overlap | НЕ ОК: mid(5): shapes overlap (path/path); max(8): shapes overlap (path/path); max long: shapes overlap (path/path) (+1) |
| cycle | Простая радиальная (`radial1`) | 1–99 | 16.8/6.8 px | — | нет дефектов в модельной геометрии |
| cycle | Расходящаяся радиальная (`radialDiv`) | 1–99 | 15/5 px | — | нет дефектов в модельной геометрии |
| cycle | Радиальная диаграмма Венна (`radialVenn`) | 1–99 | 15.8/6.3 px | — | нет дефектов в модельной геометрии |
| hierarchy | Организационная диаграмма (`orgChart1`) | 1–99 | 5/5 px | small-text | НЕ ОК: short text shrinks to 5.0px (<9px legibility floor) |
| hierarchy | Иерархия (`hierarchy1`) | 1–99 | 6/5 px | small-text | НЕ ОК: short text shrinks to 6.0px (<9px legibility floor) |
| hierarchy | Организационная диаграмма с должностями (`orgNameTitle`) | 1–99 | 6.7/5 px | text-overflow, small-text | НЕ ОК: max long: text overflows its box (needs 35.4px of 33.7px, font 5.0); short text shrinks to 6.7px (<9px legibility floor) |
| hierarchy | Организационная диаграмма с полукругами (`orgHalf`) | 1–99 | 6.5/5 px | shape-overlap, small-text | НЕ ОК: min(1): shapes overlap (rect/path); mid(7): shapes overlap (rect/path); max(12): shapes overlap (rect/path) (+5) |
| hierarchy | Иерархия с круглыми рисунками (`hierPic`) | 1–99 | 5/5 px | shape-overlap, text-overflow, small-text | НЕ ОК: min(1): shapes overlap (ellipse/round); mid(7): shapes overlap (ellipse/round); max(12): shapes overlap (ellipse/round) (+7) |
| hierarchy | Иерархия с подписями уровней (`hierLabeled`) | 1–99 | 5/5 px | small-text | НЕ ОК: short text shrinks to 5.0px (<9px legibility floor) |
| hierarchy | Горизонтальная иерархия (`hierH`) | 1–99 | 7/6.5 px | small-text | НЕ ОК: short text shrinks to 7.0px (<9px legibility floor) |
| hierarchy | Горизонтальная организационная диаграмма (`hierHOrg`) | 1–99 | 7/6.5 px | small-text | НЕ ОК: short text shrinks to 7.0px (<9px legibility floor) |
| hierarchy | Горизонтальная иерархия с подписями (`hierHLab`) | 1–99 | 7/6.5 px | small-text | НЕ ОК: short text shrinks to 7.0px (<9px legibility floor) |
| hierarchy | Горизонтальная многоуровневая иерархия (`hierMulti`) | 1–99 | 5/8 px | small-text | НЕ ОК: short text shrinks to 5.0px (<9px legibility floor) |
| relationship | Баланс (`balance1`) | 2–2 | 18/25 px | — | нет дефектов в модельной геометрии |
| relationship | Воронка (`funnel1`) | 2–5 | 18.1/10.5 px | — | нет дефектов в модельной геометрии |
| relationship | Шестерёнки (`gear1`) | 1–3 | 18.7/7.2 px | — | нет дефектов в модельной геометрии |
| relationship | Противоположные стрелки (`arrOpp`) | 2–2 | 15/22 px | — | нет дефектов в модельной геометрии |
| relationship | Сходящиеся стрелки (`arrConv`) | 2–99 | 8.8/7.8 px | small-text | НЕ ОК: short text shrinks to 8.8px (<9px legibility floor) |
| relationship | Расходящиеся стрелки (`arrDiv`) | 2–99 | 8.8/7.8 px | small-text | НЕ ОК: short text shrinks to 8.8px (<9px legibility floor) |
| relationship | Стрелки противовеса (`arrCounter`) | 2–2 | 18/31.5 px | — | нет дефектов в модельной геометрии |
| relationship | Простая диаграмма Венна (`venn1`) | 1–7 | 20.4/7.4 px | — | нет дефектов в модельной геометрии |
| relationship | Линейная диаграмма Венна (`vennLinear`) | 1–7 | 18.4/6.4 px | — | нет дефектов в модельной геометрии |
| relationship | Составная диаграмма Венна (`vennStacked`) | 1–6 | 8.6/5.1 px | text-overlap, small-text | НЕ ОК: max(6): text boxes of different shapes overlap; max long: text boxes of different shapes overlap; short text shrinks to 8.6px (<9px legibility floor) |
| relationship | Простая мишень (`target1`) | 1–6 | 23.2/14.2 px | — | нет дефектов в модельной геометрии |
| relationship | Круговая связь (`circleRel`) | 1–99 | 14.6/5.1 px | — | нет дефектов в модельной геометрии |
| relationship | Сходящаяся радиальная (`radialConv`) | 1–99 | 15.9/6.4 px | — | нет дефектов в модельной геометрии |
| matrix | Простая матрица (`matrix3`) | 1–4 | 18/25.5 px | — | нет дефектов в модельной геометрии |
| matrix | Матрица с заголовком (`matrix1`) | 1–5 | 26.5/24 px | — | нет дефектов в модельной геометрии |
| matrix | Сетка (`matrix2`) | 1–4 | 18/26 px | — | нет дефектов в модельной геометрии |
| matrix | Циклическая матрица (`matrixCycle`) | 1–4 | 32/18.5 px | — | нет дефектов в модельной геометрии |
| pyramid | Простая пирамида (`pyramid1`) | 1–8 | 5/5 px | text-overflow, small-text | НЕ ОК: max long: text overflows its box (needs 94.4px of 36.0px, font 5.0); short text shrinks to 5.0px (<9px legibility floor) |
| pyramid | Перевёрнутая пирамида (`pyramidInv`) | 1–8 | 5/5 px | text-overflow, small-text | НЕ ОК: max long: text overflows its box (needs 94.4px of 36.0px, font 5.0); short text shrinks to 5.0px (<9px legibility floor) |
| pyramid | Сегментированная пирамида (`pyramidSeg`) | 1–6 | 22.3/13.8 px | — | нет дефектов в модельной геометрии |
| pyramid | Список-пирамида (`pyramidList`) | 1–8 | 16.4/12.9 px | — | нет дефектов в модельной геометрии |
| picture | Список с акцентными рисунками (`picAccent`) | 1–99 | 19.9/12.4 px | — | нет дефектов в модельной геометрии |
| picture | Рисунки с подписями (`picCaption`) | 1–99 | 12.4/5 px | text-overflow | НЕ ОК: max long: text overflows its box (needs 47.2px of 42.0px, font 5.0) |
| picture | Круглые рисунки с подписями (`picCaptionCircle`) | 1–99 | 12.4/5 px | text-overflow | НЕ ОК: max long: text overflows its box (needs 47.2px of 42.0px, font 5.0) |
| picture | Изогнутый список с рисунками (`picBend`) | 1–99 | 15.3/7.8 px | — | нет дефектов в модельной геометрии |
| picture | Круглый рисунок с выносками (`picCallout`) | 1–99 | 9.6/9.6 px | — | нет дефектов в модельной геометрии |
| picture | Рисунки с заголовками (`picTitled`) | 1–99 | 13.2/6.2 px | — | нет дефектов в модельной геометрии |

Геометрически совпадающие макеты (при 3 узлах): нет
