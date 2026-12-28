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
npm run audit:smartart:strict-all  # строгий аудит 78 макетов (сейчас падает: 56 макетов с дефектами)
npm run test:e2e && npm run test:shell
npm run desktop:build    # иконки + tauri build (Windows: EXE, NSIS, MSI)
cargo fmt --all -- --check && cargo test --workspace && cargo clippy --workspace --all-targets --all-features
```

Из корня `npm run build` лишь делегирует в `auraword/` и публикует `dist/index.html`.

## Статус

Windows EXE в этой сессии **не собирался** (нет Windows) — его создаёт `windows-build.yml`; EXE-smoke-тест (`auraword/scripts/exe-smoke.mjs`) ещё не запускался. Точные результаты — в `auraword/docs/AURAWORD_RESTORATION_REPORT.md`.
