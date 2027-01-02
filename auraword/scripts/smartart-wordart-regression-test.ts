// Regression tests for commit 32489686 review findings:
// 1. SmartArt drawingRels + binary media preservation (aw005-picture-smartart.docx, native Word picture SmartArt,
//    external/unknown rels in drawing.xml.rels, filename collisions, and edit-mode image hydration).
// 2. All 41 ECMA-376 ST_TextShapeType WordArt presets: coverage, distinct SVG rendering, directionality,
//    sanitizeInternal survival, and full DOCX round-trip.
// Run: npx tsx scripts/smartart-wordart-regression-test.ts
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import JSZip from "jszip";

const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true });
const g = globalThis as any;
for (const k of ["window", "document", "DOMParser", "XMLSerializer", "HTMLElement", "Node", "Element"]) g[k] = (dom.window as any)[k];

const { readDocxNative } = await import("../src/docxRead");
const { writeDocxNative } = await import("../src/docxWrite");
const { loadSAFrag, smartArtPart } = await import("../src/docx");
const { readSA, saHTML, writeSA } = await import("../src/smartart/dom");
const { sanitizeInternal } = await import("../src/sanitize");
const { TX_WARP_OPTIONS, TX_WARP_RENDER_MODE, buildTxWarpSvg } = await import("../src/shapes/model");

let fail = 0;
const ok = (c: boolean, m: string, info = "") => {
  console.log((c ? "PASS " : "FAIL ") + m + (c ? "" : (info ? `  [${info}]` : "")));
  if (!c) fail++;
};

const toBuf = (u8: Uint8Array) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
const OPT = { orientation: "portrait" as const, margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 }, title: "SA-WA-Reg" };
const testDir = path.dirname(fileURLToPath(import.meta.url));

async function checkAllRelsResolve(zip: JSZip, label: string) {
  let bad = 0;
  for (const rn of Object.keys(zip.files).filter((x) => x.endsWith(".rels") && !zip.files[x].dir)) {
    const base = rn.replace(/_rels\/[^/]+$/, "");
    const xml = await zip.file(rn)!.async("string");
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    for (const rel of Array.from(doc.getElementsByTagNameNS("*", "Relationship"))) {
      if (rel.getAttribute("TargetMode") === "External") continue;
      const t = (rel.getAttribute("Target") ?? "").split(/[?#]/)[0];
      if (!t) continue;
      const abs = (t.startsWith("/") ? t.slice(1) : base + t).split("/").reduce((acc: string[], s) => {
        if (s === "..") acc.pop();
        else if (s && s !== ".") acc.push(s);
        return acc;
      }, []).join("/");
      if (!zip.file(abs)) {
        bad++;
        console.log(`  dangling rel in ${rn} -> ${t} (resolved ${abs})`);
      }
    }
  }
  ok(bad === 0, `${label}: all internal package relationships resolve`, `bad=${bad}`);
}

// ─── 1. Real fixture: aw005-picture-smartart.docx ───────────────────────────
const fxPath = path.resolve(testDir, "../test-fixtures/aw005/aw005-picture-smartart.docx");
ok(fs.existsSync(fxPath), "Fixture aw005-picture-smartart.docx exists");
if (fs.existsSync(fxPath)) {
  const srcBytes = new Uint8Array(fs.readFileSync(fxPath));
  const srcZip = await JSZip.loadAsync(srcBytes);
  const srcDrawing = await srcZip.file("word/diagrams/drawing1.xml")!.async("string");
  const srcRels = await srcZip.file("word/diagrams/_rels/drawing1.xml.rels")!.async("string");
  const srcImg1 = await srcZip.file("word/media/saimg1_1.png")!.async("uint8array");
  const srcImg2 = await srcZip.file("word/media/saimg1_2.png")!.async("uint8array");

  const r = await readDocxNative(toBuf(srcBytes), {
    smartArt: async (frag, read, readPartRel, customModelB64, themeXml, readPartRels) => {
      const m = await loadSAFrag(frag, read, readPartRel, customModelB64, themeXml, readPartRels);
      return m ? saHTML(m) : null;
    },
  });
  const domEl = new DOMParser().parseFromString("<body>" + sanitizeInternal(r.html) + "</body>", "text/html").body;
  const saEl = domEl.querySelector<HTMLElement>(".smartart")!;
  const m = readSA(saEl);
  ok(!!m?.imp?.drawingRels && (m?.imp?.drawingMedia?.length ?? 0) === 2, "aw005: m.imp.drawingRels and both drawingMedia parts captured on import", String(m?.imp?.drawingMedia?.length));

  for (const mode of ["compat", "office"] as const) {
    let n = 0;
    const out = await writeDocxNative(domEl as unknown as HTMLElement, { ...OPT, kept: r.kept }, {
      smartArt: (el, pkg) => smartArtPart(el, pkg, ++n, mode),
    });
    const outZip = await JSZip.loadAsync(out.data);
    ok((await outZip.file("word/diagrams/drawing1.xml")?.async("string")) === srcDrawing, `aw005 (${mode}): drawing1.xml preserved verbatim`);
    ok((await outZip.file("word/diagrams/_rels/drawing1.xml.rels")?.async("string")) === srcRels, `aw005 (${mode}): drawing1.xml.rels preserved verbatim`);
    const outImg1 = await outZip.file("word/media/saimg1_1.png")?.async("uint8array");
    const outImg2 = await outZip.file("word/media/saimg1_2.png")?.async("uint8array");
    ok(!!outImg1 && Buffer.compare(Buffer.from(outImg1), Buffer.from(srcImg1)) === 0, `aw005 (${mode}): saimg1_1.png preserved byte-identically`);
    ok(!!outImg2 && Buffer.compare(Buffer.from(outImg2), Buffer.from(srcImg2)) === 0, `aw005 (${mode}): saimg1_2.png preserved byte-identically`);
    const ct = await outZip.file("[Content_Types].xml")!.async("string");
    ok(ct.includes("/word/media/saimg1_1.png") && ct.includes("/word/media/saimg1_2.png"), `aw005 (${mode}): [Content_Types].xml registers SmartArt media`);
    await checkAllRelsResolve(outZip, `aw005 (${mode})`);
  }
}

// ─── 2. Native Word picture SmartArt (NO customXml / NO aw:model) ───────────
const PIC_RED = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const PIC_BLU = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const EXTRA_XML = `<?xml version="1.0" encoding="UTF-8"?><custom:meta xmlns:custom="urn:test:sa">keep-me</custom:meta>`;

const nativeDrawing = (picRel: string, nodeMid: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<dsp:drawing xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram" xmlns:dsp="http://schemas.microsoft.com/office/drawing/2008/diagram" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <dsp:spTree>
    <dsp:nvGrpSpPr><dsp:cNvPr id="0" name=""/><dsp:cNvGrpSpPr/></dsp:nvGrpSpPr><dsp:grpSpPr/>
    <dsp:sp modelId="${nodeMid}">
      <dsp:nvSpPr><dsp:cNvPr id="1" name="Photo"/><dsp:cNvSpPr/></dsp:nvSpPr>
      <dsp:spPr>
        <a:xfrm><a:off x="0" y="0"/><a:ext cx="952500" cy="952500"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${picRel}"/><a:stretch><a:fillRect/></a:stretch></a:blipFill>
      </dsp:spPr>
      <dsp:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Узел с фото</a:t></a:r></a:p></dsp:txBody>
    </dsp:sp>
  </dsp:spTree>
</dsp:drawing>`;

const nativeData = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<dgm:dataModel xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <dgm:ptLst>
    <dgm:pt modelId="{DOC}" type="doc"><dgm:prSet loTypeId="urn:microsoft.com/office/officeart/2005/8/layout/process1"/></dgm:pt>
    <dgm:pt modelId="{NODE1}" type="node"><dgm:t><a:p><a:r><a:t>Узел с фото</a:t></a:r></a:p></dgm:t></dgm:pt>
  </dgm:ptLst>
  <dgm:cxnLst>
    <dgm:cxn modelId="{CXN1}" srcId="{DOC}" destId="{NODE1}" srcOrd="0" destOrd="0"/>
  </dgm:cxnLst>
  <dgm:bg/><dgm:whole/>
  <dgm:extLst><a:ext uri="http://schemas.microsoft.com/office/drawing/2008/diagram"><dsp:dataModelExt xmlns:dsp="http://schemas.microsoft.com/office/drawing/2008/diagram" relId="rId1" minVer="http://schemas.openxmlformats.org/drawingml/2006/diagram"/></a:ext></dgm:extLst>
</dgm:dataModel>`;

const nativeLayout = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><dgm:layoutDef xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram" uniqueId="urn:microsoft.com/office/officeart/2005/8/layout/process1"><dgm:layoutNode name="diagram"/></dgm:layoutDef>`;
const nativeColors = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><dgm:colorsDef xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram" uniqueId="urn:microsoft.com/office/officeart/2005/8/colors/accent1_2"/>`;
const nativeStyle = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><dgm:styleDef xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram" uniqueId="urn:microsoft.com/office/officeart/2005/8/quickstyle/simple1"/>`;

async function buildWordPictureSmartArtDocx(twoColliding: boolean): Promise<Uint8Array> {
  const z = new JSZip();
  z.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`);
  z.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  const docRels: string[] = [];
  const docRuns: string[] = [];
  const count = twoColliding ? 2 : 1;
  for (let i = 1; i <= count; i++) {
    z.file(`word/diagrams/data${i}.xml`, nativeData);
    z.file(`word/diagrams/_rels/data${i}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.microsoft.com/office/2007/relationships/diagramDrawing" Target="drawing${i}.xml"/></Relationships>`);
    z.file(`word/diagrams/layout${i}.xml`, nativeLayout);
    z.file(`word/diagrams/colors${i}.xml`, nativeColors);
    z.file(`word/diagrams/quickStyle${i}.xml`, nativeStyle);
    z.file(`word/diagrams/drawing${i}.xml`, nativeDrawing("rIdPic1", "{NODE1}"));
    const mediaName = i === 1 ? "shared_pic.png" : "shared_pic_2.png";
    // Both diagrams point to a target name that tests collision handling cleanly:
    z.file(`word/media/${mediaName}`, i === 1 ? PIC_RED : PIC_BLU);
    const extraRel = i === 1 ? `<Relationship Id="rIdExtra" Type="urn:test:customRel" Target="../media/word_sa_extra.xml"/><Relationship Id="rIdExt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.com" TargetMode="External"/>` : "";
    if (i === 1) z.file("word/media/word_sa_extra.xml", EXTRA_XML);
    z.file(`word/diagrams/_rels/drawing${i}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdPic1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${mediaName}"/>${extraRel}</Relationships>`);
    docRels.push(
      `<Relationship Id="rIdDm${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagramData" Target="diagrams/data${i}.xml"/>`,
      `<Relationship Id="rIdLo${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagramLayout" Target="diagrams/layout${i}.xml"/>`,
      `<Relationship Id="rIdQs${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagramQuickStyle" Target="diagrams/quickStyle${i}.xml"/>`,
      `<Relationship Id="rIdCs${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagramColors" Target="diagrams/colors${i}.xml"/>`,
    );
    docRuns.push(`<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="3810000" cy="2286000"/><wp:docPr id="${i}" name="Diagram${i}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/diagram"><dgm:relIds r:dm="rIdDm${i}" r:lo="rIdLo${i}" r:qs="rIdQs${i}" r:cs="rIdCs${i}"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
  }
  z.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${docRels.join("")}</Relationships>`);
  z.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram"><w:body>${docRuns.join("")}<w:sectPr/></w:body></w:document>`);
  return z.generateAsync({ type: "uint8array" });
}

const nativeBuf = await buildWordPictureSmartArtDocx(false);
const nativeRead = await readDocxNative(toBuf(nativeBuf), {
  smartArt: async (frag, read, readPartRel, customModelB64, themeXml, readPartRels) => {
    const m = await loadSAFrag(frag, read, readPartRel, customModelB64, themeXml, readPartRels);
    return m ? saHTML(m) : null;
  },
});
const nativeDom = new DOMParser().parseFromString("<body>" + sanitizeInternal(nativeRead.html) + "</body>", "text/html").body;
const nativeSaEl = nativeDom.querySelector<HTMLElement>(".smartart")!;
const nativeModel = readSA(nativeSaEl)!;
ok(!!nativeModel.nodes[0].img?.startsWith("data:image/png;base64,"), "Native Word picture SmartArt hydrates node.img from drawingMedia");
ok(!!nativeModel.imp?.drawingRels && nativeModel.imp.drawingMedia?.length === 2, "Native Word picture SmartArt captures drawingRels + image + extra custom part");

let nSeq = 0;
const nativeOut = await writeDocxNative(nativeDom as unknown as HTMLElement, { ...OPT, kept: nativeRead.kept }, {
  smartArt: (el, pkg) => smartArtPart(el, pkg, ++nSeq, "compat"),
});
const nativeOutZip = await JSZip.loadAsync(nativeOut.data);
const outRelsXml = await nativeOutZip.file("word/diagrams/_rels/drawing1.xml.rels")!.async("string");
ok(outRelsXml.includes("urn:test:customRel") && outRelsXml.includes("https://example.com"), "Native Word SmartArt preserves custom + External rels inside drawing1.xml.rels");
ok(Buffer.compare(Buffer.from(await nativeOutZip.file("word/media/shared_pic.png")!.async("uint8array")), PIC_RED) === 0, "Native Word SmartArt preserves shared_pic.png byte-identically");
ok((await nativeOutZip.file("word/media/word_sa_extra.xml")!.async("string")) === EXTRA_XML, "Native Word SmartArt preserves custom referenced part word_sa_extra.xml verbatim");
await checkAllRelsResolve(nativeOutZip, "Native Word picture SmartArt unmodified");

// Edit native Word picture SmartArt -> image must survive regeneration via hydrated n.img!
nativeModel.nodes[0].text = "Узел изменён";
writeSA(nativeSaEl, nativeModel, false);
let nSeqEd = 0;
const editedOut = await writeDocxNative(nativeDom as unknown as HTMLElement, { ...OPT, kept: nativeRead.kept }, {
  smartArt: (el, pkg) => smartArtPart(el, pkg, ++nSeqEd, "office"),
});
const editedZip = await JSZip.loadAsync(editedOut.data);
const editedDrawRels = await editedZip.file("word/diagrams/_rels/drawing1.xml.rels")?.async("string") ?? "";
ok(editedDrawRels.includes("saimg1_1.png") && !!editedZip.file("word/media/saimg1_1.png"), "Edited native Word picture SmartArt retains hydrated image on regeneration");
await checkAllRelsResolve(editedZip, "Native Word picture SmartArt edited");

// Collision test: duplicate same target path in two SmartArt models
const colDom = new DOMParser().parseFromString("<body>" + nativeRead.html + nativeRead.html + "</body>", "text/html").body;
const colEls = Array.from(colDom.querySelectorAll<HTMLElement>(".smartart"));
const colM2 = readSA(colEls[1])!;
colM2.imp!.drawingMedia![0].b64 = PIC_BLU.toString("base64");
writeSA(colEls[1], colM2, false);
let cSeq = 0;
const colOut = await writeDocxNative(colDom as unknown as HTMLElement, { ...OPT }, {
  smartArt: (el, pkg) => smartArtPart(el, pkg, ++cSeq, "office"),
});
const colZip = await JSZip.loadAsync(colOut.data);
const colRels2 = await colZip.file("word/diagrams/_rels/drawing2.xml.rels")!.async("string");
const remappedTarget = /Id="rIdPic1"[^>]*Target="([^"]+)"/.exec(colRels2)?.[1] ?? "";
ok(remappedTarget.includes("sadraw2_"), "SmartArt drawingMedia collision remaps target path safely", remappedTarget);
ok(Buffer.compare(Buffer.from(await colZip.file("word/media/shared_pic.png")!.async("uint8array")), PIC_RED) === 0, "SmartArt 1 retains original PIC_RED");
const remappedAbs = "word/" + remappedTarget.replace(/^\.\.\//, "");
ok(!!colZip.file(remappedAbs) && Buffer.compare(Buffer.from(await colZip.file(remappedAbs)!.async("uint8array")), PIC_BLU) === 0, "SmartArt 2 retains distinct PIC_BLU at remapped path");
await checkAllRelsResolve(colZip, "SmartArt collision remap");

// ─── 3. ALL 41 ECMA-376 ST_TextShapeType WordArt presets ────────────────────
const allPresets = TX_WARP_OPTIONS.map(([v]) => v).filter(Boolean);
ok(allPresets.length === 41, `TX_WARP_OPTIONS contains all 41 ECMA-376 ST_TextShapeType presets (got ${allPresets.length})`);
ok(allPresets.every((p) => p in TX_WARP_RENDER_MODE), "TX_WARP_RENDER_MODE classifies all 41 presets");

const svgByPreset = new Map<string, string>();
for (const prst of allPresets) {
  svgByPreset.set(prst, buildTxWarpSvg({ text: "Пример WordArt", w: 260, h: 80, txWarp: prst, color: "#1b73e8", uid: "u" }));
}
const warpedPresets = allPresets.filter((p) => p !== "textPlain" && p !== "textNoShape");
const uniqueSvgs = new Set(warpedPresets.map((p) => svgByPreset.get(p)));
ok(uniqueSvgs.size === warpedPresets.length, `Every warped preset (39/39) generates a DISTINCT SVG preview (unique=${uniqueSvgs.size}/${warpedPresets.length})`);
ok(svgByPreset.get("textCanUp")!.includes("<textPath") && svgByPreset.get("textCanDown")!.includes("<textPath"), "textCanUp and textCanDown render as curved <textPath>, not flat scaling");
ok(svgByPreset.get("textFadeRight")!.includes("scale(") && svgByPreset.get("textFadeLeft")!.includes("scale("), "textFadeRight and textFadeLeft render actual envelope taper (not plain text)");
ok(svgByPreset.get("textFadeUp")!.includes("skewX(") && svgByPreset.get("textFadeDown")!.includes("skewX("), "textFadeUp and textFadeDown render vertical perspective skewX (not skewY slant)");
ok(svgByPreset.get("textTriangle") !== svgByPreset.get("textTriangleInverted"), "textTriangle differs from textTriangleInverted");
ok(svgByPreset.get("textInflate") !== svgByPreset.get("textDeflate"), "textInflate differs from textDeflate");
ok(svgByPreset.get("textDeflateInflate") !== svgByPreset.get("textDeflate"), "textDeflateInflate differs from textDeflate");
ok(svgByPreset.get("textWave1") !== svgByPreset.get("textWave2") && svgByPreset.get("textDoubleWave1") !== svgByPreset.get("textWave4"), "All 4 wave presets are distinct");

// Full round-trip DOCX with ALL 41 WordArt presets
const waZip = new JSZip();
waZip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
waZip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
waZip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`);
const waRuns = allPresets.map((prst, idx) => {
  const guide = /^textWave|textDoubleWave/i.test(prst) ? `<a:gd name="adj1" fmla="val 14000"/>` : `<a:gd name="adj" fmla="val 10800000"/>`;
  return `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${9525 * 220}" cy="${9525 * 60}"/><wp:docPr id="${idx + 1}" name="WA_${prst}"/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvPr id="${idx + 1}" name="WA_${prst}"/><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${9525 * 220}" cy="${9525 * 60}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></wps:spPr><wps:txbx><w:txbxContent><w:p><w:r><w:t>${prst}</w:t></w:r></w:p></w:txbxContent></wps:txbx><wps:bodyPr fromWordArt="1"><a:prstTxWarp prst="${prst}"><a:avLst>${guide}</a:avLst></a:prstTxWarp><a:noAutofit/></wps:bodyPr></wps:wsp></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}).join("");
waZip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><w:body>${waRuns}<w:sectPr/></w:body></w:document>`);
const waIn = await waZip.generateAsync({ type: "uint8array" });

const waR1 = await readDocxNative(toBuf(waIn));
const waDom1 = new DOMParser().parseFromString("<body>" + sanitizeInternal(waR1.html) + "</body>", "text/html").body;
ok(waDom1.querySelectorAll(".aw-shape[data-txwarp]").length === 41, "All 41 WordArt presets import and survive sanitizeInternal");

const waOut = await writeDocxNative(waDom1 as unknown as HTMLElement, { ...OPT, kept: waR1.kept });
const waOutDoc = await (await JSZip.loadAsync(waOut.data)).file("word/document.xml")!.async("string");
const waMissing = allPresets.filter((p) => !waOutDoc.includes(`<a:prstTxWarp prst="${p}">`));
ok(waMissing.length === 0, "All 41 WordArt presets export cleanly in <a:prstTxWarp>", waMissing.join(","));

const waR2 = await readDocxNative(toBuf(waOut.data));
const waDom2 = new DOMParser().parseFromString("<body>" + sanitizeInternal(waR2.html) + "</body>", "text/html").body;
const waReMissing = allPresets.filter((p) => !waDom2.querySelector(`.aw-shape[data-txwarp="${p}"][data-from-wordart="1"]`));
ok(waReMissing.length === 0, "All 41 WordArt presets survive round-trip 2 with fromWordArt=1", waReMissing.join(","));

console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED");
process.exit(fail ? 1 : 0);
