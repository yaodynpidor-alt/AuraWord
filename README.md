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

## Что актуально (007.3)

- **Удаление всех объектов из «Вставка» (без плавающей `×`)**: полностью убраны плавающие кнопки `×` с рамок объектов; исправлены перехват выделения и удаление по `Delete`/`Backspace` для фигур, текстовых полей, WordArt, изображений, таблиц, SmartArt (с удалением целой схемы по `Shift+Delete`, при снятом выделении узла или кнопкой «Удалить» в ленте), разрывов страниц/колонок/разделов, оглавления, формул, видео (добавлен выделяемый контейнер `.aw-video`), полей и импортированных DOCX-блоков; в меню «Закладки» добавлено удаление закладок.
- **Глубокий многосценарный аудит SmartArt (75 макетов)**: проверены 2 744 комбинации (все допустимые количества элементов `min..10`, короткие/средние/длинные тексты RU/DE, пустые узлы, вложенные ветви и разные пропорции). Исправлены дефекты переноса и шрифтов (`altFlow`, `incArrows`, `contArrow`, `procArrows`, `stepUp`/`stepDown`), раскладка 2-элементных и плотных радиальных схем (`radial1`/`radialDiv`/`radialConv`/`radialVenn`), плоских деревьев и иерархий (`treeBuild`, `hierMulti`), линейных диаграмм Венна (`vennLinear`), центрирования подписей (`picBend`) и верхние пределы количества узлов в каталоге — **0 замечаний на 75 макетах**.
- **Меню «Параметры вставки»**: сохранена компоновка в духе Word 365 / Fluent 2 и переработана цветовая палитра (гармоничные кобальтово-индиго-бирюзово-графитовые акценты, цветовая привязка плиток `K`/`M`/`D`/`T` и панели описания, мягкая многослойная тень и закрытие по `Esc`/клику вне меню).
- **Расширенная косметика (шаблоны, стили, цветовые темы)**:
  - **Фигуры**: 12 экспресс-стилей, 6 трёхцветных тем (Океан, Закат, Лес, Лаванда, Графит, Янтарь) и 5 уровней прозрачности.
  - **Изображения**: 12 стилей рамок и эффектов + 6 быстрых фильтров цветокоррекции.
  - **Таблицы**: визуальная палитра из 8 шаблонов (Сетка, Без границ, Полосы, Синяя, Изумрудная, Индиго, Янтарная, Графит) с поддержкой всех опций стиля Word.
  - **SmartArt и WordArt**: добавлена группа «Авторские палитры» (8 новых цветовых схем) и 4 дополнительных стиля WordArt.
- **База 007.1 / 007.2**: векторные иконки ленты (28×28 / 20×20), пиксельно-чёткая линейка Word 365, контекстное меню и мини-панель в стиле Fluent, вертикальный список размеров шрифта без полосы прокрутки.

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
npm run audit:smartart:strict-all  # строгий аудит всех 75 макетов SmartArt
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
