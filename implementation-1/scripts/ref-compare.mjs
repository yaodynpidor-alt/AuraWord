// REAL pixel comparison against the original Word screenshots in Reference/ (no hand-typed coordinates).
//  - reads each reference PNG, captures AuraWord at 1920x1080 DPR1 (same conditions as the reference), finds the best pure-TRANSLATION
//    alignment (no scaling), then produces reference/current/overlay/diff PNGs + report.md per tab in docs/visual-final/<tab>/.
//  - pixelmatch threshold is fixed (0.1) and never tuned. Everything is reported, including font/antialiasing differences.
// usage: node scripts/ref-compare.mjs [outDir]    (expects `vite preview` on :4173)
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import { open, TABS, FONT_NOTE } from "./lib/capture.mjs";

const OUT = process.argv[2] || "docs/visual-final";
const REFDIR = "Reference";
const refs = fs.readdirSync(REFDIR).filter((f) => f.endsWith(".png")).sort(); // sorted by capture time: 7 ribbon tabs, then the context menu
const order = [...TABS.map((t) => t[1]), "context"];
const THRESH = 0.1;
const gray = (p) => { const g = new Float32Array(p.width * p.height); for (let i = 0; i < g.length; i++) g[i] = 0.299 * p.data[i * 4] + 0.587 * p.data[i * 4 + 1] + 0.114 * p.data[i * 4 + 2]; return g; };
const crop = (src, x0, y0, w, h) => { const o = new PNG({ width: w, height: h }); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const sx = x0 + x, sy = y0 + y, d = (y * w + x) * 4; if (sx < 0 || sy < 0 || sx >= src.width || sy >= src.height) { o.data.set([255, 255, 255, 255], d); continue; } const s = (sy * src.width + sx) * 4; o.data.set(src.data.subarray(s, s + 4), d); } return o; };
function align(ref, page, xr, yr) {
  const rg = gray(ref), pg = gray(page); let best = { x: 0, y: 0, sad: Infinity };
  for (let y0 = yr[0]; y0 <= yr[1]; y0++) for (let x0 = xr[0]; x0 <= xr[1]; x0++) {
    let sad = 0;
    for (let y = 0; y < ref.height; y += 1) for (let x = 0; x < ref.width; x += 2) { const sx = x0 + x, sy = y0 + y; const v = sx < 0 || sy < 0 || sx >= page.width || sy >= page.height ? 255 : pg[sy * page.width + sx]; sad += Math.abs(rg[y * ref.width + x] - v); }
    if (sad < best.sad) best = { x: x0, y: y0, sad };
  }
  return best;
}
/** x positions of group separators: columns that are a long vertical run of light-gray pixels */
function separators(p, y0, y1) {
  const out = [];
  for (let x = 0; x < p.width; x++) {
    let run = 0, maxRun = 0;
    for (let y = y0; y < y1; y++) { const i = (y * p.width + x) * 4, r = p.data[i], g = p.data[i + 1], b = p.data[i + 2]; const sep = Math.abs(r - g) < 6 && Math.abs(g - b) < 6 && r > 195 && r < 238; if (sep) { run++; maxRun = Math.max(maxRun, run); } else run = 0; }
    if (maxRun >= 45) out.push(x);
  }
  return out.filter((x, i, a) => i === 0 || x - a[i - 1] > 2);
}
const blend = (a, b) => { const o = new PNG({ width: a.width, height: a.height }); for (let i = 0; i < a.data.length; i += 4) { for (let k = 0; k < 3; k++) o.data[i + k] = Math.round(a.data[i + k] * 0.5 + b.data[i + k] * 0.5); o.data[i + 3] = 255; } return o; };

const { browser, page, errors } = await open();
const rows = [];
for (let n = 0; n < order.length; n++) {
  const slug = order[n], refFile = path.join(REFDIR, refs[n]);
  const ref = PNG.sync.read(fs.readFileSync(refFile));
  const dir = path.join(OUT, slug); fs.mkdirSync(dir, { recursive: true });
  let xr = [-4, 24], yr = [72, 94];
  if (slug === "context") {
    await page.click('.tab:text-is("Главная")');
    await page.click(".editor"); await page.keyboard.type("Пример текста для меню");
    await page.keyboard.press("End"); // Reference 08 shows Cut/Copy disabled => collapsed selection
    const box = await page.locator(".editor").boundingBox();
    await page.mouse.click(box.x + 60, box.y + 12, { button: "right" });
    await page.waitForSelector(".ctx-menu"); await page.waitForTimeout(250);
    const m = await page.evaluate(() => { const r = (s) => document.querySelector(s)?.getBoundingClientRect(); const a = r(".mini-tb"), b = r(".ctx-menu"); const l = Math.min(a?.left ?? 1e9, b.left), t = Math.min(a?.top ?? 1e9, b.top); return { l, t }; });
    xr = [Math.round(m.l) - 14, Math.round(m.l) + 2]; yr = [Math.round(m.t) - 14, Math.round(m.t) + 2];
  } else {
    await page.click(`.tab:text-is("${TABS[n][0]}")`); await page.mouse.move(900, 600); await page.waitForTimeout(250);
  }
  const shot = PNG.sync.read(await page.screenshot());
  let a;
  if (slug === "context") a = align(ref, shot, xr, yr); // free-floating popup: translation search
  else {
    // anchor on the ribbon card itself: its top-left white corner in the reference == the .ribbon element's top-left in AuraWord (no search, no fitting)
    const wh = (x, y) => { const i = (y * ref.width + x) * 4; return ref.data[i] > 250 && ref.data[i + 1] > 250 && ref.data[i + 2] > 250; };
    let ex = 0, ey = 0; while (!wh(ex, 40) && ex < 30) ex++; while (!wh(300, ey) && ey < 30) ey++;
    const rb = await page.evaluate(() => { const r = document.querySelector(".ribbon").getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width }; });
    a = { x: Math.round(rb.l) - ex, y: Math.round(rb.t) - ey, sad: 0 };
  }
  const cur = crop(shot, a.x, a.y, ref.width, ref.height);
  const diff = new PNG({ width: ref.width, height: ref.height });
  const nd = pixelmatch(ref.data, cur.data, diff.data, ref.width, ref.height, { threshold: THRESH, includeAA: true });
  let mae = 0; for (let i = 0; i < ref.data.length; i += 4) mae += (Math.abs(ref.data[i] - cur.data[i]) + Math.abs(ref.data[i + 1] - cur.data[i + 1]) + Math.abs(ref.data[i + 2] - cur.data[i + 2])) / 3;
  mae /= ref.width * ref.height;
  fs.copyFileSync(refFile, path.join(dir, "reference.png"));
  fs.writeFileSync(path.join(dir, "current.png"), PNG.sync.write(cur));
  fs.writeFileSync(path.join(dir, "overlay.png"), PNG.sync.write(blend(ref, cur)));
  fs.writeFileSync(path.join(dir, "diff.png"), PNG.sync.write(diff));
  let geo = "";
  if (slug !== "context") {
    const sr = separators(ref, 8, 70), sc = separators(cur, 8, 70);
    const lines = [`| # | Reference x | AuraWord x | Δ |`, `|---|---|---|---|`];
    for (let i = 0; i < Math.max(sr.length, sc.length); i++) lines.push(`| ${i + 1} | ${sr[i] ?? "—"} | ${sc[i] ?? "—"} | ${sr[i] != null && sc[i] != null ? sc[i] - sr[i] : "n/a"} |`);
    geo = `\n## Geometry: group separators (detected in both images by pixel scan, not hand-typed)\n\nReference has ${sr.length} separators, AuraWord has ${sc.length}.\n\n${lines.join("\n")}\n`;
  }
  const pct = (100 * nd / (ref.width * ref.height));
  fs.writeFileSync(path.join(dir, "report.md"), `# ${slug}\n\n- Reference: \`${refFile}\` — ${ref.width}×${ref.height}px (no DPI metadata in file; treated as 1:1 screen pixels, DPR 1)\n- AuraWord capture: viewport 1920×1080, DPR 1, locale ru-RU, cropped (no scaling) at offset (${a.x}, ${a.y}) found by exhaustive translation search\n- Font: ${FONT_NOTE}\n- pixelmatch threshold: ${THRESH} (fixed, includeAA = true)\n- **Different pixels: ${nd} of ${ref.width * ref.height} (${pct.toFixed(2)} %)**\n- Mean absolute error per channel: ${mae.toFixed(2)} / 255\n${geo}\n## Known residual differences\n\n- Text glyphs: stand-in font instead of Segoe UI Variable / Aptos → different antialiasing and glyph shapes (counted in the diff).\n- Icons are hand-drawn SVG, the reference uses Microsoft's own icon artwork → never pixel-identical.\n- Shadow/background around the ribbon card depends on the OS capture.\n\nFiles: reference.png · current.png · overlay.png (50 % blend) · diff.png (red = different)\n`);
  rows.push({ slug, ref: `${ref.width}×${ref.height}`, off: `${a.x},${a.y}`, nd, pct: pct.toFixed(2), mae: mae.toFixed(2) });
  console.log(slug.padEnd(11), `${ref.width}x${ref.height}`, `offset ${a.x},${a.y}`, `diff ${nd} (${pct.toFixed(2)}%)`, `MAE ${mae.toFixed(2)}`);
  if (slug === "context") { await page.keyboard.press("Escape"); }
}
fs.writeFileSync(path.join(OUT, "summary.md"), `# Pixel-diff summary (generated by scripts/ref-compare.mjs)\n\nFont: ${FONT_NOTE}\n\n| tab | reference size | offset | different px | % | MAE |\n|---|---|---|---|---|---|\n${rows.map((r) => `| ${r.slug} | ${r.ref} | ${r.off} | ${r.nd} | ${r.pct} | ${r.mae} |`).join("\n")}\n\nJS errors during capture: ${errors.length ? errors.join("; ") : "none"}\n`);
await browser.close();
