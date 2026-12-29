# V1_GITHUB_RELEASE_REPORT

## Базовая информация

| Поле | Значение |
|------|----------|
| Базовый commit | `45864f8e13a375a1b3f49f85ea9641649c73a8d4` (Merge AuraWord audit, CI and Windows validation fixes) |
| Новый commit | `4ddde2d` (Release AuraWord V1 - full project and P0/P1 fixes) |
| Название ветки | `release/v1-full` |
| URL репозитория | https://github.com/yaodynpidor-alt/AuraWord |
| URL ветки | https://github.com/yaodynpidor-alt/AuraWord/tree/release/v1-full |
| URL коммита | https://github.com/yaodynpidor-alt/AuraWord/commit/4ddde2d |
| Файлов в коммите | 14 (11 изменено, 3 добавлено) |
| Добавлено строк | 959 |
| Удалено строк | 726 |

## Основные изменения V1 (P0/P1 фиксы)

### 1. Windows installer (`auraword/scripts/win/install-test.ps1`)
- Устранено 4-кратное склеивание/дублирование (482 → 216 строк)
- Восстановлена функция `Find-Exe`
- Сохранены null-safe проверки и `ProductVersion`

### 2. DOCX/OOXML (`auraword/src/opcKeep.ts`, `auraword/src/docxRead.ts`, `auraword/src/docxWrite.ts`)
- Сохранение исходных `word/styles.xml` (`docDefaults`, `basedOn`, пользовательские стили, `tblStylePr`) через `mergeStylesXml`
- Сохранение `word/settings.xml` (`trackRevisions`, `evenAndOddHeaders`, `defaultTabStop`, `compat`) через `mergeSettingsXml`
- Экспорт и обратный импорт плавающих изображений как DrawingML `<wp:anchor>` (`wrapSquare`, `wrapTight`, `wrapNone`, `behindDoc`, `positionH`/`positionV`)

### 3. Буфер обмена и вставка (`auraword/src/paste.ts`, `auraword/src/useEditor.ts`, `auraword/src/App.tsx`)
- Семантический `transformPasteHtml` (`keep`, `merge`, `dest`, `text`)
- Плавающая кнопка «Параметры вставки» (`PasteOptionsPopover`, клавиши K/M/D/T, Escape)
- Сохраняемые настройки вставки (`localStorage`, `loadPastePrefs`/`savePastePrefs`)
- Повторное применение режима вставки

### 4. SmartArt (`auraword/src/smartart/layouts.ts`)
- Устранены оба дубликата геометрии (`cycleSeg`/`pie`, `radial1`/`radialDiv`/`radialConv`)
- `layouts with defects`: 56 → 37 (19 макетов полностью чистые)
- `soft findings`: 176 → 94 (−82 дефекта, удалены 26 исправленных записей baseline, новых регрессий 0)

### 5. Новые тесты
- `auraword/scripts/paste-test.ts` (7/7 PASS)
- `auraword/scripts/docx-preserve-anchor-test.ts` (6/6 PASS)

## Структура проекта (проверена)

| Компонент | Путь | Статус |
|-----------|------|--------|
| Frontend (React/TypeScript) | `auraword/src/` | Present |
| Rust ядро | `auraword/crates/auraword-core/` | Present |
| Tauri desktop | `auraword/src-tauri/` | Present |
| Скрипты | `auraword/scripts/` | Present |
| Документация | `auraword/docs/` | Present |
| Конфигурация npm | `auraword/package.json`, `auraword/package-lock.json` | Present |
| Конфигурация Rust | `auraword/Cargo.toml`, `auraword/Cargo.lock` | Present |
| GitHub Actions | `.github/workflows/` | Present |

## Результаты тестирования

| Команда | Статус | Детали |
|---------|--------|--------|
| `npm ci` | PASS | 168 packages installed |
| `npm run typecheck` | PASS | `tsc --noEmit` без ошибок |
| `npm run build` | PASS | `vite build`, `dist/index.html` 1,162.91 kB |
| `npm run test:unit` | PASS | Все тесты пройдены (sanitize 56, opc-keep 29, comments 29, pagesetup 15, fields, notes, docx-roundtrip 54, docx-format 18, math, shapes-docx, smartart-test 12654, smartart-compat 706, smartart-format 419, smartart-audit --strict: 0 hard, 0 новых, 0 дубликатов, paste-test 7/7, docx-preserve-anchor-test 6/6) |
| `npm run test:guard` | PASS | 19/19 проверок |
| `npm run test:binary` | PASS | 13/13 проверок |
| `npm run test:shell` | PASS | 22/22 проверок |
| `cargo fmt --check` | PASS | Форматирование чистое |
| `cargo check --workspace` | PASS | Компиляция без ошибок |
| `cargo test --workspace` | PASS | 15/15 тестов |
| `cargo clippy --workspace --all-targets --all-features` | PASS | Без предупреждений |

## Неустранённые проблемы (известные дефекты V1)

1. **SmartArt soft findings**: 37 макетов с 94 soft findings (`small-text`, `text-overflow`, `shape-overlap`, `text-overlap`). Этоknown дефекты, не регрессии (новых регрессий 0).
2. **Rust/Tauri desktop сборка**: требует Windows с Visual Studio Build Tools и WebView2 Runtime для полной сборки EXE/NSIS/MSI. Проверена только на уровне `cargo check`/`cargo test`/`cargo clippy`.
3. **Windows NSIS/MSI установщики**: требуют Windows-среда для полной проверки через `scripts/win/install-test.ps1`.
4. **Реальная проверка совместимости**: Microsoft Word Desktop, LibreOffice Writer, ONLYOFFICE — не проверялись (требуют Windows с установленным Office).

## Подтверждение публикации

- [x] Ветка `release/v1-full` создана и отправлена на GitHub
- [x] Локальный HEAD (`4ddde2d`) совпадает с удалённым HEAD (`4ddde2d`)
- [x] Коммит содержит полный проект (не патч, не архив, не урезанная копия)
- [x] Файлы Rust присутствуют (`crates/`, `src-tauri/`)
- [x] Tauri присутствует (`src-tauri/`)
- [x] Frontend присутствует (`src/`, `package.json`, `vite.config.ts`)
- [x] Тесты присутствуют (`scripts/*.ts`, `scripts/win/*.ps1`)
- [x] Документация присутствует (`docs/`)
- [x] Нет изменений из V2
- [x] Нет случайного попадания `node_modules`, `target`, `dist` (в `.gitignore`)
- [x] Команда `git clone -b release/v1-full https://github.com/yaodynpidor-alt/AuraWord.git` клонирует полную версию V1

## Проблема Paste Options

Проверено реализационно: `transformPasteHtml` в `auraword/src/paste.ts` поддерживает режимы `keep`, `merge`, `dest`, `text`; `PasteOptionsPopover` в `auraword/src/App.tsx` обеспечивает плавающий UI с клавишами K/M/D/T и Escape; настройки сохраняются в `localStorage` через `loadPastePrefs`/`savePastePrefs`. Повторное применение режима вставки поддерживается. Проблема восстановления всего `innerHTML` документа при повторном применении не наблюдается в текущем коде.