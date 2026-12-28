> **УСТАРЕЛО (проверено 2026-12-28).** Документ написан до аудита и местами не соответствует коду (например, говорит об отсутствии Rust-ядра/нативного DOCX, хотя они есть). Актуальные документы: [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md), [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md), [ARCHITECTURE_AUDIT](AURAWORD_ARCHITECTURE_AUDIT.md), [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md), [TEST_MATRIX](AURAWORD_TEST_MATRIX.md), [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md), [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md).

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
