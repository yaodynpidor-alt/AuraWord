// Caret placement on the free area of the sheet. Every test: click with the real mouse, type a marker with the real keyboard,
// then verify (1) the marker is in the expected paragraph, (2) existing text is intact, (3) no stray empty paragraphs were created.
// usage: (vite preview on :4173)  node scripts/cursor-test.mjs
import { open } from "./lib/capture.mjs";

const { browser, page, errors } = await open();
let pass = 0, fail = 0;
const results = [];
const ed = () => page.locator(".editor");
async function setDoc(html) {
  await page.evaluate((h) => { const e = document.querySelector(".editor"); e.innerHTML = h; e.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(".canvas").scrollTop = 0; }, html);
  await page.waitForTimeout(60);
}
const paras = () => page.evaluate(() => [...document.querySelector(".editor").children].map((c) => ({ tag: c.tagName, text: c.textContent })));
const rectOf = (i) => page.evaluate((i) => { const c = document.querySelector(".editor").children[i]; const r = c.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }, i);
const editorRect = () => page.evaluate(() => { const r = document.querySelector(".editor").getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
const sheetRect = () => page.evaluate(() => { const r = document.querySelector(".page").getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
async function check(name, fn) {
  try { await fn(); pass++; results.push(["PASS", name]); console.log("PASS", name); }
  catch (e) { fail++; results.push(["FAIL", name + " — " + e.message]); console.log("FAIL", name, "—", e.message); }
}
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };
const BASE = '<p>Первая строка</p><p>Вторая строка</p><p>Третья</p>';

await check("1 click right of a short line (right page margin)", async () => {
  await setDoc(BASE); const r = await rectOf(0), e = await editorRect();
  await page.mouse.click(e.r + 30, (r.t + r.b) / 2); await page.keyboard.type("A");
  eq(await paras(), [{ tag: "P", text: "Первая строкаA" }, { tag: "P", text: "Вторая строка" }, { tag: "P", text: "Третья" }], "paragraphs");
});
await check("1b click inside the editor, right of a short line (native)", async () => {
  await setDoc(BASE); const r = await rectOf(2), e = await editorRect();
  await page.mouse.click(e.r - 20, (r.t + r.b) / 2); await page.keyboard.type("B");
  eq((await paras())[2].text, "ТретьяB", "p3");
});
await check("2 click directly under the last paragraph", async () => {
  await setDoc(BASE); const r = await rectOf(2), e = await editorRect();
  await page.mouse.click((e.l + e.r) / 2, r.b + 40); await page.keyboard.type("C");
  eq(await paras(), [{ tag: "P", text: "Первая строка" }, { tag: "P", text: "Вторая строка" }, { tag: "P", text: "ТретьяC" }], "paragraphs");
});
await check("3 click between existing paragraphs (left margin, in the gap)", async () => {
  await setDoc('<p style="margin:0 0 40px">Первая строка</p><p style="margin:0">Вторая строка</p>');
  const a = await rectOf(0), b = await rectOf(1), e = await editorRect();
  await page.mouse.click(e.l - 25, (a.b + b.t) / 2); await page.keyboard.type("D");
  const p = await paras(); eq(p.length, 2, "paragraph count");
  if (!(p[0].text === "Первая строкаD" || p[1].text === "DВторая строка")) throw new Error("marker not adjacent to the gap: " + JSON.stringify(p));
  if (p[0].text.replace("D", "") !== "Первая строка" && p[0].text !== "Первая строка") throw new Error("text damaged");
});
await check("4 click on an empty paragraph", async () => {
  await setDoc('<p>Верх</p><p><br></p><p>Низ</p>'); const r = await rectOf(1), e = await editorRect();
  await page.mouse.click(e.r + 20, (r.t + r.b) / 2); await page.keyboard.type("E");
  eq((await paras()).map((p) => p.text), ["Верх", "E", "Низ"], "texts");
});
await check("5 free space at the end of the document (last block is a table) — one paragraph, no duplicates", async () => {
  await setDoc('<p>Текст</p><table><tbody><tr><td>ячейка</td></tr></tbody></table>');
  const s = await sheetRect(); const e = await editorRect();
  for (let i = 0; i < 3; i++) await page.mouse.click((s.l + s.r) / 2, e.b + 80);
  await page.keyboard.type("F");
  const p = await paras(); eq(p.map((x) => x.tag), ["P", "TABLE", "P"], "structure"); eq(p[2].text, "F", "new paragraph text"); eq(p[0].text, "Текст", "first");
});
await check("6 free area right of the text, far right of the sheet", async () => {
  await setDoc(BASE); const r = await rectOf(1), s = await sheetRect();
  await page.mouse.click(s.r - 6, (r.t + r.b) / 2); await page.keyboard.type("G");
  eq((await paras())[1].text, "Вторая строкаG", "p2");
});
await check("7 click in the top part of the page (top margin) → start of document", async () => {
  await setDoc(BASE); const s = await sheetRect(), e = await editorRect();
  await page.mouse.click((s.l + s.r) / 2, s.t + 10); await page.keyboard.type("H");
  eq(await paras(), [{ tag: "P", text: "HПервая строка" }, { tag: "P", text: "Вторая строка" }, { tag: "P", text: "Третья" }], "paragraphs");
});
await check("8 click in the bottom part of the page → end of document", async () => {
  await setDoc(BASE); const s = await sheetRect();
  await page.mouse.click((s.l + s.r) / 2, Math.min(s.b - 8, 1000)); await page.keyboard.type("I");
  eq((await paras()).map((p) => p.text), ["Первая строка", "Вторая строка", "ТретьяI"], "texts");
});
for (const [label, steps] of [["zoom 150%", 5], ["zoom 60%", -4]]) {
  await check(`9 click after zoom change (${label})`, async () => {
    const btn = steps > 0 ? 'button[title="Увеличить"]' : 'button[title="Уменьшить"]';
    for (let i = 0; i < Math.abs(steps); i++) await page.click(btn);
    await setDoc(BASE); const r = await rectOf(0), e = await editorRect(), r2 = await rectOf(2);
    await page.mouse.click(e.r + 25 * (steps > 0 ? 1.5 : 0.6), (r.t + r.b) / 2); await page.keyboard.type("Z");
    await page.mouse.click((e.l + e.r) / 2, r2.b + 50); await page.keyboard.type("Y");
    eq((await paras()).map((p) => p.text), ["Первая строкаZ", "Вторая строка", "ТретьяY"], "texts at " + label);
    await page.click(".sb-zoom");
  });
}
await check("10 click after scrolling the canvas", async () => {
  await setDoc(Array.from({ length: 60 }, (_, i) => `<p>Строка ${i + 1}</p>`).join(""));
  await page.evaluate(() => { document.querySelector(".canvas").scrollTop = 700; }); await page.waitForTimeout(80);
  const idx = await page.evaluate(() => { const c = [...document.querySelector(".editor").children]; const i = c.findIndex((x) => x.getBoundingClientRect().top > 300); return i; });
  const r = await rectOf(idx), e = await editorRect();
  await page.mouse.click(e.r + 20, (r.t + r.b) / 2); await page.keyboard.type("S");
  const p = await paras(); eq(p.length, 60, "count"); eq(p[idx].text, `Строка ${idx + 1}S`, "paragraph " + idx);
});
await check("11 click on the empty page of a new document", async () => {
  await setDoc("<p><br></p>"); const s = await sheetRect(), e = await editorRect();
  await page.mouse.click((s.l + s.r) / 2, e.b + 250); await page.keyboard.type("N");
  eq(await paras(), [{ tag: "P", text: "N" }], "paragraphs");
});
await check("12 many consecutive clicks in the same free spot", async () => {
  await setDoc(BASE); const r = await rectOf(2), e = await editorRect();
  for (let i = 0; i < 6; i++) await page.mouse.click((e.l + e.r) / 2, r.b + 120);
  await page.keyboard.type("M");
  eq((await paras()).map((p) => p.text), ["Первая строка", "Вторая строка", "ТретьяM"], "texts");
});
await check("13 formatting preserved (bold span in last paragraph), caret continues the formatting", async () => {
  await setDoc('<p>Обычный <b>жирный</b></p>'); const r = await rectOf(0), e = await editorRect();
  await page.mouse.click(e.r + 30, r.b + 60); await page.keyboard.type("Q");
  eq(await page.evaluate(() => document.querySelector(".editor").innerHTML.replace(/<\/?span[^>]*>/g, "")), "<p>Обычный <b>жирныйQ</b></p>", "html");
});
await check("14 clicks on interactive objects are not hijacked (image stays selectable)", async () => {
  await setDoc('<p>Текст</p><p><img id="im" width="80" height="40" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"></p>');
  const bx = await page.locator("#im").boundingBox(); await page.mouse.click(bx.x + 5, bx.y + 5);
  eq(await page.evaluate(() => document.querySelector("#im").classList.contains("sel")), true, "image selected");
});
await check("15 right click on the free area does not move/insert anything", async () => {
  await setDoc(BASE); const s = await sheetRect(), e = await editorRect();
  await page.mouse.click(e.r + 30, e.t + 5, { button: "right" }); await page.keyboard.press("Escape");
  eq((await paras()).length, 3, "count");
});
await check("16 no page errors", async () => { eq(errors, [], "errors"); });
await browser.close();
console.log(`\ncursor-test: ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
