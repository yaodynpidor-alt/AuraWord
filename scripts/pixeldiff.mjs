// pixelmatch between two PNGs (same size). usage: node scripts/pixeldiff.mjs a.png b.png diff.png
import fs from "node:fs"; import { PNG } from "pngjs"; import pixelmatch from "pixelmatch";
const [a, b, o] = process.argv.slice(2);
const A = PNG.sync.read(fs.readFileSync(a)), B = PNG.sync.read(fs.readFileSync(b));
if (A.width !== B.width || A.height !== B.height) { console.log(`SIZE MISMATCH ${A.width}x${A.height} vs ${B.width}x${B.height}`); process.exit(2); }
const D = new PNG({ width: A.width, height: A.height });
const n = pixelmatch(A.data, B.data, D.data, A.width, A.height, { threshold: 0.1 });
fs.writeFileSync(o, PNG.sync.write(D));
console.log(`diff pixels: ${n} of ${A.width * A.height} (${(100 * n / (A.width * A.height)).toFixed(2)} %)`);
