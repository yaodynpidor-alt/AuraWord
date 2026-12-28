// Desktop shell test (frameless window): static checks of tauri.conf.json / capabilities + Playwright E2E with a mocked Tauri IPC layer.
//   npm run build && node scripts/desktop-shell-test.mjs
// The mock records every `plugin:window|*` command the UI sends, so the test proves the caption buttons drive the real window API
// (it does NOT prove native behaviour such as Windows Snap — that needs the Windows EXE, see docs/AURAWORD_WINDOWS_VERIFICATION.md).
import { chromium } from "playwright";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let fail = 0;
const ok = (c, m, info = "") => { console.log((c ? "PASS " : "FAIL ") + m + (c || !info ? "" : "  " + info)); if (!c) fail++; };

// ---- static
const conf = JSON.parse(fs.readFileSync(path.join(root, "src-tauri/tauri.conf.json"), "utf8"));
const win0 = conf.app.windows[0];
ok(win0.decorations === false, "tauri.conf.json: decorations=false (no native frame)");
ok(win0.resizable !== false, "tauri.conf.json: window stays resizable");
ok(win0.shadow === true, "tauri.conf.json: shadow=true (Windows 11 rounded frame/Snap keep working)");
const cap = JSON.parse(fs.readFileSync(path.join(root, "src-tauri/capabilities/default.json"), "utf8"));
for (const perm of ["core:window:allow-minimize", "core:window:allow-toggle-maximize", "core:window:allow-is-maximized", "core:window:allow-start-dragging", "core:window:allow-internal-toggle-maximize", "core:window:allow-close", "core:window:allow-destroy"])
  ok(cap.permissions.includes(perm), "capability " + perm);

// ---- E2E with mocked IPC
const url = "file://" + path.join(root, "dist/index.html");
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
await ctx.addInitScript(() => {
  window.__calls = []; window.__max = false; let cb = 1;
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    transformCallback: () => cb++,
    unregisterCallback: () => {},
    convertFileSrc: (s) => s,
    invoke: async (cmd, args) => {
      window.__calls.push(cmd);
      if (cmd === "plugin:window|is_maximized") return window.__max;
      if (cmd === "plugin:window|toggle_maximize") { window.__max = !window.__max; return; }
      if (cmd === "plugin:event|listen") return 1;
      if (cmd === "initial_file") return null;
      if (cmd === "recovery_list") return { entries: [], corrupt: [] };
      return null;
    },
  };
});
const errors = [];
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url);
await page.waitForSelector(".editor");
await page.waitForSelector(".win-controls");
ok(true, "custom caption buttons are rendered in the desktop shell");
ok((await page.locator(".win-btn").count()) === 3, "exactly 3 caption buttons (minimize, maximize, close)");
const hdr = page.locator("header.topbar");
ok((await hdr.getAttribute("data-tauri-drag-region")) !== null, "title bar is a Tauri drag region");
const box = await page.locator(".win-btn").first().boundingBox();
ok(Math.round(box.width) === 46 && Math.round(box.height) === 48, "caption button geometry 46x48 (Windows 11)", JSON.stringify(box));
const right = await page.locator(".win-close").boundingBox();
ok(Math.round(right.x + right.width) === 1500, "close button is flush with the right window edge");

await page.locator('[data-win="minimize"]').click();
ok(await page.evaluate(() => window.__calls.includes("plugin:window|minimize")), "Minimize → plugin:window|minimize");
await page.locator('[data-win="maximize"]').click();
ok(await page.evaluate(() => window.__calls.includes("plugin:window|toggle_maximize")), "Maximize → plugin:window|toggle_maximize");
await page.locator("header.topbar").click({ position: { x: 700, y: 40 } }).catch(() => {});
await page.locator('[data-win="close"]').click();
ok(await page.evaluate(() => window.__calls.includes("plugin:window|close")), "Close → plugin:window|close (goes through onCloseRequested guard)");
ok(await page.evaluate(() => window.__calls.includes("plugin:event|listen")), "window state subscription (onResized) registered");

// plain browser must NOT show caption buttons
const plain = await (await browser.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
await plain.goto(url); await plain.waitForSelector(".editor");
ok((await plain.locator(".win-controls").count()) === 0, "browser mode: no fake caption buttons");
ok(errors.length === 0, "no page errors", errors.join(" | "));
await browser.close();
console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED");
process.exit(fail ? 1 : 0);
