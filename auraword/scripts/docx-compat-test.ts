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
const saAcMatch = /<mc:AlternateContent\b[^>]*>[\s\S]*?Requires="wpc"[\s\S]*?<\/mc:AlternateContent>/.exec(docXml);
ok(!!saAcMatch, "Default compat mode must wrap SmartArt in <mc:AlternateContent> with Requires=\"wpc\"");
const saAcXml = saAcMatch![0];
ok(saAcXml.includes("<wpc:wpc") && saAcXml.includes("<wpc:bg><a:noFill/></wpc:bg>") && saAcXml.includes("<wpc:whole><a:ln><a:noFill/></a:ln><a:effectLst/></wpc:whole>") && saAcXml.includes("<wps:wsp"), "SmartArt Choice must emit official <wpc:wpc> Drawing Canvas with <wpc:bg>, <wpc:whole>, and <wps:wsp> shapes");
ok(!saAcXml.includes("<wpg:wgp") && !saAcXml.includes("<w:tbl") && !saAcXml.includes('layoutInCell="1"'), "SmartArt compat mode must NOT use <wpg:wgp>, 1x1 <w:tbl>, or layoutInCell=\"1\"");
ok(saAcXml.includes("<mc:Fallback><w:pict><v:group") && saAcXml.includes('editas="canvas"') && saAcXml.includes("<v:textbox") && !zip.file("word/media/safallback1.png"), "SmartArt Fallback must emit real VML <w:pict><v:group editas=\"canvas\"> (no PNG fallback trap)");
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
ok(saAcXml.includes("<wp:inline ") && !saAcXml.includes("<wp:anchor "), "Compat SmartArt must use inline <wp:inline> Drawing Canvas in normal paragraph flow (no anchored table hack)");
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

// Simulate WPS adding a 3rd text shape inside the SmartArt Drawing Canvas WITHOUT touching customXml/item1.xml
const wpsZip2 = await JSZip.loadAsync(built.blob);
let wpsDoc2 = await wpsZip2.file("word/document.xml")!.async("string");
const extraWsp = `<wps:wsp xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><wps:cNvPr id="998" name="Shape 998"/><wps:cNvSpPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="914400" cy="457200"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="00AA00"/></a:solidFill><a:ln><a:noFill/></a:ln></wps:spPr><wps:txbx><w:txbxContent><w:p><w:r><w:t>Новый блок из WPS</w:t></w:r></w:p></w:txbxContent></wps:txbx><wps:bodyPr/></wps:wsp>`;
ok(wpsDoc2.includes("</wpc:wpc>"), "Expected </wpc:wpc> closing tag in compat SmartArt output");
wpsDoc2 = wpsDoc2.replace("</wpc:wpc>", extraWsp + "</wpc:wpc>");
wpsZip2.file("word/document.xml", wpsDoc2);
const wpsReimp2 = await readDocxNative(await wpsZip2.generateAsync({ type: "arraybuffer" }), {
  smartArt: async (frag, read, readPartRel, customModelB64) => {
    const m = await loadSAFrag(frag, read, readPartRel, customModelB64);
    return m ? saHtmlFn(m) : null;
  },
});
ok(wpsReimp2.stats.smartart === 0 && wpsReimp2.stats.shapes >= 1 && wpsReimp2.html.includes("Новый блок из WPS"), "When WPS adds/removes shapes inside a SmartArt canvas, AuraWord MUST import the live shapes instead of stale customXml");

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

// 7. Double round-trip + XML well-formedness (Choice + VML Fallback) + inset sanity + unique IDs + Z-order across ALL layouts
const { LAYOUTS } = await import("../src/smartart/layouts");
const { newSA } = await import("../src/smartart/dom");
const { portableCanvasRun, portableGroupRun } = await import("../src/smartart/ooxml");
const importHooks = {
  smartArt: async (frag: string, read: any, readPartRel: any, customModelB64?: string, themeXml?: string) => {
    const m = await loadSAFrag(frag, read, readPartRel, customModelB64, themeXml);
    return m ? saHtmlFn(m) : null;
  },
};
const rtOpts = { wrapDoc: (b: string) => b, orientation: "portrait" as const, margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 } };
const rtFailed: string[] = [];
const insetFailed: string[] = [];
const idFailed: string[] = [];
const zOrderFailed: string[] = [];
const xmlFailed: string[] = [];
for (const layout of LAYOUTS) {
  const m = newSA(layout.id);
  if (m.nodes.length >= 3) {
    m.nodes[0].text = "Альфа";
    m.nodes[1].text = "Бета";
    m.nodes[2].text = "Гамма";
  } else {
    m.nodes = [mkNode("Альфа"), mkNode("Бета"), mkNode("Гамма")];
  }
  // Check raw portableCanvasRun for XML validity (both Choice & VML Fallback), unique IDs, non-crushed text insets, and strict Z-order
  const frag = portableCanvasRun(m, 100);
  const fDoc = new dom.window.DOMParser().parseFromString(
    `<root xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">${frag}</root>`,
    "application/xml",
  );
  if (fDoc.getElementsByTagName("parsererror").length > 0) xmlFailed.push(layout.id);
  if (!frag.includes('Requires="wpc"') || !frag.includes("<wpc:wpc") || !frag.includes("<wpc:bg><a:noFill/></wpc:bg>") || !frag.includes("<wpc:whole><a:ln><a:noFill/></a:ln><a:effectLst/></wpc:whole>") || !frag.includes("<wp:inline") || !frag.includes("<mc:Fallback><w:pict><v:group") || !frag.includes('editas="canvas"')) {
    xmlFailed.push(`${layout.id}:structure`);
  }
  if (frag.includes("<w:tbl") || frag.includes("layoutInCell") || frag.includes("<wpg:wgp")) {
    xmlFailed.push(`${layout.id}:legacyHack`);
  }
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
  const seenVmlIds = new Set<string>();
  for (const vEl of Array.from(fDoc.getElementsByTagNameNS("urn:schemas-microsoft-com:vml", "*"))) {
    const vid = vEl.getAttribute("id");
    if (!vid) continue;
    if (seenVmlIds.has(vid)) idFailed.push(`${layout.id}:dupVmlId=${vid}`);
    seenVmlIds.add(vid);
  }

  // Round-trip 1 -> Round-trip 2 (portableCanvasRun compat mode)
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
const grpFrag = portableGroupRun(sa, 500);
ok(grpFrag.includes("<mc:AlternateContent") && grpFrag.includes('Requires="wpg"') && grpFrag.includes("<wpg:wgp") && grpFrag.includes("<mc:Fallback><w:pict><v:group"), "portableGroupRun must also wrap wpg:wgp in mc:AlternateContent with VML fallback");
ok(xmlFailed.length === 0, `Invalid canvas XML or structure: ${xmlFailed.join(", ")}`);
ok(idFailed.length === 0, `Duplicate cNvPr / VML IDs: ${idFailed.join(", ")}`);
ok(zOrderFailed.length === 0, `Non-text shape placed on top of text shape (can block clicks): ${zOrderFailed.join(", ")}`);
ok(insetFailed.length === 0, `Crushed bodyPr insets (>50%): ${insetFailed.join(", ")}`);
ok(rtFailed.length === 0, `Double round-trip lost SmartArt on ${rtFailed.length}/${LAYOUTS.length} layouts: ${rtFailed.join(", ")}`);

// 8. WPS simulation: renamed wp:docPr ("Canvas 1") + empty <wps:txbx> on connector/arrow + text edit inside node 2
const wpsZip3 = await JSZip.loadAsync(built.blob);
let wpsDoc3 = await wpsZip3.file("word/document.xml")!.async("string");
wpsDoc3 = wpsDoc3
  .replace(/name="AuraWordSmartArt_1"/g, 'name="Canvas 1"')
  .replace("Шаг 2", "WPS правка после переименования")
  .replace(
    "</wpc:wpc>",
    '<wps:wsp xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><wps:cNvPr id="996" name="Connector 996"/><wps:cNvCnPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="10000" cy="0"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="9525"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln></wps:spPr><wps:txbx><w:txbxContent><w:p/></w:txbxContent></wps:txbx><wps:bodyPr/></wps:wsp></wpc:wpc>',
  );
wpsZip3.file("word/document.xml", wpsDoc3);
const wpsReimp3 = await readDocxNative(await wpsZip3.generateAsync({ type: "arraybuffer" }), importHooks);
ok(
  wpsReimp3.stats.smartart === 1 && wpsReimp3.html.includes("WPS правка после переименования") && !wpsReimp3.html.includes(">Шаг 2<"),
  `WPS renamed canvas + empty connector txbx must stay SmartArt and preserve edits (got smartart=${wpsReimp3.stats.smartart})`,
);

// 9. WPS worst-case: renamed wp:docPr + ALL descr attributes stripped + text edit on single SmartArt diagram
const wpsZip4 = await JSZip.loadAsync(built.blob);
let wpsDoc4 = await wpsZip4.file("word/document.xml")!.async("string");
wpsDoc4 = wpsDoc4
  .replace(/name="AuraWordSmartArt_1"/g, 'name="Полотно 1"')
  .replace(/\s+descr="aw-(?:nid:[^"]+|deco)"/g, "")
  .replace("Шаг 1", "Правка без descr");
wpsZip4.file("word/document.xml", wpsDoc4);
const wpsReimp4 = await readDocxNative(await wpsZip4.generateAsync({ type: "arraybuffer" }), importHooks);
ok(
  wpsReimp4.stats.smartart === 1 && wpsReimp4.html.includes("Правка без descr"),
  `WPS renamed + stripped descr single SmartArt must recover customXml and preserve edits (got smartart=${wpsReimp4.stats.smartart})`,
);

// 10. Empty SmartArt regression: every empty editable node must emit editable " " wps:txbx + v:textbox, stay above connectors, round-trip back to "", and accept WPS edits
const { readSA } = await import("../src/smartart/dom");
const emptyLayouts = ["process1", "cycleSeg", "hierarchy1", "default"];
for (const lid of emptyLayouts) {
  const em = newSA(lid);
  const er = dom.window.document.createElement("div");
  er.innerHTML = saHTML(em);
  const eb1 = await buildDocx(er as any, rtOpts);
  const ez1 = await JSZip.loadAsync(eb1.blob);
  ok((await validateDocxPackage(ez1)).ok, `Empty SmartArt (${lid}) DOCX must pass validation`);
  const eDoc1 = await ez1.file("word/document.xml")!.async("string");
  const eChoice = /<mc:Choice\b[^>]*>([\s\S]*?)<\/mc:Choice>/.exec(eDoc1)?.[1] ?? "";
  const eFallback = /<mc:Fallback>([\s\S]*?)<\/mc:Fallback>/.exec(eDoc1)?.[1] ?? "";
  const eChoiceCount = (eChoice.match(/<w:t xml:space="preserve"> <\/w:t>/g) ?? []).length;
  const eFallbackCount = (eFallback.match(/<w:t xml:space="preserve"> <\/w:t>/g) ?? []).length;
  ok(eChoiceCount >= em.nodes.length, `Empty SmartArt (${lid}) Choice must emit >= ${em.nodes.length} editable " " textboxes (got ${eChoiceCount})`);
  ok(eFallbackCount === eChoiceCount, `Empty SmartArt (${lid}) Fallback must match Choice textbox count (${eFallbackCount} vs ${eChoiceCount})`);
  const eParsed = new dom.window.DOMParser().parseFromString(eDoc1, "application/xml");
  let sawTx = false;
  for (const wsp of Array.from(eParsed.getElementsByTagNameNS("*", "wsp"))) {
    const hasTxbx = wsp.getElementsByTagNameNS("*", "txbxContent").length > 0;
    if (!hasTxbx) ok(!sawTx, `Empty SmartArt (${lid}) non-text shape must stay behind editable " " textboxes`);
    else sawTx = true;
  }
  // Double round-trip must preserve stats.smartart === 1 and keep node.text === "" (not polluted with " ")
  const eImp1 = await readDocxNative(await eb1.blob.arrayBuffer(), importHooks);
  ok(eImp1.stats.smartart === 1, `Empty SmartArt (${lid}) RT1 failed`);
  const er1 = dom.window.document.createElement("div");
  er1.innerHTML = eImp1.html;
  const saEl1 = er1.querySelector<HTMLElement>(".smartart");
  const m1 = saEl1 ? readSA(saEl1) : null;
  ok(!!m1 && m1.nodes.every((n) => n.text === ""), `Empty SmartArt (${lid}) RT1 must keep node.text === "" (no stray space)`);
  const eb2 = await buildDocx(er1 as any, rtOpts);
  const eImp2 = await readDocxNative(await eb2.blob.arrayBuffer(), importHooks);
  ok(eImp2.stats.smartart === 1, `Empty SmartArt (${lid}) RT2 failed`);
}
// WPS edit on empty process1: replace first " " with text and append after second " " without selecting all
const emp = newSA("process1");
const empRoot = dom.window.document.createElement("div");
empRoot.innerHTML = saHTML(emp);
const empBuilt = await buildDocx(empRoot as any, rtOpts);
const empZip = await JSZip.loadAsync(empBuilt.blob);
let empDoc = await empZip.file("word/document.xml")!.async("string");
empDoc = empDoc
  .replace('<w:t xml:space="preserve"> </w:t>', '<w:t xml:space="preserve">Введённый текст</w:t>')
  .replace('<w:t xml:space="preserve"> </w:t>', '<w:t xml:space="preserve"> Второй шаг</w:t>');
empZip.file("word/document.xml", empDoc);
const empReimp = await readDocxNative(await empZip.generateAsync({ type: "arraybuffer" }), importHooks);
const empWrap = dom.window.document.createElement("div");
empWrap.innerHTML = empReimp.html;
const empModel = readSA(empWrap.querySelector<HTMLElement>(".smartart")!);
ok(
  empReimp.stats.smartart === 1 && empModel?.nodes[0]?.text === "Введённый текст" && empModel?.nodes[1]?.text === "Второй шаг" && empModel?.nodes[2]?.text === "",
  `WPS edit on empty SmartArt must import typed text cleanly and keep untouched empty nodes "" (got ${JSON.stringify(empModel?.nodes.map((n) => n.text))})`,
);

// 11. External Word/WPS SmartArt reading: layout alias, drawing1.xml styles, theme1.xml transforms, <a:br/>, renamed prefix, single quotes
const { shapeFromDrawing } = await import("../src/shapes/ooxml");
const wNs = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const wpNs = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
const aNs = "http://schemas.openxmlformats.org/drawingml/2006/main";
const rNs = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const dgmNs = "http://schemas.openxmlformats.org/drawingml/2006/diagram";
const dspNs = "http://schemas.microsoft.com/office/drawing/2008/diagram";
const extZip = new JSZip();
extZip.file("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>');
extZip.file("_rels/.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
extZip.file("word/_rels/document.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id='rDm' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagramData' Target='diagrams/data1.xml'/><Relationship Id='rLo' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagramLayout' Target='diagrams/layout1.xml'/><Relationship Id='rTh' Type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme' Target='theme/theme1.xml'/></Relationships>`);
extZip.file("word/theme/theme1.xml", `<a:theme xmlns:a="${aNs}"><a:themeElements><a:clrScheme name="T"><a:dk1><a:sysClr val="windowText" lastClr="111111"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="222222"/></a:dk2><a:lt2><a:srgbClr val="EEEEEE"/></a:lt2><a:accent1><a:srgbClr val="2060A0"/></a:accent1></a:clrScheme></a:themeElements></a:theme>`);
extZip.file("word/diagrams/data1.xml", `<dgm:dataModel xmlns:dgm="${dgmNs}" xmlns:a="${aNs}" xmlns:dsp="${dspNs}" xmlns:r="${rNs}"><dgm:ptLst><dgm:pt modelId="root" type="doc"><dgm:prSet loTypeId="urn:microsoft.com/office/officeart/2005/8/layout/ContinuousCycle"/></dgm:pt><dgm:pt modelId="p1" type="node"><dgm:t><a:p><a:r><a:t>Строка 1</a:t></a:r><a:br/><a:r><a:t>Строка 2</a:t></a:r></a:p></dgm:t></dgm:pt><dgm:pt modelId="p2" type="node"><dgm:t><a:p><a:r><a:t>Второй</a:t></a:r></a:p></dgm:t></dgm:pt><dgm:pt modelId="pr1" type="pres" cxnId="c1"><dgm:prSet presAssocID="p1"/></dgm:pt></dgm:ptLst><dgm:cxnLst><dgm:cxn modelId="x1" type="parOf" srcId="root" destId="p1" srcOrd="0"/><dgm:cxn modelId="x2" type="parOf" srcId="root" destId="p2" srcOrd="1"/><dgm:cxn modelId="c1" type="presOf" srcId="p1" destId="pr1" srcOrd="0"/></dgm:cxnLst><dgm:extLst><a:ext uri="{0}"><dsp:dataModelExt relId='rDraw'/></a:ext></dgm:extLst></dgm:dataModel>`);
extZip.file("word/diagrams/_rels/data1.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id='rDraw' Type='http://schemas.microsoft.com/office/2007/relationships/diagramDrawing' Target='drawing1.xml'/></Relationships>`);
extZip.file("word/diagrams/layout1.xml", `<dgm:layoutDef xmlns:dgm="${dgmNs}" uniqueId="urn:microsoft.com/office/officeart/2005/8/layout/ContinuousCycle"/>`);
extZip.file("word/diagrams/drawing1.xml", `<dsp:drawing xmlns:dsp="${dspNs}" xmlns:a="${aNs}"><dsp:spTree><dsp:sp modelId="pr1"><dsp:spPr><a:solidFill><a:schemeClr val="accent1"><a:lumMod val="50000"/></a:schemeClr></a:solidFill><a:ln w="19050"><a:solidFill><a:prstClr val="red"/></a:solidFill></a:ln></dsp:spPr><dsp:txBody><a:bodyPr/><a:p><a:r><a:rPr b="1" sz="1600"><a:solidFill><a:srgbClr val="EEEEEE"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>Строка 1</a:t></a:r></a:p></dsp:txBody></dsp:sp></dsp:spTree></dsp:drawing>`);
extZip.file("word/document.xml", `<w:document xmlns:w="${wNs}" xmlns:wp="${wpNs}" xmlns:a="${aNs}" xmlns:r="${rNs}"><w:body><w:p><w:r><w:drawing><wp:inline><wp:extent cx='4572000' cy='2286000'/><wp:docPr id='1' name='D' descr=''/><a:graphic><a:graphicData uri="${dgmNs}"><ns1:relIds xmlns:ns1="${dgmNs}" r:dm='rDm' r:lo='rLo'/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p><w:sectPr/></w:body></w:document>`);
const extRes = await readDocxNative(await extZip.generateAsync({ type: "arraybuffer" }), importHooks);
const extWrap = dom.window.document.createElement("div");
extWrap.innerHTML = extRes.html;
const extModel = readSA(extWrap.querySelector<HTMLElement>(".smartart")!);
ok(extRes.stats.smartart === 1 && !!extModel, "External Word/WPS SmartArt with renamed prefix and single quotes must import");
ok(extModel?.layout === "cycleCont", `ContinuousCycle alias must map to cycleCont (got ${extModel?.layout})`);
ok(extModel?.nodes[0]?.text === "Строка 1\nСтрока 2", `Soft break <a:br/> must be preserved (got ${JSON.stringify(extModel?.nodes[0]?.text)})`);
ok(extModel?.nodes[0]?.fill && extModel.nodes[0].fill.toLowerCase() !== "#2060a0", `drawing1.xml theme+lumMod fill must be applied (got ${extModel?.nodes[0]?.fill})`);
ok(extModel?.nodes[0]?.tx?.bold === true && Math.abs((extModel?.nodes[0]?.tx?.size ?? 0) - 21.3) < 0.2 && extModel?.nodes[0]?.tx?.color?.toLowerCase() === "#eeeeee", `drawing1.xml text styles must be applied (got ${JSON.stringify(extModel?.nodes[0]?.tx)})`);
ok(extModel?.nodes[0]?.line?.toLowerCase() === "#ff0000", `drawing1.xml prstClr line must be applied (got ${extModel?.nodes[0]?.line})`);

// Pretty-printed customXml Base64 + prefix-free smartArtModel + WPS w:val run formatting edits
const wpsFmtZip = await JSZip.loadAsync(built.blob);
const cxPath = Object.keys(wpsFmtZip.files).find((k) => /^customXml\/item\d+\.xml$/i.test(k))!;
const cxOrig = await wpsFmtZip.file(cxPath)!.async("string");
const b64Raw = /<aw:smartArtModel[^>]*>([\s\S]*?)<\/aw:smartArtModel>/.exec(cxOrig)![1].trim();
const b64Wrapped = b64Raw.replace(/(.{40})/g, "$1\n  ");
wpsFmtZip.file(cxPath, `<?xml version="1.0"?><smartArtModel xmlns="urn:auraword:smartart" index='1'>\n  ${b64Wrapped}\n</smartArtModel>`);
let wpsFmtDoc = await wpsFmtZip.file("word/document.xml")!.async("string");
let rprIdx = 0;
wpsFmtDoc = wpsFmtDoc.replace(
  /(<w:txbxContent><w:p>)(<w:pPr>[\s\S]*?<\/w:pPr>)?(<w:r>)(<w:rPr>[\s\S]*?<\/w:rPr>)/g,
  (_m, p1, _ppr, p3) => {
    rprIdx++;
    if (rprIdx === 1) return `${p1}<w:pPr><w:rPr/></w:pPr>${p3}<w:rPr><w:b w:val="0"/><w:color w:val="FF0000"/><w:sz w:val="28"/></w:rPr>`;
    if (rprIdx === 2) return `${p1}<w:pPr><w:rPr/></w:pPr>${p3}<w:rPr><w:b w:val="1"/><w:color w:val="00AA00"/></w:rPr>`;
    return _m;
  },
);
wpsFmtZip.file("word/document.xml", wpsFmtDoc);
const wpsFmtRes = await readDocxNative(await wpsFmtZip.generateAsync({ type: "arraybuffer" }), importHooks);
const wpsFmtWrap = dom.window.document.createElement("div");
wpsFmtWrap.innerHTML = wpsFmtRes.html;
const wpsFmtModel = readSA(wpsFmtWrap.querySelector<HTMLElement>(".smartart")!);
ok(wpsFmtRes.stats.smartart === 1 && !!wpsFmtModel, "Wrapped Base64 and prefix-free smartArtModel must import");
const styledNode = wpsFmtModel?.nodes.find((n) => n.tx?.color?.toLowerCase() === "#ff0000");
const boldNode = wpsFmtModel?.nodes.find((n) => n.tx?.color?.toLowerCase() === "#00aa00");
ok(!!styledNode && !styledNode.tx?.bold && Math.abs((styledNode.tx?.size ?? 0) - 18.7) < 0.2, `WPS w:val="0" formatting edits must apply (got ${JSON.stringify(wpsFmtModel?.nodes.map((n) => n.tx))})`);
ok(!!boldNode && boldNode.tx?.bold === true, `WPS w:b w:val="1" formatting edit must apply (got ${JSON.stringify(wpsFmtModel?.nodes.map((n) => n.tx))})`);

// Shape reader: txBox="1" omitted fill/line stay transparent, zero chExt avoids Infinity
const wpsNs = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape";
const wpgNs = "http://schemas.microsoft.com/office/word/2010/wordprocessingGroup";
const txDraw = new dom.window.DOMParser().parseFromString(
  `<w:drawing xmlns:w="${wNs}" xmlns:wp="${wpNs}" xmlns:a="${aNs}" xmlns:wps="${wpsNs}"><wp:inline><wp:extent cx="952500" cy="476250"/><wp:docPr id="1" name="T"/><a:graphic><a:graphicData uri="${wpsNs}"><wps:wsp><wps:cNvPr id="2" name="T"/><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="952500" cy="476250"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></wps:spPr><wps:txbx><w:txbxContent><w:p><w:r><w:t>Note</w:t></w:r></w:p></w:txbxContent></wps:txbx><wps:bodyPr/></wps:wsp></a:graphicData></a:graphic></wp:inline></w:drawing>`,
  "application/xml",
).documentElement;
const txHtml = shapeFromDrawing(txDraw, (el) => el.textContent ?? "", { margins: { l: 0, t: 0 }, contentW: 600, contentH: 800 }, 1) ?? "";
ok(txHtml.includes('data-fill="none"') && txHtml.includes('data-line="none"'), `txBox="1" without fill/line must stay transparent (got ${txHtml.slice(0, 220)})`);

const zeroExtDraw = new dom.window.DOMParser().parseFromString(
  `<w:drawing xmlns:w="${wNs}" xmlns:wp="${wpNs}" xmlns:a="${aNs}" xmlns:wpg="${wpgNs}" xmlns:wps="${wpsNs}"><wp:inline><wp:extent cx="952500" cy="476250"/><wp:docPr id="1" name="G"/><a:graphic><a:graphicData uri="${wpgNs}"><wpg:wgp><wpg:cNvGrpSpPr/><wpg:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="952500" cy="476250"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></wpg:grpSpPr><wps:wsp><wps:cNvPr id="2" name="R"/><wps:cNvSpPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="476250" cy="238125"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></wps:spPr></wps:wsp></wpg:wgp></a:graphicData></a:graphic></wp:inline></w:drawing>`,
  "application/xml",
).documentElement;
const zeroExtHtml = shapeFromDrawing(zeroExtDraw, (el) => el.textContent ?? "", { margins: { l: 0, t: 0 }, contentW: 600, contentH: 800 }, 1) ?? "";
ok(!!zeroExtHtml && !zeroExtHtml.includes("Infinity") && !zeroExtHtml.includes("NaN"), "Zero chExt in wpg:wgp must not produce Infinity/NaN");

// Non-rectangular SmartArt shapes must emit a transparent rect overlay textbox to avoid double insetting
for (const lid of ["cycle2", "chevron1", "pyramid1"]) {
  const nm = newSA(lid);
  const nf = portableCanvasRun(nm, 300);
  const nd = new dom.window.DOMParser().parseFromString(
    `<root xmlns:w="${wNs}" xmlns:wp="${wpNs}" xmlns:a="${aNs}" xmlns:r="${rNs}" xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:wps="${wpsNs}" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">${nf}</root>`,
    "application/xml",
  );
  const txWsps = Array.from(nd.getElementsByTagNameNS("*", "wsp")).filter((w) => w.getElementsByTagNameNS("*", "txbxContent").length > 0);
  ok(txWsps.length > 0, `Non-rect layout (${lid}) must emit textbox shapes`);
  for (const w of txWsps) {
    const prst = w.getElementsByTagNameNS("*", "prstGeom")[0]?.getAttribute("prst");
    ok(prst === "rect" || prst === "roundRect", `Non-rect layout (${lid}) textbox must use rect/roundRect overlay (got ${prst})`);
  }
}

// 12. Other suites: presAssocID multi-shape merge + unknown layout alg fallback + colors uniqueId + nested wpc/wpg
const tpRes = parseDiagram(
  {
    data: `<dgm:dataModel xmlns:dgm="${dgmNs}" xmlns:a="${aNs}"><dgm:ptLst><dgm:pt modelId="r0" type="doc"/><dgm:pt modelId="n1" type="node"><dgm:t><a:p><a:r><a:t>Один</a:t></a:r></a:p></dgm:t></dgm:pt><dgm:pt modelId="pFill" type="pres"><dgm:prSet presAssocID="n1"/></dgm:pt><dgm:pt modelId="pTx" type="pres"><dgm:prSet presAssocID="n1"/></dgm:pt></dgm:ptLst><dgm:cxnLst><dgm:cxn type="parOf" srcId="r0" destId="n1" srcOrd="0"/></dgm:cxnLst></dgm:dataModel>`,
    layout: `<dgm:layoutDef xmlns:dgm="${dgmNs}" uniqueId="urn:vendor/custom/ring"><dgm:layoutNode><dgm:alg type="cycle"/></dgm:layoutNode></dgm:layoutDef>`,
    colors: `<dgm:colorsDef xmlns:dgm="${dgmNs}" uniqueId="urn:microsoft.com/office/officeart/2005/8/colors/colorful1"/>`,
    drawing: `<dsp:drawing xmlns:dsp="${dspNs}" xmlns:a="${aNs}"><dsp:spTree><dsp:sp modelId="pFill"><dsp:spPr><a:solidFill><a:srgbClr val="118844"/></a:solidFill></dsp:spPr></dsp:sp><dsp:sp modelId="pTx"><dsp:spPr><a:noFill/></dsp:spPr><dsp:txBody><a:bodyPr/><a:p><a:r><a:rPr b="1"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:rPr><a:t>Один</a:t></a:r></a:p></dsp:txBody></dsp:sp></dsp:spTree></dsp:drawing>`,
  },
  { w: 480, h: 300 },
);
ok(tpRes.layout === "cycle2", `Unknown layout with alg=cycle must fall back to cycle2 (got ${tpRes.layout})`);
ok(tpRes.colors === "colorful1", `colorsDef uniqueId must resolve palette (got ${tpRes.colors})`);
ok(tpRes.nodes[0]?.fill?.toLowerCase() === "#118844" && tpRes.nodes[0]?.tx?.color?.toLowerCase() === "#ffffff" && tpRes.nodes[0]?.tx?.bold === true, `presAssocID split fill+text shapes must merge (got fill=${tpRes.nodes[0]?.fill}, tx=${JSON.stringify(tpRes.nodes[0]?.tx)})`);

const nestedDraw = new dom.window.DOMParser().parseFromString(
  `<w:drawing xmlns:w="${wNs}" xmlns:wp="${wpNs}" xmlns:a="${aNs}" xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:wpg="${wpgNs}" xmlns:wps="${wpsNs}"><wp:inline><wp:extent cx="1905000" cy="952500"/><wp:docPr id="1" name="C"/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas"><wpc:wpc><wpg:wgp><wpg:cNvGrpSpPr/><wpg:grpSpPr><a:xfrm><a:off x="95250" y="95250"/><a:ext cx="952500" cy="476250"/><a:chOff x="0" y="0"/><a:chExt cx="952500" cy="476250"/></a:xfrm></wpg:grpSpPr><wps:wsp><wps:cNvPr id="2" name="Nested"/><wps:cNvSpPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="476250" cy="238125"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></wps:spPr><wps:txbx><w:txbxContent><w:p><w:r><w:t>Внутри</w:t></w:r></w:p></w:txbxContent></wps:txbx><wps:bodyPr/></wps:wsp></wpg:wgp></wpc:wpc></a:graphicData></a:graphic></wp:inline></w:drawing>`,
  "application/xml",
).documentElement;
const nestedHtml = shapeFromDrawing(nestedDraw, (el) => el.textContent ?? "", { margins: { l: 0, t: 0 }, contentW: 600, contentH: 800 }, 1) ?? "";
ok(nestedHtml.includes("Внутри"), `Nested wpg:wgp inside wpc:wpc must retain inner shape text (got ${nestedHtml.slice(0, 220)})`);

console.log(`DOCX cross-suite compatibility test: ${checks} checks, 0 failures`);
