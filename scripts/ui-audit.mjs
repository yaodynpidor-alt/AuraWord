// AuraWord button/UI audit: geometry metrics + functional checks + screenshots.
// usage: (vite preview on :4173)  node scripts/ui-audit.mjs [outDir]
// Fixed conditions: 1919x1079 viewport, DPR 1, ru-RU, bundled stand-in font (Open Sans, font-stretch 96%) for Segoe UI.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const out = process.argv[2] || "docs/button-audit";
fs.mkdirSync(out, { recursive: true });
const URL = process.env.URL || "http://localhost:4173/";
const FD = path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts");
const fontCss =
  ["Segoe UI", "Segoe UI Variable Text"].map((n) => `@font-face{font-family:"${n}";font-weight:300 800;font-stretch:75% 100%;src:url(data:font/ttf;base64,${fs.readFileSync(path.join(FD, "OpenSans-var.ttf")).toString("base64")})} `).join("") +
  "body,button,input,select{font-stretch:96%}";

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1919, height: 1079 }, deviceScaleFactor: 1, locale: "ru-RU" });
await ctx.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push("console.error: " + m.text()); });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
await page.goto(URL);
await page.addStyleTag({ content: fontCss });
await page.evaluate(() => document.fonts.ready);
await page.waitForSelector(".ribbon");

const results = []; // {area, name, ok, detail}
const check = (area, name, ok, detail = "") => results.push({ area, name, ok: !!ok, detail });
const ribbonClip = { x: 0, y: 40, width: 1919, height: 150 };
const goTab = async (t) => { await page.click(`.tab:text-is("${t}")`); await page.waitForTimeout(120); await page.mouse.move(1500, 800); };

/* ---------------- geometry metrics (runs in the page) ---------------- */
const measure = () => {
  const R = (e) => e.getBoundingClientRect();
  const rb = R(document.querySelector(".ribbon"));
  const rel = (v) => +(v - rb.top).toFixed(2);
  const issues = [];
  const stats = { bigIconY: [], bigLine1Y: [], rowIconY: [], groupLabelY: [] };
  const inkCentre = (svg) => {
    // centre of the drawn glyph (union of path bboxes) in screen px: the *optical* centre, not the SVG box centre
    const r = R(svg), k = r.width / 20;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    svg.querySelectorAll("path").forEach((p) => { const b = p.getBBox(); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); });
    return { x: r.left + ((x0 + x1) / 2) * k, y: r.top + ((y0 + y1) / 2) * k };
  };
  document.querySelectorAll(".rb-group").forEach((g) => {
    const gname = g.getAttribute("aria-label");
    const gr = R(g);
    const lab = g.querySelector(".rb-group-label span");
    const lr = R(lab);
    stats.groupLabelY.push(rel(lr.top + lr.height / 2));
    const items = [...g.querySelectorAll(".rb-big,.rb-bigsplit,.rb-sq,.rb-row,.rb-combo,.rb-select,.rb-spin,.style-card,.style-more")];
    items.forEach((b, i) => {
      const r = R(b);
      const nm = (b.title || b.textContent || b.className).trim().slice(0, 28);
      const where = `${gname} › ${nm}`;
      if (r.width === 0 || r.height === 0) return;
      if (r.left < gr.left - 0.5 || r.right > gr.right + 0.5) issues.push(`${where}: outside group horizontally (${(r.left - gr.left).toFixed(1)}, ${(gr.right - r.right).toFixed(1)})`);
      if (r.top < rb.top + 2 || r.bottom > rb.bottom - 2) issues.push(`${where}: outside ribbon vertically`);
      const txt = b.querySelector(".rb-row-lbl,.rb-big-lbl");
      if (txt) { const t = R(txt); if (t.bottom > lr.top + 1) issues.push(`${where}: text collides with group label (${(t.bottom - lr.top).toFixed(1)}px)`); }
      b.querySelectorAll(".rb-combo-txt,.rb-size-input").forEach((c) => { if (c.scrollWidth > c.clientWidth + 1) issues.push(`${where}: text clipped (${c.scrollWidth}>${c.clientWidth})`); });
      if (b.matches(".rb-select") && b.scrollWidth > b.clientWidth + 1) issues.push(`${where}: select text clipped`);
      for (let j = i + 1; j < items.length; j++) {
        const o = items[j]; if (o.contains(b) || b.contains(o)) continue;
        const q = R(o);
        const w = Math.min(r.right, q.right) - Math.max(r.left, q.left), h = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
        if (w > 1.5 && h > 1.5) issues.push(`${where}: overlaps «${(o.title || o.textContent).trim().slice(0, 20)}» (${w.toFixed(1)}x${h.toFixed(1)})`);
      }
      const svgDirect = b.matches(".rb-sq:not(.rb-drop)") ? b.querySelector(":scope > svg") : null;
      if (svgDirect && !b.querySelector(".color-bar")) {
        const c = inkCentre(svgDirect), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        if (Math.abs(c.x - cx) > 1.25 || Math.abs(c.y - cy) > 1.25) issues.push(`${where}: icon ink off-centre by (${(c.x - cx).toFixed(1)}, ${(c.y - cy).toFixed(1)})`);
      }
      if (b.matches(".rb-big,.rb-bigsplit")) {
        const svg = b.querySelector(".rb-big-ic svg");
        const c = inkCentre(svg), cx = r.left + r.width / 2;
        if (Math.abs(c.x - cx) > 1.25) issues.push(`${where}: big icon ink off-centre x by ${(c.x - cx).toFixed(1)}`);
        stats.bigIconY.push(rel(c.y));
        const lr1 = R(b.querySelector(".rb-big-line")); stats.bigLine1Y.push(rel(lr1.top + lr1.height / 2));
        const lb = R(b.querySelector(".rb-big-lbl"));
        if (lb.height > 33 && !b.matches(".rb-bigsplit")) issues.push(`${where}: label ${Math.round(lb.height / 16)} lines (chevron wrapped?)`);
        if (Math.abs(lb.left + lb.width / 2 - (r.left + r.width / 2)) > 1) issues.push(`${where}: label not centred`);
      }
      if (b.matches(".rb-row")) {
        const ic = R(b.querySelector(".rb-row-ic")), lbl = R(b.querySelector(".rb-row-lbl"));
        stats.rowIconY.push([rel(ic.top + ic.height / 2), +(ic.left - r.left).toFixed(1), +(lbl.left - r.left).toFixed(1)]);
        if (Math.abs(ic.top + ic.height / 2 - (lbl.top + lbl.height / 2)) > 1) issues.push(`${where}: row icon/label vertical mismatch`);
      }
    });
  });
  const spread = (a) => (a.length ? +(Math.max(...a) - Math.min(...a)).toFixed(2) : 0);
  if (spread(stats.bigIconY) > 1.5) issues.push(`big-icon centre Y spread ${spread(stats.bigIconY)}px (${[...new Set(stats.bigIconY.map(Math.round))]})`);
  if (spread(stats.bigLine1Y) > 0.6) issues.push(`big-label first-line Y spread ${spread(stats.bigLine1Y)}px`);
  if (spread(stats.groupLabelY) > 0.6) issues.push(`group-label Y spread ${spread(stats.groupLabelY)}px`);
  const body = document.querySelector(".ribbon-body");
  return { issues, overflowX: body.scrollWidth > body.clientWidth + 1, bigIconY: stats.bigIconY.map(Math.round), bigLine1Y: [...new Set(stats.bigLine1Y.map((v) => Math.round(v * 2) / 2))], rowIconY: stats.rowIconY, groupLabelY: [...new Set(stats.groupLabelY.map((v) => Math.round(v * 2) / 2))], groups: document.querySelectorAll(".rb-group").length };
};

const tabs = [["Главная", "home"], ["Вставка", "insert"], ["Макет", "layout"], ["Ссылки", "references"], ["Рецензирование", "review"], ["Вид", "view"], ["Справка", "help"]];
const geo = {};
for (const [t, slug] of tabs) {
  await goTab(t);
  const m = await page.evaluate(measure);
  geo[slug] = m;
  check("geometry", `${t}: no geometry issues`, m.issues.length === 0, m.issues.join(" ; "));
  check("geometry", `${t}: ribbon fits width (no horizontal scroll)`, !m.overflowX);
  await page.screenshot({ path: `${out}/tab-${slug}.png`, clip: ribbonClip });
}

/* ---------------- context tabs ---------------- */
await goTab("Вставка");
await page.click(".editor");
await page.click('.rb-big:has-text("Таблица")');
await page.locator(".tp-cell").nth(22).click();
await page.waitForTimeout(150);
await page.locator(".editor td").first().click();
await page.waitForTimeout(250);
const hasTable = (await page.locator('.tab.ctx:text-is("Таблица")').count()) > 0;
check("tabs", "context tab «Таблица» appears with cursor in table", hasTable);
if (hasTable) {
  await goTab("Таблица");
  const m = await page.evaluate(measure); geo.table = m;
  check("geometry", "Таблица: no geometry issues", m.issues.length === 0, m.issues.join(" ; "));
  await page.screenshot({ path: `${out}/tab-context-table.png`, clip: ribbonClip });
  const rows0 = await page.locator(".editor tr").count();
  await page.click('.rb-row:has-text("Вставить строку ниже")');
  check("function", "Таблица › Вставить строку ниже adds a row", (await page.locator(".editor tr").count()) === rows0 + 1);
}
await page.evaluate(() => {
  const ed = document.querySelector(".editor");
  const img = document.createElement("img");
  img.src = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='80' height='50'><rect width='80' height='50' fill='%2390c0f0'/></svg>";
  img.style.width = "80px";
  ed.appendChild(img);
});
await page.locator(".editor img").first().click();
await page.waitForTimeout(250);
const hasImg = (await page.locator('.tab.ctx:text-is("Рисунок")').count()) > 0;
check("tabs", "context tab «Рисунок» appears when image selected", hasImg);
if (hasImg) {
  await goTab("Рисунок");
  const m = await page.evaluate(measure); geo.image = m;
  check("geometry", "Рисунок: no geometry issues", m.issues.length === 0, m.issues.join(" ; "));
  await page.screenshot({ path: `${out}/tab-context-image.png`, clip: ribbonClip });
}

/* ---------------- functional: Home ---------------- */
await goTab("Главная");
await page.click(".editor");
await page.keyboard.press("Control+A"); await page.keyboard.press("Delete");
await page.keyboard.type("Привет мир");
await page.keyboard.press("Control+A");
const html = () => page.evaluate(() => document.querySelector(".editor").innerHTML);
const btn = (title) => page.locator(`.rb-sq[title^="${title}"]`).first();
await btn("Полужирный").click();
check("function", "Ж (Bold) wraps selection", /<b>|font-weight|<strong>/.test(await html()));
check("state", "Ж shows is-active (selected) state", (await page.locator('.rb-sq[title^="Полужирный"].is-active').count()) === 1);
await btn("Курсив").click(); check("function", "К (Italic)", /<i>|<em>|italic/.test(await html()));
await btn("Подчеркнутый").click(); check("function", "Ч (Underline)", /<u>|underline/.test(await html()));
await btn("Зачеркнутый").click(); check("function", "abc (Strikethrough)", /<strike>|<s>|line-through/.test(await html()));
await btn("Подстрочный").click(); check("function", "x₂ (Subscript)", /<sub>|vertical-align: ?sub/.test(await html()));
await btn("Надстрочный").click(); check("function", "x² (Superscript)", /<sup>|vertical-align: ?super/.test(await html()));
await btn("Полужирный").click();
check("state", "Ж toggles off", (await page.locator('.rb-sq[title^="Полужирный"].is-active').count()) === 0);
await btn("По центру").click(); check("function", "Align center", /text-align: ?center/.test(await html()));
await page.locator('.rb-split-main[title="Маркеры"]').click(); check("function", "Bullets split main", /<ul/.test(await html()));
await btn("Отменить").click(); check("function", "Undo works", !(await html()).includes("<ul"));
await btn("Повторить").click(); check("function", "Redo works", (await html()).includes("<ul"));
await page.click('.rb-combo[title="Шрифт"]');
check("dropdown", "Font family list opens", (await page.locator(".menu-pop .menu-item").count()) > 5);
await page.locator(".menu-pop .menu-item").nth(2).click();
await page.keyboard.press("Escape");
await page.click(".editor"); await page.keyboard.press("Control+A");
const size = page.locator(".rb-size-input");
await size.click(); await size.fill("20"); await size.press("Enter");
check("function", "Font size input applies size", /font-size|<font/.test(await html()));
for (const [title, idx] of [["Цвет выделения текста", 6], ["Цвет шрифта", 3]]) {
  await page.click(".editor"); await page.keyboard.press("Control+A");
  await page.locator(`.rb-split:has(.rb-sq[title="${title}"]) .rb-chev`).click();
  const open = await page.locator(".menu-pop .color-cell").count();
  check("dropdown", `${title}: chevron opens palette`, open > 0);
  check("state", `${title}: chevron shows is-open`, (await page.locator(`.rb-split:has(.rb-sq[title="${title}"]) .rb-chev.is-open`).count()) === 1);
  if (open) await page.locator(".menu-pop .color-cell").nth(idx).click();
  await page.waitForTimeout(80);
}
check("function", "colour commands applied", /background|color/.test(await html()));
await page.locator(".rb-bigsplit-chev").first().click();
check("dropdown", "Вставить: chevron opens menu with «Вставить только текст»", (await page.locator('.menu-pop:has-text("Вставить только текст")').count()) === 1);
await page.keyboard.press("Escape");
await page.locator(".rb-bigsplit:has(.rb-bigsplit-main[title='Диктовать']) .rb-bigsplit-chev").click();
check("dropdown", "Диктовать: chevron opens language menu", (await page.locator('.menu-pop:has-text("Язык диктовки")').count()) === 1);
await page.keyboard.press("Escape");
await page.click(".editor"); await page.keyboard.press("Control+A");
await page.click('.rb-sq[title="Изменить регистр"]');
check("dropdown", "Регистр menu opens", (await page.locator('.menu-pop:has-text("ВСЕ ПРОПИСНЫЕ")').count()) === 1);
await page.locator('.menu-pop .menu-item:has-text("ВСЕ ПРОПИСНЫЕ")').click();
check("function", "Change case upper", /ПРИВЕТ МИР/.test(await page.evaluate(() => document.querySelector(".editor").textContent)));
await page.locator(".style-more").click();
check("dropdown", "Styles gallery opens", (await page.locator(".styles-menu .styles-row").count()) >= 5);
await page.screenshot({ path: `${out}/menu-styles.png`, clip: { x: 900, y: 40, width: 700, height: 600 } });
await page.keyboard.press("Escape");
await page.click('.rb-row:has-text("Найти")');
check("function", "Найти opens find pane", (await page.locator(".pane-left").count()) === 1);
await page.screenshot({ path: `${out}/pane-find.png`, clip: { x: 0, y: 85, width: 700, height: 500 } });
await page.locator(".pane-head .x").first().click();

/* ---------------- every dropdown trigger in every tab opens a menu ---------------- */
let totalDrop = 0; const failedDrop = [];
for (const [t] of tabs) {
  await goTab(t);
  const n = await page.locator('.ribbon [aria-expanded="false"]:not([disabled])').count();
  for (let i = 0; i < n; i++) {
    const el = page.locator('.ribbon [aria-expanded="false"]:not([disabled])').nth(0 + i);
    const label = ((await el.getAttribute("title")) || (await el.textContent()) || "?").trim().slice(0, 30);
    await el.click({ timeout: 2000 }).catch(() => {});
    const opened = (await page.locator(".menu-pop").count()) > 0;
    totalDrop++;
    if (!opened) failedDrop.push(`${t} › ${label}`);
    await page.keyboard.press("Escape");
    await page.mouse.click(1000, 700);
    await goTab(t);
  }
}
check("dropdown", `all ${totalDrop} ribbon dropdown triggers open a menu`, failedDrop.length === 0, failedDrop.join(", "));

/* ---------------- states screenshots ---------------- */
await goTab("Главная");
await page.click(".editor"); await page.keyboard.press("Control+A");
const state = async (name, clip) => page.screenshot({ path: `${out}/state-${name}.png`, clip });
const sqBox = await page.locator('.rb-sq[title^="Курсив"]').boundingBox();
const stateClip = { x: sqBox.x - 90, y: sqBox.y - 40, width: 360, height: 90 };
await page.mouse.move(sqBox.x + 14, sqBox.y + 13); await page.waitForTimeout(80); await state("hover-italic", stateClip);
await page.mouse.down(); await page.waitForTimeout(60); await state("pressed-italic", stateClip); await page.mouse.up();
await page.mouse.move(1500, 800);
await page.locator('.rb-sq[title^="Курсив"]').focus(); await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab"); await page.waitForTimeout(60); await state("focus-italic", stateClip);
const cutBox = await page.locator(".rb-row:has-text('Вырезать')").boundingBox();
await page.mouse.move(1500, 800);
await state("clipboard-group", { x: Math.max(0, cutBox.x - 120), y: cutBox.y - 30, width: 330, height: 110 });

/* ---------------- dialogs, status bar ---------------- */
await goTab("Вставка");
await page.click('.rb-big:has-text("Ссылка")');
await page.locator('.menu-item:has-text("Вставить ссылку")').click();
check("dialog", "Dialog opens with Отмена / primary buttons", (await page.locator(".modal .btn").count()) >= 2);
const dlg = await page.evaluate(() => [...document.querySelectorAll(".modal .btn")].map((b) => [Math.round(b.getBoundingClientRect().height), Math.round(b.scrollWidth - b.clientWidth)]));
check("dialog", "dialog buttons are 28px high, unclipped", dlg.every(([h, c]) => h === 28 && c <= 0), JSON.stringify(dlg));
await page.screenshot({ path: `${out}/dialog-link.png`, clip: { x: 700, y: 300, width: 520, height: 360 } });
await page.locator(".modal .btn", { hasText: "Отмена" }).click();
check("dialog", "dialog Отмена closes it", (await page.locator(".modal").count()) === 0);
const z0 = await page.locator(".sb-zoom").textContent();
await page.click('.sb-btn[title="Увеличить"]');
const z1 = await page.locator(".sb-zoom").textContent();
check("function", "status bar + changes zoom", z0 !== z1, `${z0} → ${z1}`);
await page.click('.sb-btn[title="Уменьшить"]');
await page.screenshot({ path: `${out}/statusbar.png`, clip: { x: 1000, y: 1049, width: 919, height: 30 } });
const sb = await page.evaluate(() => [...document.querySelectorAll(".statusbar button")].map((b) => { const r = b.getBoundingClientRect(); const s = b.querySelector("svg"); const sr = s && s.getBoundingClientRect(); return { t: b.title || b.textContent.trim(), h: Math.round(r.height), dy: sr ? +(sr.top + sr.height / 2 - (r.top + r.height / 2)).toFixed(1) : 0, dx: sr ? +(sr.left + sr.width / 2 - (r.left + r.width / 2)).toFixed(1) : 0 }; }));
check("geometry", "status bar buttons: icons centred", sb.filter((b) => b.t && b.t !== "По ширине" && (Math.abs(b.dy) > 1 || Math.abs(b.dx) > 1)).length === 0, JSON.stringify(sb));
await page.click('.tab:text-is("Файл")'); await page.waitForTimeout(100);
await page.screenshot({ path: `${out}/menu-file.png`, clip: { x: 0, y: 40, width: 420, height: 520 } });
await page.keyboard.press("Escape"); await page.mouse.click(1000, 700);
await page.click(".waffle"); await page.waitForTimeout(100);
await page.screenshot({ path: `${out}/menu-waffle.png`, clip: { x: 0, y: 40, width: 560, height: 520 } });
await page.keyboard.press("Escape"); await page.mouse.click(1000, 700);
await goTab("Макет");
await page.screenshot({ path: `${out}/full-layout.png` });

check("runtime", "no console errors / React errors / unknown icons", errors.length === 0, errors.join(" | "));

/* ---------------- report ---------------- */
const fail = results.filter((r) => !r.ok);
const md = [
  "# AuraWord UI audit (auto-generated by scripts/ui-audit.mjs)",
  "",
  `Viewport 1919x1079 @1x, ru-RU. Checks: ${results.length}, failed: ${fail.length}.`,
  "",
  "| Area | Check | Result | Detail |", "|---|---|---|---|",
  ...results.map((r) => `| ${r.area} | ${r.name} | ${r.ok ? "PASS" : "**FAIL**"} | ${r.ok ? "" : r.detail.replace(/\|/g, "/").slice(0, 700)} |`),
  "",
  "## Measured geometry (y relative to ribbon top; Reference: big icon ≈23, big label line 1 ≈50, group label ≈86)",
  ...Object.entries(geo).map(([k, v]) => `- **${k}**: groups ${v.groups}, big icon centre Y ${JSON.stringify([...new Set(v.bigIconY)])}, big label line-1 Y ${JSON.stringify(v.bigLine1Y)}, group label Y ${JSON.stringify(v.groupLabelY)}`),
].join("\n");
fs.writeFileSync(`${out}/ui-audit-report.md`, md);
console.log(md.split("\n").filter((l) => l.includes("FAIL") || l.startsWith("Viewport")).join("\n"));
await browser.close();
process.exit(fail.length ? 1 : 0);
