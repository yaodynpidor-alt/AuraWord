# AuraWord — архитектурный аудит

> Состояние кода: ветка `main`, база `e5dc301` + изменения этой сессии (не закоммичены/не отправлены). Метод: чтение кода + запуск тестов (см. [TEST_MATRIX](AURAWORD_TEST_MATRIX.md)). Связанные документы: [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md) · [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md) · [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md) · [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md) · [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md)

## 1. Что реально существует
```
┌──────────────────────────── Tauri 2 окно (WebView2) ─────────────────────────────┐
│ React 19 + TS (src/*.tsx): Ribbon, диалоги, контекстные меню, App (≈1300 строк)  │
│ useEditor.ts (≈850) — contentEditable + execCommand + снимочная история          │
│ ДОКУМЕНТ = ЖИВОЕ DOM-дерево (<p>, <table>, <img>, div.aw-shape, div.smartart …)  │
│ shapes/ math/ smartart/ — подсистемы, хранящие модель в data-* атрибутах DOM     │
│ docxRead.ts / docxWrite.ts / docx.ts (JSZip) — DOM ⇄ WordprocessingML            │
├──────────────────────────────── IPC (invoke) ────────────────────────────────────┤
│ src-tauri/src/main.rs: inspect_docx, read_file, write_file, initial_file,        │
│                        file_exists, recovery_{write,list,read,remove}            │
│ crates/auraword-core (Rust): lib.rs (безопасная проверка пакета DOCX),           │
│                              fileio.rs (атомарная запись, чтение с лимитом,      │
│                                         RecoveryStore с контрольной суммой)      │
└───────────────────────────────────────────────────────────────────────────────────┘
```
Объём: TypeScript/TSX ≈ 12 800 строк, Rust ≈ 800 строк (core 710 + shell 96). Rust-тесты: 15, все проходят.

## 2. Оценка по слоям

| Слой | Состояние | Главные недостатки |
|---|---|---|
| **Rust** | Реальные обязанности: защита от Zip Slip/Zip Bomb, атомарная запись (уникальный tmp, fsync, обязательная резервная копия, повторы), AutoRecover-хранилище, отчёт о составе пакета | Это **оболочка вокруг файлов**, а не документный движок. Модели документа, транзакций, пагинации, DOCX-чтения/записи в Rust **нет**. Требование «Rust — основа документного движка» **не выполнено** ([RUST-001…005](AURAWORD_IMPLEMENTATION_PLAN.md#rust-001)). Tauri-оболочка в этой среде не собиралась (нет GTK/pkg-config). |
| **React** | Рабочий UI уровня Word (лента, мини-панели, диалоги) | `App.tsx` — монолит (состояние страницы, колонтитулов, комментариев, свойств, файла в одном компоненте), общий контекст `AppCtx` на ~60 полей. Ленточные группы не покрыты UI-тестами. |
| **TypeScript-логика** | Вся бизнес-логика форматирования, таблиц, списков, поиска, истории | Дублирует то, что должно быть в Rust. Логика привязана к DOM/`execCommand` (устаревший и непредсказуемый API: разный результат в браузерах и WebView2). |
| **DOM как модель** | Быстрый старт, WYSIWYG «бесплатно» | Нет семантической модели: «раздел», «поле», «стиль», «ревизия» — это классы/атрибуты HTML. Любая функция, не имеющая HTML-аналога (разделы, поля TOC, стили таблиц, content controls), реализуется имитацией. Это корень BROKEN-статусов у «Разрыва раздела», «Оглавления», «Пагинации». |
| **Document Model** | Нет единой | Три независимых мини-модели в `data-*`: фигуры (`shapes/model.ts`), SmartArt (`SAModel`), формулы (AST). Остальное — HTML. |
| **DOCX Reader/Writer** | Нативный WordprocessingML (без altChunk), SmartArt/фигуры/OMML/сноски/комментарии/закладки/поля колонтитулов | См. [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md): стили и настройки пересоздаются; один раздел; колонтитулы только default; поля тела — только кэш; объекты, привязанные к телу (диаграммы, OLE), теряются. |
| **Undo / Redo** | Единая история снимков `innerHTML` (≤200 снимков или ≤80 МБ) | O(размер документа) на каждое действие; нет транзакций и группировки по смыслу; нет списка операций; поведение при IME-композиции не покрыто тестами. |
| **Пагинация** | Визуальная: один поток + линии страниц; число страниц ≈ `высота/высота_страницы` | Не совпадает с Word: нет разбиения строк, запрета висячих строк, сносок внизу, колонтитулов по разделам. От неё зависят TOC, `NUMPAGES`, строка состояния. |
| **State management** | `useState`/`useRef` в `App.tsx`; dirty-state = подпись содержимого (`session.ts signature`) | Работает (защита от потери изменений, AutoRecover), но подпись считается по сериализованному состоянию — O(N) на тик; состояние не отделено от представления. |
| **Windows Desktop** | `tauri.conf.json`: нативная рамка, fileAssociations для .docx, NSIS+MSI; CI `windows-build.yml` собирает EXE/Installer/Portable и запускает дымовой тест 12 с | В этой сессии **ничего из этого не запускалось** (Linux, нет Windows). Нет single-instance, нет проверки DPI/Snap/multi-monitor. |

## 3. Проверка изменений предыдущего исполнителя (все файлы уже были в коммите `e5dc301`, рабочее дерево чистое)

| Файл | Что сделано | Результат проверки |
|---|---|---|
| `src/sanitize.ts` (141 строка) | Allowlist-санитайзер (external / internal), фильтры URL и CSS | **Работает**, тест 57 проверок проходил. **Дефект:** подключён к Ctrl+V, открытию HTML, восстановлению; **не** был подключён к вставке из контекстного меню (там — свой denylist `cleanHtml`) → исправлено в этой сессии ([SEC-001](AURAWORD_IMPLEMENTATION_PLAN.md#sec-001)). Остаётся: `insertHTML` без санитайзера для внутренних вызовов ([SEC-002](AURAWORD_IMPLEMENTATION_PLAN.md#sec-002)). |
| `src/fields.ts` | 14 видов полей, fldSimple/complex в колонтитулах, кэш значений | Тест проходит. Только колонтитулы; поля тела — кэш текста; нет TOC/REF/SEQ ([REF-001](AURAWORD_IMPLEMENTATION_PLAN.md#ref-001)). |
| `src/docProps.ts` | core.xml/app.xml: запись и чтение | Работает; custom.xml теперь сохраняется как есть ([DOCX-001](AURAWORD_IMPLEMENTATION_PLAN.md#docx-001)), но не редактируется. |
| `src/images.ts` | Встраивание внешних изображений | Работает для http(s)/blob; ошибки возвращаются списком; MIME/размер проверяются при записи (`dataUrl`) — детально не аудировано. |
| `crates/auraword-core/src/fileio.rs` | Атомарная запись, чтение с лимитом, RecoveryStore | 8 unit-тестов проходят; fmt/clippy `-D warnings` чисты. Windows-поведение (блокировки антивирусом, OneDrive) не проверялось. |
| `src/desktop.ts`, `src-tauri/src/main.rs` | Tauri-мост, 9 команд | Типы сходятся (`tsc`), Rust оболочки не компилировался (нет GTK). Командами пользуются `App.tsx` (open/save/recovery). |
| `App.tsx`, `useEditor.ts` | Dirty-state, guard, resetTo, AutoRecover, санитизация `setHTML` | Логика прочитана; E2E (`files-e2e.mjs`) **не запускался** (нет libnspr4). Статус: UNVERIFIED. |
| `docxRead.ts`/`docxWrite.ts` | Поля, сноски, колонтитулы, свойства | Тесты проходят (54+18 проверок). Новые структуры настоящие (w:fldSimple/w:fldChar, footnotes.xml), а не текст. |

Неподтверждённых «выдуманных» изменений обнаружено не было; но заявление «всё зелёное» относилось только к тестам, проверяющим собственный круговой путь AuraWord.

## 4. Что изменено в этой сессии (все тесты — в [TEST_MATRIX](AURAWORD_TEST_MATRIX.md))
| ID | Изменение | Файлы |
|---|---|---|
| SEC-001 | Единый allowlist для всех путей вставки | `sanitize.ts`, `ContextMenu.tsx`, `sanitize-test.ts` |
| DOCX-001 | Сохранение неизвестных самодостаточных частей DOCX + отчёт о теряемых | `opcKeep.ts`, `docxRead.ts`, `docxWrite.ts`, `docx.ts`, `App.tsx` |
| DOCX-002 | Настоящие комментарии (comments.xml, commentsExtended, диапазоны) | `comments.ts`, `docxRead/Write.ts`, `types.ts`, `App.tsx` |
| DOCX-005 | Колонки, цвет страницы, границы, нумерация строк, закладки в DOCX | `docxRead/Write.ts`, `docx.ts`, `App.tsx`, `sanitize.ts` |

## 5. Целевая архитектура (не реализована — только план)
1. `auraword-core::model` — единая модель (узлы, стили, разделы, поля, ревизии, комментарии) → [RUST-001].
2. Транзакции/команды/Undo в Rust → [RUST-002]; UI отправляет команды, получает «патчи представления».
3. DOCX Reader/Writer в Rust, golden-файлы; TS-код DOCX удаляется по частям → [RUST-003].
4. Компоновка/пагинация в Rust (метрики шрифтов) → [RUST-004], [LAYOUT-001].
5. React остаётся слоем представления; `contentEditable` — только как ввод текста и IME → [RUST-005].
Принцип: бизнес-логика живёт в одном месте; перенос по подсистемам, без «большого взрыва». Переписывание с нуля не требуется.

## 6. Известные риски
* Без Rust-модели функции «разделы», «поля», «стили» продолжат быть имитациями (см. BROKEN-строки матрицы).
* Мост DOM↔OOXML теряет информацию неизбежно; политика: сохранять/отчитываться, а не молчать ([DOCX-004](AURAWORD_IMPLEMENTATION_PLAN.md#docx-004)).
* Совместимость с Word не доказана ни для одного объекта: проверка в Word Desktop — UNVERIFIED ([TEST-001](AURAWORD_IMPLEMENTATION_PLAN.md#test-001)).
