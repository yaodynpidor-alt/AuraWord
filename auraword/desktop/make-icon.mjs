// Generates a 1024x1024 placeholder application icon (blue rounded square with a white page) → src-tauri/app-icon.png. Replace with final artwork when available.
import { PNG } from "pngjs"; import fs from "fs";
const N = 1024, p = new PNG({ width: N, height: N });
const inRR = (x, y, x0, y0, x1, y1, r) => { const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r); return x >= x0 && x <= x1 && y >= y0 && y <= y1 && (x - cx) ** 2 + (y - cy) ** 2 <= r * r; };
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const i = (y * N + x) * 4; let c = [0, 0, 0, 0];
  if (inRR(x, y, 32, 32, N - 32, N - 32, 200)) c = [37, 99, 170, 255];
  if (inRR(x, y, 250, 170, 774, 854, 40)) c = [255, 255, 255, 255];
  if ((y > 300 && y < 350 || y > 420 && y < 470 || y > 540 && y < 590) && x > 330 && x < 694) c = [37, 99, 170, 255];
  p.data.set(c, i);
}
fs.writeFileSync("src-tauri/app-icon.png", PNG.sync.write(p));
