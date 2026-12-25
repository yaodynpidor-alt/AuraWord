import assert from "node:assert/strict";
import { test } from "node:test";
import JSZip from "jszip";
import HTMLtoDOCX from "html-to-docx";
import mammoth from "mammoth";
import { augmentDocx, type DocxMeta } from "../../src/lib/docxAugment";
import { IMPORT_STYLE_MAP, postProcessHtml, prepareParts } from "../../src/lib/docxPrepare";

/**
 * Full loop: editor HTML (with §-tokens, as produced by the client's
 * DOCX export preparation) -> html-to-docx -> augmentDocx (real OOXML
 * comments/footnotes/revisions) -> prepareParts -> mammoth -> editor HTML.
 */
test("DOCX round-trip preserves comment, footnote and tracked changes", async () => {
  const bodyHtml =
    `<p>Hello <span>§CM1§quoted§/CM1§</span> note<span>§FN1§</span> ` +
    `<ins>§INS1§added§/INS1§</ins> <del>§DEL1§gone§/DEL1§</del></p>`;
  const meta: DocxMeta = {
    comments: [{ id: 1, author: "Ann", date: "2026-01-01T10:00:00Z", text: "Please fix" }],
    notes: [{ id: 1, kind: "footnote", text: "Footnote body" }],
    revisions: [
      { id: 1, kind: "ins", author: "Ann", date: "2026-01-01T10:00:00Z" },
      { id: 1, kind: "del", author: "Bob", date: "2026-01-01T10:05:00Z" },
    ],
    trackChanges: true,
  };
  const plain = await HTMLtoDOCX(
    `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${bodyHtml}</body></html>`,
    null,
    { title: "Roundtrip" },
  );
  const plainBuf = plain instanceof Buffer ? plain : Buffer.from(await (plain as Blob).arrayBuffer());
  const augmented = await augmentDocx(plainBuf, meta);

  const zip = await JSZip.loadAsync(augmented);
  const parts = new Map<string, string>();
  for (const name of Object.keys(zip.files)) {
    if (/^word\/(document|styles|comments|footnotes|endnotes)\.xml$/.test(name) || /^word\/(header|footer)\d*\.xml$/.test(name)) {
      parts.set(name, await zip.file(name)!.async("string"));
    }
  }
  const prepared = prepareParts(parts);
  zip.file("word/document.xml", prepared.documentXml);
  zip.file("word/styles.xml", prepared.stylesXml);
  const rezip = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const result = await mammoth.convertToHtml({ buffer: rezip }, { styleMap: [...IMPORT_STYLE_MAP] });
  const post = postProcessHtml(result.value, prepared);

  assert.ok(post.html.includes('class="aw-comment"'), `comment span restored: ${post.html}`);
  assert.equal(post.comments.length, 1);
  assert.equal(post.comments[0].text, "Please fix");
  assert.equal(post.comments[0].quote, "quoted");
  assert.ok(post.html.includes("<ins"), `ins restored: ${post.html}`);
  assert.ok(post.html.includes("added"));
  assert.ok(post.html.includes("<del"), `del restored: ${post.html}`);
  assert.ok(post.html.includes("gone"));
  assert.ok(post.html.includes("aw-fn"), `footnote marker restored: ${post.html}`);
  assert.equal(post.notes.length, 1);
  assert.equal(post.notes[0].text, "Footnote body");
  assert.ok(!post.html.includes("§"), "no tokens left");
});
