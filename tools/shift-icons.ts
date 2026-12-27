// One-off helper used for the icon audit fix: integer translation of ICONS28 layers (keeps the crisp .5 stroke grid).
import fs from "node:fs"; import svgpath from "svgpath";
const shifts: Record<string, [number, number]> = { video: [0, -2], equation: [0, -2], shapes: [0, -2], wordart: [0, -2], cite: [-1, 0] };
const lines = fs.readFileSync("src/iconset.ts", "utf8").split("\n");
const end = lines.findIndex((l) => l.startsWith("export const ICONS20"));
let cur: string | null = null;
for (let i = 0; i < end; i++) {
  const h = lines[i].match(/^  (\w+): \[$/); if (h) cur = h[1]; else if (/^  \],?$/.test(lines[i])) cur = null;
  if (cur && shifts[cur]) lines[i] = lines[i].replace(/\b([SF])\("([^"]+)"/g, (_m, k, d) => `${k}("${svgpath(d).translate(...shifts[cur!]).round(2).toString()}"`);
}
fs.writeFileSync("src/iconset.ts", lines.join("\n"));
