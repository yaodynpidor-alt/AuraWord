# AuraWord Reference

Этот каталог содержит эталонную копию исходного проекта AuraWord (Next.js + PostgreSQL), сохранившуюся в ZIP-архиве.

## Содержимое

| Путь | Описание |
|------|----------|
| `auraword-word-processor-development-reference.zip` | Оригинальный ZIP-архив проекта с ПК |
| `original-development/` | Распакованное содержимое архива |

## Происхождение

Архив взят с локального ПК: `C:\Users\mpru4\Downloads\Архивы\auraword-word-processor-development (2).zip`

Это точка отсчёта (baseline) до перехода на нативную C++ реализацию в ветке `native/`.

## Версия

На момент сохранения проект представлял собой Next.js 16 приложение с:
- App Router (`src/app`)
- Drizzle ORM + PostgreSQL (`src/db`)
- DOCX импорт/экспорт (`html-to-docx`, `mammoth`)
- React 19 + Tailwind CSS 4
