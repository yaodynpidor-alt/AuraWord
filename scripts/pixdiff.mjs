// usage: node scripts/pixdiff.mjs <dirA-prefix> <dirB-prefix> tab1 tab2 ... → writes diff PNGs and prints the number of differing pixels
import fs from "node:fs"; import { PNG } from "pngjs"; import pixelmatch from "pixelmatch";
const [a, b, ...tabs] = process.argv.slice(2);
for (const t of tabs) {
  const A = PNG.sync.read(fs.readFileSync(`${a}-${t}.png`)), B = PNG.sync.read(fs.readFileSync(`${b}-${t}.png`));
  const D = new PNG({ width: A.width, height: A.height });
  const n = pixelmatch(A.data, B.data, D.data, A.width, A.height, { threshold: 0.1 });
  fs.writeFileSync(`${b}-${t}-diff.png`, PNG.sync.write(D));
  // bounding box of differences
  let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let y = 0; y < A.height; y++) for (let x = 0; x < A.width; x++) { const i = (y * A.width + x) * 4; if (D.data[i] === 255 && D.data[i + 1] === 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  console.log(t.padEnd(16), "diff px:", n, n ? `bbox x ${x0}-${x1}, y ${y0}-${y1}` : "");
}
