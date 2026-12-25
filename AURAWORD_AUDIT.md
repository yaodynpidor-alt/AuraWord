# AuraWord — аудит исходного состояния

## Что было найдено

Репозиторий **не содержал проекта AuraWord**. Единственное содержимое — шаблон «Next.js 16 + Drizzle ORM + PostgreSQL»:

| Элемент | Состояние |
|---|---|
| `src/app/page.tsx` | Заглушка «Starter template» |
| `src/db/schema.ts` | Пустой |
| `src/app/api/health/route.ts` | Рабочий health-check |
| Rust / Cargo / workspace | **Отсутствуют** (`cargo`, `rustc` не установлены в среде) |
| Microsoft Word | **Не установлен** (Linux-песочница) |
| Тесты, document model, DOCX, UI | Отсутствуют |

Поэтому пункты задания про `cargo fmt/check/test/clippy`, аудит существующих crates и повторное использование Rust-кода **не выполнимы**: проверять нечего.

## Ограничения среды (технические риски)

1. Платформа требует Next.js-приложение, которое проходит `next build` и `/api/health`. Rust-приложение под Windows она не принимает.
2. В среде нет Rust-тулчейна, MinGW/MSVC и Windows SDK; кросс-компиляция GUI-приложения для Windows и проверка `.exe` невозможны. Запустить Windows-исполняемый файл здесь нельзя.
3. Оригинальный Word недоступен → попиксельное сравнение и исследование Options проведены быть не могли (см. `AURAWORD_WORD_REFERENCE.md`).

## Принятое инженерное решение

Реализовать AuraWord как **веб-приложение** (Next.js App Router, React, PostgreSQL/Drizzle) с интерфейсом в стиле Word. Это **нарушает** требования «Rust only», «готовый .exe» и «ZIP-архив» — они не выполнены (подробно в `AURAWORD_FINAL_REPORT.md`).

## Используемые зависимости

`next`, `react`, `drizzle-orm`, `pg`, `lucide-react` (иконки), `mammoth` (импорт DOCX → HTML), `html-to-docx` (экспорт HTML → DOCX). Для ручных проверок использовался Playwright (вне проекта, в `/tmp`).

## Известные архитектурные риски текущей реализации

- Редактор — `contenteditable` + `document.execCommand` (устаревший API). Модель документа — DOM/HTML, а не структурированное дерево Document/Section/Paragraph/Run.
- Пагинация приблизительная (см. FEATURE_MATRIX, P-PAGES).
- DOCX-экспорт идёт через HTML → `html-to-docx`; DOCX-импорт — через `mammoth`: стили, комментарии, сноски, ревизии и т. д. теряются.
