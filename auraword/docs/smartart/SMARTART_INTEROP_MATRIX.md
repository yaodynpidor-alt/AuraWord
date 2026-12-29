# Матрица интероперабельности SmartArt (DOCX / OPC)

- **Дата:** 2026-12-29T17:47:19.601Z
- **Среда:** Linux-контейнер. Внешние офисные пакеты отсутствуют (`which cargo libreoffice soffice onlyoffice-desktopeditors` — пусто).

## 1. Реальные исправления ECMA-376 OPC и экспорта, внесённые в коде
1. **Исправлены связи `drawingN.xml` (OPC):** ранее `smartArtPart()` и `buildDocxLegacy()` в `src/docx.ts` записывали `REL.drawing` в `word/_rels/document.xml.rels` вместо `word/diagrams/_rels/dataN.xml.rels`. Теперь создаётся **`word/diagrams/_rels/dataN.xml.rels`** (`Id="rId1"`, `Target="drawingN.xml"`), а `src/docxRead.ts` реализует `resolveRelPath()` и `readPartRel(ownerRelId, relId)` с приоритетным чтением из `dataN.xml.rels` (и fallback для старых файлов).
2. **Подавление плейсхолдеров в DOCX:** в `src/smartart/render.ts` добавлен `exportMode?: boolean`, отфильтрованы пустые буллеты (устранена утечка `•  [Текст]` в `<a:t>`), и `spXml()` в `src/smartart/ooxml.ts` не пишет `t.placeholder` в `<a:t>`.
3. **Связь `dsp:sp/@modelId` ↔ `dgm:pt/@modelId`:** в `src/smartart/ooxml.ts` основная фигура каждого логического узла теперь ссылается напрямую на `guid("n" + s.nid)` (как в `dataN.xml`), а вторичные декорации и соединители получают отдельные детерминированные ID.
4. **Инвалидация кеша и сохранение скрытых узлов:** проверено в `scripts/smartart-opc-test.ts` (164 проверки, 0 ошибок) — правка текста обновляет `sigOf` и `<a:t>` в `drawing1.xml`, импорт с удалённым `<aw:model>` загружает `drawing1.xml` исключительно через `data1.xml.rels`, а скрытые сверх лимита узлы (`venn1`, 10 узлов → «Пункт 10») сохраняются в `data1.xml`.

## 2. Матрица совместимости с внешними редакторами

| Приложение | OPENED | VISUALLY_OK | EDITABLE_AS_SMARTART | EDITABLE_AS_SHAPES | ROUNDTRIP_OK | DATA_PRESERVED | Причина / комментарий |
|---|---|---|---|---|---|---|---|
| Microsoft Word Desktop | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | Не установлен в Linux-контейнере |
| LibreOffice Writer | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | Не установлен в Linux-контейнере |
| ONLYOFFICE Desktop | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | Не установлен в Linux-контейнере |
| Google Docs | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | Нет доступа к внешнему импорту |
| Collabora Online | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` | Не установлен в Linux-контейнере |

## 3. Автоматизированные внутренние проверки (ВЫПОЛНЕНО в контейнере)
- `npx tsx scripts/smartart-test.ts` — **PASS** (`78 layouts, 12294 checks, 0 failures`)
- `npx tsx scripts/smartart-compat-test.ts` — **PASS** (`1034 checks, 0 failures`)
- `npx tsx scripts/smartart-format-test.ts` — **PASS** (`419 checks, 0 failures`)
- `npx tsx scripts/smartart-roundtrip-test.ts` — **PASS** (`78/78 layouts pass, 0 fail`)
- `npx tsx scripts/smartart-opc-test.ts` — **PASS** (`164 checks, 0 failures`)
- `npx tsx scripts/smartart-audit.ts --strict` — **EXIT 0** (`hard failures: 0`, `duplicate-geometry groups: 0`, `new vs baseline: 0`, `soft findings: 27`)