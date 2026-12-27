// Fast CSS sweep: node tools/tune.mjs <slug> "<css variant 1>" "<css variant 2>" ... (first variant "" = current build). Same crop/anchor/threshold as scripts/ref-compare.mjs.
import fs from "node:fs"; import { PNG } from "pngjs"; import pixelmatch from "pixelmatch";
import { open, TABS } from "../scripts/lib/capture.mjs";
const [slug, ...variants] = process.argv.slice(2);
const refs = fs.readdirSync("Reference").filter((f) => f.endsWith(".png")).sort();
const n = TABS.findIndex((t) => t[1] === slug);
const ref = PNG.sync.read(fs.readFileSync("Reference/" + refs[n]));
const wh = (x, y) => { const i = (y * ref.width + x) * 4; return ref.data[i] > 250 && ref.data[i + 1] > 250 && ref.data[i + 2] > 250; };
let ex = 0, ey = 0; while (!wh(ex, 40) && ex < 30) ex++; while (!wh(300, ey) && ey < 30) ey++;
const { browser, page } = await open();
await page.click(`.tab:text-is("${TABS[n][0]}")`);
for (const v of variants.length ? variants : [""]) {
  const h = await page.addStyleTag({ content: v || "/**/" });
  await page.mouse.move(900, 600); await page.waitForTimeout(150);
  const rb = await page.evaluate(() => { const r = document.querySelector(".ribbon").getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top) }; });
  const shot = PNG.sync.read(await page.screenshot());
  const cur = new PNG({ width: ref.width, height: ref.height });
  for (let y = 0; y < ref.height; y++) for (let x = 0; x < ref.width; x++) { const sx = rb.l - ex + x, sy = rb.t - ey + y, d = (y * ref.width + x) * 4; if (sx < 0 || sy < 0 || sx >= shot.width || sy >= shot.height) { cur.data.set([255, 255, 255, 255], d); continue; } const s = (sy * shot.width + sx) * 4; cur.data.set(shot.data.subarray(s, s + 4), d); }
  const nd = pixelmatch(ref.data, cur.data, null, ref.width, ref.height, { threshold: 0.1, includeAA: true });
  console.log((100 * nd / (ref.width * ref.height)).toFixed(2) + "%", JSON.stringify(v).slice(0, 110));
  await h.evaluate((e) => e.remove());
}
await browser.close();
