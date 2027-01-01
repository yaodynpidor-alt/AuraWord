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
ok(vr.ok, `Generated default compat DOCX failed integrity check: ${vr.errors.join("; ")}`);

const docXml = await zip.file("word/document.xml")!.async("string");
const fontTable = await zip.file("word/fontTable.xml")!.async("string");
const settingsXml = await zip.file("word/settings.xml")!.async("string");
const headerXml = await zip.file("word/header1.xml")!.async("string");
const docRels = await zip.file("word/_rels/document.xml.rels")!.async("string");

ok(!docXml.includes('Requires="dgm"') && !docXml.includes("<dgm:relIds"), "Default compat mode must NOT emit dgm:relIds");
ok(!docXml.includes("<wpg:wgp") && docXml.includes("<wps:wsp") && docXml.includes("<w:tbl>"), "Default compat mode must emit ungrouped independent <wps:wsp> shapes inside a fixed borderless 1x1 table");
ok(!docXml.includes('Requires="wpg"') && !docXml.includes('Requires="wps"') && !zip.file("word/media/safallback1.png"), "Default compat mode must NOT wrap shapes/SmartArt in mc:AlternateContent PNG fallback");
ok(!docXml.includes("<aw:model"), "document.xml must not embed aw:model");
ok(!!zip.file("customXml/item1.xml") && !!zip.file("customXml/itemProps1.xml") && !!zip.file("customXml/_rels/item1.xml.rels"), "SmartArt round-trip model must live in properly linked customXml parts");
ok(docRels.includes('Target="../customXml/item1.xml"'), "document.xml.rels must reference customXml/item1.xml");
ok(!Object.keys(zip.files).some((k) => /auraword_sa\d+\.json$/i.test(k)), "No orphaned auraword_sa*.json allowed");
for (const [, ppr] of docXml.matchAll(/<w:pPr>([\s\S]*?)<\/w:pPr>/g)) {
  const spI = ppr.indexOf("<w:spacing"), indI = ppr.indexOf("<w:ind"), jcI = ppr.indexOf("<w:jc");
  if (spI >= 0 && jcI >= 0) ok(spI < jcI, "CT_PPr violation: w:spacing must precede w:jc");
  if (spI >= 0 && indI >= 0) ok(spI < indI, "CT_PPr violation: w:spacing must precede w:ind");
  if (indI >= 0 && jcI >= 0) ok(indI < jcI, "CT_PPr violation: w:ind must precede w:jc");
}

// Verify AuraWord re-imports the editable compat SmartArt losslessly from customXml
const { readDocxNative } = await import("../src/docxRead");
const { loadSAFrag } = await import("../src/docx");
const { parseDiagram } = await import("../src/smartart/ooxml");
const { saHTML: saHtmlFn } = await import("../src/smartart/dom");
ok(docXml.includes("<wp:anchor ") && docXml.includes('layoutInCell="1"') && docXml.includes("<wp:wrapNone/>"), "Compat SmartArt must emit ungrouped layoutInCell=1 wp:anchor shapes so MS Word/WPS edit every block on first click");
const reimp = await readDocxNative(await built.blob.arrayBuffer(), {
  smartArt: async (frag, read, readPartRel, customModelB64) => {
    const m = await loadSAFrag(frag, read, readPartRel, customModelB64);
    return m ? saHtmlFn(m) : null;
  },
});
ok(reimp.stats.smartart === 1 && reimp.html.includes("Шаг 1") && reimp.html.includes("process1"), "Editable compat SmartArt must round-trip losslessly back into AuraWord");

// Simulate WPS modifying text & fill inside <wpg:wgp> WITHOUT touching customXml/item1.xml
const wpsZip1 = await JSZip.loadAsync(built.blob);
let wpsDoc1 = await wpsZip1.file("word/document.xml")!.async("string");
wpsDoc1 = wpsDoc1.replace("Шаг 2", "Отредактировано в WPS").replace(/<a:srgbClr val="156082"/, '<a:srgbClr val="C00000"');
wpsZip1.file("word/document.xml", wpsDoc1);
const wpsReimp1 = await readDocxNative(await wpsZip1.generateAsync({ type: "arraybuffer" }), {
  smartArt: async (frag, read, readPartRel, customModelB64) => {
    const m = await loadSAFrag(frag, read, readPartRel, customModelB64);
    return m ? saHtmlFn(m) : null;
  },
});
ok(wpsReimp1.stats.smartart === 1 && wpsReimp1.html.includes("Отредактировано в WPS") && !wpsReimp1.html.includes(">Шаг 2<"), "AuraWord MUST preserve text edits made in WPS inside compat SmartArt (never overwrite with stale customXml)");

// Simulate WPS adding a 3rd text shape inside the SmartArt table cell WITHOUT touching customXml/item1.xml
const wpsZip2 = await JSZip.loadAsync(built.blob);
let wpsDoc2 = await wpsZip2.file("word/document.xml")!.async("string");
const extraAnchor = `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251999999" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="914400" cy="457200"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="999" name="Shape 999"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><wps:cNvPr id="998" name="Shape 998"/><wps:cNvSpPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="914400" cy="457200"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="00AA00"/></a:solidFill><a:ln><a:noFill/></a:ln></wps:spPr><wps:txbx><w:txbxContent><w:p><w:r><w:t>Новый блок из WPS</w:t></w:r></w:p></w:txbxContent></wps:txbx><wps:bodyPr/></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
wpsDoc2 = wpsDoc2.replace("</w:p></w:tc></w:tr></w:tbl>", extraAnchor + "</w:p></w:tc></w:tr></w:tbl>");
wpsZip2.file("word/document.xml", wpsDoc2);
const wpsReimp2 = await readDocxNative(await wpsZip2.generateAsync({ type: "arraybuffer" }), {
  smartArt: async (frag, read, readPartRel, customModelB64) => {
    const m = await loadSAFrag(frag, read, readPartRel, customModelB64);
    return m ? saHtmlFn(m) : null;
  },
});
ok(wpsReimp2.stats.smartart === 0 && wpsReimp2.stats.shapes >= 1 && wpsReimp2.html.includes("Новый блок из WPS"), "When WPS adds/removes shapes inside a SmartArt table, AuraWord MUST import the live shapes instead of stale customXml");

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

// Simulate Word/WPS editing text in office mode dgm:dataModel WITHOUT touching customXml
officeZip.file("word/diagrams/data1.xml", dataXml.replace("Шаг 1", "Правка в Word dgm"));
const officeReimp = await readDocxNative(await officeZip.generateAsync({ type: "arraybuffer" }), {
  smartArt: async (frag, read, readPartRel, customModelB64) => {
    const m = await loadSAFrag(frag, read, readPartRel, customModelB64);
    return m ? saHtmlFn(m) : null;
  },
});
ok(officeReimp.stats.smartart === 1 && officeReimp.html.includes("Правка в Word dgm"), "Office mode re-import MUST keep Word/WPS edits made in dgm:dataModel");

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

// 2. Hybrid shape helper test (unique IDs + mc:AlternateContent PNG fallback when caller explicitly opts in)
const flat = shapeToFlatSvg(shapeEl);
ok(flat.svg.includes("<svg") && flat.w > 140 && flat.h > 70, "shapeToFlatSvg must produce padded standalone SVG");
let seqId = 200;
const hybShape = shapeDrawing(shapeEl, () => "<w:p/>", () => ++seqId, { pngRelId: "rId99", picId: ++seqId });
ok(hybShape.includes("<mc:AlternateContent") && hybShape.includes('Requires="wps"') && hybShape.includes('<a:blip r:embed="rId99"'), "shapeDrawing with fallback must emit hybrid AlternateContent with PNG blip");

// 3. Explicit visual mode must emit static PNG picture + AuraWordSmartArt marker + customXml round-trip
const visualBuilt = await buildDocx(root as any, {
  wrapDoc: (b) => b,
  orientation: "portrait",
  margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
  smartArtMode: "visual",
});
const visualZip = await JSZip.loadAsync(visualBuilt.blob);
const visualVr = await validateDocxPackage(visualZip);
ok(visualVr.ok, `Visual mode DOCX failed integrity check: ${visualVr.errors.join("; ")}`);
const visualDocXml = await visualZip.file("word/document.xml")!.async("string");
ok(!visualDocXml.includes('Requires="dgm"') && !visualDocXml.includes("<dgm:relIds"), "Visual mode must NOT emit dgm:relIds");
ok(visualDocXml.includes('name="AuraWordSmartArt_1"') && !!visualZip.file("word/media/safallback1.png"), "Visual mode must emit PNG picture with AuraWordSmartArt marker");
ok(!Object.keys(visualZip.files).some((k) => /auraword_sa\d+\.json$/i.test(k)), "Visual mode must not emit orphaned auraword_sa*.json");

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

// 7. Double round-trip + inset sanity + unique cNvPr IDs + Z-order clickability across ALL 75 layouts with real text
const { LAYOUTS } = await import("../src/smartart/layouts");
const { newSA } = await import("../src/smartart/dom");
const { portableGroupRun } = await import("../src/smartart/ooxml");
const importHooks = {
  smartArt: async (frag: string, read: any, readPartRel: any, customModelB64?: string) => {
    const m = await loadSAFrag(frag, read, readPartRel, customModelB64);
    return m ? saHtmlFn(m) : null;
  },
};
const rtOpts = { wrapDoc: (b: string) => b, orientation: "portrait" as const, margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 } };
const rtFailed: string[] = [];
const insetFailed: string[] = [];
const idFailed: string[] = [];
const zOrderFailed: string[] = [];
for (const layout of LAYOUTS) {
  const m = newSA(layout.id);
  if (m.nodes.length >= 3) {
    m.nodes[0].text = "Альфа";
    m.nodes[1].text = "Бета";
    m.nodes[2].text = "Гамма";
  } else {
    m.nodes = [mkNode("Альфа"), mkNode("Бета"), mkNode("Гамма")];
  }
  // Check raw portableGroupRun for unique shape IDs, non-crushed text insets, and strict Z-order (no non-text shape above any text shape)
  const frag = portableGroupRun(m, 100);
  const fDoc = new dom.window.DOMParser().parseFromString(
    `<root xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">${frag}</root>`,
    "application/xml",
  );
  const seenIds = new Set<string>();
  let sawTextLayer = false;
  for (const wsp of Array.from(fDoc.getElementsByTagNameNS("*", "wsp"))) {
    const cNvPr = Array.from(wsp.children).find((c) => c.localName === "cNvPr");
    const sid = cNvPr?.getAttribute("id") || "";
    if (seenIds.has(sid)) idFailed.push(`${layout.id}:dupId=${sid}`);
    seenIds.add(sid);
    const txbx = wsp.getElementsByTagNameNS("*", "txbxContent")[0];
    if (!txbx) {
      if (sawTextLayer) zOrderFailed.push(`${layout.id}:nonTextAfterText(${cNvPr?.getAttribute("name")})`);
      continue;
    }
    sawTextLayer = true;
    const spPr = Array.from(wsp.children).find((c) => c.localName === "spPr");
    const ext = spPr?.getElementsByTagNameNS("*", "ext")[0];
    const bodyPr = Array.from(wsp.children).find((c) => c.localName === "bodyPr");
    const cx = +(ext?.getAttribute("cx") || 0);
    const cy = +(ext?.getAttribute("cy") || 0);
    const lIns = +(bodyPr?.getAttribute("lIns") || 0);
    const rIns = +(bodyPr?.getAttribute("rIns") || 0);
    const tIns = +(bodyPr?.getAttribute("tIns") || 0);
    const bIns = +(bodyPr?.getAttribute("bIns") || 0);
    if (cx > 0 && lIns + rIns > cx * 0.5) insetFailed.push(`${layout.id}:h=${Math.round(((lIns + rIns) / cx) * 100)}%`);
    if (cy > 0 && tIns + bIns > cy * 0.5) insetFailed.push(`${layout.id}:v=${Math.round(((tIns + bIns) / cy) * 100)}%`);
  }

  // Round-trip 1 -> Round-trip 2 (ungrouped portableShapesTable compat mode)
  const r0 = dom.window.document.createElement("div");
  r0.innerHTML = saHTML(m);
  const b1 = await buildDocx(r0 as any, rtOpts);
  const imp1 = await readDocxNative(await b1.blob.arrayBuffer(), importHooks);
  if (imp1.stats.smartart !== 1) { rtFailed.push(`${layout.id}:RT1=${imp1.stats.smartart}`); continue; }
  const r1 = dom.window.document.createElement("div");
  r1.innerHTML = imp1.html;
  const b2 = await buildDocx(r1 as any, rtOpts);
  const imp2 = await readDocxNative(await b2.blob.arrayBuffer(), importHooks);
  if (imp2.stats.smartart !== 1) rtFailed.push(`${layout.id}:RT2=${imp2.stats.smartart}`);
}
ok(idFailed.length === 0, `Duplicate cNvPr IDs: ${idFailed.join(", ")}`);
ok(zOrderFailed.length === 0, `Non-text shape placed on top of text shape (can block clicks): ${zOrderFailed.join(", ")}`);
ok(insetFailed.length === 0, `Crushed bodyPr insets (>50%): ${insetFailed.join(", ")}`);
ok(rtFailed.length === 0, `Double round-trip lost SmartArt on ${rtFailed.length}/${LAYOUTS.length} layouts: ${rtFailed.join(", ")}`);

// 8. WPS simulation: renamed wp:docPr ("Shape 1") + empty <wps:txbx> on connector/arrow + text edit inside node 2
const wpsZip3 = await JSZip.loadAsync(built.blob);
let wpsDoc3 = await wpsZip3.file("word/document.xml")!.async("string");
wpsDoc3 = wpsDoc3
  .replace(/name="AuraWordSmartArt_1_s\d+"/g, 'name="Rectangle 1"')
  .replace("Шаг 2", "WPS правка после переименования")
  .replace(
    "</w:p></w:tc></w:tr></w:tbl>",
    '<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251999998" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="10000" cy="0"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="997" name="Connector 997"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><wps:cNvPr id="996" name="Connector 996"/><wps:cNvCnPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="10000" cy="0"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="9525"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln></wps:spPr><wps:txbx><w:txbxContent><w:p/></w:txbxContent></wps:txbx><wps:bodyPr/></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r></w:p></w:tc></w:tr></w:tbl>',
  );
wpsZip3.file("word/document.xml", wpsDoc3);
const wpsReimp3 = await readDocxNative(await wpsZip3.generateAsync({ type: "arraybuffer" }), importHooks);
ok(
  wpsReimp3.stats.smartart === 1 && wpsReimp3.html.includes("WPS правка после переименования") && !wpsReimp3.html.includes(">Шаг 2<"),
  `WPS renamed shapes + empty connector txbx must stay SmartArt and preserve edits (got smartart=${wpsReimp3.stats.smartart})`,
);

// 9. WPS worst-case: renamed wp:docPr + ALL descr attributes stripped + text edit on single SmartArt diagram
const wpsZip4 = await JSZip.loadAsync(built.blob);
let wpsDoc4 = await wpsZip4.file("word/document.xml")!.async("string");
wpsDoc4 = wpsDoc4
  .replace(/name="AuraWordSmartArt_1_s\d+"/g, 'name="Фигура 1"')
  .replace(/\s+descr="aw-(?:nid:[^"]+|deco)"/g, "")
  .replace("Шаг 1", "Правка без descr");
wpsZip4.file("word/document.xml", wpsDoc4);
const wpsReimp4 = await readDocxNative(await wpsZip4.generateAsync({ type: "arraybuffer" }), importHooks);
ok(
  wpsReimp4.stats.smartart === 1 && wpsReimp4.html.includes("Правка без descr"),
  `WPS renamed + stripped descr single SmartArt must recover customXml and preserve edits (got smartart=${wpsReimp4.stats.smartart})`,
);

console.log(`DOCX cross-suite compatibility test: ${checks} checks, 0 failures`);
