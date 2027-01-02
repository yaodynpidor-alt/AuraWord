// Static audit: every icon name referenced in JSX (<Icon name=...>, icon="...", icon: "...") across src/** must exist in ICON_PATHS / layered sets.
// Excludes non-JSX XML serializers (converters.ts, docxWrite.ts, etc.) that legitimately use name="Office" / name="TBold".
// usage: npx tsx scripts/icon-usage-audit.ts   (exit code 1 on missing names)
import fs from "node:fs";
import path from "node:path";
import { ICON_PATHS, hasIcon, iconNames } from "../src/icons";

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.tsx?$/.test(e.name) && e.name !== "icons.tsx" && e.name !== "iconset.ts") out.push(p);
  }
  return out;
}

const files = walk("src");
const used = new Map<string, string[]>();
const add = (n: string, f: string) => used.set(n, [...(used.get(n) ?? []), f]);
const strLits = (expr: string) =>
  [...expr.replace(/[!=]==?\s*["'][^"']*["']/g, "").matchAll(/["']([A-Za-z][A-Za-z0-9]*)["']/g)].map((m) => m[1]);

for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  const isTsx = f.endsWith(".tsx");
  if (isTsx) {
    // Only match <Icon ... name="x" /> or icon="x" props on React components
    for (const m of src.matchAll(/<Icon\b[^>]*\bname="([A-Za-z0-9]+)"/g)) add(m[1], f);
    for (const m of src.matchAll(/<Icon\b[^>]*\bname=\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g)) strLits(m[1]).forEach((n) => add(n, f));
    for (const m of src.matchAll(/\bicon="([A-Za-z0-9]+)"/g)) add(m[1], f);
    for (const m of src.matchAll(/\bicon=\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g)) strLits(m[1]).forEach((n) => add(n, f));
  }
  // Menu/command descriptors across ts/tsx
  for (const m of src.matchAll(/\bicon:\s*["']([A-Za-z0-9]+)["']/g)) add(m[1], f);
}

const missing = [...used.keys()].filter((n) => !hasIcon(n));
const unused = iconNames.filter((n) => !used.has(n));
console.log(`icon names referenced: ${used.size} across ${files.length} files; defined: ${iconNames.length} (single-path ${Object.keys(ICON_PATHS).length} + layered 20/28 sets)`);
console.log(`MISSING (would be dev errors): ${missing.length ? missing.map((n) => `${n} (${used.get(n)!.join(",")})`).join(", ") : "none"}`);
console.log(`defined but not referenced statically (may be used dynamically): ${unused.join(", ") || "none"}`);
process.exit(missing.length ? 1 : 0);
