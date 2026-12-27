// Browser (Playwright/Chromium) test of SmartArt formatting UI against dist/index.html
import { chromium } from "playwright";
import fs from "node:fs";
const b = await chromium.launch({ args: ["--disable-gpu", "--no-zygote", "--single-process"] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
let fail = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fail++; console.log("FAIL", m); } };
await p.goto("file:///home/user/sandbox/dist/index.html"); await p.waitForTimeout(600);
const tab = async (t) => { await p.locator("button, [role=tab]", { hasText: new RegExp("^" + t + "$") }).first().click(); await p.waitForTimeout(150); };
const model = () => p.evaluate(() => JSON.parse(document.querySelector(".smartart").getAttribute("data-sa")));
const btn = (name) => p.locator(`button[title="${name}"], button[aria-label="${name}"], button:has-text("${name}")`).first();
await p.locator(".editor").first().click();
await tab("Вставка");
await p.locator("button", { hasText: /SmartArt/ }).first().click(); await p.waitForTimeout(300);
if (await p.locator(".sa-dlg .btn.primary").count()) await p.locator(".sa-dlg .btn.primary").click(); else { await p.locator(".sa-thumb").first().click(); }
await p.waitForTimeout(400);
ok(await p.locator(".smartart").count() === 1, "SmartArt inserted");
let m = await model(); const nShapes0 = m.nodes.length;
// Design tab: with whole graphic selected, level buttons are disabled
await tab("Конструктор SmartArt");
const dis = async (name) => p.locator("button.rb-row", { hasText: name }).first().isDisabled();
ok(await dis("Повысить уровень"), "Promote disabled with no shape selected");
ok(await dis("Понизить уровень"), "Demote disabled with no shape selected");
await p.locator(".editor .smartart .sa-shp[data-nid]").nth(0).click(); await p.waitForTimeout(150);
ok(await dis("Повысить уровень"), "Promote disabled on top-level shape");
ok(await dis("Понизить уровень"), "Demote disabled on the first shape (no previous sibling)");
ok(!(await dis("Вниз")) && await dis("Вверх"), "Move up disabled on first, move down enabled");
await p.locator(".editor .smartart .sa-shp[data-nid]").nth(1).click(); await p.waitForTimeout(150);
ok(!(await dis("Понизить уровень")), "Demote enabled on 2nd shape");
ok(!(await dis("Вверх")), "Move up enabled on 2nd shape");
// Format tab
await tab("Формат");
ok(await p.locator("button", { hasText: /Сбросить\s*фигуру/ }).first().isEnabled(), "Reset shape enabled with a selected shape");
await p.locator("button[title='Полужирный']").last().click(); await p.waitForTimeout(100);
await p.locator("button[title='Курсив']").last().click();
await p.locator("button[title='Зачёркнутый']").last().click();
await p.locator("button[title='По правому краю']").last().click();
m = await model(); const tx = m.nodes[1].tx || {};
ok(tx.bold && tx.italic && tx.strike && tx.ta === "r", "text formatting stored on the selected node only: " + JSON.stringify(tx));
ok(!m.nodes[0].tx, "other shapes untouched");
const svg = await p.locator(".editor .smartart svg").innerHTML();
ok(/text-anchor="end"/.test(svg) && /line-through/.test(svg), "SVG reflects right-align + strike");
// transparency via fill menu
await p.locator("button.rb-row", { hasText: "Заливка фигуры" }).click(); await p.waitForTimeout(150);
await p.locator(".menu-item", { hasText: "50 %" }).first().click(); await p.waitForTimeout(150);
m = await model(); ok(Math.abs((m.nodes[1].alpha ?? 1) - 0.5) < 0.001, "fill transparency 50% → alpha 0.5");
await p.locator("button.rb-row", { hasText: "Заливка фигуры" }).click(); await p.waitForTimeout(150);
await p.locator(".menu-item", { hasText: "Тёмный вариант" }).first().click(); await p.waitForTimeout(150);
m = await model(); ok(!!m.nodes[1].grad, "gradient fill applied");
ok(/<linearGradient/.test(await p.locator(".editor .smartart svg").innerHTML()), "gradient rendered");
// Reset shape clears this shape only, keeps text
const before0 = JSON.stringify(m.nodes[0]);
await p.locator("button", { hasText: /Сбросить\s*фигуру/ }).first().click(); await p.waitForTimeout(150);
m = await model(); ok(!m.nodes[1].fill && !m.nodes[1].grad && !m.nodes[1].tx && !m.nodes[1].alpha, "Reset shape clears the shape's formatting");
ok(JSON.stringify(m.nodes[0]) === before0, "Reset shape leaves other shapes alone");
// Reset graphic keeps RTL and structure
await tab("Конструктор SmartArt");
await p.locator("button.rb-row", { hasText: "Справа налево" }).click(); await p.waitForTimeout(100);
await tab("Формат"); await p.locator("button[title='Полужирный']").last().click();
await tab("Конструктор SmartArt");
await p.locator("button.rb-big", { hasText: "Сбросить" }).first().click(); await p.waitForTimeout(150);
m = await model();
ok(m.rtl === true && m.nodes.length === nShapes0 && !m.nodes[1].tx, "Reset graphic keeps RTL + all shapes, clears formatting");
// Ctrl+click multi-selection formats both
await p.locator(".editor .smartart .sa-shp[data-nid]").nth(0).click(); await p.locator(".editor .smartart .sa-shp[data-nid]").nth(2).click({ modifiers: ["Control"] }); await p.waitForTimeout(150);
await tab("Формат"); await p.locator("button[title='Подчёркнутый']").last().click(); await p.waitForTimeout(100);
m = await model(); ok(m.nodes[0].tx?.underline && m.nodes[2].tx?.underline && !m.nodes[1].tx, "Ctrl+click multi-select: collective formatting on 2 shapes");
await p.screenshot({ path: "docs/qa-2026/smartart-format-tab.png", clip: { x: 0, y: 40, width: 1600, height: 150 } });
await p.screenshot({ path: "docs/qa-2026/smartart-page.png" });
ok(errs.length === 0, "no page errors: " + errs.join("; "));
console.log(`SmartArt UI test: ${n} checks, ${fail} failures`);
await b.close(); process.exit(fail ? 1 : 0);
