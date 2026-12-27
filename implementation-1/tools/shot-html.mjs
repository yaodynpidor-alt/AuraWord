import { chromium } from "playwright"; import path from "node:path";
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1000, height: 600 } });
for (const f of process.argv.slice(2)) { await p.goto("file://" + path.resolve(f)); await p.screenshot({ path: f.replace(/\.html$/, ".png"), fullPage: true }); }
await b.close();
