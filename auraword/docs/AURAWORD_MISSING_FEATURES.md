> **УСТАРЕЛО (проверено 2026-12-28).** Документ написан до аудита и местами не соответствует коду (например, говорит об отсутствии Rust-ядра/нативного DOCX, хотя они есть). Актуальные документы: [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md), [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md), [ARCHITECTURE_AUDIT](AURAWORD_ARCHITECTURE_AUDIT.md), [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md), [TEST_MATRIX](AURAWORD_TEST_MATRIX.md), [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md), [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md).

# Отсутствующие и недоказанные функции (ничего не удалено из каталога)

| Область | Статус | Комментарий |
|---|---|---|
| Rust-ядро (модель, транзакции, Undo/Redo, DOCX) | MISSING | Сейчас вся логика — TypeScript + браузерный execCommand |
| Windows EXE / Portable / Installer / Full-Project ZIP | MISSING (BLOCKED) | Нет Rust/Tauri/Electron/Windows CI в среде |
| Безрамочное окно, Snap, Alt+F4, multi-monitor | MISSING | Требует Desktop-оболочки |
| Pixel-diff с Reference (10 проходов на скриншот) | NOT STARTED | Нет файлов Reference; сделана только визуальная сверка |
| Каталог 102% функций Word (10 проходов) | NOT STARTED | Реализован набор вкладок из Reference (web), без Draw/Design/Mailings/Developer |
| Нативный DOCX round-trip без потерь (styles, numbering, sections, comments, tracked changes, DrawingML) | MISSING | .docx читается mammoth (теряет часть форматирования), пишется html-docx-js (altChunk) |
| SmartArt (DrawingML) | PARTIAL | реализован; не проверен в Word; каталог неполный (см. AURAWORD_SMARTART_IMPLEMENTATION.md) |
| Диаграммы (charts), группировка фигур | MISSING | |
| Фигуры (6 форм), WordArt (12 стилей), текстовые поля | PARTIAL | CSS-фигуры, без OOXML-экспорта как DrawingML |
| OMML-формулы | PARTIAL | только текстовые пресеты |
| Настоящая пагинация/разрыв страниц в потоке | PARTIAL | непрерывный поток + визуальные границы страниц |
| Mail Merge, конверты, наклейки, Developer, макросы, content controls | MISSING | |
| Compare/Merge, защита документа, шаблоны, свойства | MISSING | |
| Грамматика, словари, перевод | MISSING | только орфография браузера |
| Изменение/создание стилей, многоуровневые списки | PARTIAL | кнопки есть, диалогов нет |
| Диктовка на реальном микрофоне (RU/DE/EN) | IMPLEMENTED, NOT TESTED | зависит от Web Speech API браузера (онлайн-служба); Vosk/офлайн-модели не подключены |
| Draw, Design, Mailings, Developer, File → Options, Trust Center | MISSING | |
