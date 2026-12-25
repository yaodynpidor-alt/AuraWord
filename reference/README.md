# AuraWord Reference

Этот каталог содержит эталонную копию исходного проекта AuraWord (React + Vite + Tailwind CSS), сохранённую в ZIP-архиве.

## Содержимое

| Путь | Описание |
|------|----------|
| `auraword-microsoft-word-alternative-reference.zip` | Оригинальный ZIP-архив проекта с ПК |
| `original-development/` | Распакованное содержимое архива |

## Происхождение

Архив взят с локального ПК: `C:\Users\mpru4\Downloads\Архивы\auraword-microsoft-word-alternative.zip`

## Технологический стек

- **TypeScript + React 19 + Vite + Tailwind CSS 4**
- Веб-приложение (одностраничное, `dist/index.html` после сборки)
- Собственная документная модель, DOCX/OOXML reader-writer, пагинация, система команд (346 команд)
- Редактор на базе `contenteditable` браузера
- Хранение в IndexedDB (автосохранение, восстановление)
- Зависимости: `jszip` (ZIP-контейнер), `lucide-react` (иконки), `playwright`, `vitest`, `jsdom`
- Нет Rust, нет нативного EXE, нет DLL

## Проверка (из AURAWORD_FINAL_REPORT.md)

- `tsc --noEmit` (strict) — без ошибок
- `npm run build` — успешно (`dist/index.html`, ≈796 KB)
- `npx vitest run` — 9/9
- Playwright e2e — 14/14 + 14/14 (второй набор)
- Производительность: 113 страниц / 68 400 слов, загрузка+раскладка 303 мс

## Отличие от нативной версии

Это **веб-версия** AuraWord, в отличие от нативной C++ версии в `native/dist/AuraWord.exe`. Не содержит исполняемого файла для Windows — запускается через браузер после сборки Vite.
