> **SUPERSEDED (2026-12-28).** Документ описывает другую ревизию и/или проверки в headless Chromium, а не реальный Windows EXE; не используйте его как доказательство. Актуально: [AURAWORD_PROJECT_AUDIT.md](AURAWORD_PROJECT_AUDIT.md), [AURAWORD_WINDOWS_BUILD_FIXES.md](AURAWORD_WINDOWS_BUILD_FIXES.md), [AURAWORD_EXE_RUNTIME_QA.md](AURAWORD_EXE_RUNTIME_QA.md), [AURAWORD_WORD_FEATURE_MATRIX.md](AURAWORD_WORD_FEATURE_MATRIX.md).

# AuraWord — отчёт о восстановлении и работе над Desktop-оболочкой

Ветка: `fix/auraword-restoration-and-desktop-parity` (от `main` = `3c830c42307db2d5b8520e07985ecfdae2a65065`, проверен через `git ls-remote`).

## 1. Сохранение настоящего проекта

* Источник — `https://github.com/yaodynpidor-alt/AuraWord`, полный `git clone`; настоящее приложение — `auraword/` (111 файлов), плюс `Reference/` (8 PNG).
* Манифест исходного состояния: 132 файла (`git ls-files`, SHA-256) снят **до** изменений.
* Vite-шаблон (`react-vite-tailwind`, «Ready to build») из песочницы **не использовался** как исходник и удалён из рабочего дерева; копия лежит вне проекта.
* Удалён только корневой Next.js-каркас (`package.json`, `src/app`, `src/db`, `next.config.ts`, `drizzle.config.json`, `eslint.config.mjs`, `postcss.config.mjs`, `tsconfig.json`) — это просмотрщик `auraword/docs`, не часть продукта. Восстановление: `git show 3c830c4:<путь>`.
* Не тронуты: `App.tsx` (кроме 4 строк подключения оболочки), `Ribbon.tsx`, `ContextMenu.tsx`, `useEditor.ts`, `docx*.ts`, `opcKeep.ts`, `smartart/`, `shapes/`, `math/`, `crates/auraword-core`, все тесты `scripts/*`, вся документация.

## 2. Найденные и исправленные проблемы

| Проблема | Исправление |
|---|---|
| `desktop/make-icon.mjs` импортирует `pngjs`, которого нет в `package.json` | `pngjs` добавлен в devDependencies, lock обновлён, генератор запускается |
| Нет `@tauri-apps/cli` (CI вызывал `npx tauri`, что тянуло бы пакет «на лету») | добавлен `@tauri-apps/cli`; `tauri --version` → 2.13.1 |
| `jszip`, `svgpath`, `svg-path-bbox` импортировались, но не были заявлены (работали случайно через транзитивные зависимости или не работали) | заявлены явно |
| Workflows лежали в `auraword/.github/` — GitHub их **не запускает** | перенесены `git mv` в `.github/workflows/`, `working-directory: auraword` |
| CI проверял Rust только для `-p auraword-core`, а `cargo fmt --check` по workspace падал (`src-tauri/build.rs`) | отформатировано; CI теперь `cargo fmt --all`, `check/test/clippy --workspace` |
| Нет npm-скриптов тестов | `typecheck`, `test:unit`, `test:e2e`, `test:shell`, `test`, `icons`, `desktop:build` |
| `decorations: true` (стандартная рамка Windows) | `decorations:false`, `shadow:true`, собственные кнопки окна |

## 3. Безрамочное окно

* `src/WindowControls.tsx` + `src/desktop.ts`: Minimize / Maximize-Restore / Close вызывают `getCurrentWindow().minimize()/toggleMaximize()/close()`; Close идёт через `onCloseRequested` (защита «сохранить изменения?»); значок Maximize/Restore следует за реальным состоянием окна (`onResized`).
* Шапка — `data-tauri-drag-region` (перетаскивание и двойной клик — штатные механизмы Tauri).
* Capabilities: `minimize`, `toggle-maximize`, `maximize`, `unmaximize`, `is-maximized`, `start-dragging`, `internal-toggle-maximize`, `set-focus` (идентификаторы проверены по `tauri-2.13.1/permissions/window`).
* В браузерном режиме кнопки не рисуются.

## 4. Матрица результатов

| Проверка | Статус | Доказательство |
|---|---|---|
| Исходный AuraWord сохранён | РАБОТАЕТ | манифест 132 файла до / после, `git diff --stat` |
| Vite-шаблон не подменяет приложение | РАБОТАЕТ | guard в CI + `build-root.mjs` проверяют наличие App.tsx, Ribbon.tsx, main.rs, core |
| `npm ci` | РАБОТАЕТ | выполнен в `auraword/` |
| TypeScript `tsc --noEmit` | РАБОТАЕТ | 0 ошибок |
| 13 наборов unit/round-trip (DOCX, OPC, SmartArt 12708 проверок, Shapes, Math, Comments, Fields, Notes, Sanitize, PageSetup) | РАБОТАЕТ | все `ALL PASSED` / 0 failures |
| `npm run build` | РАБОТАЕТ | `dist/index.html` ≈ 1.1 МБ |
| `cargo fmt --check` (workspace) | РАБОТАЕТ | после форматирования `build.rs` |
| `cargo test -p auraword-core` | РАБОТАЕТ | 15 passed |
| `cargo clippy -p auraword-core --all-targets --all-features -D warnings` | РАБОТАЕТ | чисто |
| `cargo check/test/clippy` для `src-tauri` | **НЕ РАБОТАЕТ (не проверено)** | в среде нет WebKitGTK; кросс-проверка под `x86_64-pc-windows-msvc` дошла до `tauri-winres` и остановилась на отсутствии `llvm-rc`. Проверяется в CI |
| E2E файлового слоя (Chromium) | РАБОТАЕТ | 28 PASS |
| E2E безрамочной оболочки (мок Tauri IPC) | РАБОТАЕТ | 21 PASS: конфиг, права, 46×48, команды `plugin:window\|*` |
| GitHub Actions выполнены | **НЕ РАБОТАЕТ (не проверено)** | нет прав push/PR из среды; YAML синтаксически проверен |
| Windows EXE / NSIS / MSI / ZIP | **НЕ РАБОТАЕТ (не создан)** | в среде нет Windows; сборку выполнит `windows-build.yml`. SHA-256 EXE отсутствует |
| Запуск EXE, ввод, сохранение, повторное открытие | **НЕ РАБОТАЕТ (не проверено)** | `scripts/exe-smoke.mjs` написан и вызывается в CI, но ни разу не выполнялся |
| Windows Snap, DPI, несколько мониторов | **НЕ РАБОТАЕТ (не проверено)** | требуют реального Windows |
| Эталон Word Desktop, overlay, diff | **НЕ РАБОТАЕТ (частично)** | см. раздел 5 |
| Идентичность Word Desktop | **НЕ РАБОТАЕТ** | расхождения измерены, не устранены |

## 5. Визуальное сравнение (честно)

* Реальных скриншотов Word Desktop полного окна в среде нет; нет Word, Windows и VM. `Reference/*.png` — 7 обрезанных лент (≈1909×105–110) и один фрагмент 579×480; происхождение не подтверждено (метаданных нет, загружены пользователем в Git).
* `scripts/ribbon-geometry.mjs` снял AuraWord (1920×1080, DPR 1, ru-RU) и сравнил с лентой «Главная»: см. `docs/visual-parity/home-ribbon-report.json` и `home-ribbon-reference-vs-auraword.png`.
* Измерено: Title bar 48 px, вкладки 37 px, лента 99 px против 109 px эталона (−10 px), 14.86 % отличающихся пикселей на перекрытии (шрифты Aptos/Segoe UI в среде отсутствуют, поэтому число завышено). Структура групп и подписей совпадает.
* Эти расхождения **не устранены**: высота эталонной полосы может включать тень/скругление карточки, и править без полного эталонного окна нельзя.
* `scripts/lib/capture.mjs` ссылается на `scripts/fonts` (Selawik) и `docs/visual-final`, которых нет в репозитории — это ранее потерянные ресурсы; не восстановлены.

## 6. Что нужно сделать на Windows

1. Запустить `windows-build.yml` (или `npm run desktop:build` в `auraword/`).
2. Проверить результат `scripts/exe-smoke.mjs` и скачать артефакт `AuraWord-Windows` (`SHA256SUMS.txt`).
3. Снять с реального Word Desktop 1920×1080 набор эталонов и повторить `ribbon-geometry.mjs` для всех вкладок.
