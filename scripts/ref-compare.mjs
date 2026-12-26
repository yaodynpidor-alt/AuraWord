// Coordinate comparison against the Reference screenshots (measured by hand from the user's 1919x1079 screenshots;
// the screenshot files themselves are not in the repo, so a pixel-diff is not possible - see docs).
// Reference y values are relative to the ribbon top (ref ribbon top = 172 px in the browser screenshot).
import { chromium } from "playwright";
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const FD = path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts");
const fontCss = ["Segoe UI", "Segoe UI Variable Text"].map((n) => `@font-face{font-family:"${n}";font-weight:300 800;font-stretch:75% 100%;src:url(data:font/ttf;base64,${fs.readFileSync(path.join(FD, "OpenSans-var.ttf")).toString("base64")})} `).join("") + "body,button,input,select{font-stretch:96%}";
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1919, height: 1079 }, deviceScaleFactor: 1, locale: "ru-RU" })).newPage();
await p.goto(process.env.URL || "http://localhost:4173/");
await p.addStyleTag({ content: fontCss }); await p.evaluate(() => document.fonts.ready);
await p.waitForSelector(".ribbon");

const m = await p.evaluate(() => {
  const rb = document.querySelector(".ribbon").getBoundingClientRect();
  const cx = (e) => { const r = e.getBoundingClientRect(); return +(r.left + r.width / 2).toFixed(1); };
  const cy = (e) => { const r = e.getBoundingClientRect(); return +(r.top + r.height / 2 - rb.top).toFixed(1); };
  const line = (n) => [...document.querySelectorAll(".rb-2rows")][n]; // 0 = font, 1 = paragraph
  const cells = (row) => {
    const out = [];
    row.querySelectorAll(":scope > .rb-sq, :scope > .rb-split, :scope > .rb-split2 > *, :scope > .rb-split2 .rb-sq").forEach(() => {});
    [...row.children].forEach((c) => {
      if (c.matches(".rb-split")) { out.push(["split-main", cx(c.querySelector(".rb-sq"))]); out.push(["split-chev", cx(c.querySelector(".rb-chev"))]); }
      else if (c.matches(".rb-split2")) { const d = c.querySelector(".rb-sq"); out.push(["drop", cx(d)]); }
      else if (c.matches(".rb-sq")) out.push(["sq", cx(c)]);
    });
    return out;
  };
  const font = line(0), para = line(1);
  const rects = (sel, root = document) => [...root.querySelectorAll(sel)].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; });
  const lines = (g) => [...g.querySelectorAll(".rb-line")];
  const bigs = {};
  document.querySelectorAll(".rb-big,.rb-bigsplit").forEach((e) => { const t = e.querySelector(".rb-big-lbl").textContent.trim(); bigs[t] = { x: cx(e.querySelector(".rb-big-ic")), icY: cy(e.querySelector(".rb-big-ic")), lblY: cy(e.querySelector(".rb-big-line")), w: Math.round(e.getBoundingClientRect().width) }; });
  const rows = [...document.querySelectorAll(".rb-row")].map((e) => ({ t: e.textContent.trim(), icX: cx(e.querySelector(".rb-row-ic")), icY: cy(e.querySelector(".rb-row-ic")), txtX: Math.round(e.querySelector(".rb-row-lbl").getBoundingClientRect().left) }));
  return {
    fontRow1: lines(font)[0] && [...lines(font)[0].children].map((c) => [c.className.split(" ")[0], Math.round(c.getBoundingClientRect().left), Math.round(c.getBoundingClientRect().right), cy(c)]),
    fontRow2: cells(lines(font)[1]), paraRow1: cells(lines(para)[0]), paraRow2: cells(lines(para)[1]),
    rowY: [lines(font)[0], lines(font)[1]].map(cy),
    cards: rects(".style-card"), more: rects(".style-more"),
    undo: [...document.querySelectorAll(".rb-stack .rb-sq")].map((e) => [cx(e), cy(e)]),
    bigs, rows, groups: [...document.querySelectorAll(".rb-group")].map((g) => { const r = g.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }),
    groupLabelY: cy(document.querySelector(".rb-group-label span")),
  };
});
const REF = {
  fontRow2: [358, 386, 414, 442, 470, 498, 526, [563, 587], [613, 637]],
  paraRow1: [[681, 704], [731, 754], [782, 798], 819, 847, 875, 903, 931, 959],
  paraRow2: [681, 709, 737, 765, [793, 810], [831, 848], [868, 892], [918, 942]],
  cards: [[995, 1115], [1123, 1243], [1251, 1371]],
  bigs: { "Вставить": [103, 23, 51], "Диктовать": [1558, 23, 50], "Редактор": [1663, 23, 50], "Надстройки": [1771, 23, 50] },
  rows: { "Вырезать": [147, 15, 161], "Копировать": [147, 42, 161], "Форматирование по образцу": [147, 68, 161], "Найти": [1431, 15, null], "Заменить": [1431, 42, null] },
  rowY: [25, 54], groupLabelY: 86,
};
const L = [];
const d = (ours, ref) => (ref == null ? "" : (ours - ref >= 0 ? "+" : "") + (ours - ref).toFixed(1));
L.push("# Coordinate comparison with Reference (1919x1079, x absolute, y relative to ribbon top)", "", "Reference values were read by hand from the user's screenshots; ours are DOM measurements (`scripts/ref-compare.mjs`).", "Fonts: Open Sans (font-stretch 96%) stands in for Segoe UI in the sandbox, so absolute x of later groups differs by the width difference of earlier text.", "");
L.push("| Element | Reference | Ours | Δ |", "|---|---|---|---|");
const flat = (arr) => { const o = []; arr.forEach((c) => (c[0] === "split-main" ? (o.push(c[1])) : c[0] === "split-chev" ? o[o.length - 1] = [o[o.length - 1], c[1]] : o.push(c[1]))); return o; };
for (const key of ["fontRow2", "paraRow1", "paraRow2"]) {
  const ours = flat(m[key]); const ref = REF[key];
  ref.forEach((r, i) => {
    const o = ours[i]; if (o === undefined) return L.push(`| ${key}[${i}] | ${JSON.stringify(r)} | missing | |`);
    const rr = [].concat(r), oo = [].concat(o);
    L.push(`| ${key}[${i}] x | ${rr.join(" / ")} | ${oo.join(" / ")} | ${rr.map((v, k) => d(oo[k], v)).join(" / ")} |`);
  });
}
L.push(`| small-icon rows Y | ${REF.rowY.join(" / ")} | ${m.rowY.join(" / ")} | ${m.rowY.map((v, i) => d(v, REF.rowY[i])).join(" / ")} |`);
L.push(`| group label Y | ${REF.groupLabelY} | ${m.groupLabelY} | ${d(m.groupLabelY, REF.groupLabelY)} |`);
L.push(`| undo/redo icon Y | 23 / 56 | ${m.undo.map((u) => u[1]).join(" / ")} | ${m.undo.map((u, i) => d(u[1], [23, 56][i])).join(" / ")} |`);
m.cards.forEach((c, i) => L.push(`| style card ${i + 1} | ${REF.cards[i].join("–")} (w 120) | ${c.join("–")} (w ${c[1] - c[0]}) | w ${d(c[1] - c[0], 120)} |`));
for (const [k, [x, icy, ly]] of Object.entries(REF.bigs)) { const o = m.bigs[k]; if (o) L.push(`| big «${k}» icon Y / label Y | ${icy} / ${ly} | ${o.icY} / ${o.lblY} | ${d(o.icY, icy)} / ${d(o.lblY, ly)} |`); }
for (const [k, [x, y, tx]] of Object.entries(REF.rows)) { const o = m.rows.find((r) => r.t === k); if (o) L.push(`| row «${k}» icon X / Y${tx ? " / text X" : ""} | ${x} / ${y}${tx ? " / " + tx : ""} | ${o.icX} / ${o.icY}${tx ? " / " + o.txtX : ""} | ${d(o.icX, x)} / ${d(o.icY, y)}${tx ? " / " + d(o.txtX - 0, tx) : ""} |`); }
fs.writeFileSync("docs/button-audit/reference-compare.md", L.join("\n"));
console.log(L.join("\n"));
await b.close();
