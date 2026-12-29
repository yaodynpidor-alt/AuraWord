# AuraWord

Текстовый процессор в духе Microsoft Word: веб-интерфейс на React/Vite с Ribbon, линейкой, контекстным меню и мини-панелью, полноценной поддержкой DOCX/OPC, SmartArt, фигур, формул, примечаний, полей и рецензирования, а также Rust-ядром и настольной оболочкой Tauri 2.

```text
auraword/                 основной проект
  src/                    React/Vite UI: App, Ribbon, Ruler, ContextMenu, iconset, useEditor, docx*, smartart/, shapes/, math/
  src-tauri/              оболочка Tauri 2 (безрамочное окно, команды файлов, AutoRecover)
  crates/auraword-core/   Rust-ядро (безопасное чтение, атомарная запись, восстановление)
  scripts/                unit-тесты, E2E, аудит SmartArt, проверки сборки
  docs/                   аудиты, планы и отчёты (AW-003…AW-006)
.github/workflows/        ci.yml, windows-build.yml (working-directory: auraword)
Reference/                эталонные скриншоты интерфейса
```

## Что актуально (007.1 / 007.2)

- **Вкладки ленты и иконки**: переработаны наборы векторных иконок на сетках 28×28 и 20×20 для вкладок «Ссылки», «Рецензирование», «Вид», «Справка» и кнопки «Формат» (точные контуры, единые оптические размеры и палитра по эталонам из `Reference/`).
- **Линейка**: пиксельно-чёткая горизонтальная линейка в стиле Word 365 (SVG-шкала без размытия, серые поля с тонкими разделителями, маркеры отступа первой строки / выступа / левого и правого отступов, вертикальная направляющая и подсказка при перетаскивании, переключение см ↔ дюймы двойным щелчком).
- **ПКМ-меню и мини-панель**: современный вид в духе Fluent (мягкие тени, скругления, плавное появление, подсказки для длинных пунктов, выравнивание горячих клавиш).
- **Выбор размера шрифта**: вертикальный прокручиваемый список с навигацией клавишами ↑/↓.
- **SmartArt и DOCX**: сохранён строгий аудит 78 макетов (`smartart-known-defects.json` — 20 плотностных макетов в baseline, 0 hard failures и 0 OOXML-дефектов).

## Команды

Из корня репозитория:

```bash
npm run dev        # запуск dev-сервера (порт 3000)
npm run typecheck  # tsc --noEmit в auraword/
npm run lint       # то же, что typecheck
npm run build      # сборка веб-версии в dist/index.html (не Windows EXE)
```

Из каталога `auraword/`:

```bash
npm ci
npm run typecheck                  # tsc --noEmit
npm run test:unit                  # 20 проверок DOCX/OPC/SmartArt/Shapes/Math/Revisions/Paste/...
npm run build                      # dist/index.html
npm run guard -- --dist            # проверка целостности проекта и сборки
npm run test:guard                 # regression-тест guard
npm run test:binary                # проверки PE/NSIS/MSI-примитивов
npm run test:build-exe             # проверки BUILD_EXE, PE/RT_VERSION, provenance
npm run test:xsd                   # локальная XSD-валидация ECMA-376 (без сети)
npm run audit:smartart:strict-all  # строгий аудит всех 78 макетов SmartArt
npm run test:e2e && npm run test:shell
npm run desktop:build              # иконки + tauri build (Windows: EXE, NSIS, MSI)
cargo fmt --all -- --check && cargo test --workspace && cargo clippy --workspace --all-targets --all-features
```

## Однокликовые сценарии (Windows 10/11)

- `BUILD_EXE.bat` — инкрементальная сборка EXE (`artifacts/windows/AuraWord.exe`).
- `BUILD_INSTALLERS.bat` — финальная сборка с LTO и установщиками NSIS/MSI (`--final --bundle`).
- `FULL_QA.bat` — полный прогон проверок с отчётом `artifacts/qa/qa-report.json` (`PASS` / `FAIL` / `BLOCKED` / `NOT RUN`).

## Примечания по среде

- В веб-среде (Linux/превью) Tauri API автоматически изолированы через `isDesktop()` с браузерными fallback-реализациями.
- Сборка Windows EXE / NSIS / MSI (`makensis`, `cargo`) и внешняя ручная проверка в Microsoft Word Desktop / LibreOffice / ONLYOFFICE / Google Docs в Linux-среде недоступны (`BLOCKED` / `NOT TESTED`).
