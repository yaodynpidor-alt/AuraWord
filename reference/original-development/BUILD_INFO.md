# Сборка и запуск

**Это Next.js-приложение, а не Rust/Windows `.exe`.** Артефакта `AuraWord_Release.zip` нет.

## Требования
Node.js 20+, PostgreSQL, переменная `DATABASE_URL` (файл `.env`).

## Команды
```
npm install
npx drizzle-kit push      # создать таблицы documents, document_versions
npm run build
npm run start             # http://localhost:3000
```
Проверки: `npx next typegen`, `npx tsc --noEmit`, `npm run build`. Ручной E2E-сценарий: `tests/ui/e2e.mjs` (требует Playwright и запущенный сервер на :3100; не входит в сборку).

## Структура
- `src/components/AuraWord.tsx` — состояние документа, история, сохранение, реестр команд, раскладка окна
- `src/components/Ribbon.tsx`, `ui.tsx`, `Dialogs.tsx`, `Backstage.tsx`, `Ruler.tsx`
- `src/lib/dom.ts` (выделение, поиск, санитайзер, пагинация), `tables.ts`, `settings.ts`, `types.ts`
- `src/app/api/documents*` — CRUD, версии; `api/export/docx`, `api/import/docx`
- `src/db/schema.ts` — Drizzle-схема
