// Shared capture helpers. FONT POLICY (documented in docs/visual-final/README.md):
//  - The sandbox has no Segoe UI. We load Selawik (Microsoft's open-source, metric-compatible Segoe UI replacement, SIL OFL) under the
//    names "Segoe UI" / "Segoe UI Variable Text" and report that in every report. Set FONT_DIR to a folder with real segoeui*.ttf to override.
//  - Nothing is scaled; the viewport is the reference screenshot's viewport (1920x1080, DPR 1).
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FD = process.env.FONT_DIR || path.join(HERE, "..", "fonts");
const real = !!process.env.FONT_DIR;
const files = real ? { 300: "segoeuisl.ttf", 400: "segoeui.ttf", 600: "seguisb.ttf", 700: "segoeuib.ttf" } : { 300: "selawkl.ttf", 400: "selawk.ttf", 600: "selawksb.ttf", 700: "selawkb.ttf" };
export const FONT_NOTE = real ? `Segoe UI from FONT_DIR=${FD}` : "Selawik (open metric-compatible stand-in for Segoe UI; real Segoe UI is not installed in the test environment)";
const b64 = (f) => fs.readFileSync(path.join(FD, f)).toString("base64");
export const fontCss = ["Segoe UI", "Segoe UI Variable Text"].flatMap((n) => Object.entries(files).map(([w, f]) => `@font-face{font-family:"${n}";font-weight:${w};src:url(data:font/ttf;base64,${b64(f)})}`)).join("\n");
export const URL_ = process.env.URL || "http://localhost:4173/";
export const TABS = [["Главная", "home"], ["Вставка", "insert"], ["Макет", "layout"], ["Ссылки", "references"], ["Рецензирование", "review"], ["Вид", "view"], ["Справка", "help"]];
export async function open(opts = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: opts.dpr || 1, locale: "ru-RU" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await page.goto(URL_);
  await page.addStyleTag({ content: fontCss });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector(".ribbon");
  return { browser, page, errors };
}
