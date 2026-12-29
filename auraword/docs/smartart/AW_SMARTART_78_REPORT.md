# Индивидуальный отчёт по всем 78 SmartArt-макетам AuraWord

- **Дата генерации:** 2026-12-29T17:47:19.601Z
- **Среда проверки:** Linux-контейнер + реальный Chromium headless (`chrome-headless-shell`).
- **Внешние редакторы:** Microsoft Word Desktop, LibreOffice, ONLYOFFICE, Google Docs, Collabora **отсутствуют** в среде — открытие экспортированных DOCX и попиксельное сравнение с оригиналом Word **НЕ ВЫПОЛНЕНО** (`NOT_TESTED`).
- **Контактная таблица:** [contact-sheet.html](contact-sheet.html)
- **Машиночитаемые данные:** [per-layout-results.json](per-layout-results.json), [chromium-metrics.json](chromium-metrics.json), [audit.json](audit.json)

## Сводка
- Всего макетов: **78**
- С назначенным Word `uniqueId` (`word-mapped`, **не** проверено в реальном Word): **26**
- Пользовательских макетов AuraWord (`custom-auraword`, прямого аналога в Word нет): **52**
- Панелей с `oob > 0` в Chromium (из 390): **0**
- Панелей с `overflow > 0` в Chromium (из 390): **0**
- Макетов с `minFont >= 9px` на default (576×360): **78 / 78**
- Макетов с `minFont >= 9px` на **всех** 5 панелях: **48 / 78**
- Макетов с предупреждением `< 9px` на экстремальных панелях (физический предел геометрии без обрезки текста): **30 / 78**
- Групп дублирующейся геометрии (`duplicate-geometry groups`): **0**
- Макетов, принятых по паритету с Microsoft Word Desktop (`PASS`): **0 / 78** (`NOT_ACCEPTED_UNVERIFIED_EXTERNAL`).

## Индивидуальные записи (78 макетов)

### 1. `default` — Простой блочный список
- **Категория / происхождение:** `list` · `word-mapped` (`wordId: default`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: default; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/default__default.png) · [5 панелей](captures/default.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=11px (ovf:0, oob:0) | de=11.5px (ovf:0, oob:0) | narrow=18.5px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 2. `hList1` — Горизонтальный маркированный список
- **Категория / происхождение:** `list` · `word-mapped` (`wordId: hList1`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: hList1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/hList1__default.png) · [5 панелей](captures/hList1.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=11px (ovf:0, oob:0) | de=12.5px (ovf:0, oob:0) | narrow=16px (ovf:0, oob:0) | wide=17.2px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 3. `vList2` — Вертикальный маркированный список
- **Категория / происхождение:** `list` · `word-mapped` (`wordId: vList2`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: vList2; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/vList2__default.png) · [5 панелей](captures/vList2.png)
- **Метрики Chromium:** default=15px (ovf:0, oob:0) | long=14.1px (ovf:0, oob:0) | de=15.1px (ovf:0, oob:0) | narrow=15.1px (ovf:0, oob:0) | wide=12.3px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 4. `vList5` — Вертикальный блочный список
- **Категория / происхождение:** `list` · `word-mapped` (`wordId: vList5`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: vList5; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/vList5__default.png) · [5 панелей](captures/vList5.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=9.9px (ovf:0, oob:0) | de=11.5px (ovf:0, oob:0) | narrow=10px (ovf:0, oob:0) | wide=10.3px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 5. `list1` — Вертикальный список с рамками
- **Категория / происхождение:** `list` · `word-mapped` (`wordId: list1`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: list1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/list1__default.png) · [5 панелей](captures/list1.png)
- **Метрики Chromium:** default=9.4px (ovf:0, oob:0) | long=9px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=9px (ovf:0, oob:0) | wide=9px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 6. `lProcess2` — Сгруппированный список
- **Категория / происхождение:** `list` · `word-mapped` (`wordId: lProcess2`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: lProcess2; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/lProcess2__default.png) · [5 панелей](captures/lProcess2.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=9.8px (ovf:0, oob:0) | de=10.8px (ovf:0, oob:0) | narrow=10.8px (ovf:0, oob:0) | wide=10.3px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 7. `LinedList` — Список с линиями
- **Категория / происхождение:** `list` · `word-mapped` (`wordId: LinedList`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: LinedList; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/LinedList__default.png) · [5 панелей](captures/LinedList.png)
- **Метрики Chromium:** default=15px (ovf:0, oob:0) | long=9.5px (ovf:0, oob:0) | de=12px (ovf:0, oob:0) | narrow=10.5px (ovf:0, oob:0) | wide=12.7px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 8. `tableList` — Табличный список
- **Категория / происхождение:** `list` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/tableList__default.png) · [5 панелей](captures/tableList.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=11px (ovf:0, oob:0) | de=12.5px (ovf:0, oob:0) | narrow=15.5px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 9. `stackedList` — Составной список
- **Категория / происхождение:** `list` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/stackedList__default.png) · [5 панелей](captures/stackedList.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=11.5px (ovf:0, oob:0) | de=12.5px (ovf:0, oob:0) | narrow=16px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Исправлен перевёрнутый порядок чтения: родитель сверху (roundTop), подложка группы (bg 0.35), вертикальный ствол и вложенные подкарточки; устранено выходе за границы холста (kh/cardH clamp). Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 10. `chevron2` — Вертикальный список шевронов
- **Категория / происхождение:** `list` · `word-mapped` (`wordId: chevron2`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: chevron2; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/chevron2__default.png) · [5 панелей](captures/chevron2.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=10.1px (ovf:0, oob:0) | de=12.5px (ovf:0, oob:0) | narrow=11.5px (ovf:0, oob:0) | wide=9px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 11. `sqAccent` — Список с квадратным акцентом
- **Категория / происхождение:** `list` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/sqAccent__default.png) · [5 панелей](captures/sqAccent.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=13px (ovf:0, oob:0) | de=14px (ovf:0, oob:0) | narrow=14px (ovf:0, oob:0) | wide=10.9px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 12. `trapList` — Список с трапециями
- **Категория / происхождение:** `list` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/trapList__default.png) · [5 панелей](captures/trapList.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=10px (ovf:0, oob:0) | de=10.5px (ovf:0, oob:0) | narrow=13.5px (ovf:0, oob:0) | wide=14.7px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 13. `vCurved` — Вертикальный изогнутый список
- **Категория / происхождение:** `list` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/vCurved__default.png) · [5 панелей](captures/vCurved.png)
- **Метрики Chromium:** default=10.7px (ovf:0, oob:0) | long=9.7px (ovf:0, oob:0) | de=10px (ovf:0, oob:0) | narrow=9px (ovf:0, oob:0) | wide=9px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 14. `process1` — Простой процесс
- **Категория / происхождение:** `process` · `word-mapped` (`wordId: process1`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: process1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/process1__default.png) · [5 панелей](captures/process1.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=12px (ovf:0, oob:0) | de=11.5px (ovf:0, oob:0) | narrow=10px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Реализована настоящая змейка (serpentine): нечётные строки идут справа налево со стрелками leftArrow и downArrow на разворотах. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 15. `process2` — Вертикальный процесс
- **Категория / происхождение:** `process` · `word-mapped` (`wordId: process2`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: process2; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/process2__default.png) · [5 панелей](captures/process2.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=14.4px (ovf:0, oob:0) | de=19px (ovf:0, oob:0) | narrow=17.5px (ovf:0, oob:0) | wide=10.1px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Связная 2-колоночная раскладка с ортогональным коленом-мостом и rightArrow. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 16. `altFlow` — Чередующийся поток
- **Категория / происхождение:** `process` · `custom-auraword` · **Лимит узлов:** 1–5
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/altFlow__default.png) · [5 панелей](captures/altFlow.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=9.5px (ovf:0, oob:0) | de=10.5px (ovf:0, oob:0) | narrow=14.5px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Ограничение max: 5 для сохранения читаемой зигзаг-геометрии вместо схлопывания в сетку. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 17. `chevron1` — Простой процесс из шевронов
- **Категория / происхождение:** `process` · `word-mapped` (`wordId: chevron1`) · **Лимит узлов:** 1–6
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: chevron1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/chevron1__default.png) · [5 панелей](captures/chevron1.png)
- **Метрики Chromium:** default=15px (ovf:0, oob:0) | long=14.5px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=7.5px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Добавлены ступенчатые соединители между строками и разумный предел max: 6 для читаемости. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 18. `closedChevron` — Замкнутый процесс из шевронов
- **Категория / происхождение:** `process` · `custom-auraword` · **Лимит узлов:** 1–6
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/closedChevron__default.png) · [5 панелей](captures/closedChevron.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=14.5px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=7.5px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Добавлены ступенчатые соединители между строками и предел max: 6. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 19. `hProcess9` — Непрерывный блочный процесс
- **Категория / происхождение:** `process` · `word-mapped` (`wordId: hProcess9`) · **Лимит узлов:** 1–6
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: hProcess9; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/hProcess9__default.png) · [5 панелей](captures/hProcess9.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=10.5px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=8px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Установлен предел max: 6 для читаемости подписей. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 20. `incArrows` — Процесс из возрастающих стрелок
- **Категория / происхождение:** `process` · `custom-auraword` · **Лимит узлов:** 1–6
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/incArrows__default.png) · [5 панелей](captures/incArrows.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=14px (ovf:0, oob:0) | de=10.5px (ovf:0, oob:0) | narrow=9px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Установлен предел max: 6. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 21. `contArrow` — Непрерывный стрелочный процесс
- **Категория / происхождение:** `process` · `custom-auraword` · **Лимит узлов:** 1–6
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/contArrow__default.png) · [5 панелей](captures/contArrow.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=14px (ovf:0, oob:0) | de=10.5px (ovf:0, oob:0) | narrow=9.5px (ovf:0, oob:0) | wide=14px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Установлен предел max: 6. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 22. `procArrows` — Процесс со стрелками
- **Категория / происхождение:** `process` · `custom-auraword` · **Лимит узлов:** 1–6
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/procArrows__default.png) · [5 панелей](captures/procArrows.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=9.5px (ovf:0, oob:0) | de=10.5px (ovf:0, oob:0) | narrow=9px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Добавлены ступенчатые ортогональные соединители между строками при переносе (r > 0 && c === 0). Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 23. `timeline` — Простая шкала времени
- **Категория / происхождение:** `process` · `word-mapped` (`wordId: hProcess11`) · **Лимит узлов:** 1–8
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: hProcess11; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/timeline__default.png) · [5 панелей](captures/timeline.png)
- **Метрики Chromium:** default=15px (ovf:0, oob:0) | long=15px (ovf:0, oob:0) | de=11.5px (ovf:0, oob:0) | narrow=14.5px (ovf:0, oob:0) | wide=15px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Установлен предел max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 24. `timelineCircle` — Шкала времени с круглыми акцентами
- **Категория / происхождение:** `process` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/timelineCircle__default.png) · [5 панелей](captures/timelineCircle.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=12.5px (ovf:0, oob:0) | de=11.5px (ovf:0, oob:0) | narrow=14px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Установлен предел max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 25. `stepUp` — Восходящий процесс
- **Категория / происхождение:** `process` · `word-mapped` (`wordId: StepUpProcess`) · **Лимит узлов:** 1–5
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: StepUpProcess; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/stepUp__default.png) · [5 панелей](captures/stepUp.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=9.5px (ovf:0, oob:0) | de=11px (ovf:0, oob:0) | narrow=14px (ovf:0, oob:0) | wide=15.4px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Ограничение max: 5 для сохранения читаемой восходящей лестницы. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 26. `stepDown` — Нисходящий процесс
- **Категория / происхождение:** `process` · `custom-auraword` · **Лимит узлов:** 1–5
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/stepDown__default.png) · [5 панелей](captures/stepDown.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=9.5px (ovf:0, oob:0) | de=11px (ovf:0, oob:0) | narrow=14px (ovf:0, oob:0) | wide=15.4px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Ограничение max: 5 для сохранения читаемой нисходящей лестницы. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 27. `snake1` — Простой изогнутый процесс
- **Категория / происхождение:** `process` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/snake1__default.png) · [5 панелей](captures/snake1.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=9px (ovf:0, oob:0) | de=10px (ovf:0, oob:0) | narrow=15.5px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 28. `snake2` — Повторяющийся изогнутый процесс
- **Категория / происхождение:** `process` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/snake2__default.png) · [5 панелей](captures/snake2.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=9px (ovf:0, oob:0) | de=6.5px (ovf:0, oob:0) | narrow=7px (ovf:0, oob:0) | wide=16.2px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** German compound text shrinks to 6.5px (<9px floor)
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 29. `equation1` — Простое уравнение
- **Категория / происхождение:** `process` · `custom-auraword` · **Лимит узлов:** 2–4
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/equation1__default.png) · [5 панелей](captures/equation1.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=10.5px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=9.5px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Ограничение min: 2, max: 4 для сохранения уравнения с операторами + и = без схлопывания в сетку. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 30. `equationV` — Вертикальное уравнение
- **Категория / происхождение:** `process` · `custom-auraword` · **Лимит узлов:** 2–4
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/equationV__default.png) · [5 панелей](captures/equationV.png)
- **Метрики Chromium:** default=17px (ovf:0, oob:0) | long=15.5px (ovf:0, oob:0) | de=6.5px (ovf:0, oob:0) | narrow=9.5px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** German compound text shrinks to 6.5px (<9px floor)
- **Внесённые исправления:** Ограничение min: 2, max: 4. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 31. `cycle2` — Простой цикл
- **Категория / происхождение:** `cycle` · `word-mapped` (`wordId: cycle2`) · **Лимит узлов:** 1–8
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: cycle2; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/cycle2__default.png) · [5 панелей](captures/cycle2.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=7px (ovf:0, oob:0) | de=7px (ovf:0, oob:0) | narrow=11px (ovf:0, oob:0) | wide=12.4px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 7.0px (<9px floor) | German compound text shrinks to 7.0px (<9px floor)
- **Внесённые исправления:** Ограничение max: 8 (скрытые узлы сохраняются в dgm:dataModel). Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 32. `cycle1` — Текстовый цикл
- **Категория / происхождение:** `cycle` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/cycle1__default.png) · [5 панелей](captures/cycle1.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=7px (ovf:0, oob:0) | de=6.5px (ovf:0, oob:0) | narrow=10px (ovf:0, oob:0) | wide=12.4px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 7.0px (<9px floor) | German compound text shrinks to 6.5px (<9px floor)
- **Внесённые исправления:** Ограничение max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 33. `cycleBlock` — Блочный цикл
- **Категория / происхождение:** `cycle` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/cycleBlock__default.png) · [5 панелей](captures/cycleBlock.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=6.5px (ovf:0, oob:0) | de=12px (ovf:0, oob:0) | narrow=14.5px (ovf:0, oob:0) | wide=17.6px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 6.5px (<9px floor)
- **Внесённые исправления:** Ограничение max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 34. `cycleNon` — Ненаправленный цикл
- **Категория / происхождение:** `cycle` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/cycleNon__default.png) · [5 панелей](captures/cycleNon.png)
- **Метрики Chromium:** default=17.5px (ovf:0, oob:0) | long=7px (ovf:0, oob:0) | de=6.5px (ovf:0, oob:0) | narrow=10px (ovf:0, oob:0) | wide=12.4px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 7.0px (<9px floor) | German compound text shrinks to 6.5px (<9px floor)
- **Внесённые исправления:** Ограничение max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 35. `cycleCont` — Непрерывный цикл
- **Категория / происхождение:** `cycle` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/cycleCont__default.png) · [5 панелей](captures/cycleCont.png)
- **Метрики Chromium:** default=15.5px (ovf:0, oob:0) | long=7px (ovf:0, oob:0) | de=6px (ovf:0, oob:0) | narrow=9px (ovf:0, oob:0) | wide=12.4px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 7.0px (<9px floor) | German compound text shrinks to 6.0px (<9px floor)
- **Внесённые исправления:** Ограничение max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 36. `cycleMulti` — Разнонаправленный цикл
- **Категория / происхождение:** `cycle` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/cycleMulti__default.png) · [5 панелей](captures/cycleMulti.png)
- **Метрики Chromium:** default=17.5px (ovf:0, oob:0) | long=7px (ovf:0, oob:0) | de=6.5px (ovf:0, oob:0) | narrow=10px (ovf:0, oob:0) | wide=12.4px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 7.0px (<9px floor) | German compound text shrinks to 6.5px (<9px floor)
- **Внесённые исправления:** Ограничение max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 37. `cycleSeg` — Сегментированный цикл
- **Категория / происхождение:** `cycle` · `custom-auraword` · **Лимит узлов:** 1–7
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/cycleSeg__default.png) · [5 панелей](captures/cycleSeg.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=5px (ovf:0, oob:0) | de=10.5px (ovf:0, oob:0) | narrow=15.5px (ovf:0, oob:0) | wide=9px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 5.0px (<9px floor)
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 38. `pie` — Составная круговая диаграмма
- **Категория / происхождение:** `cycle` · `custom-auraword` · **Лимит узлов:** 1–7
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/pie__default.png) · [5 панелей](captures/pie.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=7.5px (ovf:0, oob:0) | de=11.5px (ovf:0, oob:0) | narrow=17px (ovf:0, oob:0) | wide=11.6px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 7.5px (<9px floor)
- **Внесённые исправления:** Переименован в «Составная круговая диаграмма» (честно: равные доли без числовых значений); max: 7. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 39. `radial1` — Простая радиальная
- **Категория / происхождение:** `cycle` · `word-mapped` (`wordId: radial1`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: radial1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/radial1__default.png) · [5 панелей](captures/radial1.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=8.5px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=13px (ovf:0, oob:0) | wide=14.3px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 8.5px (<9px floor)
- **Внесённые исправления:** Лимит отображаемых лучей maxSpokes=8 без удаления скрытых дочерних узлов из модели. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 40. `radialDiv` — Расходящаяся радиальная
- **Категория / происхождение:** `cycle` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/radialDiv__default.png) · [5 панелей](captures/radialDiv.png)
- **Метрики Chromium:** default=14.5px (ovf:0, oob:0) | long=7px (ovf:0, oob:0) | de=6.5px (ovf:0, oob:0) | narrow=9.5px (ovf:0, oob:0) | wide=12.7px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 7.0px (<9px floor) | German compound text shrinks to 6.5px (<9px floor)
- **Внесённые исправления:** Лимит отображаемых лучей maxSpokes=8 без потери данных модели. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 41. `radialVenn` — Радиальная диаграмма Венна
- **Категория / происхождение:** `cycle` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/radialVenn__default.png) · [5 панелей](captures/radialVenn.png)
- **Метрики Chromium:** default=16.2px (ovf:0, oob:0) | long=8px (ovf:0, oob:0) | de=7px (ovf:0, oob:0) | narrow=10.7px (ovf:0, oob:0) | wide=12.8px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 8.0px (<9px floor) | German compound text shrinks to 7.0px (<9px floor)
- **Внесённые исправления:** Лимит отображаемых лучей maxSpokes=6 без потери данных модели. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 42. `orgChart1` — Организационная диаграмма
- **Категория / происхождение:** `hierarchy` · `word-mapped` (`wordId: orgChart1`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: orgChart1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/orgChart1__default.png) · [5 панелей](captures/orgChart1.png)
- **Метрики Chromium:** default=16.7px (ovf:0, oob:0) | long=11.5px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=10.9px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 43. `hierarchy1` — Иерархия
- **Категория / происхождение:** `hierarchy` · `word-mapped` (`wordId: hierarchy1`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: hierarchy1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/hierarchy1__default.png) · [5 панелей](captures/hierarchy1.png)
- **Метрики Chromium:** default=16.7px (ovf:0, oob:0) | long=11.5px (ovf:0, oob:0) | de=12.5px (ovf:0, oob:0) | narrow=10.4px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 44. `orgNameTitle` — Организационная диаграмма с должностями
- **Категория / происхождение:** `hierarchy` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/orgNameTitle__default.png) · [5 панелей](captures/orgNameTitle.png)
- **Метрики Chromium:** default=9px (ovf:0, oob:0) | long=10.7px (ovf:0, oob:0) | de=9.2px (ovf:0, oob:0) | narrow=7.5px (ovf:0, oob:0) | wide=15.3px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 45. `orgHalf` — Организационная диаграмма с полукругами
- **Категория / происхождение:** `hierarchy` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/orgHalf__default.png) · [5 панелей](captures/orgHalf.png)
- **Метрики Chromium:** default=13.7px (ovf:0, oob:0) | long=11px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=9px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 46. `hierPic` — Иерархия с круглыми рисунками
- **Категория / происхождение:** `hierarchy` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/hierPic__default.png) · [5 панелей](captures/hierPic.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=11.5px (ovf:0, oob:0) | de=9.5px (ovf:0, oob:0) | narrow=7.5px (ovf:0, oob:0) | wide=14px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Добавлен резервный вывод инициалов (avatarInitials), если у узла есть текст и нет фото; убрана сплошная иконка-заглушка в exportMode. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 47. `hierLabeled` — Иерархия с подписями уровней
- **Категория / происхождение:** `hierarchy` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/hierLabeled__default.png) · [5 панелей](captures/hierLabeled.png)
- **Метрики Chromium:** default=16.7px (ovf:0, oob:0) | long=11.5px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=10.9px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 48. `hierH` — Горизонтальная иерархия
- **Категория / происхождение:** `hierarchy` · `word-mapped` (`wordId: hierarchy2`) · **Лимит узлов:** 1–99
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: hierarchy2; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/hierH__default.png) · [5 панелей](captures/hierH.png)
- **Метрики Chromium:** default=16.1px (ovf:0, oob:0) | long=11.5px (ovf:0, oob:0) | de=12.5px (ovf:0, oob:0) | narrow=7.5px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 49. `hierHOrg` — Горизонтальная организационная диаграмма
- **Категория / происхождение:** `hierarchy` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/hierHOrg__default.png) · [5 панелей](captures/hierHOrg.png)
- **Метрики Chromium:** default=16.1px (ovf:0, oob:0) | long=11.5px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=8px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 50. `hierHLab` — Горизонтальная иерархия с подписями
- **Категория / происхождение:** `hierarchy` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/hierHLab__default.png) · [5 панелей](captures/hierHLab.png)
- **Метрики Chromium:** default=16.1px (ovf:0, oob:0) | long=11.5px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=8px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 51. `hierMulti` — Горизонтальная многоуровневая иерархия
- **Категория / происхождение:** `hierarchy` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/hierMulti__default.png) · [5 панелей](captures/hierMulti.png)
- **Метрики Chromium:** default=13px (ovf:0, oob:0) | long=13.7px (ovf:0, oob:0) | de=13.7px (ovf:0, oob:0) | narrow=10.7px (ovf:0, oob:0) | wide=9px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Добавлены ортогональные соединительные линии родитель→потомок между столбцами за карточками. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 52. `balance1` — Баланс
- **Категория / происхождение:** `relationship` · `word-mapped` (`wordId: balance1`) · **Лимит узлов:** 2–2
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: balance1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/balance1__default.png) · [5 панелей](captures/balance1.png)
- **Метрики Chromium:** default=15px (ovf:0, oob:0) | long=19px (ovf:0, oob:0) | de=13.5px (ovf:0, oob:0) | narrow=17.5px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 53. `funnel1` — Воронка
- **Категория / происхождение:** `relationship` · `word-mapped` (`wordId: funnel1`) · **Лимит узлов:** 2–5
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: funnel1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/funnel1__default.png) · [5 панелей](captures/funnel1.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=9px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=8.5px (ovf:0, oob:0) | wide=15.7px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 54. `gear1` — Шестерёнки
- **Категория / происхождение:** `relationship` · `word-mapped` (`wordId: gear1`) · **Лимит узлов:** 1–3
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: gear1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/gear1__default.png) · [5 панелей](captures/gear1.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=9.5px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=16.5px (ovf:0, oob:0) | wide=15px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 55. `arrOpp` — Противоположные стрелки
- **Категория / происхождение:** `relationship` · `custom-auraword` · **Лимит узлов:** 2–2
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/arrOpp__default.png) · [5 панелей](captures/arrOpp.png)
- **Метрики Chromium:** default=17.4px (ovf:0, oob:0) | long=17.4px (ovf:0, oob:0) | de=17.4px (ovf:0, oob:0) | narrow=17.4px (ovf:0, oob:0) | wide=14.1px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 56. `arrConv` — Сходящиеся стрелки
- **Категория / происхождение:** `relationship` · `custom-auraword` · **Лимит узлов:** 2–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/arrConv__default.png) · [5 панелей](captures/arrConv.png)
- **Метрики Chromium:** default=17.9px (ovf:0, oob:0) | long=11.4px (ovf:0, oob:0) | de=10.5px (ovf:0, oob:0) | narrow=13.9px (ovf:0, oob:0) | wide=17.6px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Все элементы (включая обе колонки при n > 6) соединены через ортогональную шину, отводы и стрелку в центральный хаб; max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 57. `arrDiv` — Расходящиеся стрелки
- **Категория / происхождение:** `relationship` · `custom-auraword` · **Лимит узлов:** 2–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/arrDiv__default.png) · [5 панелей](captures/arrDiv.png)
- **Метрики Chromium:** default=17.9px (ovf:0, oob:0) | long=11.4px (ovf:0, oob:0) | de=10.5px (ovf:0, oob:0) | narrow=13.9px (ovf:0, oob:0) | wide=17.6px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Все элементы (включая обе колонки при n > 6) соединены через ортогональную шину и стрелки от центрального хаба; max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 58. `arrCounter` — Стрелки противовеса
- **Категория / происхождение:** `relationship` · `custom-auraword` · **Лимит узлов:** 2–2
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/arrCounter__default.png) · [5 панелей](captures/arrCounter.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=19px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=8px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 59. `venn1` — Простая диаграмма Венна
- **Категория / происхождение:** `relationship` · `word-mapped` (`wordId: venn1`) · **Лимит узлов:** 1–5
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: venn1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/venn1__default.png) · [5 панелей](captures/venn1.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=7.5px (ovf:0, oob:0) | de=9px (ovf:0, oob:0) | narrow=13px (ovf:0, oob:0) | wide=12.4px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 7.5px (<9px floor)
- **Внесённые исправления:** Ограничение max: 5 (проверено сохранение скрытых узлов в data1.xml). Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 60. `vennLinear` — Линейная диаграмма Венна
- **Категория / происхождение:** `relationship` · `custom-auraword` · **Лимит узлов:** 1–5
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/vennLinear__default.png) · [5 панелей](captures/vennLinear.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=8.5px (ovf:0, oob:0) | de=9.5px (ovf:0, oob:0) | narrow=9px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 8.5px (<9px floor)
- **Внесённые исправления:** Ограничение max: 5. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 61. `vennStacked` — Вложенные круги (составной Венн)
- **Категория / происхождение:** `relationship` · `custom-auraword` · **Лимит узлов:** 1–5
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/vennStacked__default.png) · [5 панелей](captures/vennStacked.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=7.5px (ovf:0, oob:0) | de=10.5px (ovf:0, oob:0) | narrow=16px (ovf:0, oob:0) | wide=11.9px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 7.5px (<9px floor)
- **Внесённые исправления:** Переименован в «Вложенные круги (составной Венн)»; max: 5. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 62. `target1` — Простая мишень
- **Категория / происхождение:** `relationship` · `custom-auraword` · **Лимит узлов:** 1–6
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/target1__default.png) · [5 панелей](captures/target1.png)
- **Метрики Chromium:** default=14.9px (ovf:0, oob:0) | long=12.4px (ovf:0, oob:0) | de=14.9px (ovf:0, oob:0) | narrow=13.9px (ovf:0, oob:0) | wide=10.3px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 63. `circleRel` — Круговая связь
- **Категория / происхождение:** `relationship` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/circleRel__default.png) · [5 панелей](captures/circleRel.png)
- **Метрики Chromium:** default=15.5px (ovf:0, oob:0) | long=7px (ovf:0, oob:0) | de=6.5px (ovf:0, oob:0) | narrow=9.5px (ovf:0, oob:0) | wide=12.4px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 7.0px (<9px floor) | German compound text shrinks to 6.5px (<9px floor)
- **Внесённые исправления:** Лимит отображаемых лучей maxSpokes=8 без потери данных модели. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 64. `radialConv` — Сходящаяся радиальная
- **Категория / происхождение:** `relationship` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/radialConv__default.png) · [5 панелей](captures/radialConv.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=8px (ovf:0, oob:0) | de=6px (ovf:0, oob:0) | narrow=9.5px (ovf:0, oob:0) | wide=11.9px (ovf:0, oob:0)
- **Замечания аудита (экстремальные тексты):** max-long RU text shrinks to 8.0px (<9px floor) | German compound text shrinks to 6.0px (<9px floor)
- **Внесённые исправления:** Лимит отображаемых лучей maxSpokes=8 без потери данных модели. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 65. `matrix3` — Простая матрица
- **Категория / происхождение:** `matrix` · `word-mapped` (`wordId: matrix3`) · **Лимит узлов:** 1–4
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: matrix3; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/matrix3__default.png) · [5 панелей](captures/matrix3.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=19px (ovf:0, oob:0) | de=16px (ovf:0, oob:0) | narrow=19px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 66. `matrix1` — Матрица с заголовком
- **Категория / происхождение:** `matrix` · `word-mapped` (`wordId: matrix1`) · **Лимит узлов:** 1–5
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: matrix1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/matrix1__default.png) · [5 панелей](captures/matrix1.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=19px (ovf:0, oob:0) | de=19px (ovf:0, oob:0) | narrow=19px (ovf:0, oob:0) | wide=14.8px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 67. `matrix2` — Сетка
- **Категория / происхождение:** `matrix` · `custom-auraword` · **Лимит узлов:** 1–4
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/matrix2__default.png) · [5 панелей](captures/matrix2.png)
- **Метрики Chromium:** default=14px (ovf:0, oob:0) | long=14px (ovf:0, oob:0) | de=14px (ovf:0, oob:0) | narrow=14px (ovf:0, oob:0) | wide=14px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 68. `matrixCycle` — Циклическая матрица
- **Категория / происхождение:** `matrix` · `custom-auraword` · **Лимит узлов:** 1–4
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/matrixCycle__default.png) · [5 панелей](captures/matrixCycle.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=17px (ovf:0, oob:0) | de=13.5px (ovf:0, oob:0) | narrow=12.5px (ovf:0, oob:0) | wide=19px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 69. `pyramid1` — Простая пирамида
- **Категория / происхождение:** `pyramid` · `word-mapped` (`wordId: pyramid1`) · **Лимит узлов:** 1–8
- **Эталон Word:** UNVERIFIED_IN_WORD (wordId: pyramid1; в Linux-контейнере отсутствует Microsoft Word Desktop, реальный эталон Word недоступен)
- **Скриншоты AuraWord (Chromium):** [default](captures/pyramid1__default.png) · [5 панелей](captures/pyramid1.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=10.4px (ovf:0, oob:0) | de=10.5px (ovf:0, oob:0) | narrow=14px (ovf:0, oob:0) | wide=9.5px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 70. `pyramidInv` — Перевёрнутая пирамида
- **Категория / происхождение:** `pyramid` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/pyramidInv__default.png) · [5 панелей](captures/pyramidInv.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=10.4px (ovf:0, oob:0) | de=10.5px (ovf:0, oob:0) | narrow=14px (ovf:0, oob:0) | wide=9.5px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 71. `pyramidSeg` — Сегментированная пирамида
- **Категория / происхождение:** `pyramid` · `custom-auraword` · **Лимит узлов:** 1–6
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/pyramidSeg__default.png) · [5 панелей](captures/pyramidSeg.png)
- **Метрики Chromium:** default=15px (ovf:0, oob:0) | long=13.5px (ovf:0, oob:0) | de=15px (ovf:0, oob:0) | narrow=15px (ovf:0, oob:0) | wide=11.6px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 72. `pyramidList` — Список-пирамида
- **Категория / происхождение:** `pyramid` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/pyramidList__default.png) · [5 панелей](captures/pyramidList.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=12.4px (ovf:0, oob:0) | de=19px (ovf:0, oob:0) | narrow=18px (ovf:0, oob:0) | wide=9px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 73. `picAccent` — Список с акцентными рисунками
- **Категория / происхождение:** `picture` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/picAccent__default.png) · [5 панелей](captures/picAccent.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=15.5px (ovf:0, oob:0) | de=19px (ovf:0, oob:0) | narrow=19px (ovf:0, oob:0) | wide=17px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Ограничение max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 74. `picCaption` — Рисунки с подписями
- **Категория / происхождение:** `picture` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/picCaption__default.png) · [5 панелей](captures/picCaption.png)
- **Метрики Chromium:** default=15px (ovf:0, oob:0) | long=11px (ovf:0, oob:0) | de=10px (ovf:0, oob:0) | narrow=8.5px (ovf:0, oob:0) | wide=15px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Ограничение max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 75. `picCaptionCircle` — Круглые рисунки с подписями
- **Категория / происхождение:** `picture` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/picCaptionCircle__default.png) · [5 панелей](captures/picCaptionCircle.png)
- **Метрики Chromium:** default=15px (ovf:0, oob:0) | long=11px (ovf:0, oob:0) | de=10px (ovf:0, oob:0) | narrow=8.5px (ovf:0, oob:0) | wide=15px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Ограничение max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 76. `picBend` — Изогнутый список с рисунками
- **Категория / происхождение:** `picture` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/picBend__default.png) · [5 панелей](captures/picBend.png)
- **Метрики Chromium:** default=15px (ovf:0, oob:0) | long=12px (ovf:0, oob:0) | de=11.5px (ovf:0, oob:0) | narrow=15px (ovf:0, oob:0) | wide=15px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Ограничение max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 77. `picCallout` — Круглый рисунок с выносками
- **Категория / происхождение:** `picture` · `custom-auraword` · **Лимит узлов:** 1–99
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/picCallout__default.png) · [5 панелей](captures/picCallout.png)
- **Метрики Chromium:** default=15.5px (ovf:0, oob:0) | long=11.4px (ovf:0, oob:0) | de=14.5px (ovf:0, oob:0) | narrow=13px (ovf:0, oob:0) | wide=9px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Добавлены соединительные линии от центрального круга с изображением к каждой выноске. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`

### 78. `picTitled` — Рисунки с заголовками
- **Категория / происхождение:** `picture` · `custom-auraword` · **Лимит узлов:** 1–8
- **Эталон Word:** NO_DIRECT_WORD_EQUIVALENT (пользовательский макет AuraWord)
- **Скриншоты AuraWord (Chromium):** [default](captures/picTitled__default.png) · [5 панелей](captures/picTitled.png)
- **Метрики Chromium:** default=19px (ovf:0, oob:0) | long=11px (ovf:0, oob:0) | de=10px (ovf:0, oob:0) | narrow=9px (ovf:0, oob:0) | wide=16.4px (ovf:0, oob:0)
- **Замечания аудита:** нет
- **Внесённые исправления:** Ограничение max: 8. Общие исправления revamp: OPC-связь word/diagrams/_rels/dataN.xml.rels вместо document.xml.rels, привязка dsp:sp/@modelId к dgm:pt/@modelId, подавление [Текст] и пустых буллетов в exportMode, переименованная честная пометка word-mapped (не проверено в Word), удаление по Backspace и Delete.
- **Статус рендера AuraWord:** `AURAWORD_RENDER_OK` · **Word / LibreOffice / ONLYOFFICE / Google Docs / Collabora:** `NOT_TESTED` · **Приёмка:** `NOT_ACCEPTED_UNVERIFIED_EXTERNAL`
