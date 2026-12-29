// Generates branded 24-bit uncompressed BMP artwork for the Tauri NSIS Windows installer:
//   src-tauri/installer/header.bmp  (150x57)
//   src-tauri/installer/sidebar.bmp (164x314)
// Pure Node.js, zero external dependencies.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, "../src-tauri/installer");
fs.mkdirSync(outDir, { recursive: true });

function writeBmp24(filePath, w, h, pixelAt) {
  const rowStride = Math.ceil((w * 3) / 4) * 4;
  const imgSize = rowStride * h;
  const buf = Buffer.alloc(54 + imgSize);

  // BITMAPFILEHEADER (14 bytes)
  buf.write("BM", 0, 2, "ascii");
  buf.writeUInt32LE(54 + imgSize, 2);
  buf.writeUInt32LE(0, 6);
  buf.writeUInt32LE(54, 10);

  // BITMAPINFOHEADER (40 bytes)
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(w, 18);
  buf.writeInt32LE(h, 22); // positive = bottom-up
  buf.writeUInt16LE(1, 26); // planes
  buf.writeUInt16LE(24, 28); // bit count
  buf.writeUInt32LE(0, 30); // BI_RGB (uncompressed)
  buf.writeUInt32LE(imgSize, 34);
  buf.writeInt32LE(2835, 38); // ~72 DPI
  buf.writeInt32LE(2835, 42);
  buf.writeUInt32LE(0, 46);
  buf.writeUInt32LE(0, 50);

  for (let y = 0; y < h; y++) {
    const bmpRow = h - 1 - y;
    const rowOff = 54 + bmpRow * rowStride;
    for (let x = 0; x < w; x++) {
      const [r, g, b] = pixelAt(x, y);
      const off = rowOff + x * 3;
      buf[off] = b;
      buf[off + 1] = g;
      buf[off + 2] = r;
    }
  }

  fs.writeFileSync(filePath, buf);
}

const mix = (c1, c2, t) => [
  Math.round(c1[0] + (c2[0] - c1[0]) * t),
  Math.round(c1[1] + (c2[1] - c1[1]) * t),
  Math.round(c1[2] + (c2[2] - c1[2]) * t),
];

const inRoundedRect = (x, y, x0, y0, x1, y1, r) => {
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return x >= x0 && x <= x1 && y >= y0 && y <= y1 && (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};

// Palette: AuraWord desktop theme
const NAVY = [0x0e, 0x28, 0x41];     // #0E2841
const BLUE = [0x18, 0x5a, 0xbd];     // #185ABD
const BLUE_LT = [0x3b, 0x82, 0xd6];  // accent highlight
const SURFACE = [0xf3, 0xf4, 0xf6];  // #F3F4F6
const WHITE = [0xff, 0xff, 0xff];

// 1) Header banner: 150x57 (NSIS puts title text on the left, graphic on the right)
writeBmp24(path.join(outDir, "header.bmp"), 150, 57, (x, y) => {
  // Subtle bottom divider
  if (y === 56) return [0xd1, 0xd5, 0xdb];
  if (y === 55) return mix(WHITE, BLUE, 0.25);

  // Diagonal brand band on right edge
  let c = WHITE;
  if (x >= 104 + (56 - y) * 0.14) {
    const t = Math.min(1, Math.max(0, y / 56));
    c = mix(BLUE, NAVY, t * 0.55);
  } else if (x >= 100 + (56 - y) * 0.14) {
    c = mix(SURFACE, BLUE_LT, 0.45);
  }

  // Document emblem on right
  if (inRoundedRect(x, y, 114, 10, 141, 45, 3)) {
    c = WHITE;
    // Ruled text lines inside document icon
    if (
      (y >= 17 && y <= 19 && x >= 119 && x <= 136) ||
      (y >= 24 && y <= 26 && x >= 119 && x <= 136) ||
      (y >= 31 && y <= 33 && x >= 119 && x <= 132) ||
      (y >= 38 && y <= 39 && x >= 119 && x <= 129)
    ) {
      c = BLUE;
    }
  }
  return c;
});

// 2) Sidebar banner: 164x314 (Welcome / Finish page left panel)
writeBmp24(path.join(outDir, "sidebar.bmp"), 164, 314, (x, y) => {
  const ty = y / 313;
  const tx = x / 163;

  // Vertical gradient NAVY -> BLUE with soft radial glow behind the emblem
  let c = mix(NAVY, BLUE, ty * 0.72 + (1 - tx) * 0.18);
  const dx = (x - 82) / 90;
  const dy = (y - 122) / 110;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 1) {
    const glow = (1 - d) ** 2 * 0.28;
    c = mix(c, BLUE_LT, glow);
  }

  // Right hairline accent
  if (x === 163) return [0xd1, 0xd5, 0xdb];
  if (x >= 161) return mix(c, WHITE, 0.35);

  // Subtle decorative bottom grid bands
  if (y > 248 && y < 292 && (y - 248) % 10 < 2 && x >= 24 && x <= 140) {
    c = mix(c, WHITE, 0.14);
  }
  if (y >= 262 && y <= 264 && x >= 24 && x <= 112) {
    c = mix(c, WHITE, 0.32);
  }
  if (y >= 274 && y <= 275 && x >= 24 && x <= 90) {
    c = mix(c, WHITE, 0.22);
  }

  // Layered document card emblem (subtle back card)
  if (inRoundedRect(x, y, 52, 68, 124, 174, 8)) {
    c = mix(c, WHITE, 0.22);
  }

  // Primary white document sheet
  if (inRoundedRect(x, y, 40, 82, 112, 188, 8)) {
    c = WHITE;
    // Header ribbon strip on mini document
    if (y >= 94 && y <= 108 && x >= 50 && x <= 102) {
      c = BLUE;
    } else if (
      (y >= 118 && y <= 122 && x >= 50 && x <= 102) ||
      (y >= 130 && y <= 134 && x >= 50 && x <= 98) ||
      (y >= 142 && y <= 146 && x >= 50 && x <= 102) ||
      (y >= 154 && y <= 158 && x >= 50 && x <= 90) ||
      (y >= 166 && y <= 170 && x >= 50 && x <= 82)
    ) {
      c = mix(SURFACE, BLUE, 0.45);
    }
    // Small corner fold highlight
    if (x >= 96 && y <= 98 && (x - 96) + (98 - y) < 0) {
      c = SURFACE;
    }
  }

  // Small blue "A" badge overlapping bottom-left corner of sheet
  if (inRoundedRect(x, y, 30, 152, 62, 184, 7)) {
    c = BLUE;
    // Outer ring
    if (!inRoundedRect(x, y, 32, 154, 60, 182, 5)) {
      c = WHITE;
    } else {
      // Minimal crisp "A" glyph
      const gx = x - 46;
      const gy = y - 160;
      const onLeftLeg = gy >= 0 && gy <= 16 && Math.abs(gx + gy * 0.42) <= 1.6;
      const onRightLeg = gy >= 0 && gy <= 16 && Math.abs(gx - gy * 0.42) <= 1.6;
      const onCross = gy >= 9 && gy <= 11 && Math.abs(gx) <= 5.2;
      if (onLeftLeg || onRightLeg || onCross) c = WHITE;
    }
  }

  return c;
});

console.log(`Generated installer BMP assets in ${outDir}`);
