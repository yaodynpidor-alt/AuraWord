// SmartArt stress contact sheets for ALL layouts: (a) sample data, (b) 7 nodes with long text + 2 children, (c) one empty node.
// Also reports geometry problems automatically (shape outside canvas, text box outside canvas). usage: npx tsx tools/sa-sheet.ts [outdir]
import fs from "node:fs";
import { LAYOUTS, sampleNodes } from "../src/smartart/layouts";
import { defaultModel, mkNode } from "../src/smartart/model";
import { resolve, toSVG } from "../src/smartart/render";
const out = process.argv[2] || "docs/smartart-final"; fs.mkdirSync(out, { recursive: true });
const variants: [string, (l: (typeof LAYOUTS)[number]) => ReturnType<typeof sampleNodes>][] = [
  ["sample", (l) => sampleNodes(l)],
  ["7 long + kids", (l) => Array.from({ length: 7 }, (_, i) => mkNode(`Длинная подпись элемента ${i + 1} с переносом строк`, [mkNode("Вложенный пункт один"), mkNode("Вложенный пункт два")]))],
  ["1 empty", () => [mkNode("")]],
];
let problems = 0; const cells: string[] = [];
for (const l of LAYOUTS) {
  const row: string[] = [];
  for (const [vn, mk] of variants) {
    const m = defaultModel(l.id, mk(l)); const r = resolve(m);
    const eps = 1.5;
    for (const it of r.items) {
      const { x, y, w, h } = it.s as unknown as { x: number; y: number; w: number; h: number };
      if (it.s.kind !== "line" && (x < -eps || y < -eps || x + w > r.W + eps || y + h > r.H + eps)) { problems++; console.log(`OUT-OF-CANVAS ${l.id} [${vn}] shape (${x.toFixed(0)},${y.toFixed(0)} ${w.toFixed(0)}x${h.toFixed(0)}) canvas ${r.W}x${r.H}`); break; }
      if (it.text) { const [bx, by, bw, bh] = it.text.box; if (bx < -eps || by < -eps || bx + bw > r.W + eps || by + bh > r.H + eps) { problems++; console.log(`TEXT-OUT ${l.id} [${vn}]`); break; } }
    }
    row.push(`<div class="c"><div class="s">${toSVG(r, m.uid + vn.length)}</div></div>`);
  }
  cells.push(`<div class="r"><div class="n">${l.cat} · ${l.name} <i>(${l.id})</i></div>${row.join("")}</div>`);
}
const per = 13;
for (let p = 0; p * per < cells.length; p++) fs.writeFileSync(`${out}/sheet${p}.html`, `<meta charset=utf-8><style>body{margin:8px;font:12px Segoe UI,Selawik,sans-serif;background:#fff}.r{display:flex;align-items:center;gap:8px;border-bottom:1px solid #ddd;padding:3px 0}.n{width:170px}.c{width:300px;height:170px;border:1px solid #ccc;position:relative}.s svg{width:100%;height:100%}.sa-sel{display:none}</style>${cells.slice(p * per, p * per + per).join("")}`);
console.log(`layouts: ${LAYOUTS.length}; sheets: ${Math.ceil(cells.length / per)}; automatic geometry problems: ${problems}`);
