import assert from "node:assert/strict";
import { test } from "node:test";
import { postProcessHtml, prepareParts, type PreparedDocx } from "../../src/lib/docxPrepare";

const documentXml = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Title</w:t></w:r></w:p>
<w:p><w:commentRangeStart w:id="0"/><w:r><w:t>quoted</w:t></w:r><w:commentRangeEnd w:id="0"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="0"/></w:r><w:r><w:t> tail</w:t></w:r><w:r><w:footnoteReference w:id="2"/></w:r></w:p>
<w:p><w:ins w:id="1" w:author="Ann" w:date="2026-01-01T10:00:00Z"><w:r><w:t>new</w:t></w:r></w:ins><w:del w:id="2" w:author="Bob" w:date="2026-01-01T10:05:00Z"><w:r><w:delText>old</w:delText></w:r></w:del></w:p>
<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="1080"/><w:cols w:num="2"/></w:sectPr>
</w:body></w:document>`;

function fixture(): PreparedDocx {
  const parts = new Map<string, string>([
    ["word/document.xml", documentXml],
    ["word/comments.xml", `<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:comment w:id="0" w:author="Ann" w:date="2026-01-01T10:00:00Z"><w:p><w:r><w:t>Fix this</w:t></w:r></w:p></w:comment></w:comments>`],
    ["word/footnotes.xml", `<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:footnote w:type="separator" w:id="0"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:id="2"><w:p><w:r><w:t>Note text</w:t></w:r></w:p></w:footnote></w:footnotes>`],
    ["word/header1.xml", `<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>My header</w:t></w:r></w:p></w:hdr>`],
    ["word/styles.xml", `<?xml version="1.0"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"></w:styles>`],
  ]);
  return prepareParts(parts);
}

test("prepareParts: page setup from sectPr (landscape A4, margins, columns, header)", () => {
  const prep = fixture();
  assert.equal(prep.page.size, "A4");
  assert.equal(prep.page.orientation, "landscape");
  assert.equal(prep.page.columns, 2);
  assert.equal(prep.page.header, "My header");
  assert.ok(prep.page.margins);
  assert.equal(prep.page.margins.top, 1.27);
  assert.equal(prep.page.margins.left, 1.91);
});

test("prepareParts: comments/footnotes/revisions become marker tokens", () => {
  const prep = fixture();
  assert.ok(prep.documentXml.includes("§CM0§"));
  assert.ok(prep.documentXml.includes("§/CM0§"));
  assert.ok(!prep.documentXml.includes("commentReference"));
  assert.ok(prep.documentXml.includes("§FN2§"));
  assert.ok(prep.documentXml.includes("§INS1§"));
  assert.ok(prep.documentXml.includes("§DEL2§"));
  assert.ok(!prep.documentXml.includes("delText"), "delText converted to w:t");
  assert.ok(prep.documentXml.includes("<w:strike/>"));
  assert.ok(prep.documentXml.includes('w:val="AwFootnote"'));
  assert.ok(prep.stylesXml.includes("AuraWord Mark"));
  assert.equal(prep.revisions.length, 2);
  assert.equal(prep.revisions[0].author, "Ann");
  assert.equal(prep.revisions[1].kind, "del");
});

test("postProcessHtml: markers become comment/ins/del/footnote markup", () => {
  const prep = fixture();
  const html =
    `<h1>Title</h1><p><span class="aw-mark">§CM0§</span>quoted<span class="aw-mark">§/CM0§</span> tail<span class="aw-mark">§FN2§</span></p>` +
    `<p><span class="aw-mark">§INS1§</span>new<span class="aw-mark">§/INS1§</span> <span class="aw-mark">§DEL2§</span><s>old</s><span class="aw-mark">§/DEL2§</span></p>` +
    `<p class="aw-footnote-para"><span class="aw-mark">§FNT2§</span>Note text</p>`;
  const out = postProcessHtml(html, prep);
  assert.equal(out.comments.length, 1);
  assert.equal(out.comments[0].id, 1);
  assert.equal(out.comments[0].text, "Fix this");
  assert.equal(out.comments[0].quote, "quoted");
  assert.ok(out.html.includes('<span class="aw-comment" data-cid="1">quoted</span>'));
  assert.ok(out.html.includes('<ins class="aw-ins" data-author="Ann"'));
  assert.ok(out.html.includes(">new</ins>"));
  assert.ok(out.html.includes('<del class="aw-del" data-author="Bob"'));
  assert.ok(out.html.includes("old") && out.html.includes("</del>"));
  assert.ok(out.html.includes('<sup class="aw-fn" data-fn="1" data-kind="footnote"><a href="#fn-1">1</a></sup>'));
  assert.equal(out.notes.length, 1);
  assert.equal(out.notes[0].text, "Note text");
  assert.ok(!out.html.includes("aw-footnote-para"));
  assert.ok(!out.html.includes("§"));
});
