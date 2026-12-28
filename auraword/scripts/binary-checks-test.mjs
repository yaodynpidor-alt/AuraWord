// Unit tests for scripts/lib/binary-checks.mjs on synthetic buffers (positive and negative). No size thresholds are involved:
// a tiny but valid PE passes, a huge but truncated/garbage one fails.
import { parsePE, hasNsisHeader, isOleCompound } from "./lib/binary-checks.mjs";

let fail = 0;
const ok = (c, m, i = "") => { console.log((c ? "PASS " : "FAIL ") + m + (c || !i ? "" : "  " + i)); if (!c) fail++; };

function makePE({ machine = 0x8664, plus = true, subsystem = 2, rawSize = 0x200, truncate = 0, noPE = false, noMZ = false } = {}) {
  const peOff = 0x80, optSize = plus ? 240 : 224, secOff = peOff + 24 + optSize, dataOff = 0x400;
  const buf = Buffer.alloc(dataOff + rawSize);
  if (!noMZ) buf.writeUInt16LE(0x5a4d, 0);
  buf.writeUInt32LE(peOff, 0x3c);
  if (!noPE) buf.writeUInt32LE(0x4550, peOff);
  buf.writeUInt16LE(machine, peOff + 4); buf.writeUInt16LE(1, peOff + 6); buf.writeUInt16LE(optSize, peOff + 20);
  buf.writeUInt16LE(plus ? 0x20b : 0x10b, peOff + 24); buf.writeUInt16LE(subsystem, peOff + 24 + 68);
  buf.write(".text", secOff, "latin1"); buf.writeUInt32LE(rawSize, secOff + 16); buf.writeUInt32LE(dataOff, secOff + 20);
  return truncate ? buf.subarray(0, buf.length - truncate) : buf;
}

let r = parsePE(makePE());
ok(r.ok && r.machine === "x64" && r.subsystem === "windows-gui" && r.pe32plus, "valid x64 GUI PE accepted", JSON.stringify(r));
ok(parsePE(makePE({ rawSize: 0x10 })).ok, "a very small but valid PE is accepted (size is not a criterion)");
r = parsePE(makePE({ machine: 0x014c, plus: false })); ok(r.ok && r.machine === "x86", "x86 PE is recognised as x86 (so an x64 check can reject it)");
ok(!parsePE(makePE({ machine: 0xaa64 })).ok === false && parsePE(makePE({ machine: 0xaa64 })).machine === "arm64", "arm64 recognised");
ok(!parsePE(makePE({ noMZ: true })).ok, "missing MZ rejected");
ok(!parsePE(makePE({ noPE: true })).ok, "missing PE signature rejected");
ok(!parsePE(makePE({ truncate: 0x100 })).ok, "truncated binary (section beyond EOF) rejected");
ok(!parsePE(makePE({ machine: 0x8664, plus: false })).ok, "machine/optional-header mismatch rejected");
ok(!parsePE(Buffer.alloc(100000)).ok, "100 KB of zeros rejected despite its size");
ok(!parsePE(Buffer.from("MZ")).ok, "2-byte file rejected");
const nsis = Buffer.concat([makePE(), Buffer.from([0xef, 0xbe, 0xad, 0xde]), Buffer.from("NullsoftInst"), Buffer.alloc(64)]);
ok(hasNsisHeader(nsis) && parsePE(nsis).overlayBytes > 0, "NSIS FirstHeader found in overlay");
ok(!hasNsisHeader(makePE()), "plain PE is not an NSIS installer");
ok(isOleCompound(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0])), "OLE compound header recognised");
ok(!isOleCompound(Buffer.from("PK\x03\x04")), "ZIP is not an MSI");
console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED");
process.exit(fail ? 1 : 0);
