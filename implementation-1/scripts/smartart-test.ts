// Smoke/unit test of SmartArt engine (Node, no DOM): every layout x node counts x colour schemes x styles must render finite geometry.
import fs from "node:fs";
import { LAYOUTS, sampleNodes } from "../src/smartart/layouts";
import { COLOR_SCHEMES, SA_STYLES, ops, mkNode, defaultModel, flatten } from "../src/smartart/model";
import { resolve, toSVG, previewSVG } from "../src/smartart/render";
let fail = 0, checks = 0;
const ok = (c: boolean, msg: string) => { checks++; if (!c) { fail++; console.log("FAIL", msg); } };
for (const l of LAYOUTS) {
  for (let n = 1; n <= 9; n++) {
    for (const kids of [0, 2]) {
      const nodes = Array.from({ length: n }, (_, i) => mkNode("Элемент " + (i + 1) + " с длинным текстом для проверки переноса", Array.from({ length: kids }, (_, j) => mkNode("Подпункт " + j))));
      const m = defaultModel(l.id, nodes);
      try {
        const r = resolve(m);
        const svg = toSVG(r, m.uid);
        ok(!/NaN|undefined|Infinity/.test(svg), `${l.id} n=${n} kids=${kids}: NaN/undefined in svg`);
        for (const it of r.items) { if (it.s.kind === "line" || it.s.kind === "path" || it.s.kind === "poly") continue; ok(it.s.w > 0 && it.s.h > 0 || it.s.role === "line", `${l.id} n=${n}: non-positive size ${it.s.kind} ${it.s.w}x${it.s.h}`); }
      } catch (e) { ok(false, `${l.id} n=${n}: exception ${e}`); }
    }
  }
}
for (const s of COLOR_SCHEMES) for (const st of SA_STYLES) { const m = defaultModel("default", sampleNodes(LAYOUTS[0]), s.id, st.id); ok(!/NaN|undefined/.test(toSVG(resolve(m), "x")), `scheme ${s.id}/${st.id}`); }
// RTL + max limits
{ const l = LAYOUTS.find((x) => x.id === "matrix3")!; const nodes = Array.from({ length: 6 }, () => mkNode("x")); const r = resolve({ ...defaultModel(l.id, nodes), rtl: true }); ok(r.hidden === 2, "matrix3 hides >4 nodes but keeps them (hidden=" + r.hidden + ")"); }
// outline ops
{
  let nodes = [mkNode("A"), mkNode("B"), mkNode("C")];
  let r = ops.addShape(nodes, nodes[0].id); nodes = r.nodes; ok(nodes.length === 4 && nodes[1].text === "", "addShape after A");
  r = ops.demote(nodes, nodes[2].id); nodes = r.nodes; ok(nodes[1].children.length === 1 && nodes[1].children[0].text === "B", "demote B under new node");
  const bId = nodes[1].children[0].id; r = ops.promote(nodes, bId); nodes = r.nodes; ok(nodes.length === 4, "promote B back");
  r = ops.move(nodes, nodes[3].id, -1); nodes = r.nodes; ok(nodes[2].text === "C" && nodes[3].text === "B", "move C up");
  r = ops.addBullet(nodes, nodes[0].id); nodes = r.nodes; ok(nodes[0].children.length === 1, "addBullet");
  r = ops.remove(nodes, nodes[0].id); nodes = r.nodes; ok(flatten(nodes).length === 4 && nodes[0].text === "" , "remove keeps promoted children text");
}
// contact sheet for visual QA
const cells = LAYOUTS.map((l) => `<div class=c><div class=t>${l.cat} / ${l.id} — ${l.name}</div>${previewSVG(l, "accent1_2", "simple", 300, 190)}</div>`).join("");
fs.mkdirSync("docs/smartart", { recursive: true });
fs.writeFileSync("docs/smartart/contact-sheet.html", `<!doctype html><meta charset=utf-8><style>body{font:11px Segoe UI,Arial;background:#f3f3f3;display:flex;flex-wrap:wrap;gap:8px;padding:8px}.c{background:#fff;border:1px solid #ccc;width:300px}.t{padding:2px 4px;background:#eee}</style>${cells}`);
console.log(`${LAYOUTS.length} layouts, ${checks} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
