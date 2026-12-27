# Матрица прогресса
| Блок | Статус |
|---|---|
| Оболочка и лента (8 вкладок) — сохранена | IMPLEMENTED (без изменений) |
| Контекстные вкладки «Конструктор SmartArt» / «Формат» | IMPLEMENTED |
| SmartArt: галерея, 78 макетов, 8 категорий | IMPLEMENTED (каталог НЕ полный относительно Word) |
| SmartArt: редактирование (текст, структура, область текста, уровни, порядок) | IMPLEMENTED, E2E-tested |
| SmartArt: цвета (38) и стили (14), предпросмотр при наведении | IMPLEMENTED, E2E-tested; 3-D стили — приближение |
| SmartArt Format: заливка/контур/эффекты/WordArt/форма/размер | IMPLEMENTED (группировка — N/A) |
| SmartArt ↔ DOCX (DrawingML diagram) | PARTIAL: экспорт/импорт реализованы и проверены на собственных файлах; **НЕ проверено в Word**, реальный файл Word не тестировался |
| Контекстные меню (текст, абзац, список, таблица, рисунок, фигура, SmartArt, ссылка, сноска, примечание, колонтитул) | IMPLEMENTED; часть команд без E2E (см. отчёт) |
| Mini Toolbar | IMPLEMENTED, E2E-tested |
| Group/Ungroup фигур | MISSING (пункты отключены) |
| Диаграммы (charts) | MISSING |
| Точное визуальное соответствие Word Desktop | NOT VERIFIED — нет эталонных скриншотов, pixel-diff не выполнялся |
| DPI 125/150 % | NOT TESTED |
| Нативный DOCX без altChunk, Rust-ядро, Windows EXE | MISSING (как и раньше) |
