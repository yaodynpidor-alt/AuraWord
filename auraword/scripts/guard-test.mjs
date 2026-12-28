// Regression test for scripts/guard-project.mjs (needs a built dist/: run `npm run build` first — it does NOT silently skip).
// Proves: (1) test/tooling/docs files that CONTAIN the forbidden strings do not trip the guard (the original CI false positive),
// (2) the same strings in product source or in the real built UI DO trip it, (3) missing mandatory modules trip it,
// (4) the guard really scans the frontend source and the build output (not excluded wholesale).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runGuard } from "./guard-project.mjs";
import { STARTER_MARKERS } from "./lib/starter-markers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const realRoot = path.resolve(here, "..", "..");
let fail = 0;
const ok = (c, m, info = "") => { console.log((c ? "PASS " : "FAIL ") + m + (c || !info ? "" : "  " + info)); if (!c) fail++; };

if (!fs.existsSync(path.join(realRoot, "auraword/dist/index.html"))) { console.error("FAIL auraword/dist/index.html missing — run `npm run build` before guard-test"); process.exit(1); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aw-guard-"));
const fresh = () => {
  const d = fs.mkdtempSync(path.join(tmp, "repo-"));
  fs.cpSync(path.join(realRoot, "auraword"), path.join(d, "auraword"), {
    recursive: true,
    filter: (s) => !/[\\/](node_modules|target|tmp|out|smoke|portable)([\\/]|$)/.test(s),
  });
  return d;
};
const R = (root, dist = true) => runGuard({ root, dist });
const append = (f, s) => fs.appendFileSync(f, s);
const ALL = STARTER_MARKERS.join(" / ");

// baseline = the real repo
const real = R(realRoot);
ok(real.ok, "real repository passes source + built-UI guard", real.errors.join("; "));
ok(real.scanned.source >= 50, `guard scanned the frontend/Tauri/Rust sources (${real.scanned.source} files)`);
ok(real.scanned.dist >= 1, `guard scanned the built UI (${real.scanned.dist} files)`);

// (1) strings in tests/docs/tooling/workflows must NOT fail the guard
{
  const d = fresh();
  for (const f of ["auraword/scripts/some-test.mjs", "auraword/tests/x.test.ts", "auraword/docs/note.md", ".github/workflows/x.yml", "Reference/readme.txt"]) {
    fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true });
    fs.writeFileSync(path.join(d, f), `expect page not to contain: ${ALL}\n`);
  }
  const r = R(d);
  ok(r.ok, "files in scripts/, tests/, docs/, .github/, Reference/ containing the forbidden strings are NOT treated as UI", r.errors.join("; "));
}
// (2a) marker in product source
for (const rel of ["auraword/src/App.tsx", "auraword/src/smartart/model.ts", "auraword/index.html", "auraword/src-tauri/src/main.rs", "auraword/crates/auraword-core/src/lib.rs"]) {
  const d = fresh(); append(path.join(d, rel), `\n// ${STARTER_MARKERS[0]}\n`);
  const r = R(d, false);
  ok(!r.ok && r.errors.some((e) => e.includes(rel)), `marker in product file ${rel} is detected`);
}
// (2b) marker in the real built UI
{
  const d = fresh(); append(path.join(d, "auraword/dist/index.html"), `<h1>${STARTER_MARKERS[1]}</h1>`);
  const r = R(d);
  ok(!r.ok && r.errors.some((e) => /BUILT UI/.test(e)), "marker in the built dist/index.html is detected");
}
// (2c) a starter template replacing the root app
{
  const d = fresh(); fs.mkdirSync(path.join(d, "src"), { recursive: true });
  fs.writeFileSync(path.join(d, "src/App.tsx"), `export default () => <h1>${STARTER_MARKERS[0]}</h1>;`);
  const r = R(d, false);
  ok(!r.ok && r.errors.some((e) => e.includes("src/App.tsx")), "starter app at repository-root src/ is detected");
}
// (2d) dist replaced by a starter page without markers still fails (positive proof of the real app is required)
{
  const d = fresh(); fs.writeFileSync(path.join(d, "auraword/dist/index.html"), "<!doctype html><title>Vite App</title><div id=root></div>");
  const r = R(d);
  ok(!r.ok && r.errors.some((e) => /lacks real AuraWord evidence/.test(e)), "a generic dist without AuraWord evidence is rejected");
}
// (3) mandatory modules
for (const rel of ["auraword/src/Ribbon.tsx", "auraword/src-tauri/src/main.rs", "auraword/crates/auraword-core/src/lib.rs", "auraword/src/smartart/model.ts", "auraword/Cargo.toml"]) {
  const d = fresh(); fs.rmSync(path.join(d, rel));
  const r = R(d, false);
  ok(!r.ok && r.errors.some((e) => e.includes("MISSING") && e.includes(rel)), `missing mandatory file ${rel} is detected`);
}
{
  const d = fresh(); const p = path.join(d, "auraword/src-tauri/tauri.conf.json");
  fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace('"productName": "AuraWord"', '"productName": "Other"'));
  ok(!R(d, false).ok, "wrong Tauri productName is detected");
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED");
process.exit(fail ? 1 : 0);
