// usage: node scripts/shot-ribbon.mjs <outPrefix>  — crops of the ribbon for every tab (for before/after comparison)
import { chromium } from "playwright";
const out = process.argv[2] || "docs/qa-2026/ribbon";
const b = await chromium.launch({ args: ["--disable-gpu", "--no-zygote", "--single-process"] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto("file:///home/user/sandbox/dist/index.html");
await p.waitForTimeout(600);
for (const tab of ["Главная", "Вставка", "Макет", "Ссылки", "Рецензирование", "Вид", "Справка"]) {
  await p.locator("button, [role=tab]", { hasText: new RegExp("^" + tab + "$") }).first().click();
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${out}-${tab}.png`, clip: { x: 0, y: 40, width: 1600, height: 150 } });
}
await b.close();
