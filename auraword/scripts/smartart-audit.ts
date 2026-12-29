// SmartArt layout audit: EVERY layout x scenarios (min/mid/max shapes, long text, empty text, nested children).
// Writes docs/smartart/audit.json, docs/smartart/catalog.json, and docs/AURAWORD_SMARTART_AUDIT.generated.md.
// usage: npx tsx scripts/smartart-audit.ts [--strict | --strict-all | --update-baseline]
//   (none)             report only, exit 0
//   --strict           RATCHET: exit 1 on any hard failure, on any defect kind not listed in scripts/audit-data/smartart-known-defects.json,
//                      and on STALE baseline entries (defect fixed but still listed => baseline must shrink). Known defects stay visible in the report.
//   --strict-all       exit 1 on every defect, baseline ignored (the real acceptance criterion).
//   --update-baseline  rewrite the baseline from the current result (review the diff: it must only ever shrink).
// Scope/limits: this audits the geometry produced by resolve() (the SVG model) and OOXML parts. It is NOT a check of Word Desktop.
import fs from "node:fs";
import { LAYOUTS, layoutCapabilities } from "../src/smartart/layouts";
import { defaultModel, mkNode, type SANode } from "../src/smartart/model";
import { dataXml, flatten, layoutUrn, layoutXml } from "../src/smartart/ooxml";
import { resolve, toSVG } from "../src/smartart/render";

const LONG = "Длинный текст элемента для проверки переноса слов и размера шрифта";
const mk = (n: number, text: (i: number) => string, kids = 0): SANode[] => Array.from({ length: n }, (_, i) => mkNode(text(i), Array.from({ length: kids }, (_, j) => mkNode("Подпункт " + (j + 1)))));
// Overlap that is the GEOMETRIC ESSENCE of one specific layout. Per-layout ids only (no name regex): every other layout is held to "no shape overlap".
// Even for these, text boxes of different nodes must not overlap (checked separately).
const INTENTIONAL_OVERLAP: Record<string, string> = {
  venn1: "Venn circles intersect by definition", vennLinear: "linear Venn circles intersect by definition", vennStacked: "stacked Venn circles intersect by definition",
  radialVenn: "Venn circles around a centre intersect by definition", target1: "concentric target rings are nested by definition",
};
const BASELINE_FILE = "scripts/audit-data/smartart-known-defects.json";
type Kind = "exception" | "nan" | "out-of-canvas" | "tiny-shape" | "text-overflow" | "small-text" | "text-unmeasured" | "shape-overlap" | "text-overlap";
interface Row { id: string; name: string; cat: string; min: number; max: number; issues: string[]; kinds: Kind[]; minFont: number; minFontLong: number; shapes: number; sig: string }
const rows: Row[] = []; let hard = 0, soft = 0;
const HARD_KINDS: Kind[] = ["exception", "nan", "out-of-canvas"];
const area = (a: any) => a.w * a.h;
const inter = (a: any, b: any) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Point-in-polygon (ray casting) for narrow-phase contour overlap checks on non-rectangular SVG paths (sectors, triangles, chevrons, arcs). */
function pip(px: number, py: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    const hit = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

/** Sample overlap fraction inside the shared AABB using flattened contour polygons (narrow-phase). */
function narrowContourOverlap(a: { d: string; s: any }, b: { d: string; s: any }): number {
  const subsA = flatten(a.d).filter((q) => q.closed && q.pts.length >= 3);
  const subsB = flatten(b.d).filter((q) => q.closed && q.pts.length >= 3);
  if (!subsA.length || !subsB.length) return inter(a.s, b.s) / Math.max(1, Math.min(area(a.s), area(b.s)));
  const x0 = Math.max(a.s.x, b.s.x), y0 = Math.max(a.s.y, b.s.y);
  const x1 = Math.min(a.s.x + a.s.w, b.s.x + b.s.w), y1 = Math.min(a.s.y + a.s.h, b.s.y + b.s.h);
  if (x1 <= x0 || y1 <= y0) return 0;
  const gx = 10, gy = 10;
  let hits = 0;
  const inSub = (px: number, py: number, subs: { pts: [number, number][]; closed: boolean }[]) => subs.some((q) => pip(px, py, q.pts));
  for (let ix = 0; ix < gx; ix++) {
    for (let iy = 0; iy < gy; iy++) {
      const px = x0 + ((ix + 0.5) / gx) * (x1 - x0);
      const py = y0 + ((iy + 0.5) / gy) * (y1 - y0);
      if (inSub(px, py, subsA) && inSub(px, py, subsB)) hits++;
    }
  }
  const sharedArea = (x1 - x0) * (y1 - y0) * (hits / (gx * gy));
  return sharedArea / Math.max(1, Math.min(area(a.s), area(b.s)));
}

for (const l of LAYOUTS) {
  const issues: string[] = []; const kinds = new Set<Kind>(); let minFont = 99, minFontLong = 99, shapes = 0, textItems = 0;
  const add = (k: Kind, msg: string) => { issues.push(msg); kinds.add(k); if (HARD_KINDS.includes(k)) hard++; else soft++; };
  const MAXN = Math.min(l.max, 12); // "unlimited" layouts (max 99) are tested up to a realistic 12 shapes
  const mid = Math.max(l.min, Math.min(MAXN, Math.round((l.min + MAXN) / 2)));
  const scen: [string, SANode[]][] = [
    [`min(${l.min})`, mk(l.min, (i) => "Текст " + (i + 1))], [`mid(${mid})`, mk(mid, (i) => "Текст " + (i + 1))], [`max(${MAXN})`, mk(MAXN, (i) => "Текст " + (i + 1))],
    [`max long`, mk(MAXN, () => LONG)], [`mid empty`, mk(mid, () => "")],
    ...(l.depth > 1 ? ([[`mid+2 kids`, mk(mid, (i) => "Текст " + (i + 1), 2)], [`max+3 kids`, mk(Math.min(MAXN, 6), (i) => "Текст " + (i + 1), 3)]] as [string, SANode[]][]) : []),
  ];
  for (const [label, nodes] of scen) {
    const m = defaultModel(l.id, nodes);
    let r; try { r = resolve(m); } catch (e) { add("exception", `${label}: exception ${e}`); continue; }
    const svg = toSVG(r, "a");
    if (/NaN|undefined|Infinity/.test(svg)) add("nan", `${label}: NaN/undefined in SVG`);
    if (label === `mid(${mid})`) {
      const lx = layoutXml(m), dx = dataXml(m, "rId1");
      if (/="NaN"|="undefined"|="Infinity"/.test(lx) || /="NaN"|="undefined"|="Infinity"/.test(dx)) add("nan", `${label}: NaN/undefined/Infinity attribute in OOXML`);
    }
    shapes = Math.max(shapes, r.items.length);
    const body = r.items.filter((it) => ["node", "child", "accent"].includes(it.s.role));
    for (const it of r.items) {
      const s = it.s;
      if (s.kind === "line" || s.kind === "path" || s.kind === "poly" || s.role === "line" || s.rot) continue;
      if (s.x < -2 || s.y < -2 || s.x + s.w > r.W + 2 || s.y + s.h > r.H + 2) { add("out-of-canvas", `${label}: shape "${s.kind}" leaves canvas (${s.x.toFixed(0)},${s.y.toFixed(0)} ${s.w.toFixed(0)}x${s.h.toFixed(0)} in ${r.W}x${r.H})`); break; }
    }
    for (const it of body) if (it.s.w < 10 || it.s.h < 10) { add("tiny-shape", `${label}: tiny shape ${it.s.w.toFixed(0)}x${it.s.h.toFixed(0)}`); break; }
    // text of EVERY role (node/child/accent/label/...) is audited
    for (const it of r.items) {
      if (!it.text || it.text.placeholder) continue;
      if (label === "max long") minFontLong = Math.min(minFontLong, it.text.size); else if (label !== "mid empty") minFont = Math.min(minFont, it.text.size);
      textItems++;
      const tb = it.text.box; const need = it.text.lines.length * it.text.lh;
      if (need > tb[3] + 1) { add("text-overflow", `${label}: text overflows its box (needs ${need.toFixed(1)}px of ${tb[3].toFixed(1)}px, font ${it.text.size.toFixed(1)})`); break; }
    }
    if (!INTENTIONAL_OVERLAP[l.id]) {
      outer: for (let i = 0; i < body.length; i++) for (let j = i + 1; j < body.length; j++) {
        const a = body[i].s, b = body[j].s; if (a.rot || b.rot) continue;
        // broad-phase AABB filter
        if (inter(a, b) <= 0.04 * Math.min(area(a), area(b))) continue;
        // narrow-phase polygon/arc contour check when either shape is a custom path/poly
        const isComplex = a.kind === "path" || b.kind === "path" || a.kind === "poly" || b.kind === "poly" || a.kind === "triangle" || b.kind === "triangle" || a.kind === "diamond" || b.kind === "diamond";
        const ratio = isComplex ? narrowContourOverlap(body[i], body[j]) : inter(a, b) / Math.max(1, Math.min(area(a), area(b)));
        if (ratio > 0.04) { add("shape-overlap", `${label}: shapes overlap (${a.kind}/${b.kind}, ${(ratio * 100).toFixed(0)}%)`); break outer; }
      }
    }
    const withText = r.items.filter((it) => it.text && !it.text.placeholder && it.text.lines.some((x: string) => x.trim()));
    outer2: for (let i = 0; i < withText.length; i++) for (let j = i + 1; j < withText.length; j++) {
      const [ax, ay, aw, ah] = withText[i].text!.box, [bx, by, bw, bh] = withText[j].text!.box;
      if (inter({ x: ax, y: ay, w: aw, h: ah }, { x: bx, y: by, w: bw, h: bh }) > 0.2 * Math.min(aw * ah, bw * bh)) { add("text-overlap", `${label}: text boxes of different shapes overlap`); break outer2; }
    }
  }
  if (minFont < 9) add("small-text", `short text shrinks to ${minFont.toFixed(1)}px (<9px legibility floor)`);
  if (textItems === 0) add("text-unmeasured", "no text box was measurable in any scenario: legibility/clipping of this layout is NOT verified");
  // geometry signature at 3 nodes (or min) for duplicate detection
  const sn = Math.max(l.min, Math.min(l.max, 3)); const rs = resolve(defaultModel(l.id, mk(sn, (i) => "T" + i)));
  const sig = rs.items.map((it) => [it.s.kind, it.s.role, Math.round(it.s.x / rs.W * 50), Math.round(it.s.y / rs.H * 50), Math.round(it.s.w / rs.W * 50), Math.round(it.s.h / rs.H * 50)].join(",")).join("|");
  rows.push({ id: l.id, name: l.name, cat: l.cat, min: l.min, max: l.max, issues, kinds: [...kinds], minFont: minFont === 99 ? 0 : minFont, minFontLong: minFontLong === 99 ? 0 : minFontLong, shapes, sig });
}
const dup = new Map<string, string[]>(); rows.forEach((r) => dup.set(r.sig, [...(dup.get(r.sig) ?? []), r.id]));
const dups = [...dup.values()].filter((v) => v.length > 1);
const baseline: Record<string, Kind[]> = fs.existsSync(BASELINE_FILE) ? JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8")) : {};
const current: Record<string, Kind[]> = {}; for (const r of rows) if (r.kinds.length) current[r.id] = [...r.kinds].sort();
if (process.argv.includes("--update-baseline")) { fs.writeFileSync(BASELINE_FILE, JSON.stringify(current, null, 1) + "\n"); console.log(`baseline rewritten: ${Object.keys(current).length} layouts with known defects`); }
const fresh: string[] = [], stale: string[] = [];
for (const [id, ks] of Object.entries(current)) for (const k of ks) if (!(baseline[id] ?? []).includes(k)) fresh.push(`${id}:${k}`);
for (const [id, ks] of Object.entries(baseline)) for (const k of ks) if (!(current[id] ?? []).includes(k)) stale.push(`${id}:${k}`);
const fmt = (n: number) => (Math.round(n * 10) / 10).toString();
fs.mkdirSync("docs/smartart", { recursive: true });
fs.writeFileSync("docs/smartart/audit.json", JSON.stringify({ rows: rows.map(({ sig, ...r }) => r), duplicates: dups, intentionalOverlap: INTENTIONAL_OVERLAP }, null, 1));
const catalog = LAYOUTS.map((l) => {
  const caps = layoutCapabilities(l);
  const row = rows.find((r) => r.id === l.id)!;
  return {
    id: l.id,
    name: l.name,
    category: l.cat,
    origin: caps.origin,
    wordId: l.wordId ?? null,
    uniqueId: layoutUrn(l.id),
    minRoot: l.min,
    maxRoot: l.max,
    maxDepth: l.depth,
    supportsAssistant: caps.supportsAssistant,
    supportsBullets: caps.supportsBullets,
    bulletMode: caps.bulletMode,
    supportsImages: caps.supportsImages,
    modelStatus: row.kinds.length === 0 ? "PASS" : "DEFECTS",
    defectKinds: row.kinds,
    minFontPx: row.minFont,
    minFontLongPx: row.minFontLong,
    wordDesktopStatus: "NOT TESTED",
    libreOfficeStatus: "NOT TESTED",
    onlyOfficeStatus: "NOT TESTED",
    googleDocsStatus: "NOT TESTED",
  };
});
fs.writeFileSync("docs/smartart/catalog.json", JSON.stringify({ total: catalog.length, wordMapped: catalog.filter((c) => c.origin === "word-mapped").length, customAuraWord: catalog.filter((c) => c.origin === "custom-auraword").length, layouts: catalog }, null, 2) + "\n");
const md = ["| Категория | Макет (id) | Фигур (мин–макс) | Мин. шрифт, коротк./длинный | Дефекты (виды) | Результат |", "|---|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.cat} | ${r.name} (\`${r.id}\`) | ${r.min}–${r.max} | ${fmt(r.minFont)}/${fmt(r.minFontLong)} px | ${r.kinds.join(", ") || "—"} | ${r.issues.length ? "НЕ ОК: " + r.issues.slice(0, 3).join("; ") + (r.issues.length > 3 ? ` (+${r.issues.length - 3})` : "") : "нет дефектов в модельной геометрии"} |`)];
const bad = rows.filter((r) => r.kinds.length).length;
fs.writeFileSync("docs/AURAWORD_SMARTART_AUDIT.generated.md", [
  "# SmartArt: автоматический геометрический аудит (сгенерировано scripts/smartart-audit.ts)", "",
  "Проверяется геометрия, которую возвращает `resolve()` (SVG-модель), и OOXML-атрибуты: выход за холст, узкофазное пересечение контуров фигур (для сложных путей/секторов после широкой AABB-проверки), переполнение текстовых блоков при ЛЮБОМ размере шрифта, текст < 9 px, пересечение текстовых блоков, неизмеренный текст. Холст — `defaultModel` (576×360 px; порог 9 px ≈ 6.75 pt при 96 dpi). Это НЕ проверка в Microsoft Word Desktop.", "",
  `Макетов: ${rows.length}; с дефектами: ${bad}; без дефектов в модели: ${rows.length - bad}. Допустимое пересечение фигур задано поимённо для: ${Object.keys(INTENTIONAL_OVERLAP).join(", ")}.`, "",
  ...md].join("\n") + `\n\nГеометрически совпадающие макеты (при 3 узлах): ${dups.length ? dups.map((d) => d.join(" = ")).join("; ") : "нет"}\n`);
for (const r of rows) if (r.issues.length) console.log(`${r.id.padEnd(16)} [${r.kinds.join(",")}] ${r.issues.slice(0, 2).join(" || ")}${r.issues.length > 2 ? ` (+${r.issues.length - 2})` : ""}`);
console.log(`\n${rows.length} layouts; layouts with defects: ${bad}; hard failures: ${hard}; soft findings: ${soft}; new vs baseline: ${fresh.length}; stale baseline: ${stale.length}; duplicate-geometry groups: ${dups.length}`);
if (fresh.length) console.log("NEW defects (not in baseline): " + fresh.join(" "));
if (stale.length) console.log("STALE baseline entries (fixed - remove with --update-baseline): " + stale.join(" "));
const strictAll = process.argv.includes("--strict-all"), strict = process.argv.includes("--strict");
process.exit(strictAll ? (bad || hard ? 1 : 0) : strict && (hard || fresh.length || stale.length) ? 1 : 0);

