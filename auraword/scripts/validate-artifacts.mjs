// Content-based validation of the Windows build artifacts (replaces the old arbitrary "< 2 MB" size checks).
//   node scripts/validate-artifacts.mjs --exe out/AuraWord.exe --nsis out/AuraWord-Setup.exe --msi out/AuraWord.msi \
//        --zip out/AuraWord-Windows-Portable.zip --built-exe target/release/auraword.exe --commit <full sha> --version 0.2.0 \
//        --report out/validation-report.json [--manifest out/ARTIFACT-MANIFEST.json --sums out/SHA256SUMS.txt]
// Windows-only parts (Version Information, Authenticode, MSI database) run through scripts/win/inspect-artifact.ps1.
// Signature policy: an unsigned binary is recorded as "Unsigned" (never as signed); a signature that is present but not Valid FAILS.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import { parsePE, hasNsisHeader, isOleCompound, sha256File } from "./lib/binary-checks.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
const need = ["exe", "nsis", "msi", "zip", "built-exe", "commit", "version"];
for (const k of need) if (!args[k]) { console.error(`missing --${k}`); process.exit(2); }

const checks = [];
let failed = 0;
const check = (id, cond, detail = "") => { checks.push({ id, status: cond ? "PASS" : "FAIL", detail: cond ? "" : String(detail) }); console.log(`${cond ? "PASS" : "FAIL"} ${id}${!cond && detail ? "  — " + detail : ""}`); if (!cond) failed++; };
const warn = (id, detail) => { checks.push({ id, status: "WARN", detail }); console.log(`WARN ${id}  — ${detail}`); };
const onWindows = process.platform === "win32";
const inspect = (p, kind) => {
  const r = spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-File", path.join(here, "win", "inspect-artifact.ps1"), "-Path", path.resolve(p), "-Kind", kind], { encoding: "utf8" });
  if (r.status !== 0) return { error: (r.stderr || r.stdout || "pwsh failed").trim() };
  try { return JSON.parse(r.stdout.trim().split("\n").pop()); } catch (e) { return { error: "unparsable inspector output: " + r.stdout }; }
};
const signatureOf = (info) => {
  const s = info?.authenticode?.status;
  if (s === "NotSigned") return "Unsigned";
  if (s === "Valid") return "Signed (Valid)";
  return `INVALID:${s}`;
};
const artifacts = [];
const mf = { name: "", size: 0, sha256: "", version: args.version, commit: args.commit, target: "x86_64-pc-windows-msvc", signature: "not checked" };

function checkWindowsMeta(name, info, { expectVersion = true } = {}) {
  check(`${name}: Windows inspector ran`, onWindows && info && !info.error, info?.error ?? "not running on Windows");
  if (!info || info.error) return "not checked";
  const sig = signatureOf(info);
  check(`${name}: Authenticode state is Unsigned or Valid (never an invalid signature)`, !sig.startsWith("INVALID"), sig);
  if (sig === "Unsigned") warn(`${name}: not Authenticode-signed`, "recorded as Unsigned in the manifest; SmartScreen will warn users");
  const vi = info.versionInfo;
  if (vi) {
    check(`${name}: Version Information ProductName is AuraWord`, /AuraWord/i.test(vi.ProductName ?? ""), JSON.stringify(vi));
    if (expectVersion) check(`${name}: ProductVersion starts with ${args.version}`, (vi.ProductVersion ?? "").startsWith(args.version), JSON.stringify(vi));
    check(`${name}: FileDescription is readable`, !!vi.FileDescription, JSON.stringify(vi));
    if (!vi.CompanyName) warn(`${name}: CompanyName is empty`, "Publisher is not recorded in Version Information");
  }
  return sig;
}

// ---------------- AuraWord.exe
{
  const p = args.exe; const buf = fs.readFileSync(p); const pe = parsePE(buf);
  check("exe: non-empty", buf.length > 0);
  check("exe: valid PE (MZ + PE headers, sections inside the file)", pe.ok, pe.error);
  check("exe: x64 PE32+", pe.ok && pe.machine === "x64" && pe.pe32plus, JSON.stringify(pe));
  check("exe: windows-gui subsystem", pe.ok && pe.subsystem === "windows-gui", JSON.stringify(pe));
  const sha = sha256File(p), built = sha256File(args["built-exe"]);
  check("exe: identical to target/release/auraword.exe built from this commit", sha === built, `${sha} vs ${built}`);
  const sig = checkWindowsMeta("exe", onWindows ? inspect(p, "exe") : null);
  artifacts.push({ ...mf, name: path.basename(p), size: buf.length, sha256: sha, signature: sig, machine: pe.machine });
}
// ---------------- NSIS
{
  const p = args.nsis; const buf = fs.readFileSync(p); const pe = parsePE(buf);
  check("nsis: valid PE", pe.ok, pe.error);
  check("nsis: carries a real NSIS FirstHeader (NullsoftInst)", hasNsisHeader(buf));
  check("nsis: has a payload overlay after the PE sections", pe.ok && pe.overlayBytes > 0, JSON.stringify(pe));
  const sig = checkWindowsMeta("nsis", onWindows ? inspect(p, "nsis") : null);
  artifacts.push({ ...mf, name: path.basename(p), size: buf.length, sha256: sha256File(p), signature: sig, machine: pe.machine });
}
// ---------------- MSI
{
  const p = args.msi; const buf = fs.readFileSync(p);
  check("msi: OLE2 compound file (Windows Installer database)", isOleCompound(buf));
  const info = onWindows ? inspect(p, "msi") : null;
  const sig = checkWindowsMeta("msi", info, { expectVersion: false });
  const pr = info?.msiProperties;
  if (pr) {
    check("msi: ProductName is AuraWord", /AuraWord/i.test(pr.ProductName ?? ""), JSON.stringify(pr));
    check(`msi: ProductVersion starts with ${args.version}`, (pr.ProductVersion ?? "").startsWith(args.version), JSON.stringify(pr));
    check("msi: Manufacturer present", !!pr.Manufacturer, JSON.stringify(pr));
    check("msi: ProductCode and UpgradeCode are GUIDs", /^\{[0-9A-F-]{36}\}$/i.test(pr.ProductCode ?? "") && /^\{[0-9A-F-]{36}\}$/i.test(pr.UpgradeCode ?? ""), JSON.stringify(pr));
    check("msi: architecture (Summary Template) is x64", /x64/i.test(info.msiTemplate ?? ""), info.msiTemplate);
  }
  artifacts.push({ ...mf, name: path.basename(p), size: buf.length, sha256: sha256File(p), signature: sig, msi: pr ?? null, template: info?.msiTemplate ?? null });
}
// ---------------- Portable ZIP
{
  const p = args.zip; const buf = fs.readFileSync(p);
  let zip = null, err = "";
  try { zip = await JSZip.loadAsync(buf, { checkCRC32: true }); } catch (e) { err = e.message; }
  check("zip: opens and every entry passes its CRC32", !!zip, err);
  if (zip) {
    const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir).map((n) => n.replace(/\\/g, "/"));
    const allowed = ["AuraWord.exe", "README-RU.txt", "VERSION.txt"];
    for (const n of allowed) check(`zip: contains ${n}`, names.includes(n), names.join(", "));
    const extra = names.filter((n) => !allowed.includes(n));
    check("zip: no unexpected / debug / temp / secret files", extra.length === 0, extra.join(", "));
    const exeBuf = await zip.file(names.find((n) => n === "AuraWord.exe") ?? "AuraWord.exe")?.async("nodebuffer");
    if (exeBuf) {
      const pe = parsePE(exeBuf);
      check("zip: AuraWord.exe is a valid x64 PE", pe.ok && pe.machine === "x64", pe.error);
      const crypto = await import("node:crypto");
      check("zip: AuraWord.exe is byte-identical to the built exe", crypto.createHash("sha256").update(exeBuf).digest("hex") === sha256File(args["built-exe"]));
    }
    const ver = (await zip.file("VERSION.txt")?.async("string")) ?? "";
    check("zip: VERSION.txt records the full commit SHA", ver.includes(args.commit), ver);
    check("zip: VERSION.txt records the version", ver.includes(args.version), ver);
    check("zip: VERSION.txt records date and toolchain", /дата|date/i.test(ver) && /rustc/i.test(ver), ver);
  }
  artifacts.push({ ...mf, name: path.basename(p), size: buf.length, sha256: sha256File(p), signature: "n/a (archive)" });
}
// ---------------- one commit for everything
check("all artifacts carry the same commit SHA in the manifest", artifacts.every((a) => a.commit === args.commit));

if (args.manifest) fs.writeFileSync(args.manifest, JSON.stringify({ generated: new Date().toISOString(), commit: args.commit, version: args.version, artifacts }, null, 2));
if (args.sums) fs.writeFileSync(args.sums, artifacts.map((a) => `${a.sha256}  ${a.name}`).join("\n") + "\n");
if (args.report) fs.writeFileSync(args.report, JSON.stringify({ failed, checks }, null, 2));
console.log(failed ? `\n${failed} FAILED` : "\nALL ARTIFACT CHECKS PASSED");
process.exit(failed ? 1 : 0);
