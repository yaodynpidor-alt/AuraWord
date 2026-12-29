/* Verifies lossless styles.xml/settings.xml preservation and real wp:anchor floating image round-trip. */
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import assert from "node:assert/strict";

const dom = new JSDOM("<!doctype html><html><body></body></html>");
(globalThis as Record<string, unknown>).window = dom.window;
(globalThis as Record<string, unknown>).document = dom.window.document;
(globalThis as Record<string, unknown>).DOMParser = dom.window.DOMParser;
(globalThis as Record<string, unknown>).HTMLElement = dom.window.HTMLElement;
(globalThis as Record<string, unknown>).Node = dom.window.Node;
(globalThis as Record<string, unknown>).XMLSerializer = dom.window.XMLSerializer;

import { readDocxNative } from "../src/docxRead";
import { writeDocxNative } from "../src/docxWrite";

const PNG_1X1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

let passed = 0;
const check = (name: string, fn: () => void | Promise<void>) => Promise.resolve(fn()).then(() => { passed++; console.log("PASS", name); });

async function buildSeedDocx(): Promise<Uint8Array> {
  const z = new JSZip();
  z.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>`);
  z.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  z.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>`);
  z.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello Word</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`);
  z.file("word/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="MyBrandTitle"><w:name w:val="My Brand Title"/><w:basedOn w:val="Normal"/></w:style><w:style w:type="table" w:styleId="MyCorpTable"><w:name w:val="My Corp Table"/><w:tblStylePr w:type="firstRow"><w:rPr><w:b/></w:rPr></w:tblStylePr></w:style></w:styles>`);
  z.file("word/settings.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:trackRevisions/><w:evenAndOddHeaders/><w:defaultTabStop w:val="1440"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="16"/></w:compat></w:settings>`);
  return z.generateAsync({ type: "uint8array" });
}

(async () => {
  const seed = await buildSeedDocx();
  const read1 = await readDocxNative(seed.buffer.slice(seed.byteOffset, seed.byteOffset + seed.byteLength) as ArrayBuffer);
  await check("reader captures original styles.xml and settings.xml", () => {
    assert.ok(read1.kept?.sourceStylesXml?.includes('w:styleId="MyBrandTitle"'));
    assert.ok(read1.kept?.sourceSettingsXml?.includes("<w:trackRevisions/>"));
  });

  const body = dom.window.document.createElement("div");
  body.innerHTML = `<p>Edited<img src="${PNG_1X1}" alt="logo" data-wrap="square" data-align-h="right" style="width:100px;height:50px;float:right"><img src="${PNG_1X1}" alt="bg" data-wrap="behind" data-pos-x="20" data-pos-y="10" style="width:80px;height:40px"></p>`;
  const out = await writeDocxNative(body, {
    orientation: "portrait",
    margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
    kept: read1.kept,
    bgColor: "#fff8e7",
  });
  const z = await JSZip.loadAsync(out.data);
  const stylesOut = await z.file("word/styles.xml")!.async("string");
  const settingsOut = await z.file("word/settings.xml")!.async("string");
  const docOut = await z.file("word/document.xml")!.async("string");

  await check("writer preserves custom styles, docDefaults, basedOn, and tblStylePr", () => {
    assert.ok(stylesOut.includes('w:ascii="Georgia"'));
    assert.ok(stylesOut.includes('w:styleId="MyBrandTitle"'));
    assert.ok(stylesOut.includes('w:basedOn w:val="Normal"'));
    assert.ok(stylesOut.includes('w:styleId="MyCorpTable"'));
    assert.ok(stylesOut.includes('w:tblStylePr w:type="firstRow"'));
  });
  await check("writer merges missing AuraWord style definitions without overwriting source", () => {
    assert.ok(stylesOut.includes('w:styleId="Heading1"'));
  });
  await check("writer preserves source settings.xml and injects displayBackgroundShape", () => {
    assert.ok(settingsOut.includes("<w:trackRevisions/>"));
    assert.ok(settingsOut.includes("<w:evenAndOddHeaders/>"));
    assert.ok(settingsOut.includes('w:defaultTabStop w:val="1440"'));
    assert.ok(settingsOut.includes('w:val="16"'));
    assert.ok(settingsOut.includes("<w:displayBackgroundShape/>"));
  });
  await check("writer exports floating images as real DrawingML wp:anchor", () => {
    assert.match(docOut, /<wp:anchor\b[^>]*behindDoc="0"[^>]*>[\s\S]*?<wp:align>right<\/wp:align>[\s\S]*?<wp:wrapSquare wrapText="bothSides"\/>/);
    assert.match(docOut, /<wp:anchor\b[^>]*behindDoc="1"[^>]*>[\s\S]*?<wp:wrapNone\/>/);
  });

  const read2 = await readDocxNative(out.data.buffer.slice(out.data.byteOffset, out.data.byteOffset + out.data.byteLength) as ArrayBuffer);
  await check("reader round-trips wp:anchor wrap mode and horizontal align", () => {
    assert.match(read2.html, /data-wrap="square"/);
    assert.match(read2.html, /data-align-h="right"/);
    assert.match(read2.html, /float:right/);
    assert.match(read2.html, /data-wrap="behind"/);
  });

  console.log(`ALL PASSED (${passed} checks)`);
})().catch((e) => { console.error(e); process.exit(1); });
