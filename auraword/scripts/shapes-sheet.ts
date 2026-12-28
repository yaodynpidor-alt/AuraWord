/* Contact sheet of every preset shape (preview geometry) → docs/qa/shapes-sheet.html + png (via scripts/shapes-sheet-shot.mjs) */
import fs from "fs";
import { SHAPE_CATS, shapeSVG } from "../src/shapes/geometry";
const cells = SHAPE_CATS.map((c) => `<h3>${c.cat}</h3><div class="g">${c.items.map((s) => `<figure>${shapeSVG({ prst: s.prst, w: 90, h: 64, fill: "#4472c4", line: "#2f528f", lw: 1.5, tail: s.prst === "straightConnector1" ? "triangle" : "none" })}<figcaption>${s.prst}</figcaption></figure>`).join("")}</div>`).join("");
fs.mkdirSync("docs/qa", { recursive: true });
fs.writeFileSync("docs/qa/shapes-sheet.html", `<!doctype html><meta charset=utf-8><style>body{font:12px sans-serif;margin:16px;width:1300px}.g{display:flex;flex-wrap:wrap;gap:10px}figure{margin:0;width:110px;text-align:center}figcaption{font-size:10px;color:#555}h3{margin:14px 0 4px}</style>${cells}`);
console.log("shapes:", SHAPE_CATS.reduce((a, c) => a + c.items.length, 0));
