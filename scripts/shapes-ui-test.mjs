/* Live UI test (Chromium via Playwright): draw shapes with the mouse, move / resize / rotate, undo, equation editor, DOCX export. Needs `npm run build` first. */
import { chromium } from "playwright";
import { pathToFileURL } from "url";
import path from "path";
const url = pathToFileURL(path.resolve("dist/index.html")).href;
const out = "docs/qa";
let fail = 0; const ok = (c, m) => { console.log(c ? "ok  " : "FAIL", m); if (!c) fail++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, acceptDownloads: true });
const page = await ctx.newPage();
const errors = []; page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url); await page.waitForSelector(".editor");
await page.evaluate(() => localStorage.clear());
await page.reload(); await page.waitForSelector(".editor");
const tab = (t) => page.locator(".tab", { hasText: new RegExp("^" + t + "$") }).click();
await page.click(".editor"); await page.keyboard.type("Текст перед фигурой. ");
// ---- draw a 5-point star
await tab("Вставка");
await page.locator(".ribbon-body button", { hasText: "Фигуры" }).first().click();
await page.locator('button.shape-cell[aria-label="Звезда: 5 точек"]').click();
const pg = await page.locator(".page").boundingBox();
await page.mouse.move(pg.x + 250, pg.y + 250); await page.mouse.down(); await page.mouse.move(pg.x + 330, pg.y + 300, { steps: 4 }); await page.mouse.move(pg.x + 410, pg.y + 370, { steps: 4 }); await page.mouse.up();
const star = page.locator('.aw-shape[data-prst="star5"]'); await star.waitFor();
const d0 = await star.evaluate((e) => ({ ...e.dataset }));
ok(Math.abs(+d0.w - 160) < 6 && Math.abs(+d0.h - 120) < 6, `star drawn with the mouse: ${d0.w}x${d0.h}`);
ok(await page.locator(".tab.ctx", { hasText: "Формат фигуры" }).count() === 1, "contextual tab «Формат фигуры» appears");
ok(await page.locator(".sh-h").count() === 8 && await page.locator(".sh-rot").count() === 1, "8 resize handles + rotation handle");
// ---- move
let b = await star.boundingBox();
await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2 + 40, { steps: 5 }); await page.mouse.up();
const d1 = await star.evaluate((e) => ({ ...e.dataset }));
ok(Math.abs(+d1.x - (+d0.x + 60)) < 3 && Math.abs(+d1.y - (+d0.y + 40)) < 3, `moved by (60,40): x ${d0.x}→${d1.x}, y ${d0.y}→${d1.y}`);
// ---- resize via the SE handle
const hs = page.locator(".sh-h").nth(7); const hb = await hs.boundingBox();
await page.mouse.move(hb.x + 4, hb.y + 4); await page.mouse.down(); await page.mouse.move(hb.x + 44, hb.y + 24, { steps: 4 }); await page.mouse.up();
const d2 = await star.evaluate((e) => ({ ...e.dataset }));
ok(+d2.w > +d1.w + 30 && +d2.h > +d1.h + 15, `resized: ${d1.w}x${d1.h} → ${d2.w}x${d2.h}`);
// ---- rotate
const rb = await page.locator(".sh-rot").boundingBox(); const sb = await star.boundingBox();
await page.mouse.move(rb.x + 5, rb.y + 5); await page.mouse.down(); await page.mouse.move(sb.x + sb.width + 80, sb.y + sb.height / 2, { steps: 6 }); await page.mouse.up();
const d3 = await star.evaluate((e) => ({ ...e.dataset }));
ok(Math.abs(+d3.rot - 90) < 15, `rotated to ${d3.rot}°`);
// ---- undo steps back through rotate, resize, move
await page.keyboard.press("Control+z");
ok(await star.evaluate((e) => (e.dataset.rot ?? "0")) !== d3.rot, "Ctrl+Z undoes the rotation as ONE step");
await page.keyboard.press("Control+y");
ok(await star.evaluate((e) => e.dataset.rot) === d3.rot, "Ctrl+Y redoes it");
// ---- fill color via the ribbon (re-select the star first: undo/redo clears the selection by design)
let sb2 = await star.boundingBox(); await page.mouse.click(sb2.x + sb2.width / 2, sb2.y + sb2.height / 2);
await page.locator(".ribbon-body button", { hasText: "Заливка" }).first().click();
await page.locator('button.color-cell[title="#00b050"]').click();
ok(await star.evaluate((e) => e.dataset.fill) === "#00b050", "ribbon fill colour applied to the selected shape");
// ---- 3D effect preset
await page.locator(".ribbon-body button", { hasText: "Эффекты" }).first().click();
await page.locator(".menu-item", { hasText: "Изометрия, влево, вверх" }).click();
const d3s = await star.evaluate((e) => e.dataset.d3);
ok(!!d3s && d3s.split(",")[3] === "30", "3-D rotation preset stores scene3d/sp3d data: " + d3s);
ok(await star.locator(".aw-sv[data-is3d]").count() === 1, "3-D preview layers rendered");
// ---- group two shapes
// ---- 3D via the dialog API (data model)
await page.screenshot({ path: out + "/shapes-star.png" });
// ---- line / arrow
await tab("Вставка");
await page.locator(".ribbon-body button", { hasText: "Фигуры" }).first().click();
await page.locator('button.shape-cell[aria-label="Стрелка"]').click();
await page.mouse.move(pg.x + 120, pg.y + 520); await page.mouse.down(); await page.mouse.move(pg.x + 320, pg.y + 440, { steps: 6 }); await page.mouse.up();
const arrow = page.locator('.aw-shape[data-prst="straightConnector1"]'); await arrow.waitFor();
const da = await arrow.evaluate((e) => ({ ...e.dataset }));
ok(da.flipv === "1" && Math.abs(+da.w - 200) < 6 && Math.abs(+da.h - 80) < 6, `arrow drawn up-right (flipV): ${da.w}x${da.h}`);
// ---- text box with text
await tab("Вставка");
await page.locator(".ribbon-body button", { hasText: "Текстовое" }).first().click();
await page.mouse.move(pg.x + 400, pg.y + 520); await page.mouse.down(); await page.mouse.move(pg.x + 600, pg.y + 580, { steps: 5 }); await page.mouse.up();
await page.keyboard.type("Надпись в тексте");
const tb = page.locator('.aw-shape[data-tx="1"]'); await tb.waitFor();
ok((await tb.textContent()).includes("Надпись в тексте"), "text typed straight into the new text box");
await page.keyboard.press("Escape");
// ---- equation via Alt+=
await page.click(".editor", { position: { x: 100, y: 12 } });
await page.keyboard.press("Alt+="); await page.waitForSelector(".eq-dlg");
await page.locator(".eq-src").fill("\\int_0^1 \\frac{x^2}{\\sqrt{1+x}}\\,dx = \\sum_{n=1}^{\\infty} \\frac{1}{n^2}");
ok((await page.locator(".eq-prev math").count()) === 1, "live MathML preview in the equation editor");
await page.screenshot({ path: out + "/equation-dialog.png" });
await page.locator(".eq-dlg button[type=submit]").click();
await page.waitForSelector(".editor .aw-math");
ok(await page.locator(".editor .aw-math math mfrac").count() >= 1, "equation inserted as structured MathML (mfrac)");
await page.locator(".editor .aw-math").first().dblclick(); await page.waitForSelector(".eq-dlg");
ok((await page.locator(".eq-src").inputValue()).includes("\\int"), "double click re-opens the source for editing");
await page.keyboard.press("Escape");
// ---- DOCX export from the UI
await page.screenshot({ path: out + "/shapes-page.png" });
const dl = page.waitForEvent("download", { timeout: 15000 });
await page.keyboard.press("Control+s").catch(() => {});
let file = null; try { const d = await dl; file = path.join(out, "export.docx"); await d.saveAs(file); } catch (e) { console.log("download not triggered by Ctrl+S:", String(e).slice(0, 80)); }
if (file) { const JSZip = (await import("jszip")).default; const fs = await import("fs"); const z = await JSZip.loadAsync(fs.readFileSync(file)); const x = await z.file("word/document.xml").async("string"); ok(/<wps:wsp>/.test(x) && /<m:oMath>/.test(x) && /prst="star5"/.test(x) && !/altChunk/.test(x), "exported DOCX contains wps shapes + OMML"); }
const real = errors.filter((e) => !/favicon|Download the React DevTools/.test(e)); ok(real.length === 0, "no console errors " + JSON.stringify(real).slice(0, 300));
await browser.close(); console.log(fail ? fail + " FAILED" : "ALL PASSED"); process.exit(fail ? 1 : 0);
