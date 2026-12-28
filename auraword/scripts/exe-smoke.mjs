// Real-EXE smoke test (runs on the Windows CI runner):  node scripts/exe-smoke.mjs <path-to-AuraWord.exe> [outDir]
// Starts the built Tauri executable with a test .docx on the command line (= Explorer "Open with"), attaches Playwright to its WebView2
// through the remote-debugging port, and checks: window did not exit, real AuraWord UI is loaded (not a blank page / starter template),
// frameless shell (own caption buttons), DOCX opened through the Rust core, typing, formatting, Ctrl+S atomic save, Ribbon tabs; screenshots are saved to outDir.
import { chromium } from "playwright";
import JSZip from "jszip";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const exe = path.resolve(process.argv[2] || "");
const out = path.resolve(process.argv[3] || "smoke-out");
if (!fs.existsSync(exe)) { console.error("EXE not found: " + exe); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
let fail = 0;
const ok = (c, m, info = "") => { console.log((c ? "PASS " : "FAIL ") + m + (c || !info ? "" : "  " + info)); if (!c) fail++; };

// --- test document
const MARK = "AURAWORD_SMOKE_TEXT";
const z = new JSZip();
z.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
z.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
z.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${MARK}</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aw-smoke-"));
const doc = path.join(dir, "smoke.docx");
fs.writeFileSync(doc, await z.generateAsync({ type: "nodebuffer" }));

// --- start the EXE
const PORT = 9222;
const child = spawn(exe, [doc], { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` }, stdio: "ignore" });
let exited = null;
child.on("exit", (c) => { exited = c; });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let up = false;
for (let i = 0; i < 90 && exited === null; i++) {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) { up = true; break; } } catch { /* not yet */ }
  await sleep(1000);
}
ok(exited === null, "process did not exit right after start", `exit code ${exited}`);
ok(up, "WebView2 started and exposes its debugging endpoint");
if (!up || exited !== null) { try { child.kill(); } catch { /* ignore */ } process.exit(1); }

const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
let page;
for (let i = 0; i < 30 && !page; i++) { page = browser.contexts().flatMap((c) => c.pages()).find((p) => !p.url().startsWith("devtools")); if (!page) await sleep(1000); }
ok(!!page, "application window has a page");
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.waitForSelector(".ribbon", { timeout: 60000 });
ok(true, "AuraWord UI loaded (.ribbon present)");
const html = await page.content();
ok(!/Ready to build|Arena Web Dev App/.test(html), "no starter-template markers in the loaded UI");
ok((await page.title()).length > 0, "page title: " + (await page.title()));
ok((await page.locator(".win-controls .win-btn").count()) === 3, "frameless shell: own Minimize / Maximize / Close buttons");
ok((await page.locator("header.topbar[data-tauri-drag-region]").count()) === 1, "title bar is a drag region");

// DOCX opened through initial_file + Rust inspect_docx
await page.waitForFunction((m) => document.querySelector(".editor")?.innerText.includes(m), MARK, { timeout: 30000 }).catch(() => {});
ok((await page.locator(".editor").innerText()).includes(MARK), "DOCX from the command line was opened (Rust read_file + inspect_docx + DOCX reader)");

// typing + formatting
await page.locator(".editor").click();
await page.keyboard.press("Control+End");
await page.keyboard.type(" Ввод_с_клавиатуры");
await page.keyboard.press("Shift+Home");
await page.keyboard.press("Control+b");
const bold = await page.evaluate(() => !!document.querySelector(".editor b, .editor strong, .editor [style*='font-weight']"));
ok(bold, "Ctrl+B applies bold in the document");
await page.keyboard.press("End");
await page.screenshot({ path: path.join(out, "window.png") });

// Ribbon tabs
const tabs = await page.locator(".tabs .tab").allInnerTexts();
ok(tabs.length >= 8, "Ribbon tabs present: " + tabs.join(" | "));
let n = 0;
for (const t of tabs) {
  if (t.trim() === "Файл") continue;
  await page.locator(".tabs .tab", { hasText: new RegExp("^" + t.trim() + "$") }).first().click();
  await sleep(250);
  ok((await page.locator(".ribbon").isVisible()), "tab «" + t.trim() + "» shows the ribbon");
  await page.screenshot({ path: path.join(out, `tab-${++n}.png`) });
}

// window buttons really drive the native window
await page.locator('[data-win="maximize"]').click(); await sleep(600);
const maxTitle = await page.locator('[data-win="maximize"]').getAttribute("title");
await page.locator('[data-win="maximize"]').click(); await sleep(600);
const restTitle = await page.locator('[data-win="maximize"]').getAttribute("title");
ok(maxTitle !== restTitle, "Maximize/Restore toggles the native window state", `${maxTitle} / ${restTitle}`);

// save in place (docPath is known → atomic write in Rust, no dialog)
await page.locator(".editor").click();
await page.keyboard.press("Control+s");
let saved = "";
for (let i = 0; i < 20; i++) {
  await sleep(500);
  try { const zz = await JSZip.loadAsync(fs.readFileSync(doc)); saved = await zz.file("word/document.xml").async("string"); if (saved.includes("Ввод_с_клавиатуры")) break; } catch { /* retry */ }
}
ok(saved.includes("Ввод_с_клавиатуры") && saved.includes(MARK), "Ctrl+S wrote the edited DOCX to disk (text of the original + typed text)");
ok(errors.length === 0, "no JS errors in the window", errors.join(" | "));

// close & relaunch (the second start must also come up)
await browser.close().catch(() => {});
try { process.platform === "win32" ? spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"]) : child.kill(); } catch { /* ignore */ }
await sleep(2500);
const child2 = spawn(exe, [doc], { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT + 1}` }, stdio: "ignore" });
let up2 = false;
for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT + 1}/json/version`)).ok) { up2 = true; break; } } catch { /* wait */ } await sleep(1000); }
ok(up2, "program can be started again after closing");
if (up2) {
  const b2 = await chromium.connectOverCDP(`http://127.0.0.1:${PORT + 1}`);
  const p2 = b2.contexts().flatMap((c) => c.pages())[0];
  await p2.waitForSelector(".ribbon", { timeout: 60000 }).catch(() => {});
  await p2.waitForFunction(() => document.querySelector(".editor")?.innerText.includes("Ввод_с_клавиатуры"), null, { timeout: 30000 }).catch(() => {});
  ok(((await p2.locator(".editor").innerText().catch(() => "")) || "").includes("Ввод_с_клавиатуры"), "re-opened document contains the saved text");
  await b2.close().catch(() => {});
}
try { process.platform === "win32" ? spawn("taskkill", ["/PID", String(child2.pid), "/T", "/F"]) : child2.kill(); } catch { /* ignore */ }
console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED");
process.exit(fail ? 1 : 0);
