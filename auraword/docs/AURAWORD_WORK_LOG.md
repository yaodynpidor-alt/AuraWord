> **УСТАРЕЛО (проверено 2026-12-28).** Документ написан до аудита и местами не соответствует коду (например, говорит об отсутствии Rust-ядра/нативного DOCX, хотя они есть). Актуальные документы: [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md), [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md), [ARCHITECTURE_AUDIT](AURAWORD_ARCHITECTURE_AUDIT.md), [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md), [TEST_MATRIX](AURAWORD_TEST_MATRIX.md), [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md), [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md).

# AuraWord — журнал работ

## Предыдущие этапы (кратко)
Веб-редактор в стиле Word Online (RU): лента, таблицы, рисунки, ссылки, рецензирование, диктовка, файлы (см. git-историю). Rust/Windows-сборка, нативный DOCX — BLOCKED/MISSING.

## Этап 1 — Аудит (эта сессия)
* Репозиторий склонирован; зафиксированы работающие функции: contentEditable-редактор, форматирование, стили, списки, таблицы (`tableOp`), рисунки, гиперссылки, сноски, оглавление, примечания, Track Changes, поиск/замена, диктовка, DOCX через html-docx-js/mammoth, автосохранение.
* Найдено: SmartArt отсутствует, контекстных меню Word нет (браузерное), Mini Toolbar нет, DOCX не содержит DrawingML. Эталонов Word Desktop нет.
* Среда: Chromium для тестов получен через `@sparticuz/chromium` + распакованные библиотеки (системные libnspr4/libnss3 отсутствуют, root нет).

## Этап 2 — Визуальная система
* Аудит иконок (`icon-audit`) — найдено/исправлено 4 дефекта; добавлено 11 иконок единого стиля (smartart, addShape, textPane, moveUp, moveDown, rtlSwap, colors, shapes, wordart, hyperlinkOpen).
* Вкладки и палитра не тронуты.

## Этап 3 — SmartArt
Модель/операции (`model.ts`), геометрия (`shapes.ts`), 78 макетов (`layouts.ts`), рендер в SVG со стилями/эффектами (`render.ts`), OOXML (`ooxml.ts`, `docx.ts`), UI (`ui.tsx`), контроллер (`useSmartArt.ts`).
Результат контактного листа макетов (первые 12 просмотрены человеком) → исправлены перенос слов и размер кегля.

## Этап 4 — Контекстное форматирование
`ContextMenu.tsx`: движок меню (подменю, клавиатура, отражение от краёв), Mini Toolbar, построители для 10 типов объектов; расширен диалог `ask` (select/check/color). Найдено E2E-тестом и исправлено: подменю не закрывало родителя; асинхронный запуск команд (теперь синхронно).

## Этап 5 — Проверка
E2E 30/30 (после исправлений; первый прогон 19/30 — часть падений была ошибками тестов, часть — реальными багами: закрытие подменю, коллизия названий «Вставить»). Подробности — `AURAWORD_VISUAL_TEST_REPORT.md`.

## Что осталось
1. Эталонные скриншоты Word Desktop → pixel-diff (Ribbon, галереи, меню, Mini Toolbar, строка состояния) при 100/125/150 %.
2. Проверка DOCX со SmartArt в настоящем Word (оба направления) и импорт реальных файлов Word.
3. Полные `layoutDef` для всех макетов; расширение каталога до полного набора Word.
4. Группировка фигур, диаграммы, подсказки орфографии, диалоги Word «Шрифт/Абзац» с вкладками.
5. Ручной просмотр оставшихся 66 макетов (`docs/smartart/contact-sheet.html`) и скриншотов `docs/visual`.
