/* Universal cross-suite DOCX compatibility & OPC integrity regression test. */
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import assert from "node:assert/strict";

const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser;
g.XMLSerializer = dom.window.XMLSerializer;
g.document = dom.window.document;
g.window = dom.window;
g.HTMLElement = dom.window.HTMLElement;
g.Node = dom.window.Node;

const { defaultModel, mkNode } = await import("../src/smartart/model");
const { saHTML } = await import("../src/smartart/dom");
const { buildDocx } = await import("../src/docx");
const { validateDocxPackage, MINIMAL_PNG_BYTES } = await import("../src/docxCompat");
const { shapeDrawing, shapeToFlatSvg } = await import("../src/shapes/ooxml");
const { writeShape } = await import("../src/shapes/model");
const { writeDocxNative } = await import("../src/docxWrite");

let checks = 0;
const ok = (cond: unknown, msg: string) => {
  assert.ok(cond, msg);
  checks++;
};

// 1. Hybrid visual export (default mode) with SmartArt, 3D shape, custom font, mirrorMargins, trackRevisions, watermark, chart SVG, SVG icon
const root = dom.window.document.createElement("div");
const sa = defaultModel("process1", [
  { ...mkNode("Шаг 1"), grad: { a: "#4472c4", b: "#2f5597", angle: 45 }, fx: { depth: 10, bevel: "soft", shadow: "outer", glow: "#ffc000" }, tx: { font: "Georgia", color: "#FFFFFF" } },
  mkNode("Шаг 2"),
]);
root.innerHTML =
  `<p style="font-family:'Trebuchet MS',sans-serif">Привет, <b>мир</b>!</p>` +
  `<div class="aw-chart" data-chart="c1" style="width:240px;height:140px"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 140"><rect x="10" y="20" width="60" height="100" fill="#156082"/></svg></div>` +
  saHTML(sa) +
  `<p><img src="data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="14" fill="#E97132"/></svg>').toString("base64")}" style="width:32px;height:32px" alt="dot"></p>`;

const shapeEl = dom.window.document.createElement("div");
writeShape(shapeEl, { prst: "roundRect", w: 140, h: 70, x: 20, y: 20, fill: "#156082", line: "#0E2841", shadow: true, d3: { rx: 20, ry: -15, rz: 0, depth: 12, bevel: 3, mat: "plastic", light: "balanced", persp: 30 } });
root.appendChild(shapeEl);

const built = await buildDocx(root as any, {
  wrapDoc: (b) => b,
  orientation: "portrait",
  margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
  bgColor: "#FFFDF5",
  mirrorMargins: true,
  evenAndOddHeaders: true,
  trackRevisions: true,
  watermark: { kind: "text", text: "ЧЕРНОВИК", diagonal: true, opacity: 0.25, color: "#808080", sizePt: 64 },
  header: "<p>Верх</p>",
  footer: "<p>Низ</p>",
});

const zip = await JSZip.loadAsync(built.blob);
const vr = await validateDocxPackage(zip);
ok(vr.ok, `Generated hybrid DOCX failed integrity check: ${vr.errors.join("; ")}`);

const docXml = await zip.file("word/document.xml")!.async("string");
const fontTable = await zip.file("word/fontTable.xml")!.async("string");
const settingsXml = await zip.file("word/settings.xml")!.async("string");
const headerXml = await zip.file("word/header1.xml")!.async("string");
const docRels = await zip.file("word/_rels/document.xml.rels")!.async("string");

ok(!docXml.includes('Requires="dgm"') && !docXml.includes("<dgm:relIds"), "Default visual mode must NOT emit dgm:relIds (avoids MS Word layout mess & WPS white square)");
ok(docXml.includes('name="AuraWordSmartArt_1"') && !!zip.file("word/media/safallback1.png"), "Default visual mode must emit universal PNG picture with AuraWordSmartArt marker");
ok(!docXml.includes("<aw:model"), "document.xml must not embed aw:model");
ok(!!zip.file("customXml/item1.xml") && !!zip.file("customXml/itemProps1.xml") && !!zip.file("customXml/_rels/item1.xml.rels"), "SmartArt round-trip model must live in properly linked customXml parts");
ok(docRels.includes('Target="../customXml/item1.xml"'), "document.xml.rels must reference customXml/item1.xml");
ok(!Object.keys(zip.files).some((k) => /auraword_sa\d+\.json$/i.test(k)), "No orphaned auraword_sa*.json allowed");

// Verify AuraWord re-imports the universal PNG SmartArt losslessly from customXml
const { readDocxNative } = await import("../src/docxRead");
const { parseDiagram } = await import("../src/smartart/ooxml");
const reimp = await readDocxNative(await built.blob.arrayBuffer(), {
  smartArt: async (_frag, _read, _readPartRel, customModelB64) => {
    if (!customModelB64) return null;
    const m = parseDiagram({ data: "<dgm:dataModel/>" }, { w: 576, h: 360 }, "", customModelB64);
    return saHTML(m);
  },
});
ok(reimp.stats.smartart === 1 && reimp.html.includes("Шаг 1") && reimp.html.includes("process1"), "Universal PNG SmartArt must round-trip losslessly back into AuraWord");

// Verify explicit office mode keeps pure Microsoft OOXML dgm:dataModel (no urn:auraword:smartart:1 extLst)
const officeBuilt = await buildDocx(root as any, {
  wrapDoc: (b) => b,
  orientation: "portrait",
  margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
  smartArtMode: "office",
});
const officeZip = await JSZip.loadAsync(officeBuilt.blob);
ok((await validateDocxPackage(officeZip)).ok, "Office mode DOCX must pass integrity check");
const dataXml = await officeZip.file("word/diagrams/data1.xml")!.async("string");
ok(!dataXml.includes("urn:auraword:smartart:1"), "dgm:dataModel must stay pure Microsoft OOXML (no urn:auraword:smartart:1 extLst)");

// Font table checks
ok(fontTable.includes('w:name="Aptos"') && fontTable.includes("w:altName"), "fontTable.xml must declare Aptos with altName");
ok(fontTable.includes('w:name="Trebuchet MS"'), "fontTable.xml must collect inline body fonts");
ok(fontTable.includes('w:name="Georgia"'), "fontTable.xml must collect SmartArt node fonts");
ok(fontTable.includes("w:panose1") && fontTable.includes("w:family") && fontTable.includes("w:charset") && fontTable.includes("w:pitch"), "fontTable.xml must include full ECMA-376 CT_Font metadata");

// Watermark check
ok(headerXml.includes("xmlns:v=") && headerXml.includes("xmlns:o=") && headerXml.includes("PowerPlusWaterMarkObject1") && headerXml.includes("ЧЕРНОВИК"), "Header must include cross-suite VML text watermark");

// CT_Settings strict order check
const seq = ["displayBackgroundShape", "mirrorMargins", "trackRevisions", "defaultTabStop", "evenAndOddHeaders", "characterSpacingControl", "compat"];
const idxs = seq.map((t) => settingsXml.indexOf(`<w:${t}`));
ok(idxs.every((i) => i >= 0), `settings.xml missing expected elements: ${seq.filter((_, k) => idxs[k] < 0).join(", ")}`);
for (let i = 1; i < idxs.length; i++) {
  ok(idxs[i] > idxs[i - 1], `CT_Settings order violation: ${seq[i - 1]} before ${seq[i]}`);
}

// 2. Hybrid shape helper test (unique IDs + mc:AlternateContent PNG fallback)
const flat = shapeToFlatSvg(shapeEl);
ok(flat.svg.includes("<svg") && flat.w > 140 && flat.h > 70, "shapeToFlatSvg must produce padded standalone SVG");
let seqId = 200;
const hybShape = shapeDrawing(shapeEl, () => "<w:p/>", () => ++seqId, { pngRelId: "rId99", picId: ++seqId });
ok(hybShape.includes("<mc:AlternateContent") && hybShape.includes('Requires="wps"') && hybShape.includes('<a:blip r:embed="rId99"'), "shapeDrawing with fallback must emit hybrid AlternateContent with PNG blip");

// 3. Compat mode must also contain ZERO orphan JSON files
const compatBuilt = await buildDocx(root as any, {
  wrapDoc: (b) => b,
  orientation: "portrait",
  margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
  smartArtMode: "compat",
});
const compatZip = await JSZip.loadAsync(compatBuilt.blob);
const compatVr = await validateDocxPackage(compatZip);
ok(compatVr.ok, `Compat mode DOCX failed integrity check: ${compatVr.errors.join("; ")}`);
ok(!Object.keys(compatZip.files).some((k) => /auraword_sa\d+\.json$/i.test(k)), "Compat mode must not emit orphaned auraword_sa*.json");

// 4. Negative tests for validateDocxPackage
const bad1 = await JSZip.loadAsync(built.blob);
bad1.file("word/diagrams/auraword_sa1.json", "{}");
ok(!(await validateDocxPackage(bad1)).ok, "NEGATIVE: validator must reject orphan auraword_sa1.json");

const bad2 = await JSZip.loadAsync(built.blob);
bad2.file("word/_rels/document.xml.rels", (await bad2.file("word/_rels/document.xml.rels")!.async("string")).replace("</Relationships>", '<Relationship Id="rIdBroken" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/missing.png"/></Relationships>'));
ok(!(await validateDocxPackage(bad2)).ok, "NEGATIVE: validator must reject broken .rels target");

const bad3 = await JSZip.loadAsync(built.blob);
bad3.file("[Content_Types].xml", (await bad3.file("[Content_Types].xml")!.async("string")).replace("</Types>", '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'));
ok(!(await validateDocxPackage(bad3)).ok, "NEGATIVE: validator must reject duplicate Content-Type Override");

const bad4 = await JSZip.loadAsync(built.blob);
bad4.file("word/document.xml", (await bad4.file("word/document.xml")!.async("string")).replace(/<wp:docPr id="\d+"/g, '<wp:docPr id="101"'));
ok(!(await validateDocxPackage(bad4)).ok, "NEGATIVE: validator must reject duplicate wp:docPr id");

const bad5 = await JSZip.loadAsync(built.blob);
const svgRelMatch = /Id="([^"]+)"[^>]*Target="media\/[^"]+\.svg"/.exec(await bad5.file("word/_rels/document.xml.rels")!.async("string"));
ok(!!svgRelMatch, "Expected SVG image relationship in test package");
bad5.file("word/document.xml", (await bad5.file("word/document.xml")!.async("string")).replace(/<a:blip r:embed="[^"]+">/, `<a:blip r:embed="${svgRelMatch![1]}">`));
ok(!(await validateDocxPackage(bad5)).ok, "NEGATIVE: validator must reject bare SVG a:blip without PNG fallback");

// 5. Sanity check MINIMAL_PNG_BYTES signature
ok(MINIMAL_PNG_BYTES[0] === 0x89 && MINIMAL_PNG_BYTES[1] === 0x50 && MINIMAL_PNG_BYTES.length > 50, "MINIMAL_PNG_BYTES must be a valid PNG");

// 6. Verify writeDocxNative with empty doc still emits valid fontTable.xml
const emptyRoot = dom.window.document.createElement("div");
emptyRoot.innerHTML = "<p>Тест</p>";
const emptyRes = await writeDocxNative(emptyRoot as any, { orientation: "portrait", margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 } });
const emptyZip = await JSZip.loadAsync(emptyRes.data);
ok((await validateDocxPackage(emptyZip)).ok && !!emptyZip.file("word/fontTable.xml"), "Minimal document must pass validation and include fontTable.xml");

console.log(`DOCX cross-suite compatibility test: ${checks} checks, 0 failures`);
