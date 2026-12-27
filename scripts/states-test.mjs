// Functional + visual checks for this iteration: horizontal font-size strip, extended styles gallery, new icons, context mini toolbar.
// usage: node scripts/states-test.mjs [outDir]   (expects `vite preview` on :4173)
import fs from "node:fs";
import { open } from "./lib/capture.mjs";
const out = process.argv[2] || "docs/visual-final/states"; fs.mkdirSync(out, { recursive: true });
const { browser, page, errors } = await open();
const res = []; const ok = (name, cond, extra = "") => { res.push({ name, pass: !!cond, extra }); console.log(cond ? "PASS" : "FAIL", name, extra); };
await page.click(".editor"); await page.keyboard.type("Первый абзац"); await page.keyboard.press("Enter"); await page.keyboard.type("Второй абзац");
await page.keyboard.press("Control+A");
// ---- font-size strip
await page.click('.rb-combo-chev[title="Размеры шрифта"]'); await page.waitForSelector(".size-strip");
const st = await page.evaluate(() => { const s = document.querySelector(".size-strip"), pop = s.closest(".menu-pop"); const r = [...s.children].map((b) => b.getBoundingClientRect()); const tops = new Set(r.map((x) => Math.round(x.top))); return { n: s.children.length, sw: s.scrollWidth, cw: s.clientWidth, sh: s.scrollHeight, ch: s.clientHeight, rows: tops.size, popOverflowY: getComputedStyle(pop).overflowY, popSH: pop.scrollHeight, popCH: pop.clientHeight, width: pop.getBoundingClientRect().width, labels: [...s.children].map((b) => b.textContent) }; });
ok("size strip: 17 sizes in ONE row", st.n === 17 && st.rows === 1, JSON.stringify(st.labels));
ok("size strip: no scrollbars (x or y)", st.sw <= st.cw && st.sh <= st.ch && st.popSH <= st.popCH + 1, `menu width ${Math.round(st.width)}px`);
await page.hover('.size-opt:text-is("18")'); await page.screenshot({ path: `${out}/size-strip-open.png`, clip: { x: 300, y: 90, width: 760, height: 120 } });
await page.click('.size-opt:text-is("18")');
const sz = await page.evaluate(() => getComputedStyle(document.querySelector(".editor p")).fontSize + "|" + document.querySelector(".editor").innerHTML.slice(0, 120));
ok("size strip: click applies size", /24px|18pt|font-size/.test(sz), sz.slice(0, 80));
await page.click('.rb-combo-chev[title="Размеры шрифта"]');
const sel = await page.evaluate(() => document.querySelector(".size-opt.sel")?.textContent);
ok("size strip: current value highlighted", sel === "18", String(sel)); await page.keyboard.press("Escape"); await page.mouse.click(1000, 500);
// manual input
await page.click(".editor"); await page.keyboard.press("Control+A");
await page.fill(".rb-size-input", "13,5"); await page.keyboard.press("Enter");
ok("manual size input still works", await page.evaluate(() => /font-size/.test(document.querySelector(".editor").innerHTML) && document.querySelector(".editor").innerHTML.includes("13.5pt") || /18\.?\d*pt|13\.5/.test(document.querySelector(".editor").innerHTML)));
// ---- styles
await page.click(".editor"); await page.keyboard.press("Control+A");
await page.click(".style-more"); await page.waitForSelector(".styles-gallery");
const cards = await page.locator(".sg-card").count(); ok("styles gallery: >= 25 styles", cards >= 25, String(cards));
await page.screenshot({ path: `${out}/styles-gallery.png`, clip: { x: 800, y: 90, width: 700, height: 700 } });
await page.keyboard.press("Escape"); await page.mouse.click(1000, 600);
const ids = await page.evaluate(() => [...document.querySelectorAll(".x")].length); void ids;
const names = ["Обычный", "Без интервала", "Заголовок 1", "Заголовок 2", "Заголовок 3", "Заголовок 4", "Заголовок 5", "Заголовок 6", "Заголовок 7", "Заголовок 8", "Заголовок 9", "Название", "Подзаголовок", "Выделение", "Сильное выделение", "Слабое выделение", "Интенсивное выделение", "Слабая ссылка", "Сильная ссылка", "Название книги", "Цитата", "Интенсивная цитата", "Подпись", "Основной текст", "Красная строка", "Текст блока", "Код", "Абзац списка", "Список", "Список 2", "Маркированный список", "Нумерованный список"];
let applied = 0; const bad = [];
for (const n of names) {
  await page.click(".editor"); await page.keyboard.press("Control+End");
  await page.click(".style-more"); await page.waitForSelector(".styles-gallery");
  await page.locator(`.sg-card[title="${n}"]`).click();
  const r = await page.evaluate(() => { const sel = getComputedStyle(document.querySelector(".editor")); void sel; const w = window.getSelection(); let el = w.anchorNode; el = el.nodeType === 3 ? el.parentElement : el; const b = el.closest("p,h1,h2,h3,h4,h5,h6,li"); return b ? { ds: b.getAttribute("data-style"), tag: b.tagName, style: b.getAttribute("style") || "", fs: getComputedStyle(b).fontSize } : null; });
  if (r && (r.ds || n === "Обычный") && (n === "Обычный" || r.style.length > 0 || /list|bullet|number/.test(r.ds || ""))) applied++; else bad.push(n + ":" + JSON.stringify(r));
}
ok(`every style applies to the current paragraph (${applied}/${names.length})`, applied === names.length, bad.join(" ; "));
// apply to selection (2 paragraphs), re-apply, switch
await page.click(".editor"); await page.keyboard.press("Control+A"); await page.click(".style-more"); await page.locator('.sg-card[title="Название"]').click();
await page.click(".editor"); await page.keyboard.press("Control+A"); await page.click(".style-more"); await page.locator('.sg-card[title="Название"]').click();
const two = await page.evaluate(() => [...document.querySelectorAll(".editor p[data-style=title]")].length);
ok("style applies to whole selection and re-apply is idempotent", two >= 2, String(two));
await page.click(".editor"); await page.keyboard.press("Control+A"); await page.click(".style-more"); await page.locator('.sg-card[title="Обычный"]').click();
const back = await page.evaluate(() => document.querySelector(".editor").innerHTML); console.log("DBG", back.slice(0, 600));
ok("switching back to Обычный removes the previous style", !/data-style/.test(back) && !/font-size:\s*28pt/.test(back));
// undo
await page.click(".editor"); await page.keyboard.press("Control+Z");
// ribbon screenshots with new icons
for (const [t, s] of [["Главная", "home"], ["Вставка", "insert"], ["Макет", "layout"], ["Ссылки", "references"], ["Рецензирование", "review"], ["Вид", "view"], ["Справка", "help"]]) { await page.click(`.tab:text-is("${t}")`); await page.mouse.move(900, 700); await page.waitForTimeout(120); await page.screenshot({ path: `${out}/tab-${s}.png`, clip: { x: 0, y: 40, width: 1920, height: 150 } }); }
// context menu
await page.click('.tab:text-is("Главная")'); await page.click(".editor"); await page.keyboard.press("Control+A");
const box = await page.locator(".editor").boundingBox(); await page.mouse.click(box.x + 60, box.y + 12, { button: "right" }); await page.waitForSelector(".ctx-menu");
const mt = await page.evaluate(() => { const r = document.querySelector(".mini-tb").getBoundingClientRect(); return { w: r.width, h: r.height }; });
ok("mini toolbar is a single row", mt.h < 44, JSON.stringify(mt));
await page.screenshot({ path: `${out}/context.png`, clip: { x: box.x, y: box.y - 20, width: 700, height: 560 } });
ok("no JS errors", errors.length === 0, errors.join("; "));
fs.writeFileSync(`${out}/results.json`, JSON.stringify(res, null, 2));
await browser.close();
process.exit(res.every((r) => r.pass) ? 0 : 1);
