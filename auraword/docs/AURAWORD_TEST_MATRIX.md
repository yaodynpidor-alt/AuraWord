# AuraWord — матрица тестирования

> Сгенерировано `scripts/gen-audit-docs.ts` из `scripts/audit-data/*.txt` — дата генерации и проверки источников: **2026-12-29**. Ручное редактирование этого файла бессмысленно: правьте данные и перегенерируйте.
> Связанные документы: [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md) · [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md) · [ARCHITECTURE_AUDIT](AURAWORD_ARCHITECTURE_AUDIT.md) · [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md) · [TEST_MATRIX](AURAWORD_TEST_MATRIX.md) · [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md) · [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md)

Столбец **Word Desktop Test**: в этой сессии Microsoft Word Desktop **недоступен** (среда — Linux без Word), поэтому для **каждой** функции значение — **UNVERIFIED (не выполнялось)**. Факт открытия файла в Word нигде не заявляется.
Столбец **UI Test**: единственный UI-тест проекта (`files-e2e.mjs`, Playwright) в этой сессии **не удалось запустить**: Chromium не стартует без системной библиотеки `libnspr4.so` и прав root. Тест остаётся в CI.

## Тестовые наборы и их реальный результат в этой сессии (2026-12-29)
| Набор | Команда | Результат |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | OK |
| Production build | `npm run build` | OK |
| sanitize | `npx tsx scripts/sanitize-test.ts` | ALL PASSED (63 проверки, из них 6 новых) |
| fields / notes | `fields-test.ts`, `notes-test.ts` | ALL PASSED |
| docx-roundtrip | `npx tsx scripts/docx-roundtrip-test.ts` | 54 checks, 0 failures |
| docx-format | `npx tsx scripts/docx-format-test.ts` | 18 checks, 0 failures |
| math / shapes-docx | `math-test.ts`, `shapes-docx-test.ts` | ALL PASSED |
| smartart / compat / format | `smartart-*.ts` | 12708 / 706 / 419 проверок, 0 failures |
| **opc-keep (новый)** | `npx tsx scripts/opc-keep-test.ts` | ALL PASSED (29) |
| **comments (новый)** | `npx tsx scripts/comments-test.ts` | ALL PASSED (29) |
| **pagesetup (новый)** | `npx tsx scripts/pagesetup-test.ts` | ALL PASSED (15) |
| build tooling (AW-003) | `npm run test:build-exe` | PASS (38/38: PE/RT_VERSION, content fingerprint, provenance, Node engines, node_modules, atomic publish, FULL_QA BLOCKED) |
| Rust core (AW-003) | `cargo fmt --all -- --check`; `cargo clippy --workspace --all-targets --all-features -- -D warnings`; `cargo test --workspace` | **BLOCKED в среде AW-003** (нет `cargo`/`rustc`; ранее до AW-003: 15 passed) |
| Rust Tauri-оболочка | `cargo check -p auraword` | **BLOCKED** (нет `cargo`/`rustc` и pkg-config / GTK / glib в среде) |
| UI E2E | `npm run build && node scripts/files-e2e.mjs` | **BLOCKED в среде AW-003** (Chromium не установлен в `/ms-playwright/`) |
| Desktop shell E2E | `npm run test:shell` | 10 статических проверок PASS; браузерная часть **BLOCKED** (нет Chromium) |
| Windows EXE / NSIS / MSI / Portable | `BUILD_EXE.bat` / `BUILD_INSTALLERS.bat` / CI `windows-build.yml` | **BLOCKED** (нет Windows) |
| Word Desktop interop | ручной протокол ([TEST-001](AURAWORD_IMPLEMENTATION_PLAN.md#test-001)) | **UNVERIFIED** |
| XSD-валидация OOXML | `npm run test:xsd` (локальные `schemas/ooxml`, подключено в `ci.yml`) | **PASS (12/12)**: 4 негативных отклонены, 6 выходных частей и rev round-trip валидны |

Известное ограничение набора: все DOCX-тесты проверяют круговой путь AuraWord→AuraWord и структуру XML, написанные тем же автором, что и код; они **не доказывают** совместимость с Word.

## Матрица по функциям
| ID | Feature | Unit Test | Integration Test | UI Test | DOCX Test | Word Desktop Test | Status |
|---|---|---|---|---|---|---|---|
| W-001 | Файл ▸ Новый документ (Ctrl+N) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-002 | Файл ▸ Создать из шаблона | — | — | — | — | UNVERIFIED | MISSING |
| W-003 | Файл ▸ Открыть .docx (диалог ОС) | cargo test -p auraword-core (15) | — | — | — | UNVERIFIED | PARTIAL |
| W-004 | Файл ▸ Недавние документы | — | — | — | — | UNVERIFIED | PARTIAL |
| W-005 | Файл ▸ Открыть и восстановить / восстановление несохранённых | cargo test -p auraword-core (15) | — | files-e2e.mjs (Playwright; НЕ запускался в этой сессии) | — | UNVERIFIED | PARTIAL |
| W-006 | Файл ▸ Сохранить (Ctrl+S) | cargo test -p auraword-core (15) | — | — | — | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-007 | Файл ▸ Сохранить как… (F12) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-008 | Файл ▸ Сохранить копию | — | — | — | — | UNVERIFIED | PARTIAL |
| W-009 | Файл ▸ Защита от потери изменений при закрытии окна | — | — | files-e2e.mjs (Playwright; НЕ запускался в этой сессии) | — | UNVERIFIED | UNVERIFIED |
| W-010 | Файл ▸ Автосохранение / AutoRecover | cargo test -p auraword-core (15) | — | — | — | UNVERIFIED | PARTIAL |
| W-011 | Файл ▸ Версии документа (Version History) | — | — | — | — | UNVERIFIED | EXTERNAL SERVICE |
| W-012 | Файл ▸ Свойства (Title, Author, Tags, Company…) | — | — | — | fields-test.ts | UNVERIFIED | PARTIAL |
| W-013 | Файл ▸ Статистика документа | — | — | — | — | UNVERIFIED | PARTIAL |
| W-014 | Файл ▸ Защитить документ (пароль, ограничить редактирование, пометить как окончательный) | — | — | — | — | UNVERIFIED | MISSING |
| W-015 | Файл ▸ Проверить документ (Inspector, Accessibility, Compatibility) | — | — | — | — | UNVERIFIED | MISSING |
| W-016 | Файл ▸ Печать / предварительный просмотр (Ctrl+P) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-017 | Файл ▸ Создать PDF/XPS | — | — | — | — | UNVERIFIED | MISSING |
| W-018 | Файл ▸ Экспорт HTML/TXT | — | — | — | — | UNVERIFIED | PARTIAL |
| W-019 | Файл ▸ Закрыть документ | — | — | — | — | UNVERIFIED | PARTIAL |
| W-020 | Файл ▸ Word Options (Общие, Экран, Правописание, Сохранение, Язык, Дополнительно, Лента, QAT, Надстройки, Центр управления безопасностью) | — | — | — | — | UNVERIFIED | MISSING |
| W-021 | Файл ▸ Учётная запись Microsoft 365, подключённые службы | — | — | — | — | UNVERIFIED | EXTERNAL SERVICE |
| W-022 | Файл ▸ Отправить отзыв | — | — | — | — | UNVERIFIED | EXTERNAL SERVICE |
| W-023 | Файл ▸ Ассоциация .docx в Windows | — | — | — | — | UNVERIFIED | UNVERIFIED |
| W-024 | Файл ▸ Предупреждения об утрате при сохранении | — | — | — | opc-keep-test.ts; docx-roundtrip-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-025 | Файл ▸ Сохранение неизвестных частей DOCX | — | — | — | opc-keep-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-026 | Файл ▸ Windows: диалоги ОС для файлов | — | — | — | — | UNVERIFIED | PARTIAL |
| W-027 | Главная ▸ Отменить (Ctrl+Z) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-028 | Главная ▸ Повторить / Повторить последнее действие (Ctrl+Y, F4) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-029 | Главная ▸ Вставить (Ctrl+V) | sanitize-test.ts | — | — | — | UNVERIFIED | PARTIAL |
| W-030 | Главная ▸ Параметры вставки: сохранить исходное / объединить / только текст | sanitize-test.ts | — | — | — | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-031 | Главная ▸ Специальная вставка (Ctrl+Alt+V) | — | — | — | — | UNVERIFIED | MISSING |
| W-032 | Главная ▸ Вырезать / Копировать | — | — | — | — | UNVERIFIED | PARTIAL |
| W-033 | Главная ▸ Формат по образцу (Ctrl+Shift+C/V, двойной щелчок) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-034 | Главная ▸ Область буфера обмена (Office Clipboard) | — | — | — | — | UNVERIFIED | MISSING |
| W-035 | Главная ▸ Шрифт и размер (поле + список) | — | — | — | docx-format-test.ts | UNVERIFIED | PARTIAL |
| W-036 | Главная ▸ Увеличить/уменьшить размер (Ctrl+Shift+>/<, Ctrl+]/[) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-037 | Главная ▸ Изменить регистр (Shift+F3) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-038 | Главная ▸ Очистить все форматирование (Ctrl+Space) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-039 | Главная ▸ Полужирный / курсив / подчёркнутый (+ стили линий) | — | — | — | docx-format-test.ts | UNVERIFIED | PARTIAL |
| W-040 | Главная ▸ Зачёркнутый / двойное зачёркивание | — | — | — | docx-format-test.ts | UNVERIFIED | PARTIAL |
| W-041 | Главная ▸ Подстрочный / надстрочный (Ctrl+= , Ctrl+Shift++) | — | — | — | docx-format-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-042 | Главная ▸ Текстовые эффекты и оформление (контур, тень, отражение, свечение) | — | — | — | — | UNVERIFIED | MISSING |
| W-043 | Главная ▸ Цвет выделения текста | — | — | — | docx-format-test.ts | UNVERIFIED | PARTIAL |
| W-044 | Главная ▸ Цвет шрифта (тема/стандартные/другие, градиент) | — | — | — | docx-format-test.ts | UNVERIFIED | PARTIAL |
| W-045 | Главная ▸ Диалог «Шрифт» (Ctrl+D): все эффекты, интервал, масштаб, смещение, кернинг, OpenType | — | — | — | — | UNVERIFIED | PARTIAL |
| W-046 | Главная ▸ Маркированный список (+ библиотека маркеров, свой маркер) | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-047 | Главная ▸ Нумерованный список (+ форматы, начать с, продолжить) | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-048 | Главная ▸ Многоуровневый список (определение нового списка, связь со стилями) | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-049 | Главная ▸ Уменьшить/увеличить отступ | — | — | — | docx-format-test.ts | UNVERIFIED | PARTIAL |
| W-050 | Главная ▸ Сортировка (по тексту/числу/дате) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-051 | Главная ▸ Показать/скрыть знаки форматирования (Ctrl+Shift+8) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-052 | Главная ▸ Выравнивание: влево/центр/вправо/по ширине (Ctrl+L/E/R/J) | — | — | — | docx-format-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-053 | Главная ▸ Направление текста LTR/RTL (Ctrl+Shift) | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-054 | Главная ▸ Междустрочный интервал (1,0…3,0, точные, множитель) | — | — | — | docx-format-test.ts | UNVERIFIED | PARTIAL |
| W-055 | Главная ▸ Интервал до/после абзаца, «не добавлять между абзацами одного стиля» | — | — | — | docx-format-test.ts | UNVERIFIED | PARTIAL |
| W-056 | Главная ▸ Заливка и границы абзаца, диалог «Границы и заливка» | — | — | — | docx-format-test.ts | UNVERIFIED | PARTIAL |
| W-057 | Главная ▸ Диалог «Абзац»: отступы, интервалы, положение на странице, табуляция, структура | — | — | — | — | UNVERIFIED | PARTIAL |
| W-058 | Главная ▸ Галерея стилей (Обычный, Заголовок 1…, Название, Подзаголовок, Цитата…) | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-059 | Главная ▸ Создать/изменить/удалить стиль, «Обновить по образцу» | — | — | — | — | UNVERIFIED | MISSING |
| W-060 | Главная ▸ Очистить формат / Применить стили | — | — | — | — | UNVERIFIED | PARTIAL |
| W-061 | Главная ▸ Найти (Ctrl+F) — панель навигации | — | — | — | — | UNVERIFIED | PARTIAL |
| W-062 | Главная ▸ Расширенный поиск (Ctrl+H, «Больше»): формат, специальные, подстановочные, регистр, целые слова | — | — | — | — | UNVERIFIED | MISSING |
| W-063 | Главная ▸ Заменить / Заменить все | — | — | — | — | UNVERIFIED | PARTIAL |
| W-064 | Главная ▸ Перейти (Ctrl+G): страница, раздел, закладка, примечание, сноска… | — | — | — | — | UNVERIFIED | MISSING |
| W-065 | Главная ▸ Выделить: все / объекты / подобное форматирование | — | — | — | — | UNVERIFIED | PARTIAL |
| W-066 | Главная ▸ Диктовка | — | — | — | — | UNVERIFIED | EXTERNAL SERVICE |
| W-067 | Главная ▸ Читать вслух (Read Aloud) | — | — | — | — | UNVERIFIED | MISSING |
| W-068 | Главная ▸ Editor (орфография, грамматика, стиль, чёткость) | — | — | — | — | UNVERIFIED | EXTERNAL SERVICE |
| W-069 | Главная ▸ Надстройки Office (Store) | — | — | — | — | UNVERIFIED | UI ONLY |
| W-070 | Главная ▸ Корректный ввод RU/EN/DE и IME | — | — | — | — | UNVERIFIED | UNVERIFIED |
| W-071 | Главная ▸ Автозамена, автоформат при вводе (маркеры, «умные» кавычки, ссылки) | — | — | — | — | UNVERIFIED | MISSING |
| W-072 | Вставка ▸ Титульная страница | — | — | — | — | UNVERIFIED | MISSING |
| W-073 | Вставка ▸ Пустая страница | — | — | — | — | UNVERIFIED | MISSING |
| W-074 | Вставка ▸ Разрыв страницы (Ctrl+Enter) | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-075 | Вставка ▸ Таблица (сетка до 10×8) | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-076 | Вставка ▸ Рисунки: это устройство | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-077 | Вставка ▸ Рисунки: по URL / стоковые / из Bing | — | — | — | — | UNVERIFIED | EXTERNAL SERVICE |
| W-078 | Вставка ▸ Фигуры (галерея ~170 пресетов) | — | — | — | shapes-docx-test.ts | UNVERIFIED | PARTIAL |
| W-079 | Вставка ▸ Значки / 3D-модели | — | — | — | — | UNVERIFIED | MISSING |
| W-080 | Вставка ▸ SmartArt (галерея) | smartart-test.ts | smartart-compat-test.ts | — | smartart-format-test.ts | UNVERIFIED | PARTIAL |
| W-081 | Вставка ▸ Диаграмма (Chart) | — | — | — | — | UNVERIFIED | MISSING |
| W-082 | Вставка ▸ Снимок экрана | — | — | — | — | UNVERIFIED | MISSING |
| W-083 | Вставка ▸ Получить надстройки / Мои надстройки | — | — | — | — | UNVERIFIED | EXTERNAL SERVICE |
| W-084 | Вставка ▸ Видео из Интернета | — | — | — | — | UNVERIFIED | EXTERNAL SERVICE |
| W-085 | Вставка ▸ Гиперссылка (Ctrl+K) | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-086 | Вставка ▸ Закладка | — | — | — | pagesetup-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-087 | Вставка ▸ Перекрёстная ссылка | — | — | — | — | UNVERIFIED | MISSING |
| W-088 | Вставка ▸ Примечание (Ctrl+Alt+M) | — | — | — | comments-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-089 | Вставка ▸ Верхний/нижний колонтитул (галерея вариантов) | — | — | — | fields-test.ts | UNVERIFIED | PARTIAL |
| W-090 | Вставка ▸ Номер страницы (вверху/внизу/на полях/текущее положение, формат номера) | — | — | — | fields-test.ts | UNVERIFIED | PARTIAL |
| W-091 | Вставка ▸ Надпись (Text Box) | — | — | — | shapes-docx-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-092 | Вставка ▸ Экспресс-блоки (Quick Parts: автотекст, поле, свойство документа) | — | — | — | fields-test.ts | UNVERIFIED | PARTIAL |
| W-093 | Вставка ▸ WordArt | — | — | — | shapes-docx-test.ts | UNVERIFIED | PARTIAL |
| W-094 | Вставка ▸ Буквица (Drop Cap) | — | — | — | — | UNVERIFIED | MISSING |
| W-095 | Вставка ▸ Строка подписи / Дата и время / Объект (OLE) | — | — | — | — | UNVERIFIED | MISSING |
| W-096 | Вставка ▸ Уравнение (Alt+=) — галерея + рукописное | — | — | — | math-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-097 | Вставка ▸ Символ / Другие символы | — | — | — | — | UNVERIFIED | PARTIAL |
| W-098 | Вставка ▸ Эмодзи | — | — | — | — | UNVERIFIED | PARTIAL |
| W-099 | Рисование ▸ Перья, маркер, карандаш (настройки толщины/цвета) | — | — | — | — | UNVERIFIED | MISSING |
| W-100 | Рисование ▸ Ластик, лассо, линейка для рисования | — | — | — | — | UNVERIFIED | MISSING |
| W-101 | Рисование ▸ Чернила в фигуру/текст/математику | — | — | — | — | UNVERIFIED | MISSING |
| W-102 | Рисование ▸ Воспроизведение чернил (Ink Replay) | — | — | — | — | UNVERIFIED | MISSING |
| W-103 | Рисование ▸ Поддержка pen/touch | — | — | — | — | UNVERIFIED | MISSING |
| W-104 | Конструктор ▸ Темы (галерея Office, Facet, Ion…) | — | — | — | opc-keep-test.ts | UNVERIFIED | MISSING |
| W-105 | Конструктор ▸ Стили документа (наборы стилей) | — | — | — | — | UNVERIFIED | MISSING |
| W-106 | Конструктор ▸ Цвета / Шрифты / Интервал между абзацами / Эффекты темы | — | — | — | — | UNVERIFIED | MISSING |
| W-107 | Конструктор ▸ Установить по умолчанию | — | — | — | — | UNVERIFIED | MISSING |
| W-108 | Конструктор ▸ Подложка (watermark) | — | — | — | — | UNVERIFIED | MISSING |
| W-109 | Конструктор ▸ Цвет страницы | — | — | — | pagesetup-test.ts | UNVERIFIED | PARTIAL |
| W-110 | Конструктор ▸ Границы страниц (стиль, цвет, художественные, к разделам) | — | — | — | pagesetup-test.ts | UNVERIFIED | PARTIAL |
| W-111 | Макет ▸ Поля (Обычные/Узкие/Средние/Широкие/Зеркальные/Настраиваемые) | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-112 | Макет ▸ Ориентация | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-113 | Макет ▸ Размер бумаги (A4, Letter, A5, …, другие) | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-114 | Макет ▸ Столбцы (1/2/3/слева/справа/другие) | — | — | — | pagesetup-test.ts | UNVERIFIED | PARTIAL |
| W-115 | Макет ▸ Разрывы: страница, столбец, обтекание текста | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-116 | Макет ▸ Разрывы разделов: со следующей страницы / непрерывный / чётная / нечётная | — | — | — | — | UNVERIFIED | BROKEN |
| W-117 | Макет ▸ Номера строк (по странице/разделу/непрерывные, шаг) | — | — | — | pagesetup-test.ts | UNVERIFIED | PARTIAL |
| W-118 | Макет ▸ Расстановка переносов (авто/ручная, «Параметры…») | — | — | — | — | UNVERIFIED | MISSING |
| W-119 | Макет ▸ Отступ слева/справа, интервал до/после (панель Макет) | — | — | — | docx-format-test.ts | UNVERIFIED | PARTIAL |
| W-120 | Макет ▸ Положение, обтекание, переместить вперёд/назад, область выделения, выровнять, группировать, повернуть | — | — | — | shapes-docx-test.ts | UNVERIFIED | PARTIAL |
| W-121 | Макет ▸ Табуляторы (левый/центр/правый/десятичный/с чертой, заполнитель) | — | — | — | — | UNVERIFIED | MISSING |
| W-122 | Макет ▸ Пагинация (разбиение по реальным страницам) | — | — | — | — | UNVERIFIED | BROKEN |
| W-123 | Ссылки ▸ Оглавление (встроенное, настраиваемое) | — | — | — | — | UNVERIFIED | BROKEN |
| W-124 | Ссылки ▸ Обновить таблицу / Добавить текст в оглавление | — | — | — | — | UNVERIFIED | PARTIAL |
| W-125 | Ссылки ▸ Вставить сноску | — | — | — | notes-test.ts | UNVERIFIED | PARTIAL |
| W-126 | Ссылки ▸ Вставить концевую сноску | — | — | — | notes-test.ts | UNVERIFIED | PARTIAL |
| W-127 | Ссылки ▸ Следующая сноска / Показать заметки | — | — | — | — | UNVERIFIED | PARTIAL |
| W-128 | Ссылки ▸ Вставить ссылку на источник, управление источниками, стиль (APA, MLA, ГОСТ…) | — | — | — | — | UNVERIFIED | UI ONLY |
| W-129 | Ссылки ▸ Вставить название (Caption: SEQ) | — | — | — | — | UNVERIFIED | MISSING |
| W-130 | Ссылки ▸ Список иллюстраций / обновить / перекрёстная ссылка | — | — | — | — | UNVERIFIED | MISSING |
| W-131 | Ссылки ▸ Пометить элемент / Вставить указатель (XE, INDEX) | — | — | — | — | UNVERIFIED | MISSING |
| W-132 | Ссылки ▸ Пометить цитату / Таблица ссылок (TA/TOA) | — | — | — | — | UNVERIFIED | MISSING |
| W-133 | Рассылки ▸ Конверты / Наклейки | — | — | — | — | UNVERIFIED | MISSING |
| W-134 | Рассылки ▸ Начать слияние: письма/сообщения/конверты/наклейки/каталог | — | — | — | — | UNVERIFIED | MISSING |
| W-135 | Рассылки ▸ Выбрать получателей (CSV, Excel, Outlook, база данных), изменить список | — | — | — | — | UNVERIFIED | MISSING |
| W-136 | Рассылки ▸ Поля слияния, блок адреса, строка приветствия, правила, сопоставление полей | — | — | — | — | UNVERIFIED | MISSING |
| W-137 | Рассылки ▸ Просмотр результатов, навигация по записям, поиск получателя | — | — | — | — | UNVERIFIED | MISSING |
| W-138 | Рассылки ▸ Найти ошибки; Объединить в новый документ / печать / email | — | — | — | — | UNVERIFIED | MISSING |
| W-139 | Рецензирование ▸ Орфография и грамматика (F7), редактор | — | — | — | — | UNVERIFIED | PARTIAL |
| W-140 | Рецензирование ▸ Тезаурус (Shift+F7) / Статистика | — | — | — | — | UNVERIFIED | PARTIAL |
| W-141 | Рецензирование ▸ Проверка читаемости / проверка доступности | — | — | — | — | UNVERIFIED | PARTIAL |
| W-142 | Рецензирование ▸ Перевод (выделенное/документ), язык проверки правописания | — | — | — | — | UNVERIFIED | EXTERNAL SERVICE |
| W-143 | Рецензирование ▸ Создать / удалить / предыдущее / следующее / показать | — | — | — | comments-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-144 | Рецензирование ▸ Ответы и «Решено» | — | — | — | comments-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-145 | Рецензирование ▸ Рукописное примечание | — | — | — | — | UNVERIFIED | MISSING |
| W-146 | Рецензирование ▸ Исправления вкл/выкл (Ctrl+Shift+E), режимы просмотра (Простая/Вся/Без/Исходный) | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-147 | Рецензирование ▸ Блокировать исправления / область проверки | — | — | — | — | UNVERIFIED | MISSING |
| W-148 | Рецензирование ▸ Принять / отклонить (текущее, все, и перейти к следующему) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-149 | Рецензирование ▸ Сравнить / объединить версии документов | — | — | — | — | UNVERIFIED | MISSING |
| W-150 | Рецензирование ▸ Ограничить редактирование (форма/комментарии/правки), блокировать авторов | — | — | — | — | UNVERIFIED | MISSING |
| W-151 | Рецензирование ▸ Скрыть чернила | — | — | — | — | UNVERIFIED | MISSING |
| W-152 | Рецензирование ▸ Связанные заметки | — | — | — | — | UNVERIFIED | EXTERNAL SERVICE |
| W-153 | Вид ▸ Режим чтения (Read Mode) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-154 | Вид ▸ Разметка страницы (Print Layout) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-155 | Вид ▸ Веб-документ / Структура / Черновик | — | — | — | — | UNVERIFIED | MISSING |
| W-156 | Вид ▸ Иммерсивное средство чтения (интервалы, ширина столбца, чтение вслух) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-157 | Вид ▸ По вертикали / по горизонтали (Side to Side) | — | — | — | — | UNVERIFIED | MISSING |
| W-158 | Вид ▸ Линейка (горизонтальная) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-159 | Вид ▸ Вертикальная линейка | — | — | — | — | UNVERIFIED | MISSING |
| W-160 | Вид ▸ Сетка / Область навигации (заголовки/страницы/результаты) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-161 | Вид ▸ Масштаб (диалог, 100%, одна/несколько страниц, по ширине) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-162 | Вид ▸ Новое окно / Упорядочить все / Разделить / Рядом / Синхронная прокрутка / Переключить окна | — | — | — | — | UNVERIFIED | MISSING |
| W-163 | Вид ▸ Макросы (запись/просмотр) | — | — | — | — | UNVERIFIED | MISSING |
| W-164 | Вид ▸ Свойства SharePoint | — | — | — | — | UNVERIFIED | EXTERNAL SERVICE |
| W-165 | Разработчик ▸ Visual Basic, макросы, безопасность макросов | — | — | — | opc-keep-test.ts | UNVERIFIED | MISSING |
| W-166 | Разработчик ▸ Надстройки COM / шаблоны / XML-расширения | — | — | — | — | UNVERIFIED | MISSING |
| W-167 | Разработчик ▸ Элементы содержимого: обычный/форматированный текст, рисунок, поле со списком, раскрывающийся список, дата, флажок, блок стандартных блоков, повторяющийся раздел | — | — | — | — | UNVERIFIED | MISSING |
| W-168 | Разработчик ▸ Режим конструктора, свойства, группировка | — | — | — | — | UNVERIFIED | MISSING |
| W-169 | Разработчик ▸ Устаревшие формы / ActiveX | — | — | — | — | UNVERIFIED | MISSING |
| W-170 | Разработчик ▸ Структура XML, сопоставление | — | — | — | opc-keep-test.ts | UNVERIFIED | MISSING |
| W-171 | Разработчик ▸ Ограничить редактирование / блокировка форм | — | — | — | — | UNVERIFIED | MISSING |
| W-172 | Разработчик ▸ Шаблон документа, организатор | — | — | — | — | UNVERIFIED | MISSING |
| W-173 | Справка ▸ Справка (F1), Обучение, Свяжитесь с нами, Отзыв | — | — | — | — | UNVERIFIED | UI ONLY |
| W-174 | Справка ▸ «Что вы хотите сделать?» (Tell Me / Alt+Q) | — | — | — | — | UNVERIFIED | MISSING |
| W-175 | Окно ▸ Заголовок окна, Quick Access Toolbar (сохранить/отменить/повторить, настройка) | — | — | — | — | UNVERIFIED | PARTIAL |
| W-176 | Окно ▸ Сворачивание ленты (Ctrl+F1), KeyTips (Alt), контекстные вкладки | — | — | — | — | UNVERIFIED | PARTIAL |
| W-177 | Окно ▸ Страница X из Y, слова, язык, режимы вида, ползунок масштаба | — | — | — | — | UNVERIFIED | PARTIAL |
| W-178 | Окно ▸ Меню текста/таблицы/рисунка/фигуры/SmartArt/формулы | sanitize-test.ts | — | — | — | UNVERIFIED | PARTIAL |
| W-179 | Окно ▸ Основные: Ctrl+N/O/S/P/Z/Y/F/H/B/I/U/K/E/L/R/J | — | — | — | — | UNVERIFIED | PARTIAL |
| W-180 | Окно ▸ Специальные возможности (экранные дикторы, высокая контрастность, клавиатурная навигация по ленте) | — | — | — | — | UNVERIFIED | UNVERIFIED |
| W-181 | Windows ▸ Рамка окна, Snap, Alt+F4, несколько мониторов, DPI | — | — | — | — | UNVERIFIED | UNVERIFIED |
| W-182 | Windows ▸ Установщик NSIS/MSI, Portable, запуск EXE | — | — | — | — | UNVERIFIED | UNVERIFIED |
| W-183 | DOCX ▸ Чтение: document/styles/numbering/settings/headers/footers/notes/comments/theme | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-184 | DOCX ▸ Запись нативного WordprocessingML (без altChunk) | — | — | — | docx-roundtrip-test.ts; docx-format-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-185 | DOCX ▸ Изображения (wp:inline), гиперссылки, таблицы (gridSpan/vMerge), списки (numbering.xml) | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-186 | DOCX ▸ Поля (fldSimple/сложные поля) | — | — | — | fields-test.ts | UNVERIFIED | PARTIAL |
| W-187 | DOCX ▸ Фигуры/текстовые поля/группы (wps/wpg), формулы (OMML) | — | — | — | shapes-docx-test.ts; math-test.ts | UNVERIFIED | IMPLEMENTED AND TESTED |
| W-188 | DOCX ▸ SmartArt (data/layout/quickStyle/colors/drawing) | — | smartart-compat-test.ts | — | smartart-format-test.ts | UNVERIFIED | PARTIAL |
| W-189 | DOCX ▸ Диаграммы (ChartML), встроенные объекты, макросы | — | — | — | opc-keep-test.ts | UNVERIFIED | MISSING |
| W-190 | DOCX ▸ Исправления w:ins/w:del | — | — | — | docx-roundtrip-test.ts | UNVERIFIED | PARTIAL |
| W-191 | DOCX ▸ Разделы (несколько w:sectPr), first/even колонтитулы | — | — | — | — | UNVERIFIED | BROKEN |

Строк без единого автоматического теста: **124** из 191.

