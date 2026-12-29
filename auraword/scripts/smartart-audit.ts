// SmartArt layout audit (AW-006): EVERY layout x scenarios (min/mid/max shapes, medium RU, long RU, German compound, empty text, nested children).
// Writes docs/smartart/audit.json, docs/smartart/catalog.json, and docs/AURAWORD_SMARTART_AUDIT.generated.md.
// usage: npx tsx scripts/smartart-audit.ts [--strict | --strict-all | --update-baseline]
//   (none)             report only, exit 0
//   --strict           RATCHET: exit 1 on any hard failure, on any defect kind not listed in scripts/audit-data/smartart-known-defects.json,
//                      and on STALE baseline entries (defect fixed but still listed => baseline must shrink). Known defects stay visible in the report.
//   --strict-all       exit 1 on every defect, baseline ignored (the real acceptance criterion).
//   --update-baseline  rewrite the baseline from the current result (review the diff: it must reflect REAL defects only).
// Scope/limits: this audits the geometry produced by resolve() (the SVG model) and OOXML parts (incl. drawingN.xml).
// It is NOT a substitute for Microsoft Word Desktop golden screenshots.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LAYOUTS, layoutCapabilities } from "../src/smartart/layouts";
import { defaultModel, mkNode, type SANode } from "../src/smartart/model";
import { dataXml, drawingXml, flatten, layoutUrn, layoutXml } from "../src/smartart/ooxml";
import { resolve, toSVG } from "../src/smartart/render";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const MEDIUM_RU = "Этап согласования проекта";
const LONG_RU = "Длинный текст элемента для проверки переноса слов и размера шрифта";
const LONG_DE = "Projektplanungsbesprechung und Qualitätskontrolle";
const MIN_FONT_FLOOR_PX = 9;
const mk = (n: number, text: (i: number) => string, kids = 0): SANode[] =>
  Array.from({ length: n }, (_, i) => mkNode(text(i), Array.from({ length: kids }, (_, j) => mkNode("Подпункт " + (j + 1)))));

// Overlap that is the GEOMETRIC ESSENCE of one specific layout. Per-layout ids only (no name regex): every other layout is held to "no shape overlap".
// Even for these, text boxes of different nodes must not overlap (checked separately).
const INTENTIONAL_OVERLAP: Record<string, string> = {
  venn1: "Venn circles intersect by definition",
  vennLinear: "linear Venn circles intersect by definition",
  vennStacked: "stacked Venn circles intersect by definition",
  radialVenn: "Venn circles around a centre intersect by definition",
  target1: "concentric target rings are nested by definition",
};

const BASELINE_FILE = path.join(ROOT, "scripts/audit-data/smartart-known-defects.json");
type Kind =
  | "exception"
  | "nan"
  | "out-of-canvas"
  | "tiny-shape"
  | "text-overflow"
  | "small-text"
  | "small-text-long"
  | "text-unmeasured"
  | "shape-overlap"
  | "text-overlap"
  | "ooxml-drawing";

interface Row {
  id: string;
  name: string;
  cat: string;
  min: number;
  max: number;
  issues: string[];
  kinds: Kind[];
  minFont: number;
  minFontMedium: number;
  minFontLong: number;
  minFontDe: number;
  medianFont: number;
  maxFont: number;
  maxLines: number;
  fillRatio: number;
  overflowCount: number;
  shapes: number;
  sig: string;
}

const rows: Row[] = [];
let hard = 0;
let soft = 0;
const HARD_KINDS: Kind[] = ["exception", "nan", "out-of-canvas", "ooxml-drawing"];
const area = (a: { w: number; h: number }) => a.w * a.h;
const inter = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

const median = (arr: number[]): number => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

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

/** Sample overlap fraction inside the shared AABB using flattened contour polygons (narrow-phase 24x24 grid). */
function narrowContourOverlap(a: { d: string; s: { x: number; y: number; w: number; h: number } }, b: { d: string; s: { x: number; y: number; w: number; h: number } }): number {
  const subsA = flatten(a.d).filter((q) => q.closed && q.pts.length >= 3);
  const subsB = flatten(b.d).filter((q) => q.closed && q.pts.length >= 3);
  if (!subsA.length || !subsB.length) return inter(a.s, b.s) / Math.max(1, Math.min(area(a.s), area(b.s)));
  const x0 = Math.max(a.s.x, b.s.x), y0 = Math.max(a.s.y, b.s.y);
  const x1 = Math.min(a.s.x + a.s.w, b.s.x + b.s.w), y1 = Math.min(a.s.y + a.s.h, b.s.y + b.s.h);
  if (x1 <= x0 || y1 <= y0) return 0;
  const gx = 24, gy = 24;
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

function checkDrawingXml(xml: string, add: (k: Kind, msg: string) => void, label: string) {
  if (/="NaN"|="undefined"|="Infinity"|="-Infinity"/.test(xml)) {
    add("nan", `${label}: NaN/undefined/Infinity attribute in drawingN.xml`);
  }
  const ids = Array.from(xml.matchAll(/<dsp:cNvPr id="(\d+)"/g)).map((m) => m[1]);
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) dups.add(id);
    seen.add(id);
  }
  if (dups.size) add("ooxml-drawing", `${label}: duplicate dsp:cNvPr id(s): ${[...dups].join(",")}`);
  for (const m of xml.matchAll(/<a:ext cx="(-?\d+)" cy="(-?\d+)"/g)) {
    if (+m[1] < 0 || +m[2] < 0) {
      add("ooxml-drawing", `${label}: negative a:ext cx=${m[1]} cy=${m[2]} in drawingN.xml`);
      break;
    }
  }
}

for (const l of LAYOUTS) {
  const issues: string[] = [];
  const kinds = new Set<Kind>();
  let minFont = 99, minFontMedium = 99, minFontLong = 99, minFontDe = 99;
  let maxFont = 0, maxLines = 0, overflowCount = 0;
  let shapes = 0, textItems = 0, maxFillRatio = 0;
  const allFonts: number[] = [];
  const add = (k: Kind, msg: string) => {
    issues.push(msg);
    kinds.add(k);
    if (HARD_KINDS.includes(k)) hard++;
    else soft++;
  };
  const MAXN = Math.min(l.max, 12); // "unlimited" layouts (max 99) are tested up to a realistic 12 shapes
  const mid = Math.max(l.min, Math.min(MAXN, Math.round((l.min + MAXN) / 2)));
  const scen: [string, SANode[]][] = [
    [`min(${l.min})`, mk(l.min, (i) => "Текст " + (i + 1))],
    [`mid(${mid})`, mk(mid, (i) => "Текст " + (i + 1))],
    [`max(${MAXN})`, mk(MAXN, (i) => "Текст " + (i + 1))],
    [`mid medium-ru`, mk(mid, () => MEDIUM_RU)],
    [`max long`, mk(MAXN, () => LONG_RU)],
    [`mid long-de`, mk(mid, () => LONG_DE)],
    [`mid empty`, mk(mid, () => "")],
    ...(l.depth > 1
      ? ([
          [`mid+2 kids`, mk(mid, (i) => "Текст " + (i + 1), 2)],
          [`max+3 kids`, mk(Math.min(MAXN, 6), (i) => "Текст " + (i + 1), 3)],
        ] as [string, SANode[]][])
      : []),
  ];

  for (const [label, nodes] of scen) {
    const m = defaultModel(l.id, nodes);
    let r;
    try {
      r = resolve(m);
    } catch (e) {
      add("exception", `${label}: exception ${e}`);
      continue;
    }
    const svg = toSVG(r, "a");
    if (/NaN|undefined|Infinity/.test(svg)) add("nan", `${label}: NaN/undefined in SVG`);
    if (label === `mid(${mid})`) {
      const lx = layoutXml(m), dx = dataXml(m, "rIdSA1d"), drx = drawingXml(m);
      if (/="NaN"|="undefined"|="Infinity"/.test(lx) || /="NaN"|="undefined"|="Infinity"/.test(dx)) {
        add("nan", `${label}: NaN/undefined/Infinity attribute in OOXML`);
      }
      if (!dx.includes('relId="rIdSA1d"')) add("ooxml-drawing", `${label}: missing dsp:dataModelExt relId in dataN.xml`);
      checkDrawingXml(drx, add, label);
    }
    shapes = Math.max(shapes, r.items.length);
    const body = r.items.filter((it) => ["node", "child", "accent"].includes(it.s.role));
    const coveredArea = body.reduce((s, it) => s + Math.max(0, it.s.w) * Math.max(0, it.s.h), 0);
    maxFillRatio = Math.max(maxFillRatio, Math.min(1.5, coveredArea / Math.max(1, r.W * r.H)));
    for (const it of r.items) {
      const s = it.s;
      if (s.kind === "line" || s.kind === "path" || s.kind === "poly" || s.role === "line" || s.rot) continue;
      if (s.x < -2 || s.y < -2 || s.x + s.w > r.W + 2 || s.y + s.h > r.H + 2) {
        add("out-of-canvas", `${label}: shape "${s.kind}" leaves canvas (${s.x.toFixed(0)},${s.y.toFixed(0)} ${s.w.toFixed(0)}x${s.h.toFixed(0)} in ${r.W}x${r.H})`);
        break;
      }
    }
    for (const it of body) {
      if (it.s.w < 10 || it.s.h < 10) {
        add("tiny-shape", `${label}: tiny shape ${it.s.w.toFixed(0)}x${it.s.h.toFixed(0)}`);
        break;
      }
    }
    // Audit text across EVERY role and EVERY non-empty scenario
    for (const it of r.items) {
      if (!it.text || it.text.placeholder) continue;
      const sz = it.text.size;
      if (label === "max long") minFontLong = Math.min(minFontLong, sz);
      else if (label === "mid medium-ru") minFontMedium = Math.min(minFontMedium, sz);
      else if (label === "mid long-de") minFontDe = Math.min(minFontDe, sz);
      else if (label !== "mid empty") minFont = Math.min(minFont, sz);
      if (label !== "mid empty") {
        allFonts.push(sz);
        maxFont = Math.max(maxFont, sz);
        maxLines = Math.max(maxLines, it.text.lines.length);
      }
      textItems++;
      const tb = it.text.box;
      const need = it.text.lines.length * it.text.lh;
      if (need > tb[3] + 1) {
        overflowCount++;
        add("text-overflow", `${label}: text overflows its box (needs ${need.toFixed(1)}px of ${tb[3].toFixed(1)}px, font ${sz.toFixed(1)})`);
        break;
      }
    }
    if (!INTENTIONAL_OVERLAP[l.id]) {
      outer: for (let i = 0; i < body.length; i++) {
        for (let j = i + 1; j < body.length; j++) {
          const a = body[i].s, b = body[j].s;
          if (a.rot || b.rot) continue;
          if (inter(a, b) <= 0.04 * Math.min(area(a), area(b))) continue;
          const isComplex =
            a.kind === "path" || b.kind === "path" || a.kind === "poly" || b.kind === "poly" || a.kind === "triangle" || b.kind === "triangle" || a.kind === "diamond" || b.kind === "diamond";
          const ratio = isComplex ? narrowContourOverlap(body[i], body[j]) : inter(a, b) / Math.max(1, Math.min(area(a), area(b)));
          if (ratio > 0.04) {
            add("shape-overlap", `${label}: shapes overlap (${a.kind}/${b.kind}, ${(ratio * 100).toFixed(0)}%)`);
            break outer;
          }
        }
      }
    }
    const withText = r.items.filter((it) => it.text && !it.text.placeholder && it.text.lines.some((x: string) => x.trim()));
    outer2: for (let i = 0; i < withText.length; i++) {
      for (let j = i + 1; j < withText.length; j++) {
        const [ax, ay, aw, ah] = withText[i].text!.box, [bx, by, bw, bh] = withText[j].text!.box;
        if (inter({ x: ax, y: ay, w: aw, h: ah }, { x: bx, y: by, w: bw, h: bh }) > 0.2 * Math.min(aw * ah, bw * bh)) {
          add("text-overlap", `${label}: text boxes of different shapes overlap`);
          break outer2;
        }
      }
    }
  }

  // Enforce readability floor across ALL scenarios (AW-006 fix: long/medium/DE text are NO LONGER ignored!)
  if (minFont < MIN_FONT_FLOOR_PX) add("small-text", `short/nested text shrinks to ${minFont.toFixed(1)}px (<${MIN_FONT_FLOOR_PX}px floor)`);
  if (minFontMedium < MIN_FONT_FLOOR_PX) add("small-text-long", `medium RU text shrinks to ${minFontMedium.toFixed(1)}px (<${MIN_FONT_FLOOR_PX}px floor)`);
  if (minFontLong < MIN_FONT_FLOOR_PX) add("small-text-long", `max-long RU text shrinks to ${minFontLong.toFixed(1)}px (<${MIN_FONT_FLOOR_PX}px floor)`);
  if (minFontDe < MIN_FONT_FLOOR_PX) add("small-text-long", `German compound text shrinks to ${minFontDe.toFixed(1)}px (<${MIN_FONT_FLOOR_PX}px floor)`);
  if (textItems === 0) add("text-unmeasured", "no text box was measurable in any scenario: legibility/clipping of this layout is NOT verified");

  // geometry signature at 3 nodes (or min) for duplicate detection
  const sn = Math.max(l.min, Math.min(l.max, 3));
  const rs = resolve(defaultModel(l.id, mk(sn, (i) => "T" + i)));
  const sig = rs.items
    .map((it) => [it.s.kind, it.s.role, Math.round((it.s.x / rs.W) * 50), Math.round((it.s.y / rs.H) * 50), Math.round((it.s.w / rs.W) * 50), Math.round((it.s.h / rs.H) * 50)].join(","))
    .join("|");
  rows.push({
    id: l.id,
    name: l.name,
    cat: l.cat,
    min: l.min,
    max: l.max,
    issues,
    kinds: [...kinds],
    minFont: minFont === 99 ? 0 : minFont,
    minFontMedium: minFontMedium === 99 ? 0 : minFontMedium,
    minFontLong: minFontLong === 99 ? 0 : minFontLong,
    minFontDe: minFontDe === 99 ? 0 : minFontDe,
    medianFont: median(allFonts),
    maxFont,
    maxLines,
    fillRatio: Math.round(maxFillRatio * 100) / 100,
    overflowCount,
    shapes,
    sig,
  });
}

const dup = new Map<string, string[]>();
rows.forEach((r) => dup.set(r.sig, [...(dup.get(r.sig) ?? []), r.id]));
const dups = [...dup.values()].filter((v) => v.length > 1);
const baseline: Record<string, Kind[]> = fs.existsSync(BASELINE_FILE) ? JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8")) : {};
const current: Record<string, Kind[]> = {};
for (const r of rows) if (r.kinds.length) current[r.id] = [...r.kinds].sort();
if (process.argv.includes("--update-baseline")) {
  fs.writeFileSync(BASELINE_FILE, JSON.stringify(current, null, 2) + "\n");
  console.log(`baseline rewritten: ${Object.keys(current).length} layouts with real defects`);
}
const fresh: string[] = [], stale: string[] = [];
for (const [id, ks] of Object.entries(current)) for (const k of ks) if (!(baseline[id] ?? []).includes(k)) fresh.push(`${id}:${k}`);
for (const [id, ks] of Object.entries(baseline)) for (const k of ks) if (!(current[id] ?? []).includes(k)) stale.push(`${id}:${k}`);

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();
fs.mkdirSync(path.join(ROOT, "docs/smartart"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "docs/smartart/audit.json"), JSON.stringify({ floorPx: MIN_FONT_FLOOR_PX, rows: rows.map(({ sig, ...r }) => r), duplicates: dups, intentionalOverlap: INTENTIONAL_OVERLAP }, null, 2) + "\n");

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
    minFontMediumPx: row.minFontMedium,
    minFontLongPx: row.minFontLong,
    minFontDePx: row.minFontDe,
    medianFontPx: Math.round(row.medianFont * 10) / 10,
    maxFontPx: Math.round(row.maxFont * 10) / 10,
    maxLines: row.maxLines,
    fillRatio: row.fillRatio,
    overflowCount: row.overflowCount,
    wordDesktopStatus: "NOT TESTED",
    libreOfficeStatus: "NOT TESTED",
    onlyOfficeStatus: "NOT TESTED",
    googleDocsStatus: "NOT TESTED",
  };
});
fs.writeFileSync(
  path.join(ROOT, "docs/smartart/catalog.json"),
  JSON.stringify(
    {
      schemaVersion: 2,
      minFontFloorPx: MIN_FONT_FLOOR_PX,
      total: catalog.length,
      wordMapped: catalog.filter((c) => c.origin === "word-mapped").length,
      customAuraWord: catalog.filter((c) => c.origin === "custom-auraword").length,
      layoutsWithDefects: rows.filter((r) => r.kinds.length).length,
      layouts: catalog,
    },
    null,
    2
  ) + "\n"
);

const md = [
  "| Категория | Макет (id) | Фигур (мин–макс) | Шрифт мин (коротк./ср./длин./DE) | Мед./макс. | Стр. | Зап. | Дефекты | Результат |",
  "|---|---|---|---|---|---|---|---|---|",
  ...rows.map(
    (r) =>
      `| ${r.cat} | ${r.name} (\`${r.id}\`) | ${r.min}–${r.max} | ${fmt(r.minFont)}/${fmt(r.minFontMedium)}/${fmt(r.minFontLong)}/${fmt(r.minFontDe)} px | ${fmt(r.medianFont)}/${fmt(r.maxFont)} | ${r.maxLines} | ${Math.round(r.fillRatio * 100)}% | ${r.kinds.join(", ") || "—"} | ${r.issues.length ? "FAIL: " + r.issues.slice(0, 2).join("; ") + (r.issues.length > 2 ? ` (+${r.issues.length - 2})` : "") : "OK (модель)"} |`
  ),
];
const bad = rows.filter((r) => r.kinds.length).length;
const lowLong = rows.filter((r) => r.minFontLong < MIN_FONT_FLOOR_PX).length;
fs.writeFileSync(
  path.join(ROOT, "docs/AURAWORD_SMARTART_AUDIT.generated.md"),
  [
    "# SmartArt: автоматический геометрический аудит (AW-006, сгенерировано scripts/smartart-audit.ts)",
    "",
    `Проверяется геометрия \`resolve()\` (SVG-модель) и OOXML-части (\`dataN.xml\`, \`layoutN.xml\`, \`drawingN.xml\`) во ВСЕХ сценариях: \`min\`, \`mid\`, \`max\`, средний RU, длинный RU (\`max long\`), немецкий составной текст (DE), пустой текст и вложенность. Порог читаемости: **≥ ${MIN_FONT_FLOOR_PX} px** во всех сценариях (в т.ч. \`max long\`, \`medium-ru\`, \`long-de\`). Это НЕ проверка в Microsoft Word Desktop (она отмечена \`NOT TESTED\` до запуска на Windows/Word).`,
    "",
    `- Макетов всего: **${rows.length}** (с сопоставлением \`wordId\`: **${catalog.filter((c) => c.origin === "word-mapped").length}**, пользовательских AuraWord: **${catalog.filter((c) => c.origin === "custom-auraword").length}**).`,
    `- Макетов с дефектами: **${bad}**; без дефектов в модели: **${rows.length - bad}**.`,
    `- Макетов с \`minFontLong < ${MIN_FONT_FLOOR_PX} px\`: **${lowLong}**.`,
    `- Допустимое пересечение фигур (поимённо): ${Object.keys(INTENTIONAL_OVERLAP).join(", ")}.`,
    `- Геометрически совпадающих групп (при 3 узлах): ${dups.length ? dups.map((d) => d.join(" = ")).join("; ") : "нет"}.`,
    "",
    ...md,
    "",
  ].join("\n")
);

for (const r of rows) {
  if (r.issues.length) console.log(`${r.id.padEnd(16)} [${r.kinds.join(",")}] ${r.issues.slice(0, 2).join(" || ")}${r.issues.length > 2 ? ` (+${r.issues.length - 2})` : ""}`);
}
console.log(`\n${rows.length} layouts; layouts with defects: ${bad}; minFontLong<${MIN_FONT_FLOOR_PX}: ${lowLong}; hard failures: ${hard}; soft findings: ${soft}; new vs baseline: ${fresh.length}; stale baseline: ${stale.length}; duplicate-geometry groups: ${dups.length}`);
if (fresh.length) console.log("NEW defects (not in baseline): " + fresh.join(" "));
if (stale.length) console.log("STALE baseline entries (fixed - remove with --update-baseline): " + stale.join(" "));
const strictAll = process.argv.includes("--strict-all"), strict = process.argv.includes("--strict");
process.exit(strictAll ? (bad || hard ? 1 : 0) : strict && (hard || fresh.length || stale.length) ? 1 : 0);
