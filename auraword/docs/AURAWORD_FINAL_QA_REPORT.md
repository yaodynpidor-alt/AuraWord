> **УСТАРЕЛО (проверено 2026-12-28).** Документ написан до аудита и местами не соответствует коду (например, говорит об отсутствии Rust-ядра/нативного DOCX, хотя они есть). Актуальные документы: [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md), [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md), [ARCHITECTURE_AUDIT](AURAWORD_ARCHITECTURE_AUDIT.md), [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md), [TEST_MATRIX](AURAWORD_TEST_MATRIX.md), [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md), [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md).

# AuraWord — итоговый QA-отчёт

**Вывод: работа НЕ завершена по критериям мастер-промпта.** Готовой Windows-программы (EXE/Setup/ZIP) нет; проверка в Word/LibreOffice/ONLYOFFICE не проводилась; Rust-модель документа не создана. Ниже — что реально сделано и проверено.

## Что реализовано (в браузерной сборке `dist/index.html`, проверено автотестами)
* **Фигуры**: 115 пресетов DrawingML (8 категорий), рисование мышью, Shift-пропорции, стрелки/линии с направлением, «рисованная кривая» (custGeom), перемещение, 8 маркеров размера (в повёрнутой системе), поворот, порядок, группировка/разгруппировка, выравнивание/распределение, отражение, дублирование, Delete/стрелки, 5 режимов обтекания, заливка/контур/штрих/стрелки/тень, замещающий текст, диалог «Размер и положение», контекстная вкладка «Формат фигуры», контекстное меню фигуры. Текст внутри фигур/надписей. Один жест = один шаг Undo.
* **3D фигур**: в DOCX пишутся настоящие `a:scene3d` + `a:sp3d` (камера, перспектива, глубина, фаска, материал, освещение). Предпросмотр в редакторе — CSS-аппроксимация (стек слоёв + perspective), **не** рендер Word.
* **Формулы**: редактор (LaTeX / UnicodeMath-подмножество, 22 шаблона структур, готовые формулы, живой MathML-просмотр, Alt+=, двойной щелчок для правки). Хранение — структура, экспорт — `m:oMath`, импорт OMML с сохранением нераспознанного.
* **DOCX**: надписи/фигуры/группы/формулы пишутся и читаются; сообщение о сохранении больше не скрывает потери.
* **Линейка**: маркеры первой строки / выступа / левого / правого отступов (реальные свойства абзацев), перетаскивание полей, см↔дюймы (двойной щелчок).
* **Desktop-каркас**: Tauri 2 + Rust-крейт безопасной проверки пакета (Zip Slip, Zip Bomb, лимиты, отчёт) + CI Windows + README-RU (не собирались, см. ниже).

## Реально запущенные проверки
| Проверка | Команда | Результат |
|---|---|---|
| TypeScript | `npx tsc --noEmit && echo OK` | OK |
| Vite production build | `npm run build 2>&1 | grep built` | ✓ built in 4.92s |
| Math (LaTeX/линейный → OMML/MathML) | `npx tsx scripts/math-test.ts` | ALL PASSED |
| DOCX: фигуры/группы/3D/текстовое поле/OMML, round-trip | `npx tsx scripts/shapes-docx-test.ts` | ALL PASSED |
| DOCX регрессия (старый) | `npx tsx scripts/docx-roundtrip-test.ts` | DOCX native round-trip: 54 checks, 0 failures |
| DOCX форматирование (старый) | `npx tsx scripts/docx-format-test.ts` | DOCX formatting test: 18 checks, 0 failures |
| SmartArt (старый) | `npx tsx scripts/smartart-test.ts` | 78 layouts, 12708 checks, 0 failures |
| SmartArt compat (старый) | `npx tsx scripts/smartart-compat-test.ts` | SmartArt compat test: 706 checks, 0 failures |
| UI в Chromium: фигуры, формулы, Undo, экспорт | `node scripts/shapes-ui-test.mjs` | ALL PASSED |
| UI в Chromium: линейка | `node scripts/ruler-ui-test.mjs` | ALL PASSED |
| Rust: cargo test (auraword-core) | `cargo test -p auraword-core 2>&1 | grep 'test result' | head -1` | test result: ok. 7 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.19s |
| Rust: clippy -D warnings | `cargo clippy -p auraword-core --all-targets -- -D warnings 2>&1 | tail -1` |     Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.11s |
| Rust: rustfmt --check | `cargo fmt -p auraword-core -- --check && echo OK` | OK |
Окружение: Linux, Node 20, Chromium headless (Playwright). Скриншоты: `docs/qa/*.png` (`shapes-page.png`, `shapes-sheet.png` — контактный лист всех 115 фигур, `equation-dialog.png`, `ruler.png`).

## НЕ выполнено / не запускалось
* Сборка `AuraWord.exe`, `AuraWord-Setup.exe`, Portable ZIP, контрольные суммы, запуск на Windows — **не выполнены** (workflow написан, не запускался). Крейт `src-tauri` не компилировался.
* Открытие результатов в Microsoft Word, LibreOffice, ONLYOFFICE; Open XML SDK Validator; XSD — **не выполнялись**.
* Веб-исследование документации Microsoft/ECMA-376 — не проводилось; матрица функций составлена по знаниям автора.
* Полный аудит кода — ≈ 30 % (см. AUDIT). Аудит иконок (DPR 1/1.25/1.5/2), pixel-diff с настоящими референсами Word Desktop, проверка на разных DPI/масштабах Windows — не выполнялись; контекстные меню текста/таблиц/мини-панель не переработаны.
* Не реализованы: Rust-модель документа/транзакции/пагинация, несколько разделов, колонтитулы first/even, сноски как объекты, ChartML-диаграммы, 3D-модели, изображения `wp:anchor`, табуляторы на линейке, вертикальная линейка, поиск через границы форматирования (не проверялся), HTML-буфер обмена (не проверялся), диалог «Абзац» (не аудирован), перепроектирование SmartArt (44 разных layoutDef на 78 макетов), Рисование/Конструктор/Рассылки/Разработчик, облачные функции.
* Курсор вне страницы: старый тест `scripts/cursor-test.mjs` не запускался; в этой сессии поведение не менялось.

## Известные ограничения новых функций
* Нет жёлтых маркеров настройки геометрии (adj): в файл пишутся значения по умолчанию.
* Предпросмотр геометрии — приближение; Word рисует пресет сам.
* Группа не включает изображения/SmartArt; обтекание «по контуру» отсутствует.
* Формула: UnicodeMath — подмножество; нет вложенной правки структуры «на месте».
* Тексты внутри фигур импортируются через общий конвертер абзацев; сложные вложения (таблица в надписи) не проверялись.

## Затронутые файлы
Новые: `src/shapes/{geometry,model,ooxml,useShapes,ShapeUI}.ts(x)`, `src/math/{math,equation}.ts`, `src/Ruler.tsx`, `src/desktop.ts`, `crates/auraword-core/*`, `src-tauri/*`, `.github/workflows/windows-build.yml`, `desktop/*`, `scripts/{math-test,shapes-docx-test,shapes-ui-test,ruler-ui-test,shapes-sheet*}`, документы `docs/AURAWORD_*.md`.
Изменены: `docxWrite.ts`, `docxRead.ts`, `App.tsx`, `Ribbon.tsx`, `ContextMenu.tsx`, `useEditor.ts`, `caret.ts`, `icons.tsx`, `types.ts`, `index.css`.

## Как запустить / собрать
* Веб: `npm ci && npm run build` → `dist/index.html` (один файл). Тесты — команды из таблицы (UI-тесты требуют `npx playwright install chromium`).
* Desktop (Windows): установить Node 20, Rust stable, WebView2; `node desktop/make-icon.mjs && npx tauri icon src-tauri/app-icon.png && npx tauri build`; или запустить GitHub Actions workflow «Windows build».
