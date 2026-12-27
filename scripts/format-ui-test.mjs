// Browser test of the new Font / Paragraph dialogs, Undo/Redo of dialog formatting and SmartArt "Add Assistant".  Needs `vite preview --port 4173`.
import { chromium } from "playwright";
import fs from "node:fs";
const URL = process.env.URL || "http://localhost:4173/";
const OUT = "docs/qa-2026/format-ui"; fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ru-RU" })).newPage();
const errors = []; page.on("pageerror", (e) => errors.push(e.message));
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector(".ribbon");
let fail = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fail++; console.log("FAIL", m); } else console.log("PASS", m); };
const html = () => page.evaluate(() => document.querySelector(".editor").innerHTML);
const setHTML = (h) => page.evaluate((x) => { const e = document.querySelector(".editor"); e.innerHTML = x; e.dispatchEvent(new Event("input", { bubbles: true })); }, h);
const selectText = (needle) => page.evaluate((n) => { const e = document.querySelector(".editor"); e.focus(); const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const i = w.currentNode.data.indexOf(n); if (i >= 0) { const r = document.createRange(); r.setStart(w.currentNode, i); r.setEnd(w.currentNode, i + n.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.dispatchEvent(new Event("selectionchange")); return true; } } return false; }, needle);
const modal = () => page.locator(".modal form, form.modal").first();
const setField = async (label, value) => { const f = page.locator(".modal .field", { hasText: label }).first(); const sel = f.locator("select"); if (await sel.count()) await sel.selectOption(value); else { const inp = f.locator("input").first(); if ((await inp.getAttribute("type")) === "checkbox") { if ((await inp.isChecked()) !== !!value) await inp.click(); } else if ((await inp.getAttribute("type")) === "color") await inp.evaluate((el, v) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, value); else await inp.fill(String(value)); } };

// ---- Font dialog
await setHTML("<p>Alpha beta gamma</p><p>Second paragraph</p>");
ok(await selectText("beta"), "selected 'beta'");
await page.keyboard.press("Control+d"); await page.waitForSelector(".modal");
const groups = await page.$$eval(".modal .field-group", (g) => g.map((x) => x.textContent));
ok(groups.length >= 4, "Font dialog has grouped sections: " + groups.join(" | "));
await page.screenshot({ path: `${OUT}/font-dialog.png` });
await setField("Подчёркивание", "double"); await setField("Цвет подчёркивания", "#ff0000"); await setField("Малые прописные", "1"); await setField("Эффект текста", "shadow"); await setField("Межзнаковый интервал", "2"); await setField("Смещение", "3");
await page.click(".modal .btn.primary");
let h = await html();
ok(/data-ul="double"/.test(h) && /data-ulc="#ff0000"/.test(h) && /small-caps/.test(h) && /data-fx="shadow"/.test(h) && /letter-spacing:\s*2pt/.test(h) && /vertical-align:\s*3pt/.test(h), "Font dialog applies underline style/colour, small caps, effect, spacing, position: " + h.slice(0, 260));
ok(/Alpha <span/.test(h) && /beta<\/span> gamma/.test(h) || /Alpha\s*<span/.test(h), "only the selected word is wrapped");
await page.click(".editor"); await selectText("beta"); await page.keyboard.press("Control+z"); await page.waitForTimeout(150);
h = await html(); ok(!/data-ul=/.test(h) && /Alpha beta gamma/.test(h), "Ctrl+Z removes the whole Font-dialog change in ONE step: " + h.slice(0, 120));
await page.keyboard.press("Control+y"); await page.waitForTimeout(150);
h = await html(); ok(/data-ul="double"/.test(h), "Ctrl+Y re-applies it");

// ---- Paragraph dialog (via context menu)
await setHTML("<p>Первый абзац для проверки диалога</p><p>Второй</p>");
await page.locator(".editor p").first().click({ button: "right", position: { x: 30, y: 8 } });
await page.locator(".ctx-menu .ctx-item", { hasText: "Параметры абзаца" }).first().click(); await page.waitForSelector(".modal");
const g2 = await page.$$eval(".modal .field-group", (g) => g.map((x) => x.textContent));
ok(g2.length >= 5, "Paragraph dialog has sections: " + g2.join(" | "));
await page.screenshot({ path: `${OUT}/paragraph-dialog.png` });
await setField("Первая строка", "hanging"); await setField("на (см)", "1"); await setField("Слева (см)", "2"); await setField("Междустрочный", "atLeast"); await setField("Значение", "18");
await setField("Не отрывать от следующего", "1"); await setField("С новой страницы", "1"); await setField("Запрет висячих строк", ""); await setField("Граница", "box"); await setField("Заливка", "#ffeecc");
await page.click(".modal .btn.primary"); await page.waitForTimeout(100);
h = await html();
const p1 = h.match(/<p[^>]*>(?=\s*Первый абзац)/)?.[0] ?? ("RAW:" + h.slice(0, 400));
ok(/data-lh-rule="atLeast"/.test(p1) && /line-height:\s*18pt/.test(p1) && /text-indent:\s*-1cm/.test(p1) && /margin(-left)?:[^;]*2cm/.test(p1) && /break-after:\s*avoid/.test(p1) && /break-before:\s*page/.test(p1) && /data-widow="0"/.test(p1) && /border:/.test(p1), "Paragraph dialog applies indents, hanging, line rule, pagination, border: " + p1);
ok(/<p[^>]*>Второй<\/p>/.test(h) && !/<p[^>]*style[^>]*>Второй/.test(h), "other paragraphs untouched");

// ---- SmartArt: Add assistant
const insertSA = async (title) => { await page.click(".tab:text-is(\"Вставка\")"); await page.click('button[title="SmartArt"]'); await page.waitForSelector(".sa-dlg"); await page.locator(`.sa-grid .sa-thumb[title="${title}"]`).click(); await page.locator(".sa-dlg .btn.primary").click(); await page.waitForSelector(".smartart"); };
const saModel = () => page.evaluate(() => { const e = document.querySelector(".smartart"); return e ? JSON.parse(e.getAttribute("data-sa")) : null; });
await setHTML("<p>x</p>"); await page.click(".editor p");
await insertSA("Организационная диаграмма");
await page.locator(".smartart .sa-shp[data-nid]").first().click();
await page.click('.ribbon .rb-big:has-text("фигуру")');
const asstItem = page.locator('.menu-pop .menu-item:has-text("Добавить помощника")');
ok(!(await asstItem.isDisabled()), "org chart: 'Добавить помощника' enabled with a selected shape");
await asstItem.click(); await page.waitForTimeout(150);
let m = await saModel();
const asst = (function f(ns) { for (const n of ns) { if (n.asst) return n; const r = f(n.children); if (r) return r; } return null; })(m.nodes);
ok(!!asst, "model contains an assistant node (asst flag)");
await page.screenshot({ path: `${OUT}/org-assistant.png`, clip: { x: 200, y: 150, width: 1100, height: 700 } });
await page.locator(".smartart").click({ button: "right", position: { x: 5, y: 5 } }).catch(() => {});
await page.keyboard.press("Escape");
// non-org layout → disabled
await page.click(".sa-more"); await page.waitForSelector(".sa-pop"); await page.locator('.sa-pop .sa-thumb[title="Простой процесс"]').click(); await page.waitForTimeout(150);
await page.locator(".smartart .sa-shp[data-nid]").first().click();
await page.click('.ribbon .rb-big:has-text("фигуру")');
ok(await page.locator('.menu-pop .menu-item:has-text("Добавить помощника")').isDisabled(), "process layout: assistant command disabled (not an org chart)");
await page.keyboard.press("Escape");
ok(errors.length === 0, "no runtime errors: " + errors.join("; "));
console.log(`Format UI test: ${checks} checks, ${fail} failures`);
await browser.close(); process.exit(fail ? 1 : 0);
