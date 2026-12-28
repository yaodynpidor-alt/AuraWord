// Real-EXE smoke test (runs on the Windows CI runner):  node scripts/exe-smoke.mjs <path-to-AuraWord.exe> [outDir]
// Starts the built Tauri executable with a test .docx on the command line (= Explorer "Open with"), attaches Playwright to its WebView2
// through the remote-debugging port, and checks: window did not exit, real AuraWord UI is loaded (not a blank page / starter template),
// frameless shell (own caption buttons), DOCX opened through the Rust core, typing, formatting, Ctrl+S atomic save, Ribbon tabs; screenshots are saved to outDir.
import { chromium } from "playwright";
import JSZip from "jszip";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { hasStarterMarker } from "./lib/starter-markers.mjs";

// usage: node exe-smoke.mjs <exe> [outDir] [label]   (label = portable | installed-nsis | installed-msi | build-output ...)
const exe = path.resolve(process.argv[2] || "");
const out = path.resolve(process.argv[3] || "smoke-out");
const label = process.argv[4] || "exe";
const results = [];

// Runtime 150+ can ignore WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS for elevated hosts.
// Use the documented per-app HKLM WebView2 policy on the ephemeral CI runner as well.
// Restore the previous value on process exit; this is test instrumentation only.
let cdpRegistryOverride = null;
function setCdpRegistryPolicy(port) {
  if (process.platform !== "win32") return;
  const key = "HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments";
  const valueName = path.basename(exe);
  if (!cdpRegistryOverride) {
    let previous = null;
    try {
      const queried = execFileSync("reg.exe", ["query", key, "/v", valueName], {
        encoding: "utf8", stdio: ["ignore", "pipe", "ignore"]
      });
      const line = queried.split(/\\r?\\n/).find((item) =>
        item.trim().toLowerCase().startsWith(valueName.toLowerCase() + " ")
      );
      const match = line?.trim().match(/^\\S+\\s+(REG_[A-Z0-9_]+)\\s*(.*)$/i);
      if (match) previous = { type: match[1], data: match[2] };
    } catch { /* no prior per-app policy value */ }
    cdpRegistryOverride = { key, valueName, previous };
  }
  try {
    execFileSync("reg.exe", ["add", key, "/v", valueName, "/t", "REG_SZ",
      "/d", `--remote-debugging-port=${port}`, "/f"], { stdio: "ignore" });
    console.log("Configured temporary WebView2 CDP policy for " + valueName + " on port " + port);
  } catch (error) {
    console.warn("Could not set HKLM WebView2 CDP policy; relying on inherited environment variable: " + error.message);
  }
}
function restoreCdpRegistryPolicy() {
  if (!cdpRegistryOverride) return;
  const { key, valueName, previous } = cdpRegistryOverride;
  try {
    if (previous) {
      execFileSync("reg.exe", ["add", key, "/v", valueName, "/t", previous.type,
        "/d", previous.data, "/f"], { stdio: "ignore" });
    } else {
      execFileSync("reg.exe", ["delete", key, "/v", valueName, "/f"], { stdio: "ignore" });
    }
  } catch (error) {
    console.warn("Could not fully restore temporary WebView2 CDP policy: " + error.message);
  }
  cdpRegistryOverride = null;
}
process.once("exit", restoreCdpRegistryPolicy);
if (!fs.existsSync(exe)) { console.error("EXE not found: " + exe); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
let fail = 0;
const ok = (c, m, info = "") => { console.log((c ? "PASS " : "FAIL ") + m + (c || !info ? "" : "  " + info)); results.push({ name: m, status: c ? "PASS" : "FAIL", info: c ? "" : String(info) }); if (!c) fail++; };
const freePort = () => new Promise((res, rej) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); s.on("error", rej); });
const killTree = (c) => { try { process.platform === "win32" ? spawn("taskkill", ["/PID", String(c.pid), "/T", "/F"], { stdio: "ignore" }) : c.kill(); } catch { /* ignore */ } };
const finish = (code) => {
  try { fs.writeFileSync(path.join(out, `smoke-report-${label}.json`), JSON.stringify({ label, exe, platform: process.platform, date: new Date().toISOString(), failed: fail, results }, null, 2)); } catch { /* ignore */ }
  process.exit(code);
};

// --- test document
const MARK = "AURAWORD_SMOKE_TEXT";
const z = new JSZip();
z.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
z.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
z.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${MARK}</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
// SMOKE_DOC_DIR lets CI put the test document into a directory with spaces and non-ASCII characters
const dir = process.env.SMOKE_DOC_DIR ? fs.mkdirSync(path.resolve(process.env.SMOKE_DOC_DIR), { recursive: true }) ?? path.resolve(process.env.SMOKE_DOC_DIR) : fs.mkdtempSync(path.join(os.tmpdir(), "aw-smoke-"));
const doc = path.join(dir, "smoke.docx");
fs.writeFileSync(doc, await z.generateAsync({ type: "nodebuffer" }));

// --- start the EXE
// remote debugging is enabled ONLY for this test process (env of the child), on a free loopback port; it is not part of the product
const PORT = await freePort();
const PORT2 = await freePort();
setCdpRegistryPolicy(PORT);
const child = spawn(exe, [doc], { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` }, stdio: "ignore" });
child.on("error", (e) => { exited = "spawn error: " + e.message; });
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
if (!up || exited !== null) { killTree(child); finish(1); }

const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
let page;
for (let i = 0; i < 30 && !page; i++) { page = browser.contexts().flatMap((c) => c.pages()).find((p) => !p.url().startsWith("devtools")); if (!page) await sleep(1000); }
ok(!!page, "application window has a page");
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.waitForSelector(".ribbon", { timeout: 60000 });
ok(true, "AuraWord UI loaded (.ribbon present)");
const html = await page.content();
ok(hasStarterMarker(html) === null, "no starter-template markers in the loaded UI (real page.content())");
ok(html.includes("ribbon") && (await page.locator(".editor").count()) > 0, "real editor surface and Ribbon are in the live DOM");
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
killTree(child);
await sleep(2500);
setCdpRegistryPolicy(PORT2);
const child2 = spawn(exe, [doc], { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT2}` }, stdio: "ignore" });
let up2 = false;
for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT2}/json/version`)).ok) { up2 = true; break; } } catch { /* wait */ } await sleep(1000); }
ok(up2, "program can be started again after closing");
if (up2) {
  const b2 = await chromium.connectOverCDP(`http://127.0.0.1:${PORT2}`);
  const p2 = b2.contexts().flatMap((c) => c.pages())[0];
  await p2.waitForSelector(".ribbon", { timeout: 60000 }).catch(() => {});
  await p2.waitForFunction(() => document.querySelector(".editor")?.innerText.includes("Ввод_с_клавиатуры"), null, { timeout: 30000 }).catch(() => {});
  ok(((await p2.locator(".editor").innerText().catch(() => "")) || "").includes("Ввод_с_клавиатуры"), "re-opened document contains the saved text");
  await b2.close().catch(() => {});
}
killTree(child2);
await sleep(1500);
console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED");
finish(fail ? 1 : 0);
