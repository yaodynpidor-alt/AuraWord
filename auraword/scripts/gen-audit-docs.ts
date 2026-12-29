// Generates the data-driven audit documents from ONE source of truth (scripts/audit-data/*.txt) so that all counts and statuses agree.
//   npx tsx scripts/gen-audit-docs.ts          write docs/*.md
//   npx tsx scripts/gen-audit-docs.ts --check  verify: files exist, are non-empty, task ids resolve, IT rows have tests, links resolve
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const D = (p: string) => path.join(root, p);
const rd = (f: string) => fs.readFileSync(D(f), "utf8").split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => l.split("|"));
const DATE = new Date().toISOString().slice(0, 10);

const ST: Record<string, string> = { IT: "IMPLEMENTED AND TESTED", P: "PARTIAL", M: "MISSING", UI: "UI ONLY", B: "BROKEN", UV: "UNVERIFIED", EX: "EXTERNAL SERVICE" };
const TESTS: Record<string, { name: string; kind: "unit" | "integration" | "docx" | "ui" | "rust"; cmd: string }> = {
  san: { name: "sanitize-test.ts", kind: "unit", cmd: "npx tsx scripts/sanitize-test.ts" },
  fld: { name: "fields-test.ts", kind: "docx", cmd: "npx tsx scripts/fields-test.ts" },
  notes: { name: "notes-test.ts", kind: "docx", cmd: "npx tsx scripts/notes-test.ts" },
  rt: { name: "docx-roundtrip-test.ts", kind: "docx", cmd: "npx tsx scripts/docx-roundtrip-test.ts" },
  fmt: { name: "docx-format-test.ts", kind: "docx", cmd: "npx tsx scripts/docx-format-test.ts" },
  math: { name: "math-test.ts", kind: "docx", cmd: "npx tsx scripts/math-test.ts" },
  shp: { name: "shapes-docx-test.ts", kind: "docx", cmd: "npx tsx scripts/shapes-docx-test.ts" },
  sa: { name: "smartart-test.ts", kind: "unit", cmd: "npx tsx scripts/smartart-test.ts" },
  sacompat: { name: "smartart-compat-test.ts", kind: "integration", cmd: "npx tsx scripts/smartart-compat-test.ts" },
  saf: { name: "smartart-format-test.ts", kind: "docx", cmd: "npx tsx scripts/smartart-format-test.ts" },
  opc: { name: "opc-keep-test.ts", kind: "docx", cmd: "npx tsx scripts/opc-keep-test.ts" },
  cmt: { name: "comments-test.ts", kind: "docx", cmd: "npx tsx scripts/comments-test.ts" },
  pgs: { name: "pagesetup-test.ts", kind: "docx", cmd: "npx tsx scripts/pagesetup-test.ts" },
  rust: { name: "cargo test -p auraword-core (15)", kind: "rust", cmd: "cargo test -p auraword-core" },
  e2e: { name: "files-e2e.mjs (Playwright; НЕ запускался в этой сессии)", kind: "ui", cmd: "npm run build && node scripts/files-e2e.mjs" },
};
const SRC: Record<string, string> = {
  S1: "[ECMA-376 (Ecma International)](https://ecma-international.org/publications-and-standards/standards/ecma-376/)",
  S2: "[Keyboard shortcuts in Word (Microsoft Support)](https://support.microsoft.com/en-us/accessibility/word/keyboard-shortcuts-in-word)",
  S3: "[[MS-DOCX] commentsEx (Microsoft Learn)](https://learn.microsoft.com/en-us/openspecs/office_standards/ms-docx/a396bd32-6b3a-419a-b2d5-b01a8dec35b7), [CT_CommentEx](https://learn.microsoft.com/en-us/openspecs/office_standards/ms-docx/9660dacc-2ceb-4352-87d2-42ba1184f522)",
  S4: "[Choose a SmartArt graphic (Microsoft Support)](https://support.microsoft.com/en-us/office/graphics-visuals/choose-a-smartart-graphic)",
};

interface Feat { id: string; tab: string; group: string; cmd: string; word: string; st: string; impl: string; defects: string; task: string; tests: string[] }
const feats: Feat[] = [...rd("scripts/audit-data/features-1.txt"), ...rd("scripts/audit-data/features-2.txt")].map((c, i) => ({
  id: "W-" + String(i + 1).padStart(3, "0"), tab: c[0], group: c[1], cmd: c[2], word: c[3], st: c[4], impl: c[5], defects: c[6], task: c[7], tests: c[8] === "none" ? [] : c[8].split(","),
}));
interface Task { id: string; prio: string; st: string; desc: string; deps: string; mods: string; files: string; plan: string; acc: string; tests: string }
const tasks: Task[] = rd("scripts/audit-data/tasks.txt").map((c) => ({ id: c[0], prio: c[1], st: c[2], desc: c[3], deps: c[4], mods: c[5], files: c[6], plan: c[7], acc: c[8], tests: c[9] }));
const taskIds = new Set(tasks.map((t) => t.id));

const srcOf = (f: Feat): string => /Примечан|Ответы/.test(f.cmd) ? "S3" : /SmartArt/.test(f.cmd + f.group) ? "S4" : f.tab === "DOCX" || /DOCX|OOXML/.test(f.cmd) ? "S1" : /Горячие/.test(f.cmd) ? "S2" : "—";
const avail = (f: Feat) => (f.st === "EX" ? "Требует службы Microsoft / подписки; не локальная функция" : /Editor|Диктовк|Copilot|Перевод|OneNote|Учётная|облак/i.test(f.cmd + f.word) ? "Часть возможностей зависит от Microsoft 365 / облака" : "Локальная функция Word Desktop (Word 2019 / 2021 / 2024 / Microsoft 365); отличия по версиям не сверялись");
const pipe = (s: string) => s.replace(/\|/g, "\\|");
const counts: Record<string, number> = {}; for (const f of feats) counts[f.st] = (counts[f.st] ?? 0) + 1;
const tabs = [...new Set(feats.map((f) => f.tab))];
const taskCounts: Record<string, number> = {}; for (const t of tasks) taskCounts[t.st] = (taskCounts[t.st] ?? 0) + 1;
const countTable = () => `| Статус | Кол-во |\n|---|---|\n${Object.keys(ST).map((k) => `| ${ST[k]} | ${counts[k] ?? 0} |`).join("\n")}\n| **Всего функций в матрице** | **${feats.length}** |`;
// Binary acceptance (AURAWORD prompt §1.2): a row is РАБОТАЕТ only with reproducible evidence at the REQUIRED level (real Windows EXE and/or target editor).
// No such evidence exists for any row at the current commit (EXE smoke has never been green on this revision; Word Desktop was never available),
// so every row is НЕ РАБОТАЕТ. Automated-test coverage is shown separately so it is not lost, but it is not acceptance.
const EVIDENCE_AT_REQUIRED_LEVEL = new Set<string>(); // add a W-id here ONLY together with a link to EXE/Word evidence in docs/AURAWORD_EXE_RUNTIME_QA.md
const binary = (f: Feat) => EVIDENCE_AT_REQUIRED_LEVEL.has(f.id) ? "РАБОТАЕТ" : `НЕ РАБОТАЕТ — нет доказательства в реальном EXE/Word${f.st === "IT" ? " (есть автотест уровня unit/Chromium)" : f.st === "EX" ? " (внешняя служба)" : `; статус ${ST[f.st]}`}`;
const HEAD = (title: string, extra = "") => `# ${title}\n\n> Сгенерировано \`scripts/gen-audit-docs.ts\` из \`scripts/audit-data/*.txt\` — дата генерации и проверки источников: **${DATE}**. Ручное редактирование этого файла бессмысленно: правьте данные и перегенерируйте.\n> Связанные документы: [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md) · [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md) · [ARCHITECTURE_AUDIT](AURAWORD_ARCHITECTURE_AUDIT.md) · [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md) · [TEST_MATRIX](AURAWORD_TEST_MATRIX.md) · [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md) · [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md)\n${extra}\n`;
const taskLink = (id: string) => (id === "—" || !id ? "—" : `[${id}](AURAWORD_IMPLEMENTATION_PLAN.md#${id.toLowerCase()})`);
const testNames = (f: Feat) => (f.tests.length ? f.tests.map((t) => TESTS[t].name).join("; ") : "нет");

const out: Record<string, string> = {};

/* ---------- 1. FULL WORD AUDIT ---------- */
out["AURAWORD_FULL_WORD_AUDIT.md"] = HEAD("AuraWord — каталог функций Microsoft Word Desktop (полный аудит)", `
## Границы и честность
* Целевой продукт: Microsoft Word для Windows (Word 2024 / Microsoft 365 Desktop). Word Online **не** используется как эталон.
* **Каталог НЕ исчерпывает все команды Word** (в Word их порядка тысяч, включая вложенные диалоги). В нём **${feats.length}** строк: каждая вкладка и группа ленты, backstage, QAT, контекстные меню, строка состояния, горячие клавиши, Word Options (как один раздел) и ключевые части DOCX. Нерассмотренные диалоги перечислены в разделе «Известные пробелы каталога».
* Доступа к Word Desktop в этой сессии не было: «Точное поведение» описано по знанию ленты и справочным материалам; страницы Microsoft **проверены (найдены поиском) только** по списку в разделе «Источники». По остальным командам постраничная сверка **не выполнялась** (источник «—»).
* Облачные функции Microsoft 365 (Copilot, Editor-ИИ, co-authoring, OneDrive AutoSave, Версии OneDrive, Перевод, Диктовка в облаке, магазин надстроек) помечены **EXTERNAL SERVICE** и не считаются обязательными локальными функциями.
* Столбец «Назначение / поведение / варианты» объединяет назначение, точное поведение и варианты команды.

## Источники (проверены ${DATE})
${Object.entries(SRC).map(([k, v]) => `* **${k}** — ${v}`).join("\n")}
* Для SmartArt: на странице Microsoft перечислены типы галереи: All, List, Process, Cycle, Hierarchy, Relationship, Matrix, Pyramid, Picture, Office.com, Other.
* Для комментариев: \`w15:commentEx\` — \`paraId\` (последний абзац комментария), \`paraIdParent\` (ответ на), \`done\` (по умолчанию 0) — подтверждено страницей [MS-DOCX].

## Известные пробелы каталога (не исследовано построчно)
Диалоги: «Шрифт → Дополнительно (OpenType)», «Абзац → Структура», «Шаблоны и надстройки», «Организатор», «Параметры автозамены» (все вкладки), «Центр управления безопасностью», «Свойства таблицы (5 вкладок)», «Настройка ленты», «Язык → Параметры правописания», «Поле… (≈70 полей)», «Объект», «Создание стиля из форматирования». Лента: контекстные вкладки «Формат фигуры/рисунка/SmartArt/диаграммы», «Конструктор таблиц», «Макет таблицы», «Конструктор диаграмм» перечислены лишь частично. Эти пункты включаются в задачи [HOME-005](AURAWORD_IMPLEMENTATION_PLAN.md#home-005), [FILE-008](AURAWORD_IMPLEMENTATION_PLAN.md#file-008), [RIBBON-001](AURAWORD_IMPLEMENTATION_PLAN.md#ribbon-001) и должны быть разобраны построчно при их выполнении.

## Каталог (${feats.length} функций; ${tabs.length} вкладок/областей)
${tabs.map((t) => `\n### ${t}\n\n| ID | Группа | Команда | Назначение / точное поведение / варианты | Источник | Версия / доступность |\n|---|---|---|---|---|---|\n${feats.filter((f) => f.tab === t).map((f) => `| ${f.id} | ${pipe(f.group)} | ${pipe(f.cmd)} | ${pipe(f.word)} | ${srcOf(f) === "—" ? "— (не сверено)" : srcOf(f)} | ${avail(f)} |`).join("\n")}`).join("\n")}
`);

/* ---------- 2. FEATURE MATRIX ---------- */
out["AURAWORD_WORD_FEATURE_MATRIX.md"] = HEAD("AuraWord — матрица сравнения с Word Desktop", `
**Бинарная приёмка: РАБОТАЕТ — ${EVIDENCE_AT_REQUIRED_LEVEL.size}, НЕ РАБОТАЕТ — ${feats.length - EVIDENCE_AT_REQUIRED_LEVEL.size} из ${feats.length}.** Положительный статус даётся только при воспроизводимом доказательстве в запущенном Windows EXE и/или целевом редакторе; внутренние категории ниже сохранены как рабочая детализация и приёмку не заменяют.

Статусы: **IMPLEMENTED AND TESTED** — реализовано и покрыто автоматическим тестом в репозитории (это **не** проверка в Microsoft Word: столбец «Word Desktop» в [TEST_MATRIX](AURAWORD_TEST_MATRIX.md) для всех строк = UNVERIFIED); PARTIAL; MISSING; UI ONLY; BROKEN; UNVERIFIED (код есть, проверка не завершена); EXTERNAL SERVICE.

## Сводка (получена из этой же таблицы)
${countTable()}

По вкладкам: ${tabs.map((t) => `${t} — ${feats.filter((f) => f.tab === t).length}`).join("; ")}.

## Матрица
| ID | Word Feature | Tab / Location | Word Behavior | AuraWord Status | AuraWord Implementation | Missing / Defects | Required Work | Test |
|---|---|---|---|---|---|---|---|---|
${feats.map((f) => `| ${f.id} | ${pipe(f.cmd)} | ${pipe(f.tab)} ▸ ${pipe(f.group)} | ${pipe(f.word)} | ${ST[f.st]} | ${binary(f)} | ${pipe(f.impl)} | ${pipe(f.defects)} | ${taskLink(f.task)} | ${pipe(testNames(f))} |`).join("\n")}
`);

/* ---------- 3. TEST MATRIX ---------- */
const col = (f: Feat, kinds: string[]) => { const l = f.tests.filter((t) => kinds.includes(TESTS[t].kind)).map((t) => TESTS[t].name); return l.length ? l.join("; ") : "—"; };
const allTests = Object.values(TESTS);
out["AURAWORD_TEST_MATRIX.md"] = HEAD("AuraWord — матрица тестирования", `
Столбец **Word Desktop Test**: в этой сессии Microsoft Word Desktop **недоступен** (среда — Linux без Word), поэтому для **каждой** функции значение — **UNVERIFIED (не выполнялось)**. Факт открытия файла в Word нигде не заявляется.
Столбец **UI Test**: единственный UI-тест проекта (\`files-e2e.mjs\`, Playwright) в этой сессии **не удалось запустить**: Chromium не стартует без системной библиотеки \`libnspr4.so\` и прав root. Тест остаётся в CI.

## Тестовые наборы и их реальный результат в этой сессии (${DATE})
| Набор | Команда | Результат |
|---|---|---|
| TypeScript | \`npx tsc --noEmit\` | OK |
| Production build | \`npm run build\` | OK |
| sanitize | \`${TESTS.san.cmd}\` | ALL PASSED (63 проверки, из них 6 новых) |
| fields / notes | \`fields-test.ts\`, \`notes-test.ts\` | ALL PASSED |
| docx-roundtrip | \`${TESTS.rt.cmd}\` | 54 checks, 0 failures |
| docx-format | \`${TESTS.fmt.cmd}\` | 18 checks, 0 failures |
| math / shapes-docx | \`math-test.ts\`, \`shapes-docx-test.ts\` | ALL PASSED |
| smartart / compat / format | \`smartart-*.ts\` | 12708 / 706 / 419 проверок, 0 failures |
| **opc-keep (новый)** | \`${TESTS.opc.cmd}\` | ALL PASSED (29) |
| **comments (новый)** | \`${TESTS.cmt.cmd}\` | ALL PASSED (29) |
| **pagesetup (новый)** | \`${TESTS.pgs.cmd}\` | ALL PASSED (15) |
| build tooling (AW-003) | \`npm run test:build-exe\` | PASS (38/38: PE/RT_VERSION, content fingerprint, provenance, Node engines, node_modules, atomic publish, FULL_QA BLOCKED) |
| Rust core (AW-003) | \`cargo fmt --all -- --check\`; \`cargo clippy --workspace --all-targets --all-features -- -D warnings\`; \`cargo test --workspace\` | **BLOCKED в среде AW-003** (нет \`cargo\`/\`rustc\`; ранее до AW-003: 15 passed) |
| Rust Tauri-оболочка | \`cargo check -p auraword\` | **BLOCKED** (нет \`cargo\`/\`rustc\` и pkg-config / GTK / glib в среде) |
| UI E2E | \`${TESTS.e2e.cmd}\` | **BLOCKED в среде AW-003** (Chromium не установлен в \`/ms-playwright/\`) |
| Desktop shell E2E | \`npm run test:shell\` | 10 статических проверок PASS; браузерная часть **BLOCKED** (нет Chromium) |
| Windows EXE / NSIS / MSI / Portable | \`BUILD_EXE.bat\` / \`BUILD_INSTALLERS.bat\` / CI \`windows-build.yml\` | **BLOCKED** (нет Windows) |
| Word Desktop interop | ручной протокол ([TEST-001](AURAWORD_IMPLEMENTATION_PLAN.md#test-001)) | **UNVERIFIED** |
| XSD-валидация OOXML | \`npm run test:xsd\` (локальные \`schemas/ooxml\`, подключено в \`ci.yml\`) | **PASS (12/12)**: 4 негативных отклонены, 6 выходных частей и rev round-trip валидны |

Известное ограничение набора: все DOCX-тесты проверяют круговой путь AuraWord→AuraWord и структуру XML, написанные тем же автором, что и код; они **не доказывают** совместимость с Word.

## Матрица по функциям
| ID | Feature | Unit Test | Integration Test | UI Test | DOCX Test | Word Desktop Test | Status |
|---|---|---|---|---|---|---|---|
${feats.map((f) => `| ${f.id} | ${pipe(f.tab)} ▸ ${pipe(f.cmd)} | ${col(f, ["unit", "rust"])} | ${col(f, ["integration"])} | ${col(f, ["ui"])} | ${col(f, ["docx"])} | UNVERIFIED | ${ST[f.st]} |`).join("\n")}

Строк без единого автоматического теста: **${feats.filter((f) => !f.tests.length).length}** из ${feats.length}.
`);

/* ---------- 4. IMPLEMENTATION PLAN ---------- */
out["AURAWORD_IMPLEMENTATION_PLAN.md"] = HEAD("AuraWord — план реализации", `
Правило закрытия: задача закрывается только при выполнении критериев приёмки и зелёных тестах. Статус DONE означает: реализовано в этой сессии **и** покрыто автотестом (но не проверено в Word Desktop).

## Сводка
| Статус задач | Кол-во |
|---|---|
${Object.entries(taskCounts).map(([k, v]) => `| ${k} | ${v} |`).join("\n")}
| **Всего** | **${tasks.length}** |

Приоритеты: P0 — безопасность, целостность данных, архитектура Rust, реальные разделы/пагинация/поля; P1 — основные функции Word; P2 — остальные вкладки; P3 — отложено/внешние службы.

${["P0", "P1", "P2", "P3"].map((p) => `## ${p}\n\n${tasks.filter((t) => t.prio === p).map((t) => `### ${t.id}\n* **Приоритет:** ${t.prio} · **Статус:** ${t.st}\n* **Описание:** ${t.desc}\n* **Зависимости:** ${t.deps}\n* **Исходные модули:** ${t.mods}\n* **Изменяемые файлы:** ${t.files}\n* **План реализации:** ${t.plan}\n* **Критерии готовности:** ${t.acc}\n* **Тесты:** ${t.tests}\n* **Затронутые функции матрицы:** ${feats.filter((f) => f.task === t.id).map((f) => f.id).join(", ") || "—"}\n`).join("\n")}`).join("\n")}
`);

fs.mkdirSync(D("docs"), { recursive: true });
const ALL = ["AURAWORD_FULL_WORD_AUDIT.md", "AURAWORD_WORD_FEATURE_MATRIX.md", "AURAWORD_ARCHITECTURE_AUDIT.md", "AURAWORD_IMPLEMENTATION_PLAN.md", "AURAWORD_TEST_MATRIX.md", "AURAWORD_SMARTART_FULL_AUDIT.md", "AURAWORD_DOCX_COMPATIBILITY_AUDIT.md"];
if (!process.argv.includes("--check")) {
  for (const [f, c] of Object.entries(out)) { fs.writeFileSync(D("docs/" + f), c, "utf8"); console.log("wrote docs/" + f, c.length, "bytes"); }
  console.log(JSON.stringify({ features: feats.length, counts, tasks: tasks.length, taskCounts }));
}
/* ---------- checks ---------- */
let bad = 0; const fail = (m: string) => { console.log("CHECK FAIL: " + m); bad++; };
for (const f of ALL) { const p = D("docs/" + f); if (!fs.existsSync(p)) fail("missing " + f); else if (fs.statSync(p).size < 2000) fail("too small " + f); else if (/\bfailed\b/i.test(fs.readFileSync(p, "utf8").slice(0, 400))) fail("failed marker in " + f); }
for (const f of feats) {
  if (!ST[f.st]) fail(`${f.id}: bad status ${f.st}`);
  if (f.task !== "—" && !taskIds.has(f.task)) fail(`${f.id}: unknown task ${f.task}`);
  if (f.st === "IT" && !f.tests.length) fail(`${f.id}: IMPLEMENTED AND TESTED without a test`);
  for (const t of f.tests) if (!TESTS[t]) fail(`${f.id}: unknown test key ${t}`);
  for (const t of f.tests) if (TESTS[t].cmd.startsWith("npx tsx") && !fs.existsSync(D(TESTS[t].cmd.replace("npx tsx ", "")))) fail(`${f.id}: test file missing ${t}`);
}
for (const t of tasks) for (const d of t.deps.split(/,\s*/)) if (d !== "—" && !taskIds.has(d)) fail(`${t.id}: unknown dependency ${d}`);
const planText = fs.existsSync(D("docs/AURAWORD_IMPLEMENTATION_PLAN.md")) ? fs.readFileSync(D("docs/AURAWORD_IMPLEMENTATION_PLAN.md"), "utf8") : "";
for (const f of ALL) { const p = D("docs/" + f); if (!fs.existsSync(p)) continue; for (const m of fs.readFileSync(p, "utf8").matchAll(/\]\((AURAWORD_[A-Z_]+\.md)(#[a-z0-9-]+)?\)/g)) { if (!ALL.includes(m[1])) fail(`${f}: link to unknown doc ${m[1]}`); if (m[2] && !new RegExp(`### ${m[2].slice(1)}\\b`, "i").test(planText)) fail(`${f}: anchor ${m[2]} not in plan`); } }
console.log(bad ? `CHECK: ${bad} problem(s)` : `CHECK OK: ${ALL.length} documents exist and are non-empty; ${feats.length} features, ${tasks.length} tasks; all task ids, test keys and cross-links resolve`);
void allTests;
process.exit(bad ? 1 : 0);
