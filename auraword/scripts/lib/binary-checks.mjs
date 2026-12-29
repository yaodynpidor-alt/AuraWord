// Content-based checks of Windows binaries. NO file-size thresholds: size proves nothing about validity.
import crypto from "node:crypto";
import fs from "node:fs";

export const MACHINES = { 0x014c: "x86", 0x8664: "x64", 0xaa64: "arm64", 0x01c4: "arm" };
export const SUBSYSTEMS = { 1: "native", 2: "windows-gui", 3: "windows-console" };

export const sha256File = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

/** Strict parse of the DOS + PE headers. Returns {ok, error?, machine, subsystem, pe32plus, sections, timestamp, overlayBytes}. */
export function parsePE(buf) {
  const bad = (error) => ({ ok: false, error });
  if (buf.length < 0x40) return bad("file shorter than the DOS header");
  if (buf.readUInt16LE(0) !== 0x5a4d) return bad("missing MZ signature");
  const peOff = buf.readUInt32LE(0x3c);
  if (peOff < 0x40 || peOff + 24 > buf.length) return bad("e_lfanew points outside the file");
  if (buf.readUInt32LE(peOff) !== 0x00004550) return bad("missing PE\\0\\0 signature");
  const machine = buf.readUInt16LE(peOff + 4);
  const nSections = buf.readUInt16LE(peOff + 6);
  const timestamp = buf.readUInt32LE(peOff + 8);
  const optSize = buf.readUInt16LE(peOff + 20);
  const optOff = peOff + 24;
  if (nSections === 0 || nSections > 96) return bad(`implausible section count ${nSections}`);
  if (optSize < 70 || optOff + optSize > buf.length) return bad("optional header truncated");
  const magic = buf.readUInt16LE(optOff);
  if (magic !== 0x10b && magic !== 0x20b) return bad("optional header magic is neither PE32 nor PE32+");
  const pe32plus = magic === 0x20b;
  if (pe32plus !== (machine === 0x8664 || machine === 0xaa64)) return bad("optional header format does not match the machine type");
  const subsystem = buf.readUInt16LE(optOff + 68);
  const secOff = optOff + optSize;
  if (secOff + nSections * 40 > buf.length) return bad("section table truncated");
  let end = 0;
  const sections = [];
  for (let i = 0; i < nSections; i++) {
    const o = secOff + i * 40;
    const name = buf.toString("latin1", o, o + 8).replace(/\0.*$/, "");
    const rawSize = buf.readUInt32LE(o + 16), rawPtr = buf.readUInt32LE(o + 20);
    if (rawPtr && rawPtr + rawSize > buf.length) return bad(`section ${name} extends beyond the end of the file (truncated binary)`);
    end = Math.max(end, rawPtr + rawSize);
    sections.push(name);
  }
  return { ok: true, machine: MACHINES[machine] ?? "0x" + machine.toString(16), subsystem: SUBSYSTEMS[subsystem] ?? String(subsystem), pe32plus, sections, timestamp, overlayBytes: buf.length - end };
}

/** NSIS: the FirstHeader (flags, 0xDEADBEEF, "NullsoftInst") sits in the overlay after the PE sections. */
export function hasNsisHeader(buf) {
  const sig = Buffer.from([0xef, 0xbe, 0xad, 0xde, 0x4e, 0x75, 0x6c, 0x6c, 0x73, 0x6f, 0x66, 0x74, 0x49, 0x6e, 0x73, 0x74]);
  return buf.indexOf(sig) >= 0;
}

/** MSI is an OLE2 Compound File; Windows-only deeper checks (Property table) are done by inspect-artifact.ps1. */
export function isOleCompound(buf) {
  return buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
}
