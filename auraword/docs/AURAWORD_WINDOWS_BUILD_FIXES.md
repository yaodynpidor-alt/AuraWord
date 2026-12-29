# AuraWord — причины падения CI / Windows build и исправления

Базовая ревизия: `9eae5b595284bf1f65a78ca2bf1be1c0fa8b945f` (main). Рабочая ветка: `fix/auraword-full-audit-windows-docx-smartart`. Дата: 2026-12-28.
Статус документа: **исправления написаны и проверены локально на Linux; на GitHub Actions НЕ запускались** (у среды, в которой выполнялась работа, нет учётных данных GitHub — `git push` невозможен). Ни один пункт ниже не подтверждён зелёным Windows-run на новом SHA.

## 1. Причины (подтверждены логами run 52359623672 / 52359623892 и локальным воспроизведением)

| № | Симптом | Первопричина | Подтверждение |
|---|---|---|---|
| 1 | `ci.yml`: шаг *Guard* упал, все остальные шаги SKIPPED | `grep -rIl -e "Ready to build" -e "Arena Web Dev App" .` по всему репозиторию (кроме docs/Reference/.github) находил `auraword/scripts/exe-smoke.mjs`, где эти строки — предмет проверки «нет стартовой страницы» | Локально: старая команда возвращает ровно `./auraword/scripts/exe-smoke.mjs`; в `src/`, `index.html`, `src-tauri/`, `crates/` и `dist/` маркеров нет |
| 2 | `windows-build.yml`: «NSIS installer is suspiciously small», EXE smoke SKIPPED | Произвольный порог `-lt 2MB` применялся к EXE, NSIS и MSI; NSIS ≈ 1.90 MiB | Сборка (EXE/NSIS/MSI) в том run прошла; упал только искусственный порог |
| 3 | Артефакт `AuraWord-Windows` загружался при падении | `upload-artifact` с `if: always()` публиковал и непроверенные пакеты под одним именем | `windows-build.yml` до исправления |

## 2. Исправления

### 2.1 Guard (`scripts/guard-project.mjs`, `scripts/lib/starter-markers.mjs`, `scripts/guard-test.mjs`)
* Guard не отключён и не ослаблен. Он проверяет: 20 обязательных файлов (App/Ribbon/ContextMenu/useEditor/docx*/opcKeep/smartart/shapes/math, Tauri `main.rs`/`tauri.conf.json`, `auraword-core`, Cargo workspace); структуру Tauri (`productName == "AuraWord"`, `frontendDist`, окно, workspace members, `tauri::Builder`); отсутствие стартовых маркеров в **продуктовом** коде (`auraword/src`, `index.html`, `src-tauri/src`, `tauri.conf.json`, `crates/**`, а также корневые `src/` и `index.html`, где появился бы шаблон); с `--dist` — отсутствие маркеров в реально собранном UI **и** положительные признаки настоящего приложения (title AuraWord, Ribbon, contentEditable, SmartArt-URN, WordprocessingML-namespace, размер).
* Не сканируются: `scripts/`, `tests/`, `docs/`, `.github/`, `Reference/`, fixtures, архивы — это не UI. Frontend-исходники и build output **не** исключены (тест это проверяет: `scanned.source ≥ 50`, `scanned.dist ≥ 1`).
* Единый список маркеров в `scripts/lib/starter-markers.mjs` используют guard, его тест и `exe-smoke.mjs` (проверка живого `page.content()` запущенного EXE).
* `scripts/guard-test.mjs` (18 проверок, `npm run test:guard`, локально **18/18 PASS**): тестовые/докс/workflow-файлы с запрещёнными строками **не** валят guard; маркер в `src/App.tsx`, `smartart/model.ts`, `index.html`, `main.rs`, `lib.rs`, в `dist/index.html`, стартовое приложение в корневом `src/` — валят; «чужой» dist без признаков AuraWord валит; отсутствие `Ribbon.tsx`, `main.rs`, `lib.rs`, `smartart/model.ts`, `Cargo.toml` и неверный `productName` — валят. Тест не пропускается молча: без `dist/` он завершается ошибкой.

### 2.2 Артефакты (`scripts/validate-artifacts.mjs`, `scripts/lib/binary-checks.mjs`, `scripts/win/inspect-artifact.ps1`)
Все пороги размера удалены. Вместо них:
* **EXE**: непустой; строгий разбор PE (MZ, `e_lfanew`, `PE\0\0`, секции внутри файла — усечённый бинарник отклоняется; соответствие PE32+/машины); x64; subsystem windows-gui; Version Information (`ProductName` содержит AuraWord, `ProductVersion` начинается с версии пакета, `FileDescription` читается; пустой `CompanyName` фиксируется как WARN, не скрывается); состояние Authenticode: `NotSigned` → в манифесте **«Unsigned»**, `Valid` → «Signed (Valid)», всё остальное — FAIL; SHA-256; **побайтовое совпадение с `target/release/auraword.exe`, собранным в этом же job**.
* **NSIS**: валидный PE + реальный `FirstHeader` NSIS (`0xDEADBEEF "NullsoftInst"`) + overlay с данными + Version Info + подпись.
* **MSI**: OLE2 Compound File; через COM `WindowsInstaller.Installer` читаются `ProductName`, `ProductVersion`, `Manufacturer`, `ProductCode`, `UpgradeCode` (GUID) и архитектура из Summary Information (`x64`).
* **Portable ZIP**: открывается с проверкой CRC32 каждой записи; ровно `AuraWord.exe`, `README-RU.txt`, `VERSION.txt` (любые другие файлы — FAIL); EXE внутри — валидный x64 PE и идентичен собранному; `VERSION.txt` содержит полный SHA коммита, версию, дату и toolchain.
* Выходы: `ARTIFACT-MANIFEST.json` (имя, размер, SHA-256, версия, commit, target, состояние подписи), `SHA256SUMS.txt`, `artifact-validation.json`.
* `scripts/binary-checks-test.mjs` (14 проверок, `npm run test:binary`, локально **14/14 PASS**) на синтетических буферах: очень маленький валидный PE принимается; 100 КБ нулей, усечённый бинарник, несоответствие машины/формата отклоняются — то есть размер не критерий.

### 2.3 Реальные запуски (`scripts/exe-smoke.mjs`, `scripts/win/install-test.ps1`, `windows-build.yml`)
* Обязательные шаги (без `continue-on-error`, без `if: false`): smoke `target/release/auraword.exe`; smoke Portable ZIP, распакованного в папку с пробелами и не-ASCII (`AuraWord Portable Тест ß`), документ — тоже в не-ASCII папке (`SMOKE_DOC_DIR`); **NSIS**: тихая установка → поиск в Programs and Features → хеш установленного EXE == собранный → ассоциация `.docx` (ProgId, чей `shell\open\command` указывает в папку установки) → ярлыки → smoke установленного приложения → повторная установка той же версии поверх → деинсталляция → проверка удаления EXE/записи/ассоциации → пользовательский документ и AutoRecover-данные не тронуты → нет оставшихся процессов; **MSI**: то же через `msiexec /i … /qn` и `/x {ProductCode}`.
* `exe-smoke.mjs`: свободный loopback-порт для отладки WebView2 (включается только в окружении тест-процесса, в продукт не входит), корректное завершение дерева процессов, JSON-отчёт `smoke-report-<label>.json` по каждому подпроверке.
* Последующие проверки идут при `!cancelled()`, чтобы собрать максимум доказательств даже после одного сбоя, но шаг *Promote* и загрузка релиза выполняются только при `success()`.
* Устаревшие бинарники исключены: перед сборкой удаляются `target/release/auraword.exe` и `bundle/`; mtime каждого артефакта сравнивается со временем начала сборки.

### 2.4 Артефакты GitHub
* `AuraWord-Diagnostics` — `if: always()`; содержит `status.json` с `jobStatus` и `releaseArtifactPublished`, environment.json (Windows build, WebView2, node/rust/tauri), отчёты, скриншоты, логи установщиков.
* `AuraWord-Windows-Release` — без `always()`; публикуется только после полного набора шагов. У проваленного run релизного артефакта нет.

## 3. Что проверено и что нет

| Проверка | Где/как | Результат |
|---|---|---|
| Воспроизведение ложного срабатывания старого guard | Linux, исходная команда grep | подтверждено: единственный hit — `exe-smoke.mjs` |
| `node scripts/guard-project.mjs --dist` на реальном `dist/` | Linux | OK (50 исходников, 1 файл dist) |
| `npm run test:guard` | Linux | 18/18 PASS |
| `npm run test:binary` | Linux | 14/14 PASS |
| Синтаксис YAML обоих workflow | `yaml` (node) | парсятся; порядок шагов проверен чтением |
| `validate-artifacts.mjs`, `install-test.ps1`, `inspect-artifact.ps1` на **реальных** EXE/NSIS/MSI | — | **НЕ ВЫПОЛНЕНО**: нет Windows; PowerShell-скрипты не запускались даже синтаксически. Возможны ошибки, которые вскроет только первый Windows-run |
| Новый CI / Windows run на новом SHA | GitHub Actions | **НЕ ВЫПОЛНЕНО**: push невозможен |

## 4. Известные ограничения и неподтверждённые допущения (проверить в первом Windows-run)
1. Имя главного бинарника — `auraword.exe` (по `Cargo.toml`), путь установки NSIS — предположительно `%LOCALAPPDATA%\AuraWord`; скрипт ищет exe через Uninstall-реестр и типовые каталоги, но если Tauri кладёт его иначе — шаг упадёт (и это будет честный сигнал).
2. Ассоциация `.docx` и ярлыки проверяются «по факту» (поиск ProgId с командой в каталоге установки; `*.lnk` с именем AuraWord). Если установщик создаёт их иначе — шаг упадёт, а не будет объявлен успешным.
3. `CompanyName`/Publisher в Version Information, возможно, пуст (в `tauri.conf.json` нет `bundle.publisher`) — фиксируется WARN; согласованность Company/Manufacturer не доказана.
4. **Upgrade из предыдущей версии, откат MSI, открытие двойным кликом/Open-with из Explorer, single-instance (плагин не подключён — WIN-003), Snap, DPI, несколько мониторов не покрыты** — см. AURAWORD_EXE_RUNTIME_QA.md (все — НЕ РАБОТАЕТ).
5. Установщики не подписаны; SmartScreen будет предупреждать.
6. Защита ветки `main` не настроена из этой среды (нужны права администратора репозитория); рекомендация: PR + обязательные checks `CI (checks, tests, E2E)` и `Windows build …` после первого зелёного прогона.

## 5. Патч AW-003 (2026-12-29) — BUILD-001…005, QA-001, XSD в CI

Базовый Git HEAD: `2013a01790f1f94e2b1a7fff782947aca745684e` (ветка `main`, снимок `auraword-project-specifications (1)`).

| Код | Проблема | Решение в AW-003 |
|---|---|---|
| BUILD-001 | Противоречивая проверка `st.mtimeMs < tStart - 2000` отвергала валидный неизменившийся EXE после повторного запуска Cargo | Введена модель **build provenance** (`target/aw-build-provenance.json`): `frontendHash`, `rustHash`, `iconSourceHash`, `version`, `profile`, `bundle` объединяются в `buildInputsHash`, сверяемый с `exeSha256`. При совпадении входов и SHA-256 неизменившийся бинарник Cargo принимается как актуальный. При изменении входов перед запуском Cargo удаляется только конечный `target/release/auraword.exe` (не `target/` incremental cache); старый `artifacts/windows/AuraWord.exe` не затрагивается до атомарного переименования `.new`. |
| BUILD-002 | `fingerprintTree` учитывал только `size + floor(mtimeMs)` | Переведён на детерминированный SHA-256 хэш содержимого файлов (нормализованные пути, сортировка, пропуск `node_modules`/`dist`/`target`/`.git`/`.aw-*-stamp`). Измеренное время на текущем дереве: **9.7 мс** (frontend) + **2.0 мс** (rust). |
| BUILD-003 | Проверка Node.js `major < 18` пропускала версии, несовместимые с `package-lock.json` | Реализован разбор всех `engines.node` из фактического `package-lock.json` (включая `vite`: `^20.19.0 \|\| >=22.12.0`, `jsdom`: `^20.19.0 \|\| ^22.13.0 \|\| >=24.0.0`) с нормализацией пробелов (`>= 10`). Проверка выполняется до установки зависимостей и до сборки. |
| BUILD-004 | `hasVersionResource` искал две UTF-16LE подстроки в произвольном месте файла | Реализован структурный парсер PE `IMAGE_DIRECTORY_ENTRY_RESOURCE` → `RT_VERSION (16)` → `VS_VERSIONINFO` (`0xFEEF04BD` + `StringFileInfo` / `StringTable`). Проверяются `ProductName`, `ProductVersion`/`FileVersion` и фиксированная версия. Строки-имитации вне `RT_VERSION` отклоняются. |
| BUILD-005 | Проверка `node_modules` смотрела только на `vite`, `@tauri-apps/cli` и stamp | `checkRequiredNodeModules` проверяет наличие `package.json` для всех зависимостей из `dependencies`/`devDependencies` и ключевых точек входа; при пропаже любого пакета `planSteps` планирует `npm ci`. |
| QA-001 | `FULL_QA.bat` отправлял exit code `2` (BLOCKED) в ветку `:fail` | Добавлена ветка `:blocked` с кодом возврата `2` и явным сообщением, что `BLOCKED` не является `FAIL` и не является `PASS`. `full-qa.mjs` записывает `summary` (`pass`, `fail`, `blocked`, `notRun`) в `qa-report.json`. |
| CI XSD | Локальные XSD-схемы не запускались в `ci.yml` | В `.github/workflows/ci.yml` добавлены шаги `npm run test:build-exe` и `npm run test:xsd` (использует только локальные `schemas/ooxml/`, без сети). |

Проверка в этой среде (Linux, Node `v22.24.0`, без Rust/Windows):
* `node auraword/scripts/build-exe-test.mjs` — **38 passed, 0 failed** (включая сценарии A–J).
* `node auraword/scripts/build-exe.mjs --dry-run` — exit `0`, отображает хэши и план кэша.
* Реальная сборка Windows EXE, повторный warm build, установщики NSIS/MSI и запуск WebView2 — **BLOCKED** (нет Windows и `cargo`/`rustc`).

