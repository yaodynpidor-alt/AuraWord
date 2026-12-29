/* Shared helpers for DOCX regression tests: jsdom globals + a tiny OPC builder + read/write wrappers.
 * Fixtures built here are SYNTHETIC (hand-written WordprocessingML following what Word emits); they are NOT Word-origin files. */
import { JSDOM } from "jsdom";
import JSZip from "jszip";

const dom = new JSDOM("<!doctype html><html><body></body></html>");
const g = globalThis as Record<string, unknown>;
g.window = dom.window; g.document = dom.window.document; g.DOMParser = dom.window.DOMParser; g.HTMLElement = dom.window.HTMLElement; g.Node = dom.window.Node;
g.XMLSerializer = dom.window.XMLSerializer;
export const doc = dom.window.document;

import { readDocxNative, type ReadResult } from "../../src/docxRead";
import { writeDocxNative, type WriteOpts } from "../../src/docxWrite";

export const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
export const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
export const PNG_1X1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
export const PNG_BYTES = Uint8Array.from(Buffer.from(PNG_1X1.split(",")[1], "base64"));

export interface Fixture { files: Record<string, string | Uint8Array>; contentTypes?: string; docRels?: string }
/** build a minimal but valid DOCX from raw parts; document.xml body is `body`, extra parts via `files` */
export async function buildDocx(body: string, extra: Fixture = { files: {} }): Promise<Uint8Array> {
  const z = new JSZip();
  const ct = extra.contentTypes ?? `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>`;
  z.file("[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${ct}</Types>`);
  z.file("_rels/.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  z.file("word/_rels/document.xml.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${extra.docRels ?? ""}</Relationships>`);
  z.file("word/document.xml", `${XML}<w:document ${W_NS}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  for (const [p, d] of Object.entries(extra.files)) z.file(p, d);
  return z.generateAsync({ type: "uint8array" });
}
export const ab = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
export const OPTS: WriteOpts = { orientation: "portrait", margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 } };

/** Open → (optional DOM edit) → Save. Returns both the produced zip and the intermediate read result. */
export async function reopenSave(data: Uint8Array, edit?: (root: HTMLElement) => void): Promise<{ read: ReadResult; out: Uint8Array; zip: JSZip; docXml: string }> {
  const read = await readDocxNative(ab(data));
  const root = doc.createElement("div");
  root.innerHTML = read.html;
  edit?.(root);
  const w = await writeDocxNative(root, { ...OPTS, kept: read.kept, header: read.header, footer: read.footer });
  const zip = await JSZip.loadAsync(w.data);
  return { read, out: w.data, zip, docXml: await zip.file("word/document.xml")!.async("string") };
}

let passed = 0, failed = 0;
export async function check(name: string, fn: () => void | Promise<void>) {
  try { await fn(); passed++; console.log("PASS", name); } catch (e) { failed++; console.log("FAIL", name, "\n   ", (e as Error).message.split("\n").slice(0, 6).join("\n    ")); }
}
export function done(label: string) {
  console.log(`${label}: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}
