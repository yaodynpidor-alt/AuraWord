> **SUPERSEDED (2026-12-28).** Документ описывает другую ревизию и/или проверки в headless Chromium, а не реальный Windows EXE; не используйте его как доказательство. Актуально: [AURAWORD_PROJECT_AUDIT.md](AURAWORD_PROJECT_AUDIT.md), [AURAWORD_WINDOWS_BUILD_FIXES.md](AURAWORD_WINDOWS_BUILD_FIXES.md), [AURAWORD_EXE_RUNTIME_QA.md](AURAWORD_EXE_RUNTIME_QA.md), [AURAWORD_WORD_FEATURE_MATRIX.md](AURAWORD_WORD_FEATURE_MATRIX.md).

# Отчёт о тестировании (визуальном, функциональном, регрессионном)

Дата прогона: 2026-12-26T22:43:29.266Z. Среда: Chromium (headless, Linux), окно 1600×900, DPR 1, собранный `dist/index.html`. Скрипты: `scripts/e2e.mjs` (E2E), `scripts/smartart-test.ts` (юнит/дымовой тест движка), `scripts/icon-audit.ts`.
Статус PASS ставится только для тестов, которые реально выполнены в этом прогоне.

## Итог E2E: 30/30

| № | Тест | Результат |
|---|---|---|
| 1 | app loads without runtime errors | PASS (выполнен) |
| 2 | regression: typing, bold, undo | PASS (выполнен) |
| 3 | regression: ribbon tabs all render | PASS (выполнен) |
| 4 | SmartArt: Insert tab has SmartArt command, dialog opens with 8 categories + All | PASS (выполнен) |
| 5 | SmartArt: category filter, selection shows name/description/preview | PASS (выполнен) |
| 6 | SmartArt: Cancel inserts nothing; OK inserts editable SmartArt (not an image) | PASS (выполнен) |
| 7 | SmartArt: contextual tabs Design + Format appear on selection | PASS (выполнен) |
| 8 | SmartArt: edit text in shape (double click) and via Text Pane | PASS (выполнен) |
| 9 | SmartArt: Add shape / Add bullet / promote / demote / move / delete | PASS (выполнен) |
| 10 | SmartArt: layout switch keeps content; max-limit layouts keep hidden text with ✕ in pane | PASS (выполнен) |
| 11 | SmartArt: Change colors (preview on hover, apply) and styles | PASS (выполнен) |
| 12 | SmartArt Format: fill / outline / effects / WordArt per shape; reset shape | PASS (выполнен) |
| 13 | SmartArt: right-to-left, resize via Spin, undo/redo inside SmartArt | PASS (выполнен) |
| 14 | Context menu on SmartArt shape (mouse): items, no browser menu, closes on Escape | PASS (выполнен) |
| 15 | Context menu: keyboard navigation + submenu + Shift+F10 | PASS (выполнен) |
| 16 | Context menu: Add shape ▸ submenu executes real op | PASS (выполнен) |
| 17 | Context menu: text — selection, Mini Toolbar, Font dialog | PASS (выполнен) |
| 18 | Context menu: paragraph commands (align, spacing, bullets, styles) | PASS (выполнен) |
| 19 | Context menu: hyperlink (open/edit/copy/remove) | PASS (выполнен) |
| 20 | Context menu: lists — marker menu, restart numbering, continue numbering, type change | PASS (выполнен) |
| 21 | Context menu: tables — insert/delete rows & columns, merge/split, align, borders dialog | PASS (выполнен) |
| 22 | Context menu: picture — wrap modes, size dialog, alt text, rotate, change/save entries | PASS (выполнен) |
| 23 | Context menu: text box / shape / WordArt | PASS (выполнен) |
| 24 | Context menu stays inside the window (edge positioning) | PASS (выполнен) |
| 25 | Browser native menu is suppressed outside inputs; inputs keep native | PASS (выполнен) |
| 26 | DOCX: save keeps SmartArt as DrawingML diagram parts (not pictures) | PASS (выполнен) |
| 27 | DOCX: reopen restores editable SmartArt (layout, text, structure) + surrounding text | PASS (выполнен) |
| 28 | DOCX: Word-native import path (no AuraWord extension): structure + layout mapped from standard parts | PASS (выполнен) |
| 29 | Regression: HTML autosave restores document with SmartArt after reload | PASS (выполнен) |
| 30 | No runtime errors during the whole run | PASS (выполнен) |

## Движок SmartArt (Node, `npx tsx scripts/smartart-test.ts`)
78 макетов × 1…9 узлов × (без/с подпунктами) + 38 цветовых схем × 14 стилей + правила outline-операций (добавить/понизить/повысить/переместить/удалить с сохранением текста) + лимит макета (matrix3 скрывает >4 узлов, не удаляя): **12 708 проверок, 0 сбоев** (последний запуск). Проверяется конечность геометрии (нет NaN/undefined) и отсутствие исключений — не «красота».

## Матрица
| Область | Покрыто тестами | НЕ покрыто |
|---|---|---|
| Визуальные | скриншоты вкладок/диалога/меню (docs/visual); просмотрены вручную: 03, 04, 10, cs0 | сравнение с эталоном Word (нет эталона); DPI 125/150; остальные скриншоты не просмотрены; Mini Toolbar снят в момент анимации появления (прозрачность — не дефект) |
| Контекстные меню | текст, абзац, ссылка, список (маркер, restart, continue, тип), таблица (вставка строки/столбца, выравнивание, границы, удаление столбца/таблицы), рисунок (обтекание, alt, поворот), фигура, SmartArt (мышь, Shift+F10, подменю), позиция у края окна, подавление браузерного меню | сноски, примечания, колонтитулы, номер страницы, Объединить/Разделить, Свойства таблицы, Размер и положение, Формат рисунка/фигуры (диалоги), «Изменить рисунок», «Сохранить как рисунок», навигация →/← по подменю (только дымовой прогон без проверки результата) |
| SmartArt | вставка, отмена, категории, 7 команд Design, правка текста (холст и панель), структура, смена макета с сохранением содержимого, лимиты, цвета (предпросмотр без фиксации + применение), стиль, формат фигуры (заливка/эффект/WordArt/форма/сброс), RTL, Undo/Redo, размер, сохранение/открытие DOCX, автосохранение | большинство из 78 макетов визуально не просматривалось человеком; импорт реального файла Word; открытие экспорта в настоящем Word |
| Регрессия | ввод текста, жирный, undo, 7 вкладок ленты, автосохранение/перезагрузка | таблицы/рисунки через ленту, поиск/замена, примечания, диктовка, печать — вручную в этой сессии не перепроверялись (код не менялся, кроме сигнатур окна «ask» и замены mammoth→readDocx в «Открыть .docx») |
