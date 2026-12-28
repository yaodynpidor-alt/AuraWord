// Functional E2E (Playwright + Chromium) of the file/session layer:  npm run build && node scripts/files-e2e.mjs
import { chromium } from "playwright";
import JSZip from "jszip";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const url = "file://" + path.join(root, "dist/index.html");
let fail = 0;
const ok = (c, m, info = "") => { console.log((c ? "PASS " : "FAIL ") + m + (c || !info ? "" : "  " + info)); if (!c) fail++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1500, height: 950 } });
await ctx.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
const errors = [];
const mk = async () => { const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(String(e))); await p.goto(url); await p.waitForSelector(".editor"); return p; };
const fileMenu = async (p, item, sub) => { await p.locator(".tab", { hasText: /^Файл$/ }).click(); if (sub) await p.locator(".has-sub", { hasText: sub }).first().hover(); await p.getByText(item, { exact: false }).first().click(); };
const type = async (p, t) => { await p.locator(".editor").click(); await p.keyboard.type(t); };
const title = (p) => p.locator(".doc-title").innerText();

let p = await mk();
ok((await title(p)).trim() === "Документ 1", "fresh start = blank document");
await type(p, "Привет, мир");
await p.waitForTimeout(300);
ok((await title(p)).includes("•"), "title shows unsaved marker after edit");

// --- guard on New
await fileMenu(p, "Создать");
ok(await p.getByRole("alertdialog").isVisible(), "New with unsaved edits asks for confirmation");
await p.getByRole("button", { name: "Отмена" }).click();
ok((await p.locator(".editor").innerText()).includes("Привет"), "Cancel keeps the document");

// --- HTML paste sanitization through the real paste pipeline
await p.locator(".editor").click();
await p.keyboard.press("Control+End");
await p.evaluate(() => {
  const dt = new DataTransfer();
  dt.setData("text/html", '<p onclick="window.__x=1">Вставка<img src="x" onerror="window.__x=2"><script>window.__x=3</script><a href="javascript:window.__x=4">ссылка</a> <b>жирный</b></p>');
  dt.setData("text/plain", "Вставка ссылка жирный");
  document.querySelector(".editor").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
});
await p.waitForTimeout(200);
const h = await p.locator(".editor").innerHTML();
ok(h.includes("Вставка") && /<b>жирный<\/b>/.test(h), "pasted HTML keeps safe formatting", h);
ok(!/onerror|onclick|<script|javascript:/i.test(h) && (await p.evaluate(() => window.__x)) === undefined, "pasted HTML: no handlers / scripts / javascript: URLs");

// --- real Word fields in the footer via the ribbon
await p.locator(".tab", { hasText: /^Вставка$/ }).click();
await p.getByText(/Номера/).first().click();
await p.getByText("Страница X из Y", { exact: false }).first().click();
await p.waitForTimeout(300);
const ftr = await p.locator(".page-foot, .pg-foot, [data-hf=footer], .hf").allInnerTexts().catch(() => []);
const body = await p.locator("body").innerHTML();
ok(/data-field="page"/.test(body) && /data-field="numpages"/.test(body), "footer contains page + numpages field spans");
ok(/Страница\s*<span[^>]*data-field="page"[^>]*>1<\/span>\s*из\s*<span[^>]*data-field="numpages"[^>]*>1<\/span>/.test(body), "field values are computed for the page (1 of 1)");

// --- AutoRecover: wait for the debounce, simulate a crash (page closed without cleanup) and reopen
await p.waitForTimeout(2200);
const recKeys = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("auraword.rec.")));
ok(recKeys.length === 1, "AutoRecover copy written", String(recKeys));
await p.close({ runBeforeUnload: false });
const p2 = await mk();
await p2.waitForSelector('[aria-label="Восстановление документов"]', { timeout: 5000 }).catch(() => {});
ok(await p2.getByRole("dialog", { name: "Восстановление документов" }).isVisible(), "recovery dialog offered after unclean shutdown");
await p2.getByRole("button", { name: "Восстановить" }).click();
await p2.waitForTimeout(400);
ok((await p2.locator(".editor").innerText()).includes("Привет, мир"), "recovered document content restored");
ok((await title(p2)).includes("•"), "recovered document is marked as unsaved");
ok(/data-field="numpages"/.test(await p2.locator("body").innerHTML()), "recovered document keeps its footer fields");

// --- Save (browser fallback = download), dirty state cleared only after success, DOCX content checked
const [dl] = await Promise.all([p2.waitForEvent("download"), p2.keyboard.press("Control+s")]);
const file = path.join(root, "tmp", "e2e-saved.docx");
await dl.saveAs(file);
await p2.waitForTimeout(500);
ok(!(await title(p2)).includes("•"), "title marker cleared after successful save");
const keys2 = await p2.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("auraword.rec.")));
ok(keys2.length === 0, "recovery copy removed after save");
const z = await JSZip.loadAsync(fs.readFileSync(file));
const f = await z.file("word/footer1.xml")?.async("string");
ok(!!f && /<w:instrText[^>]*> PAGE <\/w:instrText>/.test(f) && /> NUMPAGES </.test(f), "saved DOCX has real PAGE / NUMPAGES fields");
const docx = await z.file("word/document.xml").async("string");
ok(docx.includes("Привет, мир") && docx.includes("жирный"), "saved DOCX body has the text");
ok(!!z.file("docProps/core.xml") && !!z.file("docProps/app.xml"), "core/app properties present");
await fileMenu(p2, "Создать");
ok(!(await p2.getByRole("alertdialog").isVisible().catch(() => false)), "New after a successful save does not prompt");
ok((await p2.locator(".editor").innerText()).trim() === "" && (await title(p2)).trim() === "Документ 1", "New document is blank");
ok(!/Страница/.test(await p2.locator(".page").first().innerText().catch(() => "")), "header/footer of the previous document do not leak into the new one");
// undo must not resurrect the previous document
await p2.locator(".editor").click();
await p2.keyboard.press("Control+z");
await p2.waitForTimeout(200);
ok(!(await p2.locator(".editor").innerText()).includes("Привет"), "Undo history is not shared between documents");

// --- Open the saved DOCX: fields come back, document is clean
const chooser = p2.waitForEvent("filechooser");
await fileMenu(p2, "Обзор", "Открыть");
await (await chooser).setFiles(file);
await p2.waitForTimeout(800);
const html2 = await p2.locator("body").innerHTML();
ok((await p2.locator(".editor").innerText()).includes("Привет, мир"), "opened DOCX shows the text");
ok(/data-field="page"/.test(html2) && /data-field="numpages"/.test(html2), "footer fields survive open");
ok(!(await title(p2)).includes("•"), "freshly opened document is clean (no false dirty state)");
await p2.locator(".editor").click(); await p2.keyboard.type("x"); await p2.waitForTimeout(100);
await p2.keyboard.press("Backspace"); await p2.waitForTimeout(1900);
ok(!(await title(p2)).includes("•"), "typing then undoing back to the saved text is clean again (signature based)");

// --- hostile HTML file
const evil = path.join(root, "tmp", "evil.html");
fs.writeFileSync(evil, '<h1 onclick="window.__y=1">T</h1><script>window.__y=2</script><iframe src="https://evil.example"></iframe><svg onload="window.__y=3"></svg><a href="javascript:window.__y=4">l</a><p style="background:url(https://evil.example/x.png)">ok</p>');
const ch2 = p2.waitForEvent("filechooser");
await fileMenu(p2, "Обзор", "Открыть");
await (await ch2).setFiles(evil);
await p2.waitForTimeout(600);
const eh = await p2.locator(".editor").innerHTML();
ok(/<h1>T<\/h1>/.test(eh) && /ok/.test(eh) && !/script|iframe|svg|onclick|javascript:|evil\.example/i.test(eh) && (await p2.evaluate(() => window.__y)) === undefined, "opened .html is sanitized", eh);

ok(errors.length === 0, "no uncaught page errors", errors.join("\n"));
await browser.close();
console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED");
process.exit(fail ? 1 : 0);
