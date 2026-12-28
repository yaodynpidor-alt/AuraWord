// Guard: "the real AuraWord project is present and no starter template leaked into the product".
//
//   node scripts/guard-project.mjs                  # source guard (repo layout + product source)
//   node scripts/guard-project.mjs --dist           # + the really built UI in dist/
//   node scripts/guard-project.mjs --root <repo>    # repo root (default: parent of auraword/)
//
// What is scanned for starter markers (these ARE the product):
//   auraword/src/**, auraword/index.html, auraword/src-tauri/src/**, auraword/src-tauri/tauri.conf.json,
//   auraword/crates/**/src/**, root src/ + root index.html (a starter template would appear there), and dist/ with --dist.
// What is deliberately NOT scanned (it is test/tooling/documentation, not UI): scripts/, tests/, docs/, .github/,
//   Reference/, fixtures, archives, node_modules, target. Excluding *those* does not weaken the guard: product source
//   and the built UI are scanned in full, and the dist check additionally requires positive proof of the real app.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STARTER_MARKERS, REAL_UI_MARKERS, hasStarterMarker } from "./lib/starter-markers.mjs";

export const REQUIRED_FILES = [
  "auraword/package.json", "auraword/Cargo.toml", "auraword/index.html", "auraword/vite.config.ts",
  "auraword/src/App.tsx", "auraword/src/Ribbon.tsx", "auraword/src/ContextMenu.tsx", "auraword/src/useEditor.ts",
  "auraword/src/docx.ts", "auraword/src/docxRead.ts", "auraword/src/docxWrite.ts", "auraword/src/opcKeep.ts",
  "auraword/src/smartart/model.ts", "auraword/src/shapes/model.ts", "auraword/src/math/math.ts",
  "auraword/src-tauri/Cargo.toml", "auraword/src-tauri/tauri.conf.json", "auraword/src-tauri/src/main.rs",
  "auraword/crates/auraword-core/Cargo.toml", "auraword/crates/auraword-core/src/lib.rs",
];
const SCAN_TEXT_EXT = /\.(tsx?|jsx?|mjs|cjs|css|html|json|rs|toml)$/i;

function* walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "target" || e.name === ".git") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else yield p;
  }
}

export function runGuard({ root, dist = false }) {
  const errors = [];
  const scanned = { source: 0, dist: 0 };
  const rel = (p) => path.relative(root, p).split(path.sep).join("/");

  // 1. required real files
  for (const f of REQUIRED_FILES) if (!fs.existsSync(path.join(root, f))) errors.push(`MISSING real AuraWord file: ${f}`);

  // 2. Tauri / Rust / frontend structure
  try {
    const conf = JSON.parse(fs.readFileSync(path.join(root, "auraword/src-tauri/tauri.conf.json"), "utf8"));
    if (conf.productName !== "AuraWord") errors.push(`tauri.conf.json productName must be "AuraWord", got ${JSON.stringify(conf.productName)}`);
    if (!conf.build?.frontendDist) errors.push("tauri.conf.json: build.frontendDist missing");
    if (!conf.app?.windows?.length) errors.push("tauri.conf.json: no window defined");
  } catch (e) { errors.push("tauri.conf.json unreadable: " + e.message); }
  try {
    const cargo = fs.readFileSync(path.join(root, "auraword/Cargo.toml"), "utf8");
    for (const m of ["crates/auraword-core", "src-tauri"]) if (!cargo.includes(m)) errors.push(`auraword/Cargo.toml workspace does not list ${m}`);
  } catch { /* already reported as missing */ }
  try {
    const main = fs.readFileSync(path.join(root, "auraword/src-tauri/src/main.rs"), "utf8");
    if (!main.includes("tauri::Builder")) errors.push("src-tauri/src/main.rs does not build a Tauri application");
  } catch { /* reported */ }

  // 3. no starter markers in product source (and in a template that replaced the root app)
  const productRoots = [
    "auraword/src", "auraword/src-tauri/src", "auraword/crates", "src", // root src/ must not become a starter app
  ].map((p) => path.join(root, p));
  const productFiles = [path.join(root, "auraword/index.html"), path.join(root, "index.html"), path.join(root, "auraword/src-tauri/tauri.conf.json")];
  for (const d of productRoots) for (const f of walk(d)) if (SCAN_TEXT_EXT.test(f)) productFiles.push(f);
  for (const f of productFiles) {
    if (!fs.existsSync(f)) continue;
    scanned.source++;
    const hit = hasStarterMarker(fs.readFileSync(f, "utf8"));
    if (hit) errors.push(`starter template marker "${hit}" in product source ${rel(f)}`);
  }
  if (scanned.source < 20) errors.push(`suspiciously few product source files scanned (${scanned.source}) — guard layout broken`);

  // 4. the really built UI
  if (dist) {
    const distDir = path.join(root, "auraword/dist");
    const index = path.join(distDir, "index.html");
    if (!fs.existsSync(index)) errors.push("auraword/dist/index.html not found — build the frontend before the dist guard");
    else {
      let all = "";
      for (const f of walk(distDir)) {
        if (!SCAN_TEXT_EXT.test(f)) continue;
        scanned.dist++;
        const text = fs.readFileSync(f, "utf8");
        all += text + "\n";
        const hit = hasStarterMarker(text);
        if (hit) errors.push(`starter template marker "${hit}" in BUILT UI ${rel(f)}`);
      }
      for (const m of REAL_UI_MARKERS) if (!m.test(all)) errors.push(`built UI lacks real AuraWord evidence: ${m.name}`);
      if (all.length < 200_000) errors.push(`built UI is only ${all.length} bytes — far too small for AuraWord`);
    }
  }
  return { ok: errors.length === 0, errors, scanned, markers: STARTER_MARKERS };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const ri = args.indexOf("--root");
  const root = path.resolve(ri >= 0 ? args[ri + 1] : path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".."));
  const r = runGuard({ root, dist: args.includes("--dist") });
  console.log(`guard: scanned ${r.scanned.source} product source files` + (args.includes("--dist") ? ` and ${r.scanned.dist} built-UI files` : ""));
  if (!r.ok) { for (const e of r.errors) console.error("GUARD FAIL: " + e); process.exit(1); }
  console.log("guard: OK — real AuraWord project present, no starter template in product source" + (args.includes("--dist") ? " or in the built UI" : ""));
}
