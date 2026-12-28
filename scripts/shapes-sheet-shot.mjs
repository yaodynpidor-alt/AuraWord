import { chromium } from "playwright"; import { pathToFileURL } from "url"; import path from "path";
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1340, height: 900 } });
await p.goto(pathToFileURL(path.resolve("docs/qa/shapes-sheet.html")).href); await p.screenshot({ path: "docs/qa/shapes-sheet.png", fullPage: true }); await b.close();
