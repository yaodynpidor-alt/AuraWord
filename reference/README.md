# AuraWord Reference

Эталонная копия исходного проекта AuraWord (React + Vite + Tailwind CSS), взятая с локального ПК.

## Источник

`C:\Users\mpru4\Downloads\auraword-improved`

## Содержимое

| Путь | Описание |
|------|----------|
| `auraword-improved/auraword_work/dist/index.html` | Собранное веб-приложение (~799 KB, vite-plugin-singlefile) |
| `auraword-improved/auraword_work/src/` | Исходный код TypeScript/React (модель документа, DOCX reader/writer, редактор, лента, диалоги, автосохранение) |
| `auraword-improved/auraword_work/tests/` | Тесты (vitest, Playwright e2e) |
| `auraword-improved/auraword_work/artifacts/` | Скриншоты интерфейса + образец DOCX |
| `auraword-improved/auraword_work/package.json` / `vite.config.ts` / `tsconfig.json` | Конфигурация Vite + React |
| `auraword-improved/auraword_work/start.bat` | Скрипт запуска: `npm run dev` |

## Технологический стек

- TypeScript + React 19 + Vite 7 + Tailwind CSS 4
- Веб-приложение (запускается в браузере, нет нативного EXE)
- jszip (ZIP-контейнер DOCX), lucide-react (иконки)
- playwright, vitest, jsdom (тестирование)
- Нет Rust, нет C++, нет DLL

## Как запустить

**Режим разработки:** `npm run dev` (или `start.bat`) → `http://localhost:5173`

**Продакшн сборка:** `npm run build` → `dist/index.html`

**Предпросмотр:** `npm run preview`

## Проверка (из AURAWORD_FINAL_REPORT.md)

- `tsc --noEmit` (strict) — без ошибок
- `npm run build` — успешно
- `npx vitest run` — 9/9
- `node tests/e2e.mjs` — 14/14
- `node tests/e2e2.mjs` — все проверки пройдены
- `node tests/perf.mjs` — 113 страниц / 68 400 слов, загрузка+раскладка 303 мс
