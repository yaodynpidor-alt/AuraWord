// Context menu + Mini Toolbar placement: stay inside the window, toolbar directly above the menu (6px gap), no native browser menu. usage: node scripts/ctx-position-test.mjs
import { chromium } from "playwright";
import { URL_ } from "./lib/capture.mjs";
const browser = await chromium.launch(); let fail = 0;
for (const [w, h] of [[1920, 1080], [1280, 720], [900, 560], [700, 420]]) {
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, locale: "ru-RU" })).newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(URL_); await page.waitForSelector(".editor"); await page.click(".editor"); await page.keyboard.type("Пример текста");
  const b = await page.locator(".editor").boundingBox();
  for (const [dx, dy] of [[20, 10], [Math.min(b.width - 10, w - b.x - 5), 10]]) {
    const x = Math.min(b.x + dx, w - 2), y = Math.min(b.y + dy, h - 2);
    await page.mouse.click(x, y, { button: "right" }); await page.waitForSelector(".ctx-menu"); await page.waitForTimeout(200);
    const g = await page.evaluate(() => { const r = (s) => { const e = document.querySelector(s); return e && e.getBoundingClientRect().toJSON(); }; return { m: r(".ctx-menu"), t: r(".mini-tb"), W: innerWidth, H: innerHeight }; });
    const inside = (r) => r.left >= 0 && r.top >= 0 && r.right <= g.W && r.bottom <= g.H + 0.5;
    const noOverlap = g.t.bottom <= g.m.top + 0.5;
    const okAll = g.t && inside(g.m) && inside(g.t) && noOverlap;
    console.log(okAll ? "PASS" : "FAIL", `${w}x${h} click(${Math.round(x)},${Math.round(y)}) menu ${Math.round(g.m.left)},${Math.round(g.m.top)} ${Math.round(g.m.width)}x${Math.round(g.m.height)} mini ${Math.round(g.t.left)},${Math.round(g.t.top)} ${Math.round(g.t.width)}x${Math.round(g.t.height)}`);
    if (!okAll) fail++;
    await page.keyboard.press("Escape"); await page.mouse.click(5, h - 5); await page.waitForTimeout(100);
  }
  if (errs.length) { console.log("FAIL page errors", errs); fail++; }
}
await browser.close(); console.log(fail ? `${fail} FAILED` : "all placement checks passed"); process.exit(fail ? 1 : 0);
