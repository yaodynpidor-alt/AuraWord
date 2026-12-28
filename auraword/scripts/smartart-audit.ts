// SmartArt layout audit: EVERY layout x scenarios (min/mid/max shapes, long text, empty text, nested children).
// Writes docs/smartart/audit.json and docs/AURAWORD_SMARTART_AUDIT.generated.md.   usage: npx tsx scripts/smartart-audit.ts [--strict]
import fs from "node:fs";
import { LAYOUTS } from "../src/smartart/layouts";
import { defaultModel, mkNode, type SANode } from "../src/smartart/model";
import { resolve, toSVG } from "../src/smartart/render";

const LONG = "Длинный текст элемента для проверки переноса слов и размера шрифта";
const mk = (n: number, text: (i: number) => string, kids = 0): SANode[] => Array.from({ length: n }, (_, i) => mkNode(text(i), Array.from({ length: kids }, (_, j) => mkNode("Подпункт " + (j + 1)))));
// layouts that overlap shapes BY DESIGN (Venn, stacked, nested, gear meshes, pyramids' labels, target rings …)
const OVERLAP_OK = /venn|target|stacked|nested|gear|funnel|balance|radial|converg|diverg|cycle|ring|cluster|pyramid|tower|hub|spoke|arrow|counter|equation|gauge|loop/i;
interface Row { id: string; name: string; cat: string; min: number; max: number; issues: string[]; minFont: number; minFontLong: number; shapes: number; sig: string }
const rows: Row[] = []; let hard = 0, soft = 0;
const area = (a: any) => a.w * a.h;
const inter = (a: any, b: any) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
for (const l of LAYOUTS) {
  const issues: string[] = []; let minFont = 99, minFontLong = 99, shapes = 0;
  const MAXN = Math.min(l.max, 12); // "unlimited" layouts (max 99) are tested up to a realistic 12 shapes
  const mid = Math.max(l.min, Math.min(MAXN, Math.round((l.min + MAXN) / 2)));
  const scen: [string, SANode[]][] = [
    [`min(${l.min})`, mk(l.min, (i) => "Текст " + (i + 1))], [`mid(${mid})`, mk(mid, (i) => "Текст " + (i + 1))], [`max(${MAXN})`, mk(MAXN, (i) => "Текст " + (i + 1))],
    [`max long`, mk(MAXN, () => LONG)], [`mid empty`, mk(mid, () => "")],
    ...(l.depth > 1 ? ([[`mid+2 kids`, mk(mid, (i) => "Текст " + (i + 1), 2)], [`max+3 kids`, mk(Math.min(MAXN, 6), (i) => "Текст " + (i + 1), 3)]] as [string, SANode[]][]) : []),
  ];
  for (const [label, nodes] of scen) {
    const m = defaultModel(l.id, nodes);
    let r; try { r = resolve(m); } catch (e) { issues.push(`${label}: exception ${e}`); hard++; continue; }
    const svg = toSVG(r, "a");
    if (/NaN|undefined|Infinity/.test(svg)) { issues.push(`${label}: NaN/undefined in SVG`); hard++; }
    shapes = Math.max(shapes, r.items.length);
    const body = r.items.filter((it) => ["node", "child", "accent"].includes(it.s.role));
    for (const it of r.items) {
      const s = it.s;
      if (s.kind === "line" || s.kind === "path" || s.kind === "poly" || s.role === "line" || s.rot) continue;
      if (s.x < -2 || s.y < -2 || s.x + s.w > r.W + 2 || s.y + s.h > r.H + 2) { issues.push(`${label}: shape "${s.kind}" leaves canvas (${s.x.toFixed(0)},${s.y.toFixed(0)} ${s.w.toFixed(0)}x${s.h.toFixed(0)} in ${r.W}x${r.H})`); hard++; break; }
    }
    for (const it of body) {
      if (it.s.w < 10 || it.s.h < 10) { issues.push(`${label}: tiny shape ${it.s.w.toFixed(0)}x${it.s.h.toFixed(0)}`); soft++; break; }
      if (it.text && !it.text.placeholder) {
        if (label === "max long") minFontLong = Math.min(minFontLong, it.text.size); else if (label !== "mid empty") minFont = Math.min(minFont, it.text.size);
        const tb = it.text.box; const need = it.text.lines.length * it.text.lh;
        if (need > tb[3] + 1 && it.text.size <= 5.5) { issues.push(`${label}: text overflows its box (size ${it.text.size})`); soft++; break; }
      }
    }
    if (!OVERLAP_OK.test(l.id) && !OVERLAP_OK.test(l.name)) {
      outer: for (let i = 0; i < body.length; i++) for (let j = i + 1; j < body.length; j++) {
        const a = body[i].s, b = body[j].s; if (a.rot || b.rot) continue;
        if (inter(a, b) > 0.04 * Math.min(area(a), area(b))) { issues.push(`${label}: shapes overlap (${a.kind}/${b.kind})`); soft++; break outer; }
      }
    }
  }
  if (minFont < 9) { issues.push(`short text shrinks to ${minFont}px (<9px legibility floor)`); soft++; }
  // geometry signature at 3 nodes (or min) for duplicate detection
  const sn = Math.max(l.min, Math.min(l.max, 3)); const rs = resolve(defaultModel(l.id, mk(sn, (i) => "T" + i)));
  const sig = rs.items.map((it) => [it.s.kind, it.s.role, Math.round(it.s.x / rs.W * 50), Math.round(it.s.y / rs.H * 50), Math.round(it.s.w / rs.W * 50), Math.round(it.s.h / rs.H * 50)].join(",")).join("|");
  rows.push({ id: l.id, name: l.name, cat: l.cat, min: l.min, max: l.max, issues, minFont: minFont === 99 ? 0 : minFont, minFontLong: minFontLong === 99 ? 0 : minFontLong, shapes, sig });
}
const dup = new Map<string, string[]>(); rows.forEach((r) => dup.set(r.sig, [...(dup.get(r.sig) ?? []), r.id]));
const dups = [...dup.values()].filter((v) => v.length > 1);
fs.mkdirSync("docs/smartart", { recursive: true });
fs.writeFileSync("docs/smartart/audit.json", JSON.stringify({ rows: rows.map(({ sig, ...r }) => r), duplicates: dups }, null, 1));
const md = ["| Категория | Макет (id) | Фигур (мин–макс) | Мин. шрифт, коротк./длинный | Результат |", "|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.cat} | ${r.name} (\`${r.id}\`) | ${r.min}–${r.max} | ${r.minFont}/${r.minFontLong} px | ${r.issues.length ? "⚠ " + r.issues.slice(0, 3).join("; ") + (r.issues.length > 3 ? ` (+${r.issues.length - 3})` : "") : "ок"} |`)];
fs.writeFileSync("docs/AURAWORD_SMARTART_AUDIT.generated.md", md.join("\n") + `\n\nГеометрически совпадающие макеты (при 3 узлах): ${dups.length ? dups.map((d) => d.join(" = ")).join("; ") : "нет"}\n`);
for (const r of rows) if (r.issues.length) console.log(`${r.id.padEnd(16)} ${r.issues.slice(0, 2).join(" || ")}${r.issues.length > 2 ? ` (+${r.issues.length - 2})` : ""}`);
console.log(`\n${rows.length} layouts; hard failures: ${hard}; soft findings: ${soft}; duplicate-geometry groups: ${dups.length} ${dups.map((d) => "[" + d.join(",") + "]").join(" ")}`);
process.exit(process.argv.includes("--strict") && hard ? 1 : 0);
