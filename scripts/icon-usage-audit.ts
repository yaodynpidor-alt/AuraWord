// Static audit: every icon name referenced in src/*.tsx must exist in ICON_PATHS (no silent fallback icons).
// usage: npx tsx scripts/icon-usage-audit.ts   (exit code 1 on missing names)
import fs from "node:fs";
import { ICON_PATHS, hasIcon, iconNames } from "../src/icons";

const files = fs.readdirSync("src").filter((f) => /\.tsx?$/.test(f) && f !== "icons.tsx");
const used = new Map<string, string[]>();
const add = (n: string, f: string) => used.set(n, [...(used.get(n) ?? []), f]);
const strLits = (expr: string) => [...expr.replace(/[!=]==?\s*["'][^"']*["']/g, "").matchAll(/["']([A-Za-z][A-Za-z0-9]*)["']/g)].map((m) => m[1]);
for (const f of files) {
  const src = fs.readFileSync(`src/${f}`, "utf8");
  for (const m of src.matchAll(/\b(?:icon|name)="([A-Za-z0-9]+)"/g)) add(m[1], f); // icon="x" / <Icon name="x"
  for (const m of src.matchAll(/\b(?:icon|name)=\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g)) strLits(m[1]).forEach((n) => add(n, f)); // icon={cond ? "a" : "b"}
  for (const m of src.matchAll(/\bicon:\s*["']([A-Za-z0-9]+)["']/g)) add(m[1], f);
}
const missing = [...used.keys()].filter((n) => !hasIcon(n));
const unused = iconNames.filter((n) => !used.has(n));
console.log(`icon names referenced: ${used.size}; defined: ${iconNames.length} (single-path ${Object.keys(ICON_PATHS).length} + layered 20/28 sets)`);
console.log(`MISSING (would be dev errors): ${missing.length ? missing.map((n) => `${n} (${used.get(n)!.join(",")})`).join(", ") : "none"}`);
console.log(`defined but not referenced statically (may be used dynamically): ${unused.join(", ") || "none"}`);
process.exit(missing.length ? 1 : 0);
