# AURAWORD_AUDIT

## 1. Что обнаружено в репозитории на старте

| Пункт | Факт |
|---|---|
| Содержимое | Пустой шаблон «React + Vite + Tailwind»: `src/App.tsx` («Ready to build»), `src/main.tsx`, `src/index.css`, `src/utils/cn.ts`, `vite.config.ts`, `index.html`. |
| Rust | **Отсутствует.** Нет `Cargo.toml`, workspace, crates (`document_model`, `document_media`, `document_review`, `app_ui` не существуют). `cargo`/`rustc` в окружении не установлены. |
| Предыдущая реализация AuraWord | Не найдена: нет document model, движка редактирования, рендеринга, DOCX-обработки, undo/redo, тестов. |
| Известные ошибки | Нет (нечего ломать). |

## 2. Исходные проверки (из ТЗ) и их замена

| Команда из ТЗ | Результат | Замена |
|---|---|---|
| `cargo fmt --all -- --check` | не выполнима: нет `cargo`, нет Rust-проекта | `tsc --noEmit` (strict, noUnusedLocals) |
| `cargo check --workspace` | не выполнима | `tsc --noEmit`, `vite build` |
| `cargo test --workspace` | не выполнима | `vitest run` (8 тестов), Playwright e2e |
| `cargo clippy …` | не выполнима | строгий TypeScript (`strict`, `noUnused*`) |

## 3. Ключевое архитектурное решение и его цена

Требование «Rust — основной и обязательный язык» **не выполнено**: песочница поставляет только Node/Vite/React/Tailwind, а итог собирается командой `npm run build` в один `dist/index.html`. Переписывать «всё на другом языке» запрещено, но здесь переписывать было нечего — проект пуст. Поэтому AuraWord реализован как **веб-приложение на TypeScript**, с собственными (не сторонними) подсистемами: документная модель, DOCX/OOXML-движок, пагинация, история, команды. Это ограничение зафиксировано как главное отклонение от ТЗ; перенос ядра (model/docx/layout) на Rust/WASM возможен, граница модулей для этого уже проведена (`src/model`, `src/docx`).

## 4. Архитектура (по факту)

| Подсистема | Модули | Состояние |
|---|---|---|
| Document Model | `src/model/types.ts`, `domModel.ts` (DOM⇄модель), `styles.ts`, `objects.ts`, `math.ts` | Структурная модель: Section/Paragraph/Run(Inline)/Table/Row/Cell/Image/Shape/Chart/Equation/Comment/Revision/Bookmark/Hyperlink/Field/Footnote/Style/Numbering |
| DOCX/OOXML | `src/docx/write.ts`, `read.ts` | Собственный writer/reader (JSZip только как ZIP-контейнер) |
| Editing / Selection / IME | `src/app/editor.ts` | Редактирование делегировано `contenteditable` браузера (IME, раскладки, выделение — нативные); форматирование/списки/таблицы — собственные операции |
| Undo/Redo | `editor.ts` (`tx`, `pushUndo`) | Транзакции = снимки чистой модели + позиции выделения; ввод и Backspace объединяются (1.2 с) |
| Layout / Pagination | `src/app/layout.ts` | Реальные страницы (листы), поля, секции, разрывы, висячие строки (≥2), разделение абзацев по строкам, разрыв таблиц по строкам |
| Rendering | DOM + CSS (`index.css`) | Листы рисуются отдельно от потока контента; печать — клонирование блоков на листы (`doc.ts: buildSheets`) |
| Command System | `src/app/commands.ts` | 346 команд с id/названием/описанием/категорией/клавишей/enabled/active/run |
| Ribbon / Dialogs / Design System | `src/ui/*`, `src/index.css` | Данные-ориентированный Ribbon, 50+ диалогов, токены светлой/тёмной темы |
| Persistence / Recovery | `doc.ts` | IndexedDB: recovery, локальная библиотека, версии, building blocks |

## 5. Что работает (подтверждено запуском)
Ввод RU/EN, Ctrl+B/Undo/Redo, пагинация A4 (794×1123, зазор 20 px), таблицы (вставка, строки), контекстные вкладки, DOCX сохранение/повторное открытие (текст, жирный, таблицы, секции, ландшафт, сноски, комментарии, оглавление, диаграмма, уравнение, колонтитул), track changes (ins/del, reject all), поиск/замена, номера страниц, тёмная тема, адаптивное сжатие Ribbon (1366/1024).

## 6. Известные проблемы и узкие места
- Не проверены вручную: IME (ввод через CJK/диктовку), реальная печать на принтер, открытие результата в Microsoft Word.
- Колонки: отображение CSS-колонками, постраничный перенос по колонкам отсутствует.
- Сноски хранятся структурно, но не размещаются внизу страницы (панель Notes).
- Track Changes не фиксирует форматирование и слияние абзацев.
- Абзацы с встроенными объектами не разрезаются между страницами (переносятся целиком).
- `font-family: Calibri` в песочнице отсутствует → подстановка (ширины строк отличаются от Word).

## 7. Технические риски
`document.execCommand` (устаревший API, используется для bold/italic/списков/insertHTML); CSS `zoom` и Custom Highlight API требуют современного Chromium; File System Access API — только Chromium (иначе скачивание).

## 8. Зависимости
`react`, `react-dom`, `tailwindcss` (шаблон) + `jszip` (ZIP), `lucide-react` (иконки). Dev: `vitest`, `jsdom`, `playwright`.

## 9. Повторное использование
Использованы только скелет Vite и `cn.ts`; остальное создано.
