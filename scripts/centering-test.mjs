// Geometry test: for every Ribbon group on every tab, measures where the *content* (union of direct control rects) sits relative to the
// centre of the group's inner box. Groups that consist only of large buttons (or a single control) must be centred (|offset| <= 1px).
// usage: node scripts/centering-test.mjs [--report]  (needs dist/ built: npm run build)
import { chromium } from "playwright";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = []; page.on("pageerror", (e) => errors.push(e.message));
await page.goto("file://" + root + "/dist/index.html");
await page.waitForSelector(".ribbon");
const TABS = ["Главная", "Вставка", "Макет", "Ссылки", "Рецензирование", "Вид", "Справка"];
const rows = []; let fail = 0;
for (const t of TABS) {
  await page.locator(".tab", { hasText: new RegExp("^" + t + "$") }).first().click();
  await page.waitForTimeout(150);
  const res = await page.evaluate((tabName) => [...document.querySelectorAll(".rb-group")].map((g) => {
    const body = g.querySelector(".rb-group-body"); const label = g.querySelector(".rb-group-label span");
    const gr = g.getBoundingClientRect(); const br = body.getBoundingClientRect();
    const kids = [...body.children].filter((c) => !c.classList.contains("rb-vsep") && c.getBoundingClientRect().width > 0);
    let x0 = 1e9, x1 = -1e9; for (const k of kids) { const r = k.getBoundingClientRect(); x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right); }
    const allBig = kids.length > 0 && kids.every((k) => k.matches(".rb-big, .rb-bigsplit, .rb-bigcol") || k.querySelector(":scope > .rb-big, :scope > .rb-bigsplit"));
    const lr = label.getBoundingClientRect();
    const cs = getComputedStyle(g); const padL = parseFloat(cs.paddingLeft), padR = parseFloat(cs.paddingRight);
    const innerC = (gr.left + padL + gr.right - padR) / 2;
    return { tab: tabName, label: label.textContent, n: kids.length, allBig, offset: +(((x0 + x1) / 2) - innerC).toFixed(2), contentW: +(x1 - x0).toFixed(1), groupW: +gr.width.toFixed(1), labelOffset: +(((lr.left + lr.right) / 2) - (gr.left + gr.right) / 2).toFixed(2), scrolled: document.querySelector(".ribbon-body, .ribbon")?.scrollWidth > document.querySelector(".ribbon-body, .ribbon")?.clientWidth + 1 };
  }), t);
  rows.push(...res);
}
for (const r of rows) {
  const centredRequired = r.allBig || r.n === 1;
  const bad = centredRequired && Math.abs(r.offset) > 1;
  if (bad) fail++;
  console.log(`${bad ? "FAIL" : "ok  "} ${r.tab.padEnd(15)} ${r.label.padEnd(26)} n=${r.n} allBig=${r.allBig ? 1 : 0} offset=${String(r.offset).padStart(6)} content=${r.contentW}/${r.groupW}`);
}
const ed = rows.find((r) => r.label === "Проверка правописания");
console.log(ed ? `Editor group offset: ${ed.offset}px` : "Editor group not found");
if (errors.length) { console.log("page errors:", errors); fail++; }
if (process.argv.includes("--report")) fs.writeFileSync(root + "/docs/centering-report.json", JSON.stringify(rows, null, 1));
await browser.close();
console.log(fail ? `\n${fail} FAILED` : "\nALL CENTRED");
process.exit(fail ? 1 : 0);
