/* REV-01: tracked changes keep their ORIGINAL id / author / date across Open → Save → Reopen → Save. Synthetic fixture (not Word-origin). */
import assert from "node:assert/strict";
import { buildDocx, reopenSave, ab, check, done } from "./lib/docx-harness";
import { readDocxNative } from "../src/docxRead";
import JSZip from "jszip";

const body =
  `<w:p><w:r><w:t xml:space="preserve">Keep </w:t></w:r>` +
  `<w:ins w:id="101" w:author="Alice Ivanova" w:date="2023-03-14T09:26:53Z"><w:r><w:t>added by Alice</w:t></w:r></w:ins>` +
  `<w:del w:id="102" w:author="Bob Petrov" w:date="2022-11-02T17:05:00Z"><w:r><w:delText>removed by Bob</w:delText></w:r></w:del>` +
  `<w:ins w:id="205" w:author="Carol" w:date="2024-01-31T23:59:59Z"><w:r><w:rPr><w:b/></w:rPr><w:t>bold by Carol</w:t></w:r></w:ins></w:p>` +
  `<w:p><w:r><w:rPr><w:i/><w:rPrChange w:id="300" w:author="Dmitri" w:date="2021-07-07T07:07:07Z"><w:rPr><w:b/></w:rPr></w:rPrChange></w:rPr><w:t>format changed</w:t></w:r></w:p>`;

const attrsOf = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<w:${tag}\\b([^>]*)>`, "g"))].map((m) => m[1].trim());

(async () => {
  const seed = await buildDocx(body);
  const first = await reopenSave(seed);
  await check("reader exposes original revision metadata", () => {
    assert.match(first.read.html, /<ins class="tc" data-rev-id="101" data-rev-author="Alice Ivanova" data-rev-date="2023-03-14T09:26:53Z">/);
    assert.match(first.read.html, /<del class="tc" data-rev-id="102" data-rev-author="Bob Petrov"/);
    assert.match(first.read.html, /class="tc-fmt"[^>]*data-rev-author="Dmitri"/);
  });
  await check("save keeps w:ins/w:del id, author, date verbatim (no AuraWord / now)", () => {
    const ins = attrsOf(first.docXml, "ins"), del = attrsOf(first.docXml, "del");
    assert.ok(ins.includes('w:id="101" w:author="Alice Ivanova" w:date="2023-03-14T09:26:53Z"'), ins.join("|"));
    assert.ok(ins.includes('w:id="205" w:author="Carol" w:date="2024-01-31T23:59:59Z"'), ins.join("|"));
    assert.ok(del.includes('w:id="102" w:author="Bob Petrov" w:date="2022-11-02T17:05:00Z"'), del.join("|"));
    assert.ok(!first.docXml.includes('w:author="AuraWord"'));
  });
  await check("w:delText stays delText and deleted run gets no fake strike formatting", () => {
    assert.match(first.docXml, /<w:del [^>]*><w:r><w:delText[^>]*>removed by Bob<\/w:delText>/);
  });
  await check("w:rPrChange survives with author/date/id and the OLD rPr", () => {
    assert.match(first.docXml, /<w:rPrChange w:id="300" w:author="Dmitri" w:date="2021-07-07T07:07:07Z"><w:rPr[^>]*><w:b\/><\/w:rPr><\/w:rPrChange>/);
    assert.match(first.docXml, /<w:rPr><w:i\/><w:iCs\/><w:rPrChange/);
  });
  await check("second generation (reopen → save again) is stable", async () => {
    const second = await reopenSave(first.out);
    assert.deepEqual(attrsOf(second.docXml, "ins"), attrsOf(first.docXml, "ins"));
    assert.deepEqual(attrsOf(second.docXml, "del"), attrsOf(first.docXml, "del"));
    assert.deepEqual(attrsOf(second.docXml, "rPrChange"), attrsOf(first.docXml, "rPrChange"));
  });
  await check("NEW user revision does not collide with imported ids and is not attributed to the original authors", async () => {
    const r = await reopenSave(seed, (root) => {
      const p = root.ownerDocument.createElement("p");
      p.innerHTML = `<ins class="tc" data-rev-author="AuraWord" data-rev-date="2025-05-05T05:05:05Z">fresh</ins><del class="tc">fresh2</del>`;
      root.appendChild(p);
    });
    const all = [...r.docXml.matchAll(/<w:(?:ins|del|rPrChange)\b[^>]*w:id="(\d+)"/g)].map((m) => m[1]);
    assert.equal(new Set(all).size, all.length, "duplicate revision ids: " + all.join(","));
    assert.ok(r.docXml.includes('w:author="AuraWord" w:date="2025-05-05T05:05:05Z"'), "creation-time stamp must be kept");
    assert.ok(attrsOf(r.docXml, "ins").includes('w:id="101" w:author="Alice Ivanova" w:date="2023-03-14T09:26:53Z"'));
  });
  await check("saved package is a valid zip and the reader still sees imported revision ids", async () => {
    const z = await JSZip.loadAsync(first.out);
    assert.ok(z.file("word/document.xml"));
    const re = await readDocxNative(ab(first.out));
    assert.match(re.html, /data-rev-id="205"/);
  });
  done("REV-01 revisions");
})();
