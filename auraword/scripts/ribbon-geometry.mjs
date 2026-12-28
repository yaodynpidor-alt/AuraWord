// Measures the AuraWord Home ribbon at 1920x1080 / DPR 1 and compares its geometry with the user-supplied reference strip
// (Reference/Снимок экрана 2026-12-27 123641.png, 1909x109 crop of the Home ribbon). Writes docs/visual-parity/*.
//   npm run build && node scripts/ribbon-geometry.mjs
// HONESTY: the reference strip's provenance is not proven (no metadata); the fonts of this machine are not Segoe UI/Aptos.
// The report therefore states measured geometry deltas only and does NOT claim pixel identity.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const refPath = path.join(root, "..", "Reference", "Снимок экрана 2026-12-27 123641.png");
const outDir = path.join(root, "docs", "visual-parity");
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: "ru-RU" })).newPage();
await page.goto("file://" + path.join(root, "dist/index.html"));
await page.waitForSelector(".ribbon");
await page.waitForTimeout(500);
const q = (sel) => page.locator(sel).first().boundingBox();
const m = { topbar: await q("header.topbar"), tabs: await q("nav.tabs"), ribbon: await q(".ribbon") };
const groups = await page.locator(".ribbon .group, .ribbon .rb-group, .ribbon [class*=group]").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { cls: e.className, x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height) }; }).filter((g) => g.h > 60));
const rb = m.ribbon;
await page.screenshot({ path: path.join(outDir, "auraword-home-ribbon.png"), clip: { x: 0, y: Math.round(rb.y), width: 1920, height: Math.round(rb.height) } });
await page.screenshot({ path: path.join(outDir, "auraword-window-1920x1080.png") });
await browser.close();

const ref = PNG.sync.read(fs.readFileSync(refPath));
const mine = PNG.sync.read(fs.readFileSync(path.join(outDir, "auraword-home-ribbon.png")));
// numeric diff on the overlapping area only (no regions are excluded); sizes differ -> reported as geometry delta, not hidden
const w = Math.min(ref.width, mine.width), h = Math.min(ref.height, mine.height);
let diff = 0;
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const a = (y * ref.width + x) * 4, b = (y * mine.width + x) * 4;
  const d = Math.abs(ref.data[a] - mine.data[b]) + Math.abs(ref.data[a + 1] - mine.data[b + 1]) + Math.abs(ref.data[a + 2] - mine.data[b + 2]);
  if (d > 48) diff++;
}
// side by side (reference on top, AuraWord below) for visual inspection
const H = ref.height + mine.height + 6, W = Math.max(ref.width, mine.width);
const sbs = new PNG({ width: W, height: H });
sbs.data.fill(255);
PNG.bitblt(ref, sbs, 0, 0, ref.width, ref.height, 0, 0);
PNG.bitblt(mine, sbs, 0, 0, mine.width, mine.height, 0, ref.height + 6);
fs.writeFileSync(path.join(outDir, "home-ribbon-reference-vs-auraword.png"), PNG.sync.write(sbs));
const rep = {
  reference: { file: path.basename(refPath), width: ref.width, height: ref.height },
  auraword: { viewport: "1920x1080 DPR1 ru-RU", topbar: m.topbar, tabs: m.tabs, ribbon: m.ribbon, groupsOver60px: groups.length },
  delta: { ribbonHeightPx: Math.round(rb.height) - ref.height, widthPx: 1920 - ref.width },
  differingPixelsPct_overlap: +(100 * diff / (w * h)).toFixed(2),
  note: "Overlap-only comparison, threshold 48 on summed RGB difference; fonts differ (no Segoe UI/Aptos on this machine). Not a pixel-identity claim.",
};
fs.writeFileSync(path.join(outDir, "home-ribbon-report.json"), JSON.stringify(rep, null, 2));
console.log(JSON.stringify(rep, null, 2));
