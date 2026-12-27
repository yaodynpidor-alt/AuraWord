// Screenshots the prototype under reference conditions (579x480, DPR 1) and compares measured geometry with the reference data.
// usage: node prototype/check.mjs   (writes prototype/shots/*.png and prototype/shots/report.md)
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONTEXT } from "../scripts/spec-data.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const fontCss = ["Segoe UI", "Segoe UI Variable Text"].map((n) => `@font-face{font-family:"${n}";font-weight:300 800;font-stretch:75% 100%;src:url(data:font/ttf;base64,${fs.readFileSync(path.join(here, "../scripts/fonts/OpenSans-var.ttf")).toString("base64")})} `).join("") + "body,button,input,select{font-stretch:96%}";
fs.mkdirSync(path.join(here, "shots"), { recursive: true });
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 579, height: 480 }, deviceScaleFactor: 1, locale: "ru-RU" })).newPage();
await p.goto("file://" + path.join(here, "context.html"));
await p.addStyleTag({ content: fontCss }); await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: path.join(here, "shots/context.png") });
const m = await p.evaluate(() => {
  const cx = (e) => { const r = e.getBoundingClientRect(); return [+(r.left + r.width / 2).toFixed(1), +(r.top + r.height / 2).toFixed(1)]; };
  return {
    mini: Object.fromEntries([...document.querySelectorAll("[data-m]")].map((e) => [e.dataset.m, cx(e)])),
    rows: [...document.querySelectorAll(".ctx-item")].map((e) => ({ t: e.querySelector(".cl").textContent, y: cx(e)[1], ic: +(e.querySelector(".ci svg").getBoundingClientRect().left + 8).toFixed(1), tx: +e.querySelector(".cl").getBoundingClientRect().left.toFixed(1) + 6, h: e.getBoundingClientRect().height })),
    menu: (() => { const r = document.querySelector(".ctx-menu").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })(),
    mini_box: (() => { const r = document.querySelector(".mini-tb").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })(),
  };
});
const names = ["font", "size", "bold", "italic", "underline", "fontColor", "highlight", "painter", "bullets", "styles", "comment"];
const L = ["# Прототип: сравнение геометрии с референсом (скриншот 8)", "", "Референсные значения — оценка по изображению (±3 px). Это сравнение координат, **не** pixel-diff.", "", `Меню: x=${m.menu.x} y=${m.menu.y} w=${m.menu.w} h=${m.menu.h}; мини-панель: x=${m.mini_box.x} y=${m.mini_box.y} w=${m.mini_box.w} h=${m.mini_box.h}`, "", "## Мини-панель (центр X)", "", "| Элемент | Референс X | Прототип X | Δ |", "|---|---|---|---|"];
let bad = 0;
CONTEXT.mini.forEach(([n, , , x], i) => { const k = names[i]; const v = m.mini[k][0]; const d = +(v - x).toFixed(1); if (Math.abs(d) > 3) bad++; L.push(`| ${n} | ${x} | ${v} | ${d >= 0 ? "+" : ""}${d} |`); });
L.push("", "## Меню (центр Y пунктов)", "", "| Пункт | Референс Y | Прототип Y | Δ |", "|---|---|---|---|");
const refRows = CONTEXT.menu.filter((r) => !r[0].startsWith("—"));
refRows.forEach((r, i) => { const o = m.rows[i]; const d = +(o.y - r[3]).toFixed(1); if (Math.abs(d) > 3) bad++; L.push(`| ${r[0]} | ${r[3]} | ${o.y} | ${d >= 0 ? "+" : ""}${d} |`); });
L.push("", `Иконки меню: центр X = ${[...new Set(m.rows.map((r) => r.ic))].join(", ")} (референс ≈22); начало текста X = ${[...new Set(m.rows.map((r) => r.tx))].join(", ")} (референс ≈42); высота пункта ${[...new Set(m.rows.map((r) => r.h))].join(", ")} (референс 32)`);
L.push("", `**Отклонений > 3 px: ${bad}**`);
fs.writeFileSync(path.join(here, "shots/report.md"), L.join("\n") + "\n");
console.log(L.join("\n"));
// icon sheet
const p2 = await (await b.newContext({ viewport: { width: 820, height: 420 }, deviceScaleFactor: 2 })).newPage();
await p2.goto("file://" + path.join(here, "icons.html"));
await p2.screenshot({ path: path.join(here, "shots/icons.png"), fullPage: true });
await b.close();
