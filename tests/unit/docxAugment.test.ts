import assert from "node:assert/strict";
import { test } from "node:test";
import JSZip from "jszip";
import { applyDocxMeta, augmentDocx, type DocxMeta } from "../../src/lib/docxAugment";

const docXml = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p>
<w:r><w:rPr/><w:t xml:space="preserve">Hello §CM1§quoted§/CM1§ mid §FN5§ end</w:t></w:r>
<w:r><w:rPr/><w:t xml:space="preserve">§INS1§added§/INS1§ and §DEL1§gone§/DEL1§</w:t></w:r>
</w:p>
</w:body></w:document>`;

const meta: DocxMeta = {
  comments: [{ id: 1, author: "Ann", date: "2026-01-01T10:00:00Z", text: "Please fix" }],
  notes: [{ id: 5, kind: "footnote", text: "Footnote body" }],
  revisions: [
    { id: 1, kind: "ins", author: "Ann", date: "2026-01-01T10:00:00Z" },
    { id: 1, kind: "del", author: "Bob", date: "2026-01-01T10:05:00Z" },
  ],
  trackChanges: true,
};

test("applyDocxMeta: tokens become real OOXML constructs, text preserved", () => {
  const out = applyDocxMeta(docXml, meta);
  assert.ok(out.includes('<w:commentRangeStart w:id="1"/>'));
  assert.ok(out.includes('<w:commentRangeEnd w:id="1"/>'));
  assert.ok(out.includes('<w:commentReference w:id="1"/>'));
  assert.ok(out.includes('<w:ins w:id="10001" w:author="Ann"'));
  assert.ok(out.includes("</w:ins>"));
  assert.ok(out.includes("<w:del"));
  assert.ok(out.includes("<w:delText"));
  assert.ok(out.includes("gone"));
  assert.ok(out.includes('<w:footnoteReference w:id="6"/>'));
  for (const t of ["Hello", "quoted", "mid", "end", "added", "and"]) assert.ok(out.includes(`>${t}<`) || out.includes(t), t);
  assert.ok(!out.includes("§"), "no tokens leak");
});

test("applyDocxMeta: TOC becomes fldSimple around cached entries", () => {
  const xml = `<w:body><w:p><w:r><w:t>§TOC§Оглавление</w:t></w:r></w:p><w:p><w:r><w:t>Глава 1 .... 1</w:t></w:r></w:p><w:p><w:r><w:t>Глава 2 .... 3§/TOC§</w:t></w:r></w:p></w:body>`;
  const out = applyDocxMeta(xml, { toc: true });
  const fld = out.indexOf("<w:fldSimple");
  const p1 = out.indexOf("Оглавление");
  const close = out.indexOf("</w:fldSimple>");
  const endText = out.indexOf("Глава 2");
  assert.ok(fld !== -1 && fld < p1, "field opens before first TOC paragraph");
  assert.ok(close > endText, "field closes after last TOC paragraph");
  assert.ok(out.includes("TOC \\o"));
  assert.ok(!out.includes("§"));
});

test("augmentDocx: adds comments/footnotes parts, relationships, trackRevisions", async () => {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file("word/_rels/document.xml.rels", `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file("word/document.xml", docXml);
  zip.file("word/styles.xml", `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"></w:styles>`);
  zip.file("word/settings.xml", `<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"></w:settings>`);
  const buf = await zip.generateAsync({ type: "uint8array" });
  const out = await augmentDocx(buf, meta);
  const z2 = await JSZip.loadAsync(out);
  const comments = await z2.file("word/comments.xml")!.async("string");
  assert.ok(comments.includes('w:author="Ann"'));
  assert.ok(comments.includes("Please fix"));
  const footnotes = await z2.file("word/footnotes.xml")!.async("string");
  assert.ok(footnotes.includes("Footnote body"));
  assert.ok(footnotes.includes('w:type="separator"'));
  const document = await z2.file("word/document.xml")!.async("string");
  assert.ok(document.includes("commentRangeStart"));
  const rels = await z2.file("word/_rels/document.xml.rels")!.async("string");
  assert.ok(rels.includes('Target="comments.xml"'));
  assert.ok(rels.includes('Target="footnotes.xml"'));
  const ct = await z2.file("[Content_Types].xml")!.async("string");
  assert.ok(ct.includes("/word/comments.xml"));
  const settings = await z2.file("word/settings.xml")!.async("string");
  assert.ok(settings.includes("<w:trackRevisions/>"));
});
