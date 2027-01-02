// Icon geometry audit: bbox, optical-centre offset, size class for every icon in src/icons.tsx.
// usage: npx tsx scripts/icon-audit.ts [--fix]   (--fix bakes centring translation into src/icons.tsx)
import fs from "node:fs";
import { svgPathBbox as bbox } from "svg-path-bbox";
import svgpath from "svgpath";
import { ICON_PATHS } from "../src/icons";
import { ICONS20, ICONS28 } from "../src/iconset";

const fix = process.argv.includes("--fix");
// icons that carry a colour bar underneath (drawn by the button): glyph sits ~1.7 units above geometric centre
const BAR_ICONS = new Set(["highlight", "fontColor", "shading"]);
const CONTROL_ICONS = new Set(["close", "plus", "minus", "waffle"]); // sized by their buttons (status bar, menus)
const SKIP_CENTER = new Set(["chevD", "chevR", "chevU", "spinUp", "spinDown", "up", "check"]); // placed by their own button geometry
let src = fs.readFileSync("src/icons.tsx", "utf8");
let bad = 0;
const rows: string[] = [];
for (const [name, d] of Object.entries(ICON_PATHS)) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const sub of d.split(/(?=M)/).filter(Boolean)) {
    const [a, b, c, e] = bbox(sub);
    x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, e);
  }
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const ty = BAR_ICONS.has(name) ? 8.3 : 10;
  const dx = 10 - cx, dy = ty - cy;
  const issues: string[] = [];
  if (!SKIP_CENTER.has(name)) {
    if (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3) issues.push(`off-centre (${dx.toFixed(1)},${dy.toFixed(1)})`);
    if (!CONTROL_ICONS.has(name) && !BAR_ICONS.has(name) && Math.max(w, h) < 12.5) issues.push(`small ${w.toFixed(1)}x${h.toFixed(1)}`);
    if (Math.max(w, h) > 16.6) issues.push(`large ${w.toFixed(1)}x${h.toFixed(1)}`);
    if (!BAR_ICONS.has(name) && (x0 < 1.9 || y0 < 1.9 || x1 > 18.1 || y1 > 18.1)) issues.push("outside live area 2..18");
  }
  rows.push(`${name.padEnd(14)} ${w.toFixed(1).padStart(5)}x${h.toFixed(1).padEnd(5)} c=(${cx.toFixed(2)},${cy.toFixed(2)}) ${issues.join("; ")}`);
  if (issues.length) bad++;
  if (fix && !SKIP_CENTER.has(name) && (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3)) {
    const nd = svgpath(d).translate(Math.round(dx * 4) / 4, Math.round(dy * 4) / 4).round(2).toString();
    src = src.replace(`  ${name}: ${JSON.stringify(d)},`, `  ${name}: ${JSON.stringify(nd)},`);
  }
}
console.log(rows.join("\n"));
console.log(`\n${Object.keys(ICON_PATHS).length} icons, ${bad} with issues`);
if (fix) fs.writeFileSync("src/icons.tsx", src);

// ---- layered icon sets (ICONS20 = 20x20 viewBox, ICONS28 = 28x28 viewBox): bbox must be inside the live area and visually centred ----
let layeredBad = 0, layeredTotal = 0;
for (const [label, set, vb] of [["ICONS20", ICONS20, 20], ["ICONS28", ICONS28, 28]] as const) {
  const margin = vb === 20 ? 1.5 : 2;
  for (const [name, layers] of Object.entries(set)) {
    layeredTotal++;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const l of layers) for (const sub of l.d.split(/(?=M)/).filter(Boolean)) { const [a, b, c, e] = bbox(sub); x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, e); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0, issues: string[] = [];
    const ty = vb === 20 && BAR_ICONS.has(name) ? 8.3 : vb / 2;
    if (x0 < margin - 0.6 || (BAR_ICONS.has(name) ? y0 < 1.0 : y0 < margin - 0.6) || x1 > vb - margin + 0.6 || y1 > vb - margin + 0.6) issues.push(`outside live area (${x0.toFixed(1)},${y0.toFixed(1)})-(${x1.toFixed(1)},${y1.toFixed(1)})`);
    if (Math.abs(cx - vb / 2) > 1.2 || Math.abs(cy - ty) > 1.2) issues.push(`off-centre (${(vb / 2 - cx).toFixed(1)},${(ty - cy).toFixed(1)})`);
    if (Math.max(w, h) < vb * 0.5 && !(vb === 20 && BAR_ICONS.has(name) && Math.max(w, h) >= 8.8)) issues.push(`small ${w.toFixed(1)}x${h.toFixed(1)}`);
    if (issues.length) { layeredBad++; console.log(`${label}.${name}: ${issues.join("; ")}`); }
  }
}
console.log(`layered sets: ${layeredTotal} icons, ${layeredBad} with issues`);
if (bad > 0 || layeredBad > 0) process.exit(1);
