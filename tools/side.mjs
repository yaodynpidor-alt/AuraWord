// usage: node tools/side.mjs <dir> <slug> x0 x1 [scale] -> tmp/side.png : reference stacked over current (nearest-neighbour zoom for viewing only)
import fs from "node:fs"; import { PNG } from "pngjs";
const [dir, slug, x0, x1, sc = 2] = process.argv.slice(2); const S = +sc;
const a = PNG.sync.read(fs.readFileSync(`${dir}/${slug}/reference.png`)), b = PNG.sync.read(fs.readFileSync(`${dir}/${slug}/current.png`));
const w = (x1 - x0) * S, h = a.height * S, o = new PNG({ width: w, height: h * 2 + 4 }); o.data.fill(255);
for (const [k, p] of [a, b].entries()) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const sx = +x0 + Math.floor(x / S), sy = Math.floor(y / S); if (sx >= p.width) continue; const s = (sy * p.width + sx) * 4, d = ((y + k * (h + 4)) * w + x) * 4; o.data.set(p.data.subarray(s, s + 4), d); }
for (let x = 0; x < w; x++) { const d = (h * w + x) * 4; o.data.set([255, 0, 0, 255], d); }
fs.writeFileSync("tmp/side.png", PNG.sync.write(o));
