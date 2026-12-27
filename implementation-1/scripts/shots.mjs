// Visual audit: screenshots of every ribbon tab, context tabs and open menus.
// usage: node scripts/shots.mjs [outDir]   (expects `vite preview` on :4173)
import { chromium } from "playwright";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
const FD = path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts");
// Test-only stand-in for Segoe UI (Selawik = Microsoft's metric-compatible open font), so renders are reproducible on Linux CI.
const fontCss = ["Segoe UI", "Segoe UI Variable Text"].map((n) => `@font-face{font-family:"${n}";font-weight:300 800;font-stretch:75% 100%;src:url(data:font/ttf;base64,${fs.readFileSync(path.join(FD, "OpenSans-var.ttf")).toString("base64")})} `).join("") + "body,button,input,select{font-stretch:96%}";
const out = process.argv[2] || "docs/button-audit";
fs.mkdirSync(out, { recursive: true });
const URL = process.env.URL || "http://localhost:4173/";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1919, height: 1079 }, deviceScaleFactor: 1, locale: "ru-RU" });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
await page.goto(URL);
await page.addStyleTag({ content: fontCss });
await page.evaluate(() => document.fonts.ready);
await page.waitForSelector(".ribbon");
const clip = { x: 0, y: 40, width: 1919, height: 150 };
const tabs = ["Главная", "Вставка", "Макет", "Ссылки", "Рецензирование", "Вид", "Справка"];
const slug = { "Главная": "home", "Вставка": "insert", "Макет": "layout", "Ссылки": "references", "Рецензирование": "review", "Вид": "view", "Справка": "help" };
for (const t of tabs) {
  await page.click(`.tab:text-is("${t}")`);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/tab-${slug[t]}.png`, clip });
}
// full page
await page.click('.tab:text-is("Главная")');
await page.screenshot({ path: `${out}/full-home.png` });
// context tabs: insert table, select image
await page.click(".editor"); await page.click('.tab:text-is("Вставка")');
await page.click('.rb-big:has-text("Таблица")'); await page.waitForTimeout(100);
await page.screenshot({ path: `${out}/menu-table-picker.png`, clip: { x: 0, y: 130, width: 700, height: 420 } });
await page.locator(".tp-cell").nth(22).click();
await page.waitForTimeout(200);
const ctxTab = page.locator('.tab.ctx:text-is("Таблица")');
if (await ctxTab.count()) { await ctxTab.click(); await page.screenshot({ path: `${out}/tab-context-table.png`, clip }); } else errors.push("context tab Таблица not shown");
fs.writeFileSync(`${out}/errors.txt`, errors.join("\n") || "none");
console.log("errors:", errors.length ? errors : "none");
await browser.close();
