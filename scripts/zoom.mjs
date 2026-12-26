// usage: node scripts/zoom.mjs <tab> <x> <y> <w> <h> <out.png> [scale]
import { chromium } from "playwright";
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const [tab, x, y, w, h, out, sc] = process.argv.slice(2);
const FD = path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts");
const fontCss = ["Segoe UI", "Segoe UI Variable Text"].map((n) => `@font-face{font-family:"${n}";font-weight:300 800;font-stretch:75% 100%;src:url(data:font/ttf;base64,${fs.readFileSync(path.join(FD, "OpenSans-var.ttf")).toString("base64")})} `).join("") + "body,button,input,select{font-stretch:96%}";
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1919, height: 1079 }, deviceScaleFactor: +(sc || 3), locale: "ru-RU" })).newPage();
await p.goto(process.env.URL || "http://localhost:4173/");
await p.addStyleTag({ content: fontCss }); await p.evaluate(() => document.fonts.ready);
await p.click(`.tab:text-is("${tab}")`); await p.waitForTimeout(150);
await p.mouse.move(1500, 700);
await p.screenshot({ path: out, clip: { x: +x, y: +y, width: +w, height: +h } });
await b.close();
