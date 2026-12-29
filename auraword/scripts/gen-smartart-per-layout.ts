// Generates docs/AURAWORD_SMARTART_PER_LAYOUT_AUDIT.md: ONE row per AuraWord layout, built from the real LAYOUTS table and
// docs/smartart/audit.json (run scripts/smartart-audit.ts first). Binary status is "НЕ РАБОТАЕТ" unless real-UI AND Word Desktop evidence exists
// (none exists yet), so no row can claim more than was verified.
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { LAYOUTS } from "../src/smartart/layouts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const audit = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/smartart/audit.json"), "utf8")) as { rows: { id: string; kinds: string[]; issues: string[]; minFont: number }[]; intentionalOverlap: Record<string, string> };
const byId = new Map(audit.rows.map((r) => [r.id, r]));
let sha = "unknown";
try { sha = execSync("git rev-parse HEAD", { cwd: ROOT }).toString().trim(); } catch { /* ignore */ }
const date = new Date().toISOString().slice(0, 10);
const withWord = LAYOUTS.filter((l) => l.wordId).length;
const rows = LAYOUTS.map((l, i) => {
  const a = byId.get(l.id)!;
  const msId = l.wordId ? `urn:microsoft.com/office/officeart/2005/8/layout/${l.wordId}` : "—";
  const kind = l.wordId ? "присвоен ID Word, соответствие НЕ проверено в Word" : "собственный макет AuraWord (`urn:auraword/layout/…`), эквивалента Microsoft не подтверждено";
  const defects = a.kinds.length ? a.kinds.join(", ") : "нет в модельной геометрии";
  const why = [a.kinds.length ? `дефекты модели: ${a.kinds.join(", ")}` : "", "нет скриншотов настоящего UI", "не открывался в Word Desktop", "нет проверки Text Pane/Assistant/Picture в UI"].filter(Boolean).join("; ");
  return `| SA-${String(i + 1).padStart(2, "0")} | \`${l.id}\` | ${l.name} | ${l.cat} | ${msId} | ${kind} | ${l.min}–${l.max >= 99 ? "∞(тест до 12)" : l.max} | ${l.depth} | ${l.asst ? "да" : "нет"} | ${defects} | SMARTART-AUDIT:${l.id} (модельная геометрия), smartart-format-test (ID/части) | **НЕ РАБОТАЕТ** | ${why} |`;
});
const bad = audit.rows.filter((r) => r.kinds.length).length;
fs.writeFileSync(path.join(ROOT, "docs/AURAWORD_SMARTART_PER_LAYOUT_AUDIT.md"), [
  `# AuraWord — SmartArt: отдельная строка на каждый из ${LAYOUTS.length} макетов`, "",
  `Состояние: commit \`${sha}\` (рабочая ветка), дата ${date}. Файл сгенерирован \`scripts/gen-smartart-per-layout.ts\` из \`src/smartart/layouts.ts\` и \`docs/smartart/audit.json\`; вручную не править.`, "",
  "**Что это и чем не является.** Таблица описывает макеты AuraWord. Это НЕ полный каталог Microsoft Word: полный каталог встроенных/онлайн/пользовательских макетов выбранной версии Word Desktop не исследован (нет доступа к Word Desktop в этой сессии). Идентификаторы Word указаны только там, где они заданы в коде (`wordId`) и подтверждены «с уверенностью» авторами кода, но **в реальном Word не проверялись**.", "",
  `Сводка: макетов ${LAYOUTS.length}; с присвоенным ID Word — ${withWord}; собственных \`urn:auraword/layout/…\` — ${LAYOUTS.length - withWord}; макетов с дефектами в модельной геометрии — ${bad}; **бинарный статус РАБОТАЕТ: 0 из ${LAYOUTS.length}** (требуется скриншот настоящего UI + открытие в Word Desktop без repair + Text Pane/структурные операции — ни того, ни другого нет).`, "",
  "Намеренные пересечения фигур заданы поимённо: " + Object.entries(audit.intentionalOverlap).map(([k, v]) => `\`${k}\` (${v})`).join("; ") + ".", "",
  "Столбцы, по которым для КАЖДОГО макета ещё нет данных (картинки/Picture placeholder, длинные уровни, цветовые схемы/Quick Styles, внешние редакторы, Reset Graphic, RTL, copy/paste): не заполнены намеренно — «нет данных» = НЕ РАБОТАЕТ. См. `AURAWORD_IMPLEMENTATION_PLAN.md` (SMARTART-*).", "",
  "| ID | AuraWord id | Название | Категория | Microsoft uniqueId | Происхождение | Узлов (мин–макс) | Глубина | Assistant | Дефекты модели | Тесты/evidence | Статус | Причина отказа |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|", ...rows, "",
].join("\n"));
console.log(`wrote ${rows.length} rows; layouts with defects ${bad}`);
