// Rendered icon audit: rasterises every icon at 16/18/20/24/28px for DPR 1, 1.25, 1.5, 2 (Chromium), measures the REAL ink box
// (not the path bbox) and writes contact sheets + docs/icon-audit/results.json.  usage: node scripts/icon-render-audit.mjs
// Starts `vite` on :5174 for the dev-only sheet.html and uses dist/index.html (npm run build) for ribbon group zooms.
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = root + "/docs/icon-audit"; fs.mkdirSync(OUT, { recursive: true });
const srv = spawn("npx", ["vite", "--port", "5174", "--strictPort"], { cwd: root, stdio: "pipe" });
await new Promise((res, rej) => { srv.stdout.on("data", (d) => /Local:/.test(String(d)) && res()); setTimeout(() => rej(new Error("vite did not start")), 40000); });
const b = await chromium.launch({ args: ["--no-sandbox"] });
const SIZES = [16, 18, 20, 24, 28];
// icons whose glyph is placed by their button (colour bar underneath, chevrons, control glyphs) are exempt from centring
const EXEMPT = new Set(["chevD", "chevR", "chevU", "spinUp", "spinDown", "up", "check", "close", "plus", "minus", "waffle", "highlight", "fontColor", "shading", "mtHighlight"]);
const results = []; let bad = 0;
for (const dpr of [1, 1.25, 1.5, 2]) {
  const ctx = await b.newContext({ viewport: { width: 1380, height: 900 }, deviceScaleFactor: dpr });
  const p = await ctx.newPage();
  await p.goto("http://localhost:5174/sheet.html?zoom=1"); await p.waitForSelector("svg");
  const info = await p.evaluate(() => { const names = [...document.querySelectorAll("div > span:first-child")].map((s) => s.textContent); const rects = [...document.querySelectorAll("svg")].map((s) => { const r = s.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; }); return { names, rects }; });
  await p.screenshot({ path: `${OUT}/sheet-dpr${dpr}.png`, fullPage: true });
  const png = PNG.sync.read(fs.readFileSync(`${OUT}/sheet-dpr${dpr}.png`));
  const ink = (x, y) => { const i = (png.width * y + x) * 4; const a = png.data[i + 3] / 255; return 255 - Math.min(png.data[i], png.data[i + 1], png.data[i + 2]) * a - (1 - a) * 0 > 20 && !(png.data[i] > 235 && png.data[i + 1] > 235 && png.data[i + 2] > 235); };
  info.rects.forEach((r, k) => {
    const name = info.names[Math.floor(k / SIZES.length)], size = SIZES[k % SIZES.length];
    const pad = 4, x0 = Math.floor((r.x - pad) * dpr), y0 = Math.floor((r.y - pad) * dpr), x1 = Math.ceil((r.x + r.w + pad) * dpr), y1 = Math.ceil((r.y + r.h + pad) * dpr);
    let mx0 = 1e9, my0 = 1e9, mx1 = -1, my1 = -1, n = 0; const rowRuns = {};
    for (let y = y0; y < y1; y++) { let run = 0; for (let x = x0; x < x1; x++) { if (ink(x, y)) { n++; mx0 = Math.min(mx0, x); my0 = Math.min(my0, y); mx1 = Math.max(mx1, x + 1); my1 = Math.max(my1, y + 1); run++; } else { if (run) rowRuns[run] = (rowRuns[run] || 0) + 1; run = 0; } } }
    // stroke width: most common SHORT run (<= 5 css px) along both axes — long runs are the strokes' lengths, not their widths
    const hist = {}; const lim = 5 * dpr;
    for (const [len, c] of Object.entries(rowRuns)) if (+len <= lim) hist[len] = (hist[len] || 0) + c;
    for (let x = x0; x < x1; x++) { let run = 0; for (let y = y0; y <= y1; y++) { if (y < y1 && ink(x, y)) run++; else { if (run && run <= lim) hist[run] = (hist[run] || 0) + 1; run = 0; } } }
    if (n === 0) { results.push({ name, size, dpr, issue: "EMPTY (nothing rendered)" }); bad++; return; }
    const bx0 = r.x * dpr, by0 = r.y * dpr, bw = r.w * dpr;
    const cx = ((mx0 + mx1) / 2 - (bx0 + bw / 2)) / dpr, cy = ((my0 + my1) / 2 - (by0 + bw / 2)) / dpr;
    const over = Math.max(bx0 - mx0, by0 - my0, mx1 - (bx0 + bw), my1 - (by0 + bw), 0) / dpr;
    const touch = Math.min(mx0 - bx0, my0 - by0, bx0 + bw - mx1, by0 + bw - my1) / dpr; // free margin inside the box (css px)
    const modeRun = +Object.entries(hist).sort((a, c) => c[1] - a[1])[0]?.[0] / dpr;
    const issues = [];
    if (over > 0.34) issues.push(`ink leaves the icon box by ${over.toFixed(2)}px (clipped by overflow)`);
    if (!EXEMPT.has(name) && (Math.abs(cx) > 1.1 * size / 20 + 0.4 || Math.abs(cy) > 1.1 * size / 20 + 0.4)) issues.push(`off-centre (${cx.toFixed(2)},${cy.toFixed(2)})px`);
    if (size >= 18 && modeRun > 2.6) issues.push(`heavy stroke ${modeRun.toFixed(2)}px`);
    results.push({ name, size, dpr, cx: +cx.toFixed(2), cy: +cy.toFixed(2), over: +over.toFixed(2), margin: +touch.toFixed(2), stroke: +modeRun.toFixed(2), inkW: +((mx1 - mx0) / dpr).toFixed(1), inkH: +((my1 - my0) / dpr).toFixed(1), issue: issues.join("; ") });
    if (issues.length) bad++;
  });
  await ctx.close();
  // ribbon groups, real size (dist build)
  const c2 = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr }); const q = await c2.newPage();
  await q.goto("file://" + root + "/dist/index.html"); await q.waitForSelector(".ribbon");
  for (const [g, f] of [["Шрифт", "font"], ["Абзац", "para"], ["Стили", "styles"]]) await q.locator(`.rb-group[aria-label="${g}"]`).first().screenshot({ path: `${OUT}/group-${f}-dpr${dpr}.png` });
  await c2.close();
}
await b.close(); srv.kill();
fs.writeFileSync(OUT + "/results.json", JSON.stringify(results, null, 1));
const flagged = results.filter((r) => r.issue);
const byName = new Map(); flagged.forEach((r) => byName.set(r.name, [...(byName.get(r.name) || []), `${r.size}px@${r.dpr}: ${r.issue}`]));
for (const [n, l] of byName) console.log(n.padEnd(14), l.slice(0, 3).join(" | "), l.length > 3 ? `(+${l.length - 3})` : "");
const names = new Set(results.map((r) => r.name));
console.log(`\n${names.size} icons x ${SIZES.length} sizes x 4 DPR = ${results.length} renders, ${flagged.length} flagged (${byName.size} icons)`);
process.exit(0);
