# AuraWord — прогресс

Статусы: NOT STARTED · IN PROGRESS · IMPLEMENTED (код есть) · VERIFIED (прошёл тест). Среда: Chromium/Linux; Windows недоступна.

| Блок | Статус | Подтверждение / чего не хватает |
|---|---|---|
| Desktop-оболочка (безрамочное окно, loadFile, блок сети) | IMPLEMENTED | `tests/no-localhost.mjs` — VERIFIED статически. Запуск EXE не выполнялся |
| Portable ZIP win-x64 | IMPLEMENTED | `release/AuraWord-win-x64-portable.zip` собран, содержимое — официальный Electron 33.4.11 + AuraWord. **Не запускался** |
| Установщик NSIS | NOT STARTED | Нужна Windows/Wine |
| Кнопки окна, перетаскивание, resize | IMPLEMENTED | Только код; не проверено на Windows |
| DPI, несколько мониторов | IN PROGRESS | Логика восстановления позиции есть; не проверена |
| Вкладка «Главная» — геометрия | IMPLEMENTED | Измерения: `docs/compare/home-before.png` ↔ `home-after.png`; сверка по координатам эталона (см. VISUAL_AUDIT) |
| Верхняя панель вкладок | IMPLEMENTED | Измерено/сверено визуально |
| Нижняя панель | NOT STARTED | Эталона нет в присланных скриншотах |
| Выпадающие меню | IN PROGRESS | Палитры переработаны; остальные меню — прежние (аккуратные, но без вложенных меню) |
| Иконки Главной | IN PROGRESS | Fluent-иконки, размеры сверены; полный поштучный пересмотр не выполнен |
| SmartArt: модель/рендер/25 макетов | VERIFIED | `tests/smartart.sheet.mjs` + визуальный просмотр листа |
| SmartArt: вставка/правка/макет/направление/undo/ресайз | VERIFIED | `tests/smartart.e2e.mjs` — 10/10 |
| SmartArt: DOCX туда-обратно (структура) | VERIFIED (только AuraWord→AuraWord) | `smartart.e2e.mjs`, `docx.e2e.mjs`, `verify_docx.py` |
| SmartArt: открытие в Word как SmartArt | NOT STARTED | Word покажет картинку |
| Диаграммы, OMML, текстовые поля, WordArt | NOT STARTED | |
| Таблицы (контекстные инструменты) | IMPLEMENTED | Частично; без отдельной вкладки |
| Изображения (формат) | IN PROGRESS | Нет обрезки/поворота/обтекания |
| Рецензирование | IMPLEMENTED | Комментарии/исправления — были проверены ранее; сравнение/защита — NOT STARTED |
| DOCX целостность пакета | VERIFIED | `tests/verify_docx.py` на смешанном документе: XML корректен, связи и content types целы |
| DOCX на файлах Microsoft Word | NOT STARTED | Нет корпуса файлов |
| Пагинация | VERIFIED | 256 стр. (предыдущая итерация); сейчас: 1500 абзацев → вставка 571 мс |
| Производительность | VERIFIED (Linux/Chromium) | См. `TESTING.md` |
