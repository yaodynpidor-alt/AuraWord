// Formatting E2E (real Chromium on dist/index.html): ribbon + dialogs + unified Undo/Redo.  usage: node scripts/format-e2e.mjs
import { chromium } from "playwright";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const b = await chromium.launch({ args: ["--no-sandbox"] });
const page = await (await b.newContext({ viewport: { width: 1600, height: 900 }, locale: "ru-RU" })).newPage();
const errors = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto("file://" + root + "/dist/index.html"); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector(".editor");
let pass = 0, fail = 0;
const T = async (n, f) => { try { await f(); pass++; console.log("PASS", n); } catch (e) { fail++; console.log("FAIL", n, "-", e.message.split("\n")[0]); } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const html = () => page.evaluate(() => document.querySelector(".editor").innerHTML);
const selectWord = (w) => page.evaluate((w) => { const ed = document.querySelector(".editor"); const tw = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let n; while ((n = tw.nextNode())) { const i = n.data.indexOf(w); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + w.length); ed.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true; } } return false; }, w);
const styleOf = (w) => page.evaluate((w) => { const ed = document.querySelector(".editor"); const tw = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let n; while ((n = tw.nextNode())) if (n.data.includes(w)) { const cs = getComputedStyle(n.parentElement); return { weight: cs.fontWeight, size: cs.fontSize, color: cs.color, deco: cs.textDecorationLine, caps: cs.textTransform, spacing: cs.letterSpacing, html: n.parentElement.outerHTML }; } return null; }, w);
const field = (label) => page.locator(".modal label.field").filter({ has: page.locator(`> span:text-is("${label}"), > span:has-text("${label}")`) }).first();
const fill = async (label, v) => { await field(label).locator("input").fill(String(v)); };
const check = async (label) => { await page.locator(".modal label.field.check", { hasText: label }).locator("input").check(); };

await T("app loads without runtime errors", async () => ok(errors.length === 0, errors.join("; ")));
await page.click(".editor"); await page.keyboard.type("Альфа Бета Гамма");
await page.keyboard.press("Enter"); await page.keyboard.type("Второй абзац Дельта");
await page.waitForTimeout(500);

await T("select word, Ctrl+B → only that word is bold", async () => {
  await selectWord("Бета"); await page.keyboard.press("Control+b");
  ok((await styleOf("Бета")).weight >= "700", "Бета not bold"); ok((await styleOf("Альфа")).weight === "400", "Альфа changed"); ok((await styleOf("Гамма")).weight === "400", "Гамма changed");
});
await T("size 20 via ribbon input only affects the word", async () => {
  await selectWord("Бета"); const i = page.locator(".rb-size-input"); await i.click(); await i.fill("20"); await i.press("Enter");
  ok((await styleOf("Бета")).size === "26.6667px", "size " + (await styleOf("Бета")).size); ok((await styleOf("Гамма")).size === "16px", "Гамма size " + (await styleOf("Гамма")).size);
});
await T("font colour from palette", async () => {
  await selectWord("Бета"); await page.locator(".rb-chev[aria-label='Цвет шрифта — параметры']").click(); await page.locator(".menu-pop .color-cell[title='#0070c0']").click();
  ok((await styleOf("Бета")).color === "rgb(0, 112, 192)", "colour " + (await styleOf("Бета")).color);
});
await T("Ctrl+U underline", async () => { await selectWord("Бета"); await page.keyboard.press("Control+u"); ok((await styleOf("Бета")).deco.includes("underline"), "no underline"); });

let before;
await T("font dialog: several changes, confirm", async () => {
  await page.waitForTimeout(450); before = await html();
  await selectWord("Бета"); await page.keyboard.press("Control+d"); await page.waitForSelector(".modal");
  await fill("Размер", 30); await check("Все прописные"); await check("Двойное зачёркивание"); await fill("Межзнаковый", 2);
  await page.click(".modal-f .btn.primary"); await page.waitForTimeout(100);
  const s = await styleOf("Бета"); ok(s.size === "40px" && s.caps === "uppercase" && /line-through/.test(s.deco) && s.spacing === "2.66667px", JSON.stringify(s));
});
await T("ONE Ctrl+Z reverts the whole font dialog, other fragments untouched", async () => {
  await page.keyboard.press("Control+z"); await page.waitForTimeout(100);
  const s = await styleOf("Бета"); ok(s.size === "26.6667px" && s.caps === "none" && !/line-through/.test(s.deco), "not reverted: " + JSON.stringify(s));
  ok((await styleOf("Альфа")).weight === "400" && (await styleOf("Гамма")).size === "16px", "other fragments changed");
  ok((await html()) === before, "html differs from pre-dialog state");
});
await T("Ctrl+Y re-applies the dialog in one step", async () => {
  await page.keyboard.press("Control+y"); await page.waitForTimeout(100);
  const s = await styleOf("Бета"); ok(s.size === "40px" && s.caps === "uppercase", JSON.stringify(s));
});
await T("font dialog reopens with applied values; Cancel changes nothing", async () => {
  await selectWord("Бета"); await page.keyboard.press("Control+d"); await page.waitForSelector(".modal");
  ok((await field("Размер").locator("input").inputValue()) === "30", "size not prefilled");
  ok(await page.locator(".modal label.field.check", { hasText: "Все прописные" }).locator("input").isChecked(), "caps not prefilled");
  const h = await html(); await page.click(".modal-f .btn:not(.primary)"); ok((await html()) === h, "cancel changed doc");
});

await T("paragraph dialog prefill = actual values; apply many props; ONE undo", async () => {
  await selectWord("Альфа"); await page.waitForTimeout(450);
  const before = await html();
  await page.locator(".rb-group[aria-label='Абзац'] .rb-launcher").first().click(); await page.waitForSelector(".modal");
  ok((await field("Слева").locator("input").inputValue()) === "0", "left default");
  await fill("Слева", 2); await fill("Перед абзацем", 14); await check("Нижняя граница"); await check("С новой страницы");
  await field("Выравнивание").locator("select").selectOption("center");
  await page.click(".modal-f .btn.primary"); await page.waitForTimeout(100);
  const st = await page.evaluate(() => { const p = document.querySelector(".editor p"); const cs = getComputedStyle(p); return { ml: cs.marginLeft, mt: cs.marginTop, bb: cs.borderBottomStyle, ta: cs.textAlign, p2: getComputedStyle(document.querySelectorAll(".editor p")[1]).marginLeft }; });
  ok(st.ml === "75.5906px" && st.mt === "18.6667px" && st.bb === "solid" && st.ta === "center", JSON.stringify(st)); ok(st.p2 === "0px", "second paragraph changed");
  await page.keyboard.press("Control+z"); await page.waitForTimeout(100);
  ok((await html()) === before, "single Ctrl+Z did not restore the paragraph");
  await page.keyboard.press("Control+y"); await page.waitForTimeout(100);
});
await T("paragraph dialog re-open shows applied values", async () => {
  await selectWord("Альфа");
  await page.locator(".rb-group[aria-label='Абзац'] .rb-launcher").first().click(); await page.waitForSelector(".modal");
  ok((await field("Слева").locator("input").inputValue()) === "2", "left " + (await field("Слева").locator("input").inputValue()));
  ok((await field("Перед абзацем").locator("input").inputValue()) === "14", "before");
  ok(await page.locator(".modal label.field.check", { hasText: "Нижняя граница" }).locator("input").isChecked(), "border not prefilled");
  ok(!(await page.locator(".modal label.field.check", { hasText: "Верхняя граница" }).locator("input").isChecked()), "top border wrongly checked");
  await page.keyboard.press("Escape"); ok(!(await page.locator(".modal").count()), "Escape does not close dialog");
});
await T("ribbon paragraph command (align right) is undoable (direct-DOM op)", async () => {
  await selectWord("Дельта"); await page.waitForTimeout(450); const h = await html();
  await page.click("button[title='По правому краю (Ctrl+R)']"); await page.waitForTimeout(50);
  ok((await html()) !== h, "no change"); await page.keyboard.press("Control+z"); await page.waitForTimeout(100); ok((await html()) === h, "align not undone");
});
await T("typing is grouped: one Ctrl+Z removes a typed burst", async () => {
  await page.keyboard.press("End"); await page.waitForTimeout(500); const h = await html();
  await page.keyboard.type(" добавка"); await page.waitForTimeout(500);
  await page.keyboard.press("Control+z"); await page.waitForTimeout(100); ok((await html()) === h, "typing not undone in one step");
});
await T("no console/page errors during the run", async () => ok(errors.length === 0, errors.join("; ")));
await page.screenshot({ path: "tmp/format-e2e.png" });
console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
