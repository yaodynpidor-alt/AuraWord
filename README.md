# AuraWord

Настольный текстовый процессор в духе Microsoft Word: редактор, Ribbon, DOCX (чтение/запись с сохранением OPC-частей), SmartArt, фигуры, формулы, комментарии, поля, Rust-ядро и оболочка Tauri 2.

```
auraword/                 настоящий проект (единственный)
  src/                    React/Vite UI: App, Ribbon, ContextMenu, useEditor, docx*, smartart/, shapes/, math/
  src-tauri/              Tauri 2 shell (безрамочное окно, команды файлов, AutoRecover)
  crates/auraword-core/   Rust core (безопасное чтение, атомарная запись, восстановление)
  scripts/                тесты, E2E, аудит, exe-smoke
  docs/                   аудиты, планы, отчёты (см. AURAWORD_RESTORATION_REPORT.md)
.github/workflows/        ci.yml, windows-build.yml (working-directory: auraword)
Reference/                пользовательские скриншоты (происхождение не подтверждено)
```

## Команды (из `auraword/`)

```
npm ci
npm run typecheck        # tsc --noEmit
npm run test:unit        # 13 наборов DOCX/OPC/SmartArt/Shapes/Math/...
npm run build            # dist/index.html
npm run guard -- --dist  # настоящий проект на месте, нет стартового шаблона в исходниках и в собранном UI
npm run test:guard       # regression-тест guard
npm run test:binary      # проверки PE/NSIS/MSI-примитивов (без порогов размера)
npm run test:build-exe   # проверки BUILD_EXE, PE/RT_VERSION, content fingerprint, provenance, Node engines
npm run test:xsd         # локальная XSD-валидация ECMA-376 (schemas/ooxml, без сети)
npm run audit:smartart:strict-all  # строгий аудит 78 макетов (AW-006: 20 макетов в baseline с ограничениями плотности при длинном/немецком тексте)
npm run test:e2e && npm run test:shell
npm run desktop:build    # иконки + tauri build (Windows: EXE, NSIS, MSI)
cargo fmt --all -- --check && cargo test --workspace && cargo clippy --workspace --all-targets --all-features
```

## Однокликовые сценарии (корень репозитория, Windows 10/11)

* `BUILD_EXE.bat` — быстрая инкрементальная сборка только EXE (`artifacts/windows/AuraWord.exe`, без установщиков и без безусловного `npm ci`/`cargo clean`).
* `BUILD_INSTALLERS.bat` — отдельная финальная сборка с LTO и установщиками NSIS/MSI (`--final --bundle`).
* `FULL_QA.bat` — полный прогон проверок с честными статусами `PASS` / `FAIL` (код 1) / `BLOCKED` (код 2) / `NOT RUN` и отчётом `artifacts/qa/qa-report.json`.

Из корня `npm run build` лишь делегирует в `auraword/` и публикует `dist/index.html` (это **не** Windows EXE).

## Статус (AW-006 «Visual Reset»)

- SmartArt аудит усилен (`>= 9 px` во всех сценариях, `drawingN.xml`, сетка пересечений `24×24`); дефекты снижены с **78 → 20** (0 hard failures, 0 OOXML defects, 0 overlaps, 20 плотностных круговых/радиальных/Venn/pie макетов честно оставлены в `smartart-known-defects.json`).
- Внешняя проверка в **Microsoft Word Desktop**, **LibreOffice**, **ONLYOFFICE** и **Google Docs** в этой Linux-среде **не выполнялась** (`NOT TESTED` / `BLOCKED`).
- Сборка Windows EXE / NSIS / MSI (`makensis`, `cargo fmt`/`test`/`clippy`) в этой Linux-среде **`BLOCKED`** (нет Windows/Rust/NSIS). Подробности — в `auraword/docs/AW006_AUDIT.md` и `auraword/docs/AW006_RELEASE_REPORT.md`.

