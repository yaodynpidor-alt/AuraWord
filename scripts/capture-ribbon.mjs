// Captures the ribbon of every tab (clipped to the .ribbon box) + the right-click context menu.
// usage: URL=http://localhost:4173/ node scripts/capture-ribbon.mjs <outDir>
import { chromium } from "playwright";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
const FD = path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts");
const fontCss = ["Segoe UI", "Segoe UI Variable Text"].map((n) => `@font-face{font-family:"${n}";font-weight:300 800;font-stretch:75% 100%;src:url(data:font/ttf;base64,${fs.readFileSync(path.join(FD, "OpenSans-var.ttf")).toString("base64")})} `).join("") + "body,button,input,select{font-stretch:96%}";
const out = process.argv[2] || "docs/verification/current";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1919, height: 1079 }, deviceScaleFactor: 1, locale: "ru-RU" });
const page = await ctx.newPage();
await page.goto(process.env.URL || "http://localhost:4173/");
await page.addStyleTag({ content: fontCss });
await page.evaluate(() => document.fonts.ready);
await page.waitForSelector(".ribbon");
const tabs = [["Главная", "1-home"], ["Вставка", "2-insert"], ["Макет", "3-layout"], ["Ссылки", "4-references"], ["Рецензирование", "5-review"], ["Вид", "6-view"], ["Справка", "7-help"]];
for (const [t, slug] of tabs) {
  await page.click(`.tab:text-is("${t}")`);
  await page.waitForTimeout(150);
  const b = await page.locator(".ribbon").boundingBox();
  await page.screenshot({ path: `${out}/${slug}.png`, clip: { x: 0, y: Math.round(b.y), width: 1919, height: Math.round(b.height) + 2 } });
  console.log(slug, JSON.stringify(b));
}
// context menu
await page.click('.tab:text-is("Главная")');
await page.click(".page-inner");
await page.keyboard.type("Пример текста для меню");
await page.click(".page-inner", { button: "right", position: { x: 120, y: 30 } });
await page.waitForTimeout(250);
await page.screenshot({ path: `${out}/8-context.png`, clip: { x: 0, y: 100, width: 700, height: 560 } });
await browser.close();
