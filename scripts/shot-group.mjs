// usage: node scripts/shot-group.mjs <tab> <group label> <out.png> [dpr]
import { chromium } from "playwright";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [tab, group, out, dpr = "3"] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: +dpr });
await p.goto("file://" + root + "/dist/index.html"); await p.waitForSelector(".ribbon");
await p.locator(".tab", { hasText: new RegExp("^" + tab + "$") }).first().click();
await p.waitForTimeout(200);
await p.locator(`.rb-group[aria-label="${group}"]`).first().screenshot({ path: out });
await b.close();
