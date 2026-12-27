// Renders the dev icon sheet (needs `npx vite --port 5174` running) at several DPR values.
// usage: node scripts/icon-sheet.mjs [outDir] [names,comma,separated]
import { chromium } from "playwright"; import fs from "node:fs";
const out = process.argv[2] || "docs/visual-final/icons"; fs.mkdirSync(out, { recursive: true });
const names = process.argv[3] ? "&names=" + process.argv[3] : "";
const b = await chromium.launch();
for (const dpr of [1, 1.25, 1.5, 2]) {
  const p = await (await b.newContext({ viewport: { width: 1380, height: 900 }, deviceScaleFactor: dpr })).newPage();
  await p.goto((process.env.SHEET_URL || "http://localhost:5174/sheet.html") + "?zoom=1" + names);
  await p.waitForSelector("svg");
  await p.screenshot({ path: `${out}/sheet-dpr${dpr}.png`, fullPage: true });
}
await b.close();
