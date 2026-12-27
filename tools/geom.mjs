// Per-tab group geometry: reference separators (pixel scan, run>=52) vs AuraWord .rb-group right edges (DOM), same crop coordinates as ref-compare.
import fs from "node:fs"; import { PNG } from "pngjs";
import { open, TABS } from "../scripts/lib/capture.mjs";
const refs = fs.readdirSync("Reference").filter((f) => f.endsWith(".png")).sort();
const { browser, page } = await open();
const only = process.argv[2];
for (let n = 0; n < TABS.length; n++) {
  if (only && TABS[n][1] !== only) continue;
  const ref = PNG.sync.read(fs.readFileSync("Reference/" + refs[n]));
  const wh = (x, y) => { const i = (y * ref.width + x) * 4; return ref.data[i] > 250 && ref.data[i + 1] > 250 && ref.data[i + 2] > 250; };
  let ex = 0; while (!wh(ex, 40) && ex < 30) ex++;
  await page.click(`.tab:text-is("${TABS[n][0]}")`); await page.mouse.move(900, 600); await page.waitForTimeout(200);
  const g = await page.evaluate(() => { const rl = document.querySelector(".ribbon").getBoundingClientRect().left; return [...document.querySelectorAll(".ribbon-body .rb-group")].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left - rl), Math.round(r.right - rl), e.querySelector(".rb-group-label")?.textContent]; }); });
  const seps = [];
  for (let x = 0; x < ref.width; x++) { let run = 0, mx = 0; for (let y = 4; y < 95 && y < ref.height; y++) { const i = (y * ref.width + x) * 4, r = ref.data[i], gg = ref.data[i + 1], b = ref.data[i + 2]; if (Math.abs(r - gg) < 6 && Math.abs(gg - b) < 6 && r > 190 && r < 240) { run++; mx = Math.max(mx, run); } else run = 0; } if (mx >= 52) seps.push(x); }
  const sp = seps.filter((x, i, a) => i === 0 || x - a[i - 1] > 2).map((x) => x - ex + 0);
  console.log(`\n== ${TABS[n][1]}  ref w=${ref.width} ex=${ex}\n ref seps(x rel ribbon-left): ${sp.join(" ")}\n ours group [left,right,label]: ${g.map((a) => `${a[0]}-${a[1]}(${a[2]})`).join("  ")}`);
}
await browser.close();
