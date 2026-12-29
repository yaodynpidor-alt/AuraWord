// Root convenience build: installs dependencies of the REAL project (./auraword) if needed, builds it and publishes ./dist/index.html.
// The application itself is never copied or rewritten - everything is built in ./auraword.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const app = path.join(root, "auraword");
const need = ["src/App.tsx", "src/Ribbon.tsx", "src-tauri/src/main.rs", "crates/auraword-core/src/lib.rs"];
for (const f of need) if (!fs.existsSync(path.join(app, f))) { console.error("Real AuraWord file missing: auraword/" + f); process.exit(1); }
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const run = (args) => { const r = spawnSync(npm, args, { cwd: app, stdio: "inherit", shell: process.platform === "win32" }); if (r.status !== 0) process.exit(r.status ?? 1); };
if (!fs.existsSync(path.join(app, "node_modules", "vite"))) {
  const hasLock = fs.existsSync(path.join(app, "package-lock.json"));
  run(hasLock ? ["ci"] : ["install", "--no-audit", "--no-fund"]);
}
run(["run", "build"]);
fs.rmSync(path.join(root, "dist"), { recursive: true, force: true });
fs.cpSync(path.join(app, "dist"), path.join(root, "dist"), { recursive: true });
console.log("dist/index.html <- auraword/dist/index.html (" + fs.statSync(path.join(root, "dist/index.html")).size + " bytes)");
