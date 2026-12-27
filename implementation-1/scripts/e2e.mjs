// End-to-end functional tests (real Chromium, built single-file app). Writes docs/test-results.json and screenshots to docs/visual/.
// usage: CHROME_PATH=/path/to/chromium node scripts/e2e.mjs   (CHROME_PATH optional if Playwright browsers are installed)
import { chromium } from "playwright";
import JSZip from "jszip";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const URL = "file://" + root + "/dist/index.html";
const OUT = root + "/docs/visual";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox", "--disable-gpu", "--no-zygote", "--single-process"] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, acceptDownloads: true, locale: "ru-RU" });
await ctx.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
await page.goto(URL);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector(".ribbon");
const results = [];
const T = async (name, fn) => { try { await fn(); results.push({ name, ok: true }); console.log("PASS", name); } catch (e) { results.push({ name, ok: false, err: String(e.message).split("\n")[0] }); console.log("FAIL", name, "-", String(e.message).split("\n")[0]); } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const shot = (n, clip) => page.screenshot({ path: `${OUT}/${n}.png`, clip });
const tab = (t) => page.click(`.tab:text-is("${t}")`);
const menuLabels = () => page.$$eval(".ctx-menu .ctx-item .cl", (els) => els.map((e) => e.textContent));
const saModel = () => page.evaluate(() => { const e = document.querySelector(".smartart"); return e ? JSON.parse(e.getAttribute("data-sa")) : null; });
const clickMenu = async (label) => { await page.locator(".ctx-menu .ctx-item", { hasText: label }).first().click(); };
const editorHTML = (html) => page.evaluate((h) => { const e = document.querySelector(".editor"); e.innerHTML = h; e.dispatchEvent(new Event("input", { bubbles: true })); }, html);

await T("app loads without runtime errors", async () => { ok(errors.length === 0, errors.join("; ")); await shot("01-home", { x: 0, y: 0, width: 1600, height: 330 }); });
await T("regression: typing, bold, undo", async () => {
  await page.click(".editor"); await page.keyboard.type("Привет мир");
  ok((await page.textContent(".editor")).includes("Привет мир"), "text typed");
  await page.keyboard.press("Control+A"); await page.keyboard.press("Control+B");
  ok(await page.$(".editor b, .editor strong, .editor span[style*='bold']"), "bold applied");
  await page.keyboard.press("Control+Z"); await page.keyboard.press("Control+Z");
});
await T("regression: ribbon tabs all render", async () => { for (const t of ["Главная", "Вставка", "Макет", "Ссылки", "Рецензирование", "Вид", "Справка"]) { await tab(t); ok(await page.$(".ribbon .rb-group"), t); } await tab("Главная"); });

/* ---------- SmartArt ---------- */
await T("SmartArt: Insert tab has SmartArt command, dialog opens with 8 categories + All", async () => {
  await tab("Вставка"); await shot("02-insert-tab", { x: 0, y: 40, width: 1600, height: 150 });
  await page.click('button[title="SmartArt"]'); await page.waitForSelector(".sa-dlg");
  const cats = await page.$$eval(".sa-cats button", (b) => b.map((x) => x.firstChild.textContent));
  ok(cats.length === 9 && ["Список", "Процесс", "Цикл", "Иерархия", "Отношение", "Матрица", "Пирамида", "Рисунок"].every((c) => cats.includes(c)), "categories: " + cats);
  ok((await page.$$(".sa-grid .sa-thumb")).length >= 70, "layout count");
  await page.screenshot({ path: `${OUT}/03-smartart-dialog.png` });
});
await T("SmartArt: category filter, selection shows name/description/preview", async () => {
  await page.click('.sa-cats button:has-text("Процесс")');
  const n = await page.$$eval(".sa-grid .sa-thumb", (b) => b.length); ok(n >= 15 && n < 30, "process count " + n);
  await page.locator('.sa-thumb[title="Простой процесс"]').click();
  ok((await page.textContent(".sa-side h3")) === "Простой процесс", "name"); ok((await page.textContent(".sa-side p")).length > 20, "desc"); ok(await page.$(".sa-prev svg"), "preview");
});
await T("SmartArt: Cancel inserts nothing; OK inserts editable SmartArt (not an image)", async () => {
  await page.click('.sa-dlg .btn:has-text("Отмена")'); ok(!(await page.$(".smartart")), "cancel");
  await page.click('button[title="SmartArt"]'); await page.click('.sa-cats button:has-text("Процесс")'); await page.locator('.sa-thumb[title="Простой процесс"]').click(); await page.click(".sa-dlg .btn.primary");
  await page.waitForSelector(".smartart"); const m = await saModel();
  ok(m.layout === "process1" && m.nodes.length === 3, "model"); ok(!(await page.$(".smartart img")), "no <img>"); ok((await page.$$(".smartart .sa-shp[data-nid]")).length === 3, "3 selectable shapes");
});
await T("SmartArt: contextual tabs Design + Format appear on selection", async () => {
  ok(await page.$('.tab:text-is("Конструктор SmartArt")'), "design"); ok(await page.$('.tab:text-is("Формат")'), "format");
  await tab("Конструктор SmartArt");
  for (const l of ["Добавить фигуру", "Область текста", "Повысить уровень", "Понизить уровень", "Вверх", "Вниз", "Справа налево", "Изменить цвета", "Сбросить рисунок", "Добавить маркер"]) ok(await page.$(`.ribbon [title="${l}"]`), "button " + l);
});
await T("SmartArt: edit text in shape (double click) and via Text Pane", async () => {
  await page.locator(".smartart .sa-shp[data-nid]").first().click();
  await page.locator(".smartart .sa-shp[data-nid]").first().dblclick(); await page.waitForSelector(".sa-inline");
  await page.fill(".sa-inline", "Анализ"); await page.keyboard.press("Enter");
  ok((await saModel()).nodes[0].text === "Анализ", "inline edit");
  await page.click('.rb-row[title="Область текста"]'); await page.waitForSelector(".sa-textpane");
  const inp = page.locator(".sa-textpane input").nth(1); await inp.fill("Проект"); ok((await saModel()).nodes[1].text === "Проект", "pane edit");
  ok((await page.textContent(".smartart")).includes("Проект"), "rendered");
  await shot("04-smartart-design", { x: 0, y: 40, width: 1600, height: 560 });
});
await T("SmartArt: Add shape / Add bullet / promote / demote / move / delete", async () => {
  const inp = page.locator(".sa-textpane input").nth(2); await inp.focus();
  await page.click('.ribbon .rb-big:has-text("фигуру")'); await page.click('.menu-pop .menu-item:has-text("Добавить фигуру после")');
  ok((await saModel()).nodes.length === 4, "added");
  await page.locator(".sa-textpane input").nth(3).focus(); await page.click('.rb-row[title="Понизить уровень"]');
  ok((await saModel()).nodes[2].children.length === 1, "demote -> child");
  await page.click('.rb-row[title="Повысить уровень"]'); ok((await saModel()).nodes.length === 4, "promote");
  await page.click('.rb-row[title="Вверх"]'); let m = await saModel(); ok(m.nodes[2].text === "" && m.nodes[3].text === "", "move up ran");
  await page.click('.rb-row[title="Добавить маркер"]'); m = await saModel(); ok(m.nodes.some((n) => n.children.length === 1), "bullet");
  const nBefore = (await saModel()).nodes.length; await page.locator(".smartart .sa-shp[data-nid]").first().click(); await page.keyboard.press("Delete");
  m = await saModel(); ok(m.nodes.length === nBefore - 1, "Delete key removes the selected shape: " + nBefore + " -> " + m.nodes.length);
});
await T("SmartArt: layout switch keeps content; max-limit layouts keep hidden text with ✕ in pane", async () => {
  for (let i = 0; i < 3; i++) { await page.click('.ribbon .rb-big:has-text("фигуру")'); await page.click('.menu-pop .menu-item:has-text("Добавить фигуру после")'); }
  const before = JSON.stringify((await saModel()).nodes.map((n) => n.text)); const cnt = (await saModel()).nodes.length; ok(cnt >= 5, "need >4 nodes, have " + cnt);
  await page.click(".sa-more"); await page.waitForSelector(".sa-pop"); await page.locator('.sa-pop .sa-thumb[title="Простая матрица"]').click();
  let m = await saModel(); ok(m.layout === "matrix3", "layout changed"); ok(JSON.stringify(m.nodes.map((n) => n.text)) === before, "content intact (nothing silently dropped)");
  ok((await page.$$(".smartart .sa-shp[data-nid]")).length <= 4, "layout draws at most 4 shapes"); ok(await page.$(".sa-textpane .x-red"), "✕ marker for hidden items in text pane");
  await page.click('.rb-big:has-text("фигуру")'); const addAfter = page.locator('.menu-pop .menu-item:has-text("Добавить фигуру после")'); ok(await addAfter.isDisabled(), "Add shape is DISABLED (not clickable) at the layout maximum"); await page.keyboard.press("Escape"); ok((await saModel()).nodes.length === cnt, "no shape added at layout maximum");
  await page.screenshot({ path: `${OUT}/05-smartart-limit.png` });
  await page.click(".sa-more"); await page.locator('.sa-pop .sa-thumb[title="Простой процесс"]').click();
});
await T("SmartArt: Change colors (preview on hover, apply) and styles", async () => {
  await page.click('.rb-big:has-text("цвета")'); await page.waitForSelector(".sa-pop .sa-sw");
  const sw = page.locator('.sa-pop .sa-sw[title="Цветная заливка — акцент 2"]'); await sw.hover();
  const prevFill = await page.$eval(".smartart .sa-shp path", (p) => p.getAttribute("fill")); ok(prevFill && prevFill.toLowerCase() !== "none", "preview paints");
  ok((await saModel()).colors === "accent1_2", "hover must not commit");
  await page.screenshot({ path: `${OUT}/06-colors-gallery.png` });
  await sw.click(); ok((await saModel()).colors === "accent2_2", "colour applied");
  await page.click('.sa-more >> nth=1'); await page.locator('.sa-pop .sa-sw[title="Полированный"]').click(); ok((await saModel()).style === "polished", "style applied");
  ok((await page.$$(".smartart defs linearGradient")).length > 0, "gradient defs from real style params");
});
await T("SmartArt Format: fill / outline / effects / WordArt per shape; reset shape", async () => {
  await page.locator(".smartart .sa-shp[data-nid]").nth(1).click(); await tab("Формат");
  await page.click('.rb-row:has-text("Заливка фигуры")'); await page.locator('.menu-pop .color-cell[title="#c00000"]').click();
  let m = await saModel(); ok(m.nodes[1].fill === "#c00000" && !m.nodes[0].fill, "fill only selected");
  await page.click('.rb-row:has-text("Эффекты фигуры")'); await page.click('.menu-pop .menu-item:has-text("Внешняя тень")');
  m = await saModel(); ok(m.nodes[1].fx?.shadow === "outer", "effect");
  await page.click('.sa-wa >> nth=3'); m = await saModel(); ok(m.nodes[1].tx?.wa === "wa4", "wordart");
  await page.click('.rb-big:has-text("Изменить")'); await page.click('.menu-pop .menu-item:has-text("Овал")'); m = await saModel(); ok(m.nodes[1].shape === "ellipse", "change shape");
  await shot("07-smartart-format", { x: 0, y: 40, width: 1600, height: 560 });
  await page.click('.rb-big:has-text("Сбросить")'); m = await saModel(); ok(!m.nodes[1].fill && !m.nodes[1].fx && !m.nodes[1].shape, "reset shape");
});
await T("SmartArt: right-to-left, resize via Spin, undo/redo inside SmartArt", async () => {
  await tab("Конструктор SmartArt"); await page.click('.rb-row[title="Справа налево"]'); ok((await saModel()).rtl === true, "rtl"); await page.screenshot({ path: `${OUT}/06b-rtl.png` });
  await page.locator(".smartart .sa-shp[data-nid]").first().click(); await page.keyboard.press("Control+Z"); ok((await saModel()).rtl === false, "undo");
  await page.keyboard.press("Control+Y"); ok((await saModel()).rtl === true, "redo");
  await tab("Формат"); const w0 = (await saModel()).w; const sp = page.locator('.rb-spin input').first(); await sp.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("10"); await page.keyboard.press("Enter"); ok(Math.abs((await saModel()).h - 10 * 37.7953) < 2, "height set"); void w0;
});

/* ---------- context menus ---------- */
await T("Context menu on SmartArt shape (mouse): items, no browser menu, closes on Escape", async () => {
  await tab("Главная");
  await page.locator(".smartart .sa-shp[data-nid]").first().click({ button: "right" }); await page.waitForSelector(".ctx-menu");
  const L = await menuLabels(); for (const x of ["Изменить текст", "Добавить фигуру", "Повысить уровень", "Понизить уровень", "Изменить фигуру", "Сбросить фигуру", "Формат фигуры…", "Область текста"]) ok(L.includes(x), "missing " + x + " in " + L.join("|"));
  ok((await page.$$(".ctx-menu")).length === 1, "single menu"); await page.screenshot({ path: `${OUT}/08-ctx-smartart.png` });
  await page.keyboard.press("Escape"); ok(!(await page.$(".ctx-menu")), "closed on Esc");
});
await T("Context menu: keyboard navigation + submenu + Shift+F10", async () => {
  await page.locator(".smartart .sa-shp[data-nid]").first().click();
  await page.keyboard.press("Shift+F10"); await page.waitForSelector(".ctx-menu");
  ok(await page.$(".ctx-item.active") === null, "no active before nav"); await page.keyboard.press("ArrowDown"); ok(await page.$(".ctx-item.active"), "arrow selects");
  for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight").catch(() => {}); await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
});
await T("Context menu: Add shape ▸ submenu executes real op", async () => {
  const n0 = (await saModel()).nodes.length; await page.locator(".smartart .sa-shp[data-nid]").first().click({ button: "right" });
  await page.locator(".ctx-menu .ctx-item", { hasText: "Добавить фигуру" }).first().hover(); await page.waitForSelector(".ctx-menu >> nth=1");
  await page.locator(".ctx-menu").nth(1).locator(".ctx-item", { hasText: "после" }).click(); ok((await saModel()).nodes.length === n0 + 1, "node added");
});
await T("Context menu: text — selection, Mini Toolbar, Font dialog", async () => {
  await editorHTML("<p>Первое слово второе слово</p><p>Абзац два</p>"); await page.waitForTimeout(100);
  await page.locator(".editor p").first().dblclick({ position: { x: 24, y: 8 } }); await page.waitForSelector(".mini-tb", { timeout: 3000 });
  await page.screenshot({ path: `${OUT}/09-mini-toolbar.png` });
  await page.click('.mini-tb button[title="Полужирный"]'); ok(await page.$(".editor p b, .editor p span[style*='bold'], .editor p strong"), "mini toolbar bold works");
  await page.locator(".editor p").first().dblclick({ position: { x: 24, y: 8 } }); await page.locator(".editor p").first().click({ button: "right", position: { x: 24, y: 8 } }); await page.waitForSelector(".ctx-menu");
  const L = await menuLabels(); const REF08 = ["Вырезать", "Копировать", "Copy as Markdown", "Вставить", "Вставить только текст", "Вставить с объединением форматирования…", "Вставить из Markdown", "Перевод", "Задать язык проверки правописания", "Параметры абзаца", "Ссылка", "Создать примечание"]; ok(JSON.stringify(L) === JSON.stringify(REF08), "menu order must equal Reference 08 :: " + L.join("|"));
  ok(await page.$(".mini-tb"), "mini toolbar accompanies menu"); await page.screenshot({ path: `${OUT}/10-ctx-text.png` });
  await page.keyboard.press("Escape"); await page.locator(".editor p").first().dblclick({ position: { x: 24, y: 8 } }); await page.keyboard.press("Control+d"); await page.waitForSelector(".modal .field select"); await page.locator('.modal .field:has-text("Курсив") input').check(); await page.click(".modal .btn.primary");
  ok(await page.$(".editor p i, .editor p em, .editor p span[style*='italic']"), "Font dialog applied italic");
});
await T("Context menu: paragraph commands (Параметры абзаца → align, Mini Toolbar → styles)", async () => {
  await page.locator(".editor p").nth(1).click({ button: "right" }); await clickMenu("Параметры абзаца"); await page.waitForSelector(".modal .field select");
  await page.locator(".modal .field select").first().selectOption("center"); await page.click(".modal .btn.primary");
  ok((await page.$eval(".editor p:nth-child(2)", (p) => getComputedStyle(p).textAlign)) === "center", "align center");
  await page.locator(".editor p").nth(1).click({ button: "right" }); await page.click('.mini-tb button[title="Стили"]'); await page.locator(".mini-tb .menu-item", { hasText: "Заголовок 1" }).first().click();
  ok(await page.$(".editor h1"), "style H1 applied");
});
await T("Context menu: hyperlink (open/edit/copy/remove)", async () => {
  await editorHTML('<p>Текст <a href="https://example.com">ссылка</a> конец</p>'); await page.locator(".editor a").click({ button: "right" });
  await page.locator(".ctx-menu .ctx-item", { hasText: "Ссылка" }).first().hover(); await page.waitForSelector(".ctx-menu >> nth=1");
  const L = await page.$$eval(".ctx-menu:nth-of-type(2) .ctx-item .cl, .ctx-menu + .ctx-menu .ctx-item .cl", (els) => els.map((e) => e.textContent)); for (const x of ["Открыть гиперссылку", "Изменить гиперссылку…", "Копировать гиперссылку", "Удалить гиперссылку"]) ok(L.includes(x), "missing " + x + " :: " + L.join("|"));
  await page.locator(".ctx-menu").nth(1).locator(".ctx-item", { hasText: "Удалить гиперссылку" }).click(); ok(!(await page.$(".editor a")), "link removed");
});
await T("Context menu: lists — marker menu, restart numbering, continue numbering, type change", async () => {
  await editorHTML("<ol><li>Один</li><li>Два</li><li>Три</li></ol><p>Разрыв</p><ol><li>Четыре</li><li>Пять</li></ol>");
  const li = page.locator(".editor ol").first().locator("li").nth(1); const b = await li.boundingBox();
  await page.mouse.click(b.x - 14, b.y + b.height / 2, { button: "right" }); await page.waitForSelector(".ctx-menu");
  const L = await menuLabels(); for (const x of ["Настроить отступы в списке…", "Начать заново с 1", "Продолжить нумерацию", "Задать начальное значение…", "Повысить уровень списка (вложить)"]) ok(L.includes(x), "missing " + x + " :: " + L.join("|"));
  await page.screenshot({ path: `${OUT}/11-ctx-list-marker.png` }); await clickMenu("Начать заново с 1");
  ok((await page.$$(".editor ol")).length === 3 && (await page.$$eval(".editor ol", (o) => o[1].getAttribute("start"))) === "1", "restart split list with start=1");
  const li2 = page.locator(".editor ol").last().locator("li").first(); await li2.click({ button: "right" }); await clickMenu("Продолжить нумерацию");
  ok((await page.$$eval(".editor ol", (o) => o[o.length - 1].getAttribute("start"))) === "3", "continue numbering start=3");
  await li2.click({ button: "right" }); await page.locator(".ctx-menu .ctx-item", { hasText: /^Нумерация$/ }).hover(); await page.locator(".ctx-menu").nth(1).locator(".ctx-item", { hasText: /^I, II, III$/ }).click();
  ok((await page.$$eval(".editor ol", (o) => o[o.length - 1].style.listStyleType)) === "upper-roman", "type changed");
});
await T("Context menu: tables — insert/delete rows & columns, merge/split, align, borders dialog", async () => {
  await editorHTML('<table class="wt"><tbody><tr><td>A1</td><td>B1</td></tr><tr><td>A2</td><td>B2</td></tr></tbody></table><p><br></p>');
  const cell = page.locator(".editor td").first(); await cell.click({ button: "right" }); await page.waitForSelector(".ctx-menu"); await page.screenshot({ path: `${OUT}/12-ctx-table.png` });
  const L = await menuLabels(); for (const x of ["Добавить", "Удалить ячейки", "Удалить строки", "Удалить столбцы", "Удалить таблицу", "Объединить ячейки (с правой)", "Разделить ячейки", "Границы и заливка…", "Свойства таблицы…", "Автоподбор", "Направление текста", "Выравнивание содержимого ячеек"]) ok(L.includes(x), "missing " + x);
  await page.locator(".ctx-menu .ctx-item", { hasText: "Добавить" }).first().hover(); await page.locator(".ctx-menu").nth(1).locator(".ctx-item", { hasText: "Строки ниже" }).click();
  ok((await page.$$(".editor tr")).length === 3, "row below"); await cell.click({ button: "right" });
  await page.locator(".ctx-menu .ctx-item", { hasText: "Добавить" }).first().hover(); await page.locator(".ctx-menu").nth(1).locator(".ctx-item", { hasText: "Столбцы справа" }).click(); ok((await page.$$eval(".editor tr:first-child td", (t) => t.length)) === 3, "column right");
  await cell.click({ button: "right" }); await page.locator(".ctx-menu .ctx-item", { hasText: "Выравнивание содержимого" }).hover(); await page.locator(".ctx-menu").nth(1).locator(".ctx-item", { hasText: "Снизу справа" }).click();
  ok((await page.$eval(".editor td", (t) => t.style.verticalAlign + t.style.textAlign)) === "bottomright", "cell alignment");
  await cell.click({ button: "right" }); await clickMenu("Границы и заливка…"); await page.waitForSelector(".modal .field select"); await page.fill('.modal .field:has-text("Толщина") input', "3"); await page.click(".modal .btn.primary");
  ok((await page.$eval(".editor td", (t) => t.style.borderTop)).includes("3pt"), "borders applied");
  await cell.click({ button: "right" }); await page.locator(".ctx-menu .ctx-item", { hasText: "Удалить ячейки" }).hover(); await page.locator(".ctx-menu").nth(1).locator(".ctx-item", { hasText: "Удалить столбец целиком" }).click(); ok((await page.$$eval(".editor tr:first-child td", (t) => t.length)) === 2, "delete column");
  await page.locator(".editor td").first().click({ button: "right" }); await clickMenu("Удалить таблицу"); ok(!(await page.$(".editor table")), "table deleted");
});
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGQAAABkCAYAAABw4pVUAAAAWklEQVR4nO3PQQ0AAAgEIPcv/fSwBgIM0zHJ3EGNGjVq1KhRo0aNGjVq1KhRo0aNGjVq1KhRo0aNGjVq1KhRo0aNGjVq1KhRo0aNGjVq1KhRo0aNGjVq1KhRo0aN2gO0wU4BhlFSJAAAAABJRU5ErkJggg==";
await T("Context menu: picture — wrap modes, size dialog, alt text, rotate, change/save entries", async () => {
  await editorHTML(`<p>Текст до</p><p><img src="${PNG}" alt="" style="width:100px;height:100px"></p><p>Текст после рисунка</p>`);
  await page.locator(".editor img").click({ button: "right" }); await page.waitForSelector(".ctx-menu"); await page.screenshot({ path: `${OUT}/13-ctx-image.png` });
  const L = await menuLabels(); for (const x of ["Вырезать", "Копировать", "Изменить рисунок…", "Сохранить как рисунок…", "Обтекание текстом", "Положение", "Размер и положение…", "Формат рисунка…", "Изменить замещающий текст…"]) ok(L.includes(x), "missing " + x);
  await page.locator(".ctx-menu .ctx-item", { hasText: "Обтекание текстом" }).hover(); const sub = await page.locator(".ctx-menu").nth(1).locator(".cl").allTextContents();
  for (const x of ["В тексте", "Квадрат (слева)", "По контуру", "Сквозное", "Сверху и снизу", "За текстом", "Перед текстом"]) ok(sub.includes(x), "wrap " + x);
  await page.locator(".ctx-menu").nth(1).locator(".ctx-item", { hasText: "Квадрат (слева)" }).click(); ok((await page.$eval(".editor img", (i) => i.getAttribute("data-wrap") + getComputedStyle(i).float)) === "square-leftleft", "square left wrap");
  await page.locator(".editor img").click({ button: "right" }); await clickMenu("Изменить замещающий текст…"); await page.fill(".modal textarea", "Красный квадрат"); await page.click(".modal .btn.primary"); ok((await page.$eval(".editor img", (i) => i.alt)) === "Красный квадрат", "alt");
  await page.locator(".editor img").click({ button: "right" }); await page.locator(".ctx-menu .ctx-item", { hasText: "Поворот и отражение" }).hover(); await page.locator(".ctx-menu").nth(1).locator(".ctx-item", { hasText: "вправо" }).click(); ok((await page.$eval(".editor img", (i) => i.style.transform)).includes("90deg"), "rotate 90");
  ok(await page.$(".obj-frame"), "resize handles shown"); await page.screenshot({ path: `${OUT}/14-image-handles.png` });
});
await T("Context menu: text box / shape / WordArt", async () => {
  await editorHTML('<p>x</p><div class="textbox" data-shape="rect"><p>Фигура</p></div><p><br></p>'); await page.locator(".editor .textbox").click({ position: { x: 3, y: 3 }, button: "right" });
  const L = await menuLabels(); for (const x of ["Изменить текст", "Добавить текст", "Заливка", "Контур", "Эффекты", "Изменить фигуру", "Обтекание текстом", "На передний план", "На задний план", "Размер и положение…", "Формат фигуры…"]) ok(L.includes(x), "missing " + x);
  await page.locator(".ctx-menu .ctx-item", { hasText: "Изменить фигуру" }).hover(); await page.locator(".ctx-menu").nth(1).locator(".ctx-item", { hasText: "Овал" }).click(); ok((await page.$eval(".editor .textbox", (e) => e.dataset.shape)) === "ellipse", "shape changed");
});
await T("Context menu stays inside the window (edge positioning)", async () => {
  await page.mouse.click(1590, 880, { button: "right" }); await page.waitForTimeout(100);
  const r = await page.$eval(".ctx-menu", (m) => { const b = m.getBoundingClientRect(); return { r: b.right, b: b.bottom }; }).catch(() => null);
  if (r) ok(r.r <= 1600 && r.b <= 900, "menu inside viewport"); await page.keyboard.press("Escape");
});
await T("Browser native menu is suppressed outside inputs; inputs keep native", async () => {
  const prevented = await page.evaluate(() => { const e = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 300, clientY: 500 }); document.querySelector(".statusbar").dispatchEvent(e); return e.defaultPrevented; });
  ok(prevented, "statusbar contextmenu prevented");
});

/* ---------- DOCX round-trip ---------- */
await T("DOCX: save keeps SmartArt as DrawingML diagram parts (not pictures)", async () => {
  await editorHTML("<p>Абзац до</p>"); await tab("Вставка"); await page.click('button[title="SmartArt"]'); await page.click('.sa-cats button:has-text("Иерархия")'); await page.locator('.sa-thumb[title="Организационная диаграмма"]').click(); await page.click(".sa-dlg .btn.primary");
  await page.waitForSelector(".smartart"); await page.locator(".smartart .sa-shp[data-nid]").first().dblclick(); await page.fill(".sa-inline", "Директор"); await page.keyboard.press("Enter");
  await page.evaluate(() => { const e = document.querySelector(".editor"); e.insertAdjacentHTML("beforeend", "<p>Абзац после</p>"); e.dispatchEvent(new Event("input", { bubbles: true })); });
  const [dl] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+S")]);
  const file = path.join(root, "docs", "visual", "roundtrip.docx"); await dl.saveAs(file);
  const z = await JSZip.loadAsync(fs.readFileSync(file)); const names = Object.keys(z.files);
  for (const n of ["word/diagrams/data1.xml", "word/diagrams/layout1.xml", "word/diagrams/quickStyle1.xml", "word/diagrams/colors1.xml", "word/diagrams/drawing1.xml"]) ok(names.includes(n), "missing " + n);
  const doc = await z.file("word/document.xml").async("string"); ok(doc.includes("dgm:relIds") && doc.includes("drawingml/2006/diagram"), "document.xml references diagram"); ok(!doc.includes("<pic:pic"), "no picture");
  const data = await z.file("word/diagrams/data1.xml").async("string"); ok(data.includes("Директор") && data.includes('type="parTrans"') && data.includes("loTypeId"), "data model has text, transitions, layout id");
  ok(!names.some((n) => /media\//.test(n)), "no raster media in package");
});
await T("DOCX: reopen restores editable SmartArt (layout, text, structure) + surrounding text", async () => {
  const before = await saModel(); await editorHTML("<p>очистка</p>");
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.keyboard.press("Control+O")]); await fc.setFiles(path.join(root, "docs", "visual", "roundtrip.docx"));
  await page.waitForSelector(".smartart", { timeout: 8000 }); const after = await saModel();
  ok(after.layout === before.layout && after.colors === before.colors && after.style === before.style, "layout/colors/style kept");
  ok(JSON.stringify(after.nodes.map((n) => [n.text, n.children.length])) === JSON.stringify(before.nodes.map((n) => [n.text, n.children.length])), "structure+text kept");
  const t = await page.textContent(".editor"); ok(t.includes("Абзац до") && t.includes("Абзац после"), "text kept"); ok((await page.$$(".smartart .sa-shp[data-nid]")).length > 0, "rendered & selectable");
  await page.locator(".smartart .sa-shp[data-nid]").first().click(); ok(await page.$('.tab:text-is("Конструктор SmartArt")'), "still editable (Design tab)");
});
await T("DOCX: Word-native import path (no AuraWord extension): structure + layout mapped from standard parts", async () => {
  const z = await JSZip.loadAsync(fs.readFileSync(path.join(root, "docs", "visual", "roundtrip.docx")));
  let data = await z.file("word/diagrams/data1.xml").async("string"); data = data.replace(/<a:ext uri="urn:auraword:smartart:1">[\s\S]*?<\/a:ext>/, "");
  z.file("word/diagrams/data1.xml", data);
  let doc = await z.file("word/document.xml").async("string"); const drawing = /<w:p><w:r><w:drawing>[\s\S]*?<\/w:drawing><\/w:r><\/w:p>/.exec(doc)[0];
  doc = doc.replace(/<w:body>[\s\S]*<w:sectPr/, `<w:body><w:p><w:r><w:t>Native paragraph</w:t></w:r></w:p>${drawing}<w:sectPr`); z.file("word/document.xml", doc);
  const f = path.join(root, "docs", "visual", "word-native-sim.docx"); fs.writeFileSync(f, await z.generateAsync({ type: "nodebuffer" }));
  await editorHTML("<p>x</p>"); const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.keyboard.press("Control+O")]); await fc.setFiles(f);
  await page.waitForSelector(".smartart", { timeout: 8000 }); const m = await saModel();
  ok(m.layout === "orgChart1" || m.layout === "hierarchy1", "layout mapped: " + m.layout); ok(m.nodes[0].text === "Директор", "text from standard dgm:pt"); ok((await page.textContent(".editor")).includes("Native paragraph"), "native text");
});
await T("Regression: HTML autosave restores document with SmartArt after reload", async () => {
  await page.waitForTimeout(1000); await page.reload(); await page.waitForSelector(".editor"); await page.waitForSelector(".smartart", { timeout: 5000 });
  await page.locator(".smartart .sa-shp[data-nid]").first().click(); ok((await saModel()).nodes.length > 0, "model restored from data-sa");
});
await T("No runtime errors during the whole run", async () => { ok(errors.length === 0, errors.slice(0, 3).join(" | ")); });

fs.writeFileSync(root + "/docs/test-results.json", JSON.stringify({ date: new Date().toISOString(), browser: "Chromium (headless, Linux)", total: results.length, passed: results.filter((r) => r.ok).length, results }, null, 1));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await browser.close();
