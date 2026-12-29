/* OPC-01: opaque objects (chart / OLE / VML pict) survive a save with relationships, content types, bytes and BODY POSITION; the ledger classifies every part.
 * Synthetic fixture shaped like Word output (NOT a Word-origin file). */
import assert from "node:assert/strict";
import { buildDocx, reopenSave, PNG_BYTES, check, done, ab } from "./lib/docx-harness";
import { readDocxNative } from "../src/docxRead";
import { USER_DELETED } from "../src/opcKeep";

const XLSX = Uint8Array.from([0x50, 0x4b, 3, 4, 1, 2, 3, 4, 5, 6, 7, 8, 9, 250, 251, 252]); // opaque bytes: must come back identical
const OLEBIN = Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 42, 42, 42]);
const PRINTER = Uint8Array.from([1, 1, 1, 1]);
const CHART_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:chart><c:plotArea><c:layout/></c:plotArea></c:chart><c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>`;
const RT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";

const chartRun = `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="5486400" cy="3200400"/><wp:docPr id="7" name="Chart 1"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId20"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
const oleRun = `<w:r><w:object w:dxaOrig="1520" w:dyaOrig="960"><v:shape id="_x0000_i1025" type="#_x0000_t75" style="width:76pt;height:48pt" xmlns:v="urn:schemas-microsoft-com:vml"><v:imagedata r:id="rId21" o:title="" xmlns:o="urn:schemas-microsoft-com:office:office"/></v:shape><o:OLEObject Type="Embed" ProgID="Excel.Sheet.12" ShapeID="_x0000_i1025" DrawAspect="Icon" ObjectID="_1234" r:id="rId22" xmlns:o="urn:schemas-microsoft-com:office:office"/></w:object></w:r>`;
const body = `<w:p><w:r><w:t>BEFORE-CHART</w:t></w:r></w:p><w:p>${chartRun}</w:p><w:p><w:r><w:t>BETWEEN</w:t></w:r></w:p><w:p><w:r><w:t>text </w:t></w:r>${oleRun}<w:r><w:t> AFTER-OLE</w:t></w:r></w:p>`;

const docRels = `<Relationship Id="rId20" Type="${RT}chart" Target="charts/chart1.xml"/><Relationship Id="rId21" Type="${RT}image" Target="media/oleicon.png"/><Relationship Id="rId22" Type="${RT}oleObject" Target="embeddings/oleObject1.bin"/><Relationship Id="rId23" Type="${RT}printerSettings" Target="printerSettings/printerSettings1.bin"/>`;
const contentTypes = `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/><Default Extension="bin" ContentType="application/vnd.openxmlformats-officedocument.oleObject"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`;
const files = {
  "word/charts/chart1.xml": CHART_XML,
  "word/charts/_rels/chart1.xml.rels": `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RT}package" Target="../embeddings/Microsoft_Excel_Sheet1.xlsx"/></Relationships>`,
  "word/embeddings/Microsoft_Excel_Sheet1.xlsx": XLSX,
  "word/embeddings/oleObject1.bin": OLEBIN,
  "word/media/oleicon.png": PNG_BYTES,
  "word/printerSettings/printerSettings1.bin": PRINTER,
};

(async () => {
  const seed = await buildDocx(body, { files, contentTypes, docRels });
  const g1 = await reopenSave(seed);

  await check("reader shows non-editable chips instead of dropping chart/OLE", () => {
    assert.equal((g1.read.html.match(/class="aw-opaque"/g) ?? []).length, 2);
    assert.match(g1.read.html, /⟦Диаграмма⟧/); assert.match(g1.read.html, /⟦Встроенный объект \(OLE\)⟧/);
    assert.ok(!g1.read.kept!.lost.some((l) => /charts|embeddings/.test(l)), "chart/embeddings must no longer be reported as lost: " + g1.read.kept!.lost);
  });
  await check("chart: same BODY POSITION (between BEFORE-CHART and BETWEEN), new rId resolves to chart part", async () => {
    const d = g1.docXml;
    const i0 = d.indexOf("BEFORE-CHART"), ic = d.indexOf("c:chart"), i1 = d.indexOf("BETWEEN");
    assert.ok(i0 > 0 && ic > i0 && i1 > ic, `order ${i0} ${ic} ${i1}`);
    const rid = /<c:chart\b[^>]*\br:id="([^"]+)"|<c:chart\b[^>]*:id="([^"]+)"/.exec(d)!;
    const id = rid[1] ?? rid[2];
    const rels = await g1.zip.file("word/_rels/document.xml.rels")!.async("string");
    const m = new RegExp(`<Relationship Id="${id}" Type="${RT}chart" Target="charts/chart1.xml"`).exec(rels);
    assert.ok(m, `relationship ${id} → chart not found in ${rels}`);
  });
  await check("chart part, its rels and the embedded workbook are byte-identical; content types kept", async () => {
    assert.equal(await g1.zip.file("word/charts/chart1.xml")!.async("string"), CHART_XML);
    assert.deepEqual(await g1.zip.file("word/embeddings/Microsoft_Excel_Sheet1.xlsx")!.async("uint8array"), XLSX);
    const ct = await g1.zip.file("[Content_Types].xml")!.async("string");
    assert.match(ct, /PartName="\/word\/charts\/chart1\.xml" ContentType="application\/vnd\.openxmlformats-officedocument\.drawingml\.chart\+xml"/);
    assert.match(ct, /xlsx|Microsoft_Excel_Sheet1/);
    const crels = await g1.zip.file("word/charts/_rels/chart1.xml.rels")!.async("string");
    assert.match(crels, /Target="\.\.\/embeddings\/Microsoft_Excel_Sheet1\.xlsx"/);
  });
  await check("OLE object: ProgID kept, both rIds (preview image + embedding) re-issued and resolve; position after 'text '", async () => {
    const d = g1.docXml;
    assert.match(d, /ProgID="Excel\.Sheet\.12"/);
    assert.ok(d.indexOf("text ") < d.indexOf("w:object") && d.indexOf("w:object") < d.indexOf("AFTER-OLE"));
    const rels = await g1.zip.file("word/_rels/document.xml.rels")!.async("string");
    const ole = /OLEObject[^>]*:id="([^"]+)"/.exec(d)![1], img = /imagedata[^>]*:id="([^"]+)"/.exec(d)![1];
    assert.match(rels, new RegExp(`Id="${ole}" Type="${RT}oleObject" Target="embeddings/oleObject1.bin"`));
    assert.match(rels, new RegExp(`Id="${img}" Type="${RT}image" Target="media/oleicon.png"`));
    assert.deepEqual(await g1.zip.file("word/embeddings/oleObject1.bin")!.async("uint8array"), OLEBIN);
    assert.deepEqual(await g1.zip.file("word/media/oleicon.png")!.async("uint8array"), PNG_BYTES);
  });
  await check("ledger: every source part has exactly one status; chart/embeddings PRESERVED VERBATIM; printerSettings reported LOST", async () => {
    const { buildLedger } = await import("../src/opcKeep");
    const ledger = await buildLedger(g1.read.kept!.sourceParts, g1.zip);
    const src = g1.read.kept!.sourceParts!.map((p) => p.path).sort();
    assert.deepEqual(ledger.map((e) => e.path).sort(), src, "ledger must cover every source part");
    const st = (p: string) => ledger.find((e) => e.path === p)?.status;
    assert.equal(st("word/charts/chart1.xml"), "PRESERVED VERBATIM");
    assert.equal(st("word/embeddings/Microsoft_Excel_Sheet1.xlsx"), "PRESERVED VERBATIM");
    assert.equal(st("word/embeddings/oleObject1.bin"), "PRESERVED VERBATIM");
    assert.equal(st("word/document.xml"), "REGENERATED");
    assert.equal(st("word/printerSettings/printerSettings1.bin"), "LOST");
  });
  await check("writer result carries the ledger and counts only real losses (printerSettings = 1)", async () => {
    const { writeDocxNative } = await import("../src/docxWrite");
    const root = (await import("./lib/docx-harness")).doc.createElement("div"); root.innerHTML = g1.read.html;
    const w = await writeDocxNative(root, { orientation: "portrait", margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 }, kept: g1.read.kept });
    assert.equal(w.stats.opaquePreserved, 2); assert.equal(w.stats.ledgerLost, 1);
    assert.ok(w.ledger.length > 5);
  });
  await check("second generation keeps chart+OLE (reopen → save again)", async () => {
    const g2 = await reopenSave(g1.out);
    assert.match(g2.docXml, /c:chart/); assert.match(g2.docXml, /ProgID="Excel\.Sheet\.12"/);
    assert.deepEqual(await g2.zip.file("word/embeddings/Microsoft_Excel_Sheet1.xlsx")!.async("uint8array"), XLSX);
    assert.deepEqual(await g2.zip.file("word/embeddings/oleObject1.bin")!.async("uint8array"), OLEBIN);
    assert.ok(!g2.read.kept!.lost.some((l) => /charts|embeddings/.test(l)));
  });
  await check("user deletes the chart chip: chart parts are NOT written as orphans; ledger marks them as user-deleted, not as a silent loss", async () => {
    const r = await reopenSave(seed, (root) => { root.querySelector('[data-opaque="0"]')!.remove(); });
    assert.doesNotMatch(r.docXml, /c:chart/);
    assert.equal(r.zip.file("word/charts/chart1.xml"), null);
    assert.ok(r.zip.file("word/embeddings/oleObject1.bin"), "OLE must still be there");
    const { buildLedger } = await import("../src/opcKeep");
    void buildLedger; // ledger from the writer:
    const { writeDocxNative } = await import("../src/docxWrite");
    const root = (await import("./lib/docx-harness")).doc.createElement("div"); root.innerHTML = r.read.html; root.querySelector('[data-opaque="0"]')!.remove();
    const w = await writeDocxNative(root, { orientation: "portrait", margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 }, kept: r.read.kept });
    const e = w.ledger.find((x) => x.path === "word/charts/chart1.xml")!;
    assert.equal(e.status, "LOST"); assert.equal(e.note, USER_DELETED);
  });
  await check("dangling opaque id (pasted from another document) is not silently invented: counted as unsupported, no XML emitted", async () => {
    const { writeDocxNative } = await import("../src/docxWrite");
    const root = (await import("./lib/docx-harness")).doc.createElement("div");
    root.innerHTML = `<p>x<span class="aw-opaque" data-opaque="99">chip</span></p>`;
    const w = await writeDocxNative(root, { orientation: "portrait", margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 }, kept: g1.read.kept });
    assert.equal(w.stats.unsupported, 1); assert.equal(w.stats.opaquePreserved ?? 0, 0);
  });
  void ab; void readDocxNative;
  done("OPC-01 ledger + opaque objects");
})();
