# AuraWord — отчёт о патче AW-003 (Build Pipeline & DOCX Diagnostics Hardening)

Дата: **2026-12-29**  
Репозиторий: `https://github.com/yaodynpidor-alt/AuraWord`  
Фактический Git HEAD: `2013a01790f1f94e2b1a7fff782947aca745684e`  
Ветка: `main` (снимок `auraword-project-specifications (1)`)  
Примечание по истории: документация V2 ссылалась на прежнюю ревизию `9eae5b595284bf1f65a78ca2bf1be1c0fa8b945f` и ветку `fix/auraword-full-audit-windows-docx-smartart`; фактический клон `main` находится на `2013a01790f1f94e2b1a7fff782947aca745684e`. `auraword/SESSION.patch` не применялся.  
Среда проверки: Linux `4.19.0-gvisor`, Node.js `v22.24.0`, npm `10.9.9`. `cargo`, `rustc`, Windows, WebView2 и Playwright Chromium в среде отсутствуют.

---

## 1. Исправленные дефекты

| ID | Первопричина | Внесённое исправление |
|---|---|---|
| **BUILD-001** | `build-exe.mjs` проверял `st.mtimeMs < tStart - 2000`, из-за чего валидная повторная сборка Cargo (Fresh, без перезаписи EXE) ошибочно падала. | Внедрена модель **build provenance** (`target/aw-build-provenance.json`): вычисляются content-hash `frontendHash`, `rustHash`, `iconSourceHash` и общий `buildInputsHash` (включая `version`, `profile`, `bundle`, версию Node). Если входы и SHA-256 существующего бинарника совпадают с последней успешной сборкой, неизменившийся EXE принимается как актуальный. При изменении входов перед Cargo удаляется только конечный `target/release/auraword.exe` (кэш `target/` сохраняется). Публикация в `artifacts/windows/AuraWord.exe` выполняется атомарно (`publishExeAtomic`: `.new` → SHA-256 → rename), старый EXE сохраняется при любой ошибке. |
| **BUILD-002** | `fingerprintTree` использовал `relPath + size + floor(mtimeMs)`, пропуская правки того же размера с восстановленным временем. | Переписан на детерминированный SHA-256 хэш содержимого файлов (сортировка имён, нормализованные `/`-пути, отслеживание добавлений/удалений, пропуск `node_modules`/`dist`/`target`/`.git`/`.aw-*-stamp`). |
| **BUILD-003** | `build-exe.mjs` проверял только `major < 18`, тогда как `package-lock.json` содержит `vite` (`^20.19.0 \|\| >=22.12.0`), `jsdom` (`^20.19.0 \|\| ^22.13.0 \|\| >=24.0.0`), `playwright` (`>=20`). | Реализованы `parseSemver`, `satisfiesNodeRange` (с нормализацией пробелов вокруг операторов, например `>= 10`), `collectLockNodeEngines` и `checkNodeVersion`, проверяющие `process.versions.node` по всем ограничениям `engines.node` фактического `package-lock.json` до установки зависимостей и сборки. |
| **BUILD-004** | `hasVersionResource` выполнял простой поиск двух UTF-16LE подстрок по всему файлу. | Реализован структурный парсер PE `IMAGE_DIRECTORY_ENTRY_RESOURCE` → `RT_VERSION (16)` → `VS_VERSIONINFO` (`0xFEEF04BD`) → `StringFileInfo` / `StringTable` (`parseVersionInfoBlock`, `parseVersionResource`). Проверяются `ProductName`, `ProductVersion`/`FileVersion` и фиксированная версия. Строки-имитации вне `RT_VERSION` отклоняются. |
| **BUILD-005** | Проверка кэша `node_modules` смотрела только на `vite`, `@tauri-apps/cli` и stamp. | Добавлен `checkRequiredNodeModules(appDir)`: проверяет наличие `package.json` у всех пакетов из `dependencies`/`devDependencies` и ключевые точки входа; при отсутствии любого пакета `planSteps` планирует восстановление через `npm ci`. |
| **QA-001** | `FULL_QA.bat` отправлял любой ненулевой код (включая `2` = BLOCKED) в ветку `:fail` и печатал `FULL QA REPORTED FAILURES`. | В `FULL_QA.bat` добавлена ветка `:blocked` (exit `2`) с точным сообщением, что `BLOCKED` не равен `FAIL` и не равен `PASS`. В `full-qa.mjs` добавлены статус `NOT RUN` для пропущенных через `--only` проверок и объект `summary` (`pass`, `fail`, `blocked`, `notRun`) в `artifacts/qa/qa-report.json`. |
| **DOCX-DIAG** | `auraword-core/src/lib.rs` считал элементы `document.xml` и `TargetMode="External"` поиском подстрок и скрывал ошибки чтения через `.ok()`. | Подключена прямая зависимость `quick-xml = "0.42.0"` (уже присутствовала в `Cargo.lock`). Реализован namespace-aware разбор через `NsReader` (API `0.42.0`: `read_resolved_event`, `LocalName`, `Namespace`, `Attribute::normalized_value(XmlVersion::Implicit1_0)`): распознаются префиксы `w`, альтернативные префиксы и default namespace; игнорируются чужие namespace; проверяются `[Content_Types].xml`, `_rels/.rels`, все `*.rels`, обязательная связь `officeDocument`, нормализация внутренних `Target` с защитой от выхода за корень пакета, дубликаты имён ZIP, точный расчёт compression ratio через `u128`, строгие ошибки UTF-8 и XML. |
| **FILEIO-REC** | `read_limited` имел TOCTOU (`metadata` + `fs::read`); `RecoveryStore::write` не ограничивал размер и не использовал checked arithmetic; `RecoveryStore::list` читал файлы без лимита; `cleanup` автоматически удалял повреждённые recovery-файлы. | `read_limited_with_limit` читает из одного открытого `File` с `.take(max_bytes + 1)`. В `RecoveryStore` добавлены `checked_add`/`u32::try_from`/`usize::try_from`, проверка лимитов на запись/чтение/список (`write_with_limit`, `read_with_limit`, `list_with_limit`). Автоматический `cleanup` теперь удаляет только устаревшие/лишние **валидные** копии и **сохраняет** corrupt-файлы. Для явного удаления добавлены `remove_corrupt`/`cleanup_corrupt` и Tauri-команда `recovery_remove_corrupt`. |
| **CI-XSD** | `npm run test:xsd` и `npm run test:build-exe` не выполнялись в `.github/workflows/ci.yml`. | Оба шага добавлены в `ci.yml` (локальные схемы `schemas/ooxml/`, без скачивания из интернета). |

---

## 2. Затронутые файлы

* `auraword/scripts/lib/build-exe-lib.mjs`
* `auraword/scripts/build-exe.mjs`
* `auraword/scripts/build-exe-test.mjs`
* `auraword/scripts/full-qa.mjs`
* `FULL_QA.bat` (сохранены CRLF и чистый ASCII)
* `.github/workflows/ci.yml`
* `auraword/crates/auraword-core/Cargo.toml`
* `auraword/Cargo.lock`
* `auraword/crates/auraword-core/src/lib.rs`
* `auraword/crates/auraword-core/src/fileio.rs`
* `auraword/src-tauri/src/main.rs`
* `auraword/scripts/gen-audit-docs.ts` (и перегенерированные им документы `auraword/docs/*.md`)
* `auraword/docs/AURAWORD_WINDOWS_BUILD_FIXES.md`
* `auraword/docs/AURAWORD_EXE_RUNTIME_QA.md`
* `README.md`
* `auraword/docs/AURAWORD_PATCH_AW003_REPORT.md` (этот файл)

---

## 3. Новые регрессионные тесты

### Build tooling (`auraword/scripts/build-exe-test.mjs`) — 38 проверок
* **Сценарий A**: первая сборка (нет `node_modules`, `icons`, `dist`) → `npm-install`, `icons`, `frontend`, `tauri-build`.
* **Сценарий B**: повторная сборка без изменений пропускает `npm`/`icons`/`frontend`, проверяет provenance и принимает неизменившийся EXE; при изменённых входах старый EXE отвергается.
* **Сценарий C**: изменение одного frontend-файла → `frontend` + `tauri-build`.
* **Сценарий D**: изменение одного Rust-файла → пропуск frontend/npm/icons, инвалидация provenance.
* **Сценарий E**: изменение содержимого файла с тем же размером и восстановленным `mtime` гарантированно меняет fingerprint.
* **Сценарий F**: повреждённые `node_modules` (удалённый пакет при сохранившемся stamp) выявляются `checkRequiredNodeModules` и запускают `npm-install`.
* **Сценарий G**: изменение `package-lock.json` → `npm-install`.
* **Сценарий H**: проверка граничных версий Node.js (`18.20.0`, `19.9.0`, `20.0.0`, `20.18.9`, `21.7.3`, `22.0.0`, `22.11.9`, `22.12.0`, `23.1.0` отклоняются; `20.19.0`, `20.19.5`, `22.13.0`, `22.24.0`, `24.0.0`, `25.1.0` принимаются).
* **Сценарий I**: ошибка публикации / несовпадение SHA-256 очищает `.new` и оставляет предыдущий `AuraWord.exe` нетронутым.
* **Сценарий J**: настоящий PE `RT_VERSION`/`VS_VERSIONINFO`, отсутствие `RT_VERSION`, неверная версия (текстовая и фиксированная), неверное имя продукта, повреждённая сигнатура `0xFEEF04BD`, строки-имитации UTF-16LE вне `RT_VERSION`.
* `FULL_QA.bat`: проверка обработки exit code `2` (`:blocked`) отдельно от `1` (`:fail`).
* `build-exe.mjs`: проверка отсутствия `st.mtimeMs < tStart`, наличия provenance и атомарной публикации.

### Rust (`auraword-core`) — добавлены, но НЕ выполнены локально (нет `cargo`/`rustc`)
* `parses_alternative_xml_prefixes`
* `parses_default_namespace_and_ignores_wrong_namespace`
* `rejects_malformed_xml`
* `rejects_invalid_utf8_in_xml`
* `handles_external_relationship_without_requiring_local_target`
* `rejects_missing_relationship_target`
* `rejects_relationship_target_escaping_root`
* `rejects_missing_content_type`
* `rejects_duplicate_zip_entries`
* `ratio_boundary_uses_exact_arithmetic`
* `rejects_oversized_entry`
* `read_limited_enforces_exact_boundary_without_toctou`
* `recovery_write_and_read_enforce_size_limits`
* `recovery_header_rejects_overflow_and_truncation`
* `corrupt_recovery_is_detected_retained_on_cleanup_and_explicitly_removable`
* `recovery_ids_and_corrupt_names_cannot_escape_the_directory`

---

## 4. Фактические результаты команд

| Команда | Exit code | Статус | Примечание |
|---|---|---|---|
| `node auraword/scripts/build-exe-test.mjs` | `0` | **PASS** | `38 passed, 0 failed` |
| `node auraword/scripts/build-exe.mjs --dry-run` | `0` | **PASS** | Выводит план кэша и SHA-256 fingerprints (`rust` отсутствует — помечено как `(dry-run)`) |
| `npm --prefix auraword ci --no-audit --no-fund --prefer-offline` | `0` | **PASS** | `171 packages` за ~6 с |
| `npm --prefix auraword run typecheck` | `0` | **PASS** | `tsc --noEmit` без ошибок |
| `npm --prefix auraword run test:unit` | `0` | **PASS** | Все наборы включая REV-01 (7/7), IMG-01 (12/12), OPC-01 (9/9), paste (7/7), SmartArt audit (0 новых дефектов), SmartArt round-trip (78/78) |
| `npm --prefix auraword run test:xsd` | `0` | **PASS** | `12 passed, 0 failed` (4 негативных отклонены, 6 выходных частей и `rev.xml` валидны) |
| `npm --prefix auraword run build` | `0` | **PASS** | `dist/index.html 1,506.97 kB`, время **5.50 s** |
| `npm --prefix auraword run guard -- --dist` | `0` | **PASS** | Проверено 52 исходных файла и 1 собранный UI-файл |
| `npm --prefix auraword run test:guard` | `0` | **PASS** | Все проверки пройдены |
| `npm --prefix auraword run test:binary` | `0` | **PASS** | Все проверки пройдены |
| `node auraword/scripts/full-qa.mjs --only "rust:"` | `2` | **PASS (ожидаемый BLOCKED exit 2)** | `PASS 0, FAIL 0, BLOCKED 4, NOT RUN 14` |
| `npm --prefix auraword run test:e2e` | `1` | **BLOCKED** | Нет Chromium в `/ms-playwright/chromium_headless_shell-1260/` |
| `npm --prefix auraword run test:shell` | `1` | **BLOCKED** | 10 статических проверок `tauri.conf.json`/capabilities PASS; браузерная часть остановлена из-за отсутствия Chromium |
| `cargo fmt --all -- --check` | — | **BLOCKED** | `cargo`/`rustc` не установлены |
| `cargo check --workspace` | — | **BLOCKED** | `cargo`/`rustc` не установлены |
| `cargo test --workspace` | — | **BLOCKED** | `cargo`/`rustc` не установлены |
| `cargo clippy --workspace --all-targets --all-features -- -D warnings` | — | **BLOCKED** | `cargo`/`rustc` не установлены |
| Windows build (`BUILD_EXE.bat` / `BUILD_INSTALLERS.bat` / `exe-smoke.mjs` / installer test) | — | **BLOCKED** | Среда Linux, нет Windows 10/11 и WebView2 |

---

## 5. Измеренные времена

Фактически измерено в Linux-среде:
* `fingerprintTree` (SHA-256 содержимого frontend): **9.7 мс**
* `fingerprintTree` (SHA-256 содержимого Rust/Tauri): **2.0 мс**
* `npm ci` (холодная установка в `auraword/`): **~6 с**
* `vite build`: **5.50 с**

**Не измерено (BLOCKED, нет Windows/Cargo):**
* Windows cold EXE build
* Windows warm EXE build (без изменений)
* Windows rebuild после одного изменения frontend
* Windows rebuild после одного изменения Rust

---

## 6. Оставшиеся открытые задачи и риски

1. **Обязательная проверка Rust в CI или локально с toolchain:** из-за отсутствия `cargo`/`rustc` в этой среде код `crates/auraword-core/src/lib.rs`, `fileio.rs` и `src-tauri/src/main.rs` проверен по документации `quick-xml 0.42.0` (`docs.rs`), но **не компилировался**. Требуется прогон `cargo fmt`, `cargo check`, `cargo test`, `cargo clippy -- -D warnings` на машине с Rust.
2. **Обязательная проверка Windows 10/11:** реальный запуск `BUILD_EXE.bat` (чистая сборка, повторный запуск без изменений, изменение 1 frontend-файла, изменение 1 Rust-файла, обновление `package-lock.json`, путь с пробелами/скобками/кириллицей, сохранение старого EXE при ошибке) и `BUILD_INSTALLERS.bat`.
3. **Архитектурные задачи вне рамок AW-003:** Rust document model, транзакции и Undo в Rust, полноценный Rust DOCX Reader/Writer, layout engine/пагинация, исправление оставшихся дефектов SmartArt (37/78 макетов с дефектами в baseline) и ручная проверка в Microsoft Word Desktop.
4. **Примечание по первому запуску после `npm run build` в CI:** `tauri.conf.json` и `cargo` проверяются вместе с иконками (`npm run icons`); `ci.yml` уже содержит шаг `Icons`.
