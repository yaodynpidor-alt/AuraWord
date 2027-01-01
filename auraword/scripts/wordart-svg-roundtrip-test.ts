// Automated round-trip tests for WordArt (a:prstTxWarp, fromWordArt, a:avLst), SVG (asvg:svgBlip + PNG fallback),
// pure & mixed groups, ChartML, and real repository SmartArt fixture.
// Run: npx tsx scripts/wordart-svg-roundtrip-test.ts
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
const { sanitizeInternal } = await import("../src/sanitize");
const { readShape, writeShape, renderShape, setTxWarpAdjNum, getTxWarpAdjNum } = await import("../src/shapes/model");
const { loadSAFrag, smartArtPart } = await import("../src/docx");
const { saHTML } = await import("../src/smartart/dom");

let fail = 0;
const ok = (c: boolean, m: string, info = "") => {
  console.log((c ? "PASS " : "FAIL ") + m + (c ? "" : (info ? "  [" + info + "]" : "")));
  if (!c) fail++;
};

const toBuf = (u8: Uint8Array) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
const OPT = { orientation: "portrait" as const, margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 }, title: "WordArt-SVG-RT" };

const CT_BASE = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="svg" ContentType="image/svg+xml"/>
  <Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

const NS_DECL = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"
  xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"
  xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup"
  xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"
  xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main"`;

// Tiny valid 1x1 PNG (bytes)
const PNG_A = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const PNG_B = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mNkYPhfz0AEYBwVAwA8AgL9jY7y6QAAAABJRU5ErkJggg==",
  "base64",
);
const PNG_MIX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const SVG_A = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60" width="120" height="60"><rect x="4" y="4" width="112" height="52" rx="8" fill="#1b73e8"/><circle cx="30" cy="30" r="14" fill="#fff"/></svg>`, "utf8");
const SVG_B = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80"><polygon points="40,5 75,70 5,70" fill="#e53935"/></svg>`, "utf8");
const FAKE_XLSX = Buffer.from("PK\x03\x04dummy-embedded-xlsx-payload", "binary");

function buildWordArtDrawing(opts: {
  id: number; name: string; descr: string; prst: string; guides: { name: string; fmla: string }[];
  text: string; colorHex?: string; sizeHalfPt?: number; bold?: boolean; anchor?: string; vert?: string;
  bodyRot?: number; lIns?: number; tIns?: number; rIns?: number; bIns?: number; autofit?: string;
  fromWordArt?: boolean;
}) {
  const av = opts.guides.length
    ? `<a:avLst>${opts.guides.map((gd) => `<a:gd name="${gd.name}" fmla="${gd.fmla}"/>`).join("")}</a:avLst>`
    : `<a:avLst/>`;
  const bpAttrs = [
    opts.fromWordArt ? `fromWordArt="1"` : "",
    opts.anchor ? `anchor="${opts.anchor}"` : "",
    opts.vert ? `vert="${opts.vert}"` : "",
    opts.bodyRot ? `rot="${opts.bodyRot * 60000}"` : "",
    opts.lIns !== undefined ? `lIns="${opts.lIns}"` : "",
    opts.tIns !== undefined ? `tIns="${opts.tIns}"` : "",
    opts.rIns !== undefined ? `rIns="${opts.rIns}"` : "",
    opts.bIns !== undefined ? `bIns="${opts.bIns}"` : "",
  ].filter(Boolean).join(" ");
  const af = opts.autofit === "spAutoFit" ? `<a:spAutoFit/>` : opts.autofit === "normAutoFit" ? `<a:normAutoFit/>` : `<a:noAutofit/>`;
  const rPr = `<w:rPr>${opts.bold ? `<w:b/>` : ""}${opts.colorHex ? `<w:color w:val="${opts.colorHex}"/>` : ""}${opts.sizeHalfPt ? `<w:sz w:val="${opts.sizeHalfPt}"/>` : ""}</w:rPr>`;
  return `<w:drawing>
    <wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${100 + opts.id}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">
      <wp:simplePos x="0" y="0"/>
      <wp:positionH relativeFrom="margin"><wp:posOffset>${9525 * 20}</wp:posOffset></wp:positionH>
      <wp:positionV relativeFrom="margin"><wp:posOffset>${9525 * (20 + opts.id * 90)}</wp:posOffset></wp:positionV>
      <wp:extent cx="${9525 * 260}" cy="${9525 * 80}"/>
      <wp:wrapNone/>
      <wp:docPr id="${opts.id}" name="${opts.name}" descr="${opts.descr}"/>
      <a:graphic>
        <a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">
          <wps:wsp>
            <wps:cNvPr id="${opts.id}" name="${opts.name}" descr="${opts.descr}"/>
            <wps:cNvSpPr txBox="1"/>
            <wps:spPr>
              <a:xfrm><a:off x="0" y="0"/><a:ext cx="${9525 * 260}" cy="${9525 * 80}"/></a:xfrm>
              <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
              <a:noFill/>
              <a:ln><a:noFill/></a:ln>
            </wps:spPr>
            <wps:txbx>
              <w:txbxContent><w:p><w:r>${rPr}<w:t>${opts.text}</w:t></w:r></w:p></w:txbxContent>
            </wps:txbx>
            <wps:bodyPr ${bpAttrs}>
              <a:prstTxWarp prst="${opts.prst}">${av}</a:prstTxWarp>
              ${af}
            </wps:bodyPr>
          </wps:wsp>
        </a:graphicData>
      </a:graphic>
    </wp:anchor>
  </w:drawing>`;
}

const CHART_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:chart>
    <c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Продажи Q1</a:t></a:r></a:p></c:rich></c:tx></c:title>
    <c:plotArea>
      <c:barChart>
        <c:barDir val="col"/><c:grouping val="clustered"/>
        <c:ser>
          <c:idx val="0"/><c:order val="0"/>
          <c:tx><c:v>2026</c:v></c:tx>
          <c:cat><c:strLit><c:ptCount val="2"/><c:pt idx="0"><c:v>Янв</c:v></c:pt><c:pt idx="1"><c:v>Фев</c:v></c:pt></c:strLit></c:cat>
          <c:val><c:numLit><c:ptCount val="2"/><c:pt idx="0"><c:v>10</c:v></c:pt><c:pt idx="1"><c:v>25</c:v></c:pt></c:numLit></c:val>
        </c:ser>
      </c:barChart>
    </c:plotArea>
  </c:chart>
  <c:externalData r:id="rIdXlsx"/>
</c:chartSpace>`;

const CHART_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdXlsx" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/package" Target="../embeddings/chart1.xlsx"/>
</Relationships>`;

// ─── 1. Build comprehensive input DOCX ──────────────────────────────────────
const inZip = new JSZip();
inZip.file("[Content_Types].xml", CT_BASE);
inZip.file("_rels/.rels", ROOT_RELS);
inZip.file("word/media/image1.png", PNG_A);
inZip.file("word/media/image1.svg", SVG_A);
inZip.file("word/media/image2.png", PNG_B);
inZip.file("word/media/image2.SVG", SVG_B);
inZip.file("word/media/image3.png", PNG_MIX);
inZip.file("word/charts/chart1.xml", CHART_XML);
inZip.file("word/charts/_rels/chart1.xml.rels", CHART_RELS);
inZip.file("word/embeddings/chart1.xlsx", FAKE_XLSX);

inZip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdPng1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>
  <Relationship Id="rIdSvg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.svg"/>
  <Relationship Id="rIdPng2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image2.png"/>
  <Relationship Id="rIdSvg2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image2.SVG?v=1"/>
  <Relationship Id="rIdPngMix" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image3.png"/>
  <Relationship Id="rIdChart1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="charts/chart1.xml"/>
</Relationships>`);

const waDefs = [
  { id: 1, name: "WA_ArchUp", descr: "Арка вверх", prst: "textArchUp", guides: [{ name: "adj", fmla: "val 10800000" }], text: "Арка вверх", colorHex: "1B73E8", sizeHalfPt: 48, bold: true, anchor: "ctr", vert: "horz", bodyRot: 12, lIns: 91440, tIns: 45720, rIns: 91440, bIns: 45720, autofit: "spAutoFit", fromWordArt: true },
  { id: 2, name: "WA_ArchDown", descr: "Арка вниз", prst: "textArchDown", guides: [{ name: "adj", fmla: "val 10800000" }], text: "Арка вниз", colorHex: "C62828", sizeHalfPt: 40, bold: true, anchor: "b", fromWordArt: true },
  { id: 3, name: "WA_Wave1", descr: "Волна", prst: "textWave1", guides: [{ name: "adj1", fmla: "val 15000" }, { name: "adj2", fmla: "val 42000" }], text: "Волна текста", colorHex: "2E7D32", sizeHalfPt: 36, fromWordArt: true },
  { id: 4, name: "WA_Circle", descr: "Круг", prst: "textCircle", guides: [{ name: "adj", fmla: "val 10800000" }], text: "По кругу", fromWordArt: true },
  { id: 5, name: "WA_SlantUp", descr: "Наклон", prst: "textSlantUp", guides: [], text: "Наклон вверх", fromWordArt: true },
  { id: 6, name: "WA_Plain", descr: "Простой", prst: "textPlain", guides: [], text: "Простой WordArt", fromWordArt: true },
];

const svgInlineDrawing = `<w:drawing>
  <wp:inline distT="0" distB="0" distL="0" distR="0">
    <wp:extent cx="${9525 * 120}" cy="${9525 * 60}"/>
    <wp:docPr id="20" name="SVG_Inline" descr="Вектор 1"/>
    <a:graphic>
      <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
        <pic:pic>
          <pic:nvPicPr><pic:cNvPr id="20" name="SVG_Inline" descr="Вектор 1"/><pic:cNvPicPr/></pic:nvPicPr>
          <pic:blipFill>
            <a:blip r:embed="rIdPng1">
              <a:extLst>
                <a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}">
                  <asvg:svgBlip r:embed="rIdSvg1"/>
                </a:ext>
              </a:extLst>
            </a:blip>
            <a:stretch><a:fillRect/></a:stretch>
          </pic:blipFill>
          <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${9525 * 120}" cy="${9525 * 60}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
        </pic:pic>
      </a:graphicData>
    </a:graphic>
  </wp:inline>
</w:drawing>`;

const svgAnchorDrawing = `<w:drawing>
  <wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251658240" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">
    <wp:simplePos x="0" y="0"/>
    <wp:positionH relativeFrom="margin"><wp:posOffset>${9525 * 40}</wp:posOffset></wp:positionH>
    <wp:positionV relativeFrom="margin"><wp:posOffset>${9525 * 20}</wp:posOffset></wp:positionV>
    <wp:extent cx="${9525 * 80}" cy="${9525 * 80}"/>
    <wp:wrapSquare wrapText="bothSides"/>
    <wp:docPr id="21" name="SVG_Anchor" descr="Вектор якорь"/>
    <a:graphic>
      <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
        <pic:pic>
          <pic:nvPicPr><pic:cNvPr id="21" name="SVG_Anchor" descr="Вектор якорь"/><pic:cNvPicPr/></pic:nvPicPr>
          <pic:blipFill>
            <a:blip r:embed="rIdPng2">
              <a:extLst>
                <a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}">
                  <asvg:svgBlip r:embed="rIdSvg2"/>
                </a:ext>
              </a:extLst>
            </a:blip>
            <a:stretch><a:fillRect/></a:stretch>
          </pic:blipFill>
          <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${9525 * 80}" cy="${9525 * 80}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
        </pic:pic>
      </a:graphicData>
    </a:graphic>
  </wp:anchor>
</w:drawing>`;

const pureGroupDrawing = `<w:drawing>
  <wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="200" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">
    <wp:simplePos x="0" y="0"/>
    <wp:positionH relativeFrom="margin"><wp:posOffset>${9525 * 10}</wp:posOffset></wp:positionH>
    <wp:positionV relativeFrom="margin"><wp:posOffset>${9525 * 10}</wp:posOffset></wp:positionV>
    <wp:extent cx="${9525 * 200}" cy="${9525 * 100}"/>
    <wp:wrapNone/>
    <wp:docPr id="30" name="PureGroup" descr="Группа с поворотом"/>
    <a:graphic>
      <a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup">
        <wpg:wgp>
          <wpg:cNvGrpSpPr/>
          <wpg:grpSpPr>
            <a:xfrm rot="${15 * 60000}" flipH="1">
              <a:off x="0" y="0"/><a:ext cx="${9525 * 200}" cy="${9525 * 100}"/>
              <a:chOff x="0" y="0"/><a:chExt cx="${9525 * 200}" cy="${9525 * 100}"/>
            </a:xfrm>
          </wpg:grpSpPr>
          <wps:wsp>
            <wps:cNvPr id="31" name="ChildRect" descr="Дочерняя фигура"/>
            <wps:cNvSpPr/>
            <wps:spPr>
              <a:xfrm><a:off x="0" y="0"/><a:ext cx="${9525 * 90}" cy="${9525 * 60}"/></a:xfrm>
              <a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom>
              <a:solidFill><a:srgbClr val="4472C4"/></a:solidFill>
              <a:ln w="12700"><a:solidFill><a:srgbClr val="2F528F"/></a:solidFill></a:ln>
            </wps:spPr>
            <wps:txbx><w:txbxContent><w:p><w:r><w:t>В группе</w:t></w:r></w:p></w:txbxContent></wps:txbx>
            <wps:bodyPr/>
          </wps:wsp>
        </wpg:wgp>
      </a:graphicData>
    </a:graphic>
  </wp:anchor>
</w:drawing>`;

const mixedGroupDrawing = `<w:drawing>
  <wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="210" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">
    <wp:simplePos x="0" y="0"/>
    <wp:positionH relativeFrom="margin"><wp:posOffset>${9525 * 220}</wp:posOffset></wp:positionH>
    <wp:positionV relativeFrom="margin"><wp:posOffset>${9525 * 10}</wp:posOffset></wp:positionV>
    <wp:extent cx="${9525 * 160}" cy="${9525 * 80}"/>
    <wp:wrapNone/>
    <wp:docPr id="40" name="MixedGroup" descr="Смешанная группа"/>
    <a:graphic>
      <a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup">
        <wpg:wgp>
          <wpg:cNvGrpSpPr/>
          <wpg:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${9525 * 160}" cy="${9525 * 80}"/><a:chOff x="0" y="0"/><a:chExt cx="${9525 * 160}" cy="${9525 * 80}"/></a:xfrm></wpg:grpSpPr>
          <wps:wsp>
            <wps:cNvPr id="41" name="MixRect"/><wps:cNvSpPr/>
            <wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${9525 * 70}" cy="${9525 * 60}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="00AA88"/></a:solidFill></wps:spPr>
            <wps:bodyPr/>
          </wps:wsp>
          <pic:pic>
            <pic:nvPicPr><pic:cNvPr id="42" name="MixPic"/><pic:cNvPicPr/></pic:nvPicPr>
            <pic:blipFill><a:blip r:embed="rIdPngMix"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
            <pic:spPr><a:xfrm><a:off x="${9525 * 80}" y="0"/><a:ext cx="${9525 * 60}" cy="${9525 * 60}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
          </pic:pic>
        </wpg:wgp>
      </a:graphicData>
    </a:graphic>
  </wp:anchor>
</w:drawing>`;

const chartDrawing = `<w:drawing>
  <wp:inline distT="0" distB="0" distL="0" distR="0">
    <wp:extent cx="${9525 * 360}" cy="${9525 * 220}"/>
    <wp:docPr id="50" name="Chart1" descr="Диаграмма"/>
    <a:graphic>
      <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
        <c:chart r:id="rIdChart1"/>
      </a:graphicData>
    </a:graphic>
  </wp:inline>
</w:drawing>`;

inZip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${NS_DECL}>
  <w:body>
    <w:p>${waDefs.map((d) => `<w:r>${buildWordArtDrawing(d)}</w:r>`).join("")}</w:p>
    <w:p><w:r>${svgInlineDrawing}</w:r><w:r>${svgAnchorDrawing}</w:r></w:p>
    <w:p><w:r>${pureGroupDrawing}</w:r><w:r>${mixedGroupDrawing}</w:r></w:p>
    <w:p><w:r>${chartDrawing}</w:r></w:p>
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr>
  </w:body>
</w:document>`);

const inBuf = await inZip.generateAsync({ type: "uint8array" });

// ─── 2. Import round 1 ──────────────────────────────────────────────────────
const r1 = await readDocxNative(toBuf(inBuf));
const san1 = sanitizeInternal(r1.html);
const dom1 = new DOMParser().parseFromString("<body>" + san1 + "</body>", "text/html").body;
const rawDom1 = new DOMParser().parseFromString("<body>" + r1.html + "</body>", "text/html").body;

// WordArt import assertions (pre-sanitize & post-sanitize)
for (const d of waDefs) {
  const el = dom1.querySelector<HTMLElement>(`.aw-shape[data-txwarp="${d.prst}"]`);
  const rawEl = rawDom1.querySelector<HTMLElement>(`.aw-shape[data-txwarp="${d.prst}"]`);
  ok(!!rawEl && !!el, `WordArt ${d.prst} imported and survived sanitizeInternal`);
  if (!el) continue;
  const p = readShape(el);
  ok(p.fromWordArt === true, `WordArt ${d.prst} preserves fromWordArt=1`, String(el.dataset.fromWordart));
  ok(p.alt === d.descr, `WordArt ${d.prst} preserves wps:cNvPr/@descr as alt`, `${p.alt} != ${d.descr}`);
  if (d.guides.length) {
    ok(!!p.txWarpAdj && d.guides.every((gd) => p.txWarpAdj!.includes(gd.name + "=")), `WordArt ${d.prst} preserves all a:avLst guides`, p.txWarpAdj ?? "");
  }
  const warpSvg = el.querySelector(":scope > .aw-warp svg");
  ok(!!warpSvg, `WordArt ${d.prst} renders live .aw-warp SVG on import (post-sanitize)`);
  if (/Arch|Circle/.test(d.prst)) {
    ok(!!warpSvg?.querySelector("textPath, textpath"), `WordArt ${d.prst} <textPath> survives sanitizeInternal`);
  } else if (/Slant/.test(d.prst)) {
    ok(!!warpSvg?.querySelector("g[transform]"), `WordArt ${d.prst} affine transform <g> rendered`);
  }
}

const arch1 = dom1.querySelector<HTMLElement>('.aw-shape[data-txwarp="textArchUp"]')!;
ok(arch1?.dataset.bodyAnchor === "ctr" && arch1?.dataset.bodyRot === "12" && arch1?.dataset.autofit === "shape" && !!arch1?.dataset.bodyIns, "WordArt bodyPr attributes (anchor, rot, ins, autofit) imported", JSON.stringify({ anchor: arch1?.dataset.bodyAnchor, rot: arch1?.dataset.bodyRot, autofit: arch1?.dataset.autofit, ins: arch1?.dataset.bodyIns }));

// Edit WordArt text + guide (preserving second guide on Wave1!)
const archSt = arch1.querySelector<HTMLElement>(".aw-st")!;
archSt.innerHTML = `<p><span style="color:#ff5500;font-weight:bold;font-size:24pt">Новая дуга</span></p>`;
writeShape(arch1, { txWarpAdj: setTxWarpAdjNum(readShape(arch1).txWarpAdj, "adj", 7200000) });
renderShape(arch1);
ok(/Новая дуга/.test(arch1.querySelector(".aw-warp svg")?.textContent ?? ""), "WordArt edited text immediately updates .aw-warp SVG");
ok(getTxWarpAdjNum(readShape(arch1).txWarpAdj, "adj", 0) === 7200000, "WordArt primary guide updated via setTxWarpAdjNum");

const wave1 = dom1.querySelector<HTMLElement>('.aw-shape[data-txwarp="textWave1"]')!;
const waveAdjUpdated = setTxWarpAdjNum(readShape(wave1).txWarpAdj, "adj1", 20000);
ok(waveAdjUpdated.includes("adj1=val 20000") && waveAdjUpdated.includes("adj2=val 42000"), "setTxWarpAdjNum preserves secondary a:avLst guide (adj2)", waveAdjUpdated);
writeShape(wave1, { txWarpAdj: waveAdjUpdated });
renderShape(wave1);

// SVG import assertions (post-sanitize)
const imgs = Array.from(dom1.querySelectorAll<HTMLImageElement>("img"));
const svgImgs = imgs.filter((i) => (i.getAttribute("src") || "").startsWith("data:image/svg+xml"));
ok(svgImgs.length === 2, `Both SVG images imported & survived sanitizeInternal (got ${svgImgs.length})`);
for (const im of svgImgs) {
  ok((im.getAttribute("data-png-fallback") || "").startsWith("data:image/png"), `SVG "${im.alt}" keeps data-png-fallback`);
  ok(!!im.getAttribute("data-drawing-xml"), `SVG "${im.alt}" keeps data-drawing-xml`);
}
// Resize & update alt on anchored SVG (tests rebuildDrawing patching)
const svgAnchorEl = svgImgs.find((i) => i.alt === "Вектор якорь");
if (svgAnchorEl) {
  svgAnchorEl.style.width = "160px";
  svgAnchorEl.style.height = "160px";
  svgAnchorEl.alt = "Вектор якорь (изм)";
}

// Pure group import assertions
const grpEl = dom1.querySelector<HTMLElement>(".aw-group");
ok(!!grpEl && grpEl.dataset.rot === "15" && grpEl.dataset.fliph === "1" && grpEl.dataset.alt === "Группа с поворотом", "Pure wpg:wgp preserves rot, flipH, and docPr/@descr", JSON.stringify(grpEl?.dataset));

// Mixed group import assertion (must stay aw-opaque, not be hijacked as lone picture)
const opaqueEls = Array.from(dom1.querySelectorAll<HTMLElement>(".aw-opaque"));
ok(opaqueEls.length >= 1, `Mixed wpg:wgp (shape+pic) kept as .aw-opaque (got ${opaqueEls.length})`);

// ChartML import assertion
const chartEl = dom1.querySelector<HTMLElement>(".aw-chart");
ok(!!chartEl && !!chartEl.dataset.chartOpaque && !!chartEl.dataset.chartOrig, "ChartML imported with data-chart-opaque and data-chart-orig");

// ─── 3. Export round 1 (with kept package) ──────────────────────────────────
const e1 = await writeDocxNative(dom1 as unknown as HTMLElement, { ...OPT, kept: r1.kept });
const z1 = await JSZip.loadAsync(e1.data);
const doc1Xml = await z1.file("word/document.xml")!.async("string");
const doc1Rels = await z1.file("word/_rels/document.xml.rels")!.async("string");
const ct1Xml = await z1.file("[Content_Types].xml")!.async("string");

ok(!new DOMParser().parseFromString(doc1Xml, "application/xml").querySelector("parsererror"), "Exported document.xml is well-formed XML");
ok(/<a:prstTxWarp prst="textArchUp">/.test(doc1Xml) && /val 7200000/.test(doc1Xml), "Exported textArchUp with updated adj=7200000");
ok(/<a:prstTxWarp prst="textWave1">/.test(doc1Xml) && /adj1" fmla="val 20000"/.test(doc1Xml) && /adj2" fmla="val 42000"/.test(doc1Xml), "Exported textWave1 preserves both adj1 and adj2");
ok(/fromWordArt="1"/.test(doc1Xml) && /Новая дуга/.test(doc1Xml), "Exported fromWordArt=1 and edited WordArt text");
ok(/<wps:bodyPr[^>]*>\s*<a:prstTxWarp/.test(doc1Xml), "a:prstTxWarp emitted FIRST inside wps:bodyPr (ECMA-376 CT_TextBodyProperties order)");
ok(/<wpg:grpSpPr><a:xfrm[^>]*rot="900000"[^>]*flipH="1"/.test(doc1Xml), "Pure wpg:wgp exports rot & flipH on grpSpPr/a:xfrm");

// Verify SVG parts + byte-identical PNG fallbacks + patched extent/descr
const svgParts1 = Object.keys(z1.files).filter((k) => /^word\/media\/.*\.svg$/i.test(k));
ok(svgParts1.length === 2, `Exported docx contains 2 SVG media parts (got ${svgParts1.join(", ")})`);
ok(/Extension="svg"\s+ContentType="image\/svg\+xml"/i.test(ct1Xml) || /ContentType="image\/svg\+xml"/.test(ct1Xml), "[Content_Types].xml declares image/svg+xml");
const svgBlips1 = doc1Xml.match(/<asvg:svgBlip[^>]*r:embed="([^"]+)"/g) || [];
ok(svgBlips1.length === 2, `document.xml contains 2 asvg:svgBlip elements (got ${svgBlips1.length})`);

const svg1Bytes = await Promise.all(svgParts1.map((k) => z1.file(k)!.async("uint8array")));
ok(svg1Bytes.some((b) => Buffer.compare(Buffer.from(b), SVG_A) === 0), "Inline SVG bytes preserved verbatim");
ok(svg1Bytes.some((b) => Buffer.compare(Buffer.from(b), SVG_B) === 0), "Anchored SVG (?v=1, .SVG) bytes preserved verbatim");
const pngParts1 = Object.keys(z1.files).filter((k) => /^word\/media\/.*\.png$/i.test(k));
const png1Bytes = await Promise.all(pngParts1.map((k) => z1.file(k)!.async("uint8array")));
ok(png1Bytes.some((b) => Buffer.compare(Buffer.from(b), PNG_A) === 0), "Inline PNG fallback bytes preserved verbatim");
ok(png1Bytes.some((b) => Buffer.compare(Buffer.from(b), PNG_B) === 0), "Anchored PNG fallback bytes preserved verbatim");
ok(png1Bytes.some((b) => Buffer.compare(Buffer.from(b), PNG_MIX) === 0), "Mixed group inner image3.png preserved verbatim");
ok(/Вектор якорь \(изм\)/.test(doc1Xml) && /cx="1524000"\s+cy="1524000"/.test(doc1Xml), "Patched SVG anchor preserves asvg:svgBlip while updating descr and extent (160x160px)");
ok(/image\/svg\+xml/.test(ct1Xml) && svgBlips1.every((m) => { const rid = /r:embed="([^"]+)"/.exec(m)![1]; return doc1Rels.includes(`Id="${rid}"`); }), "Every asvg:svgBlip r:embed resolves in document.xml.rels");

// Unmodified ChartML + embedded xlsx preserved
const chartPart1 = await z1.file("word/charts/chart1.xml")?.async("string");
ok(chartPart1 === CHART_XML, "Unmodified ChartML part preserved byte-identically");
const xlsxPart1 = await z1.file("word/embeddings/chart1.xlsx")?.async("uint8array");
ok(!!xlsxPart1 && Buffer.compare(Buffer.from(xlsxPart1), FAKE_XLSX) === 0, "ChartML embedded .xlsx preserved byte-identically");

// ─── 4. Re-open round 2 (full round-trip stability) ────────────────────────
const r2 = await readDocxNative(toBuf(e1.data));
const dom2 = new DOMParser().parseFromString("<body>" + sanitizeInternal(r2.html) + "</body>", "text/html").body;
ok(dom2.querySelectorAll('.aw-shape[data-txwarp]').length === waDefs.length, `Round-trip 2 keeps all ${waDefs.length} WordArt shapes`);
const arch2 = dom2.querySelector<HTMLElement>('.aw-shape[data-txwarp="textArchUp"]');
ok(!!arch2 && /Новая дуга/.test(arch2.querySelector(".aw-warp svg")?.textContent ?? "") && getTxWarpAdjNum(arch2.dataset.txwarpAdj, "adj", 0) === 7200000 && arch2.dataset.fromWordart === "1", "Round-trip 2 keeps edited WordArt text, adj=7200000, fromWordArt=1, and .aw-warp SVG");
const svgImgs2 = Array.from(dom2.querySelectorAll<HTMLImageElement>("img")).filter((i) => (i.getAttribute("src") || "").startsWith("data:image/svg+xml"));
ok(svgImgs2.length === 2 && svgImgs2.every((i) => (i.getAttribute("data-png-fallback") || "").startsWith("data:image/png")), "Round-trip 2 re-imports both SVGs with PNG fallback");
ok(!!dom2.querySelector(".aw-group[data-rot='15'][data-fliph='1']"), "Round-trip 2 preserves group rot & flipH");
ok(dom2.querySelectorAll(".aw-opaque").length >= 1, "Round-trip 2 keeps mixed group opaque");

// ─── 5. Edited ChartML regenerates native <c:chart> ─────────────────────────
const chartElEdited = dom1.querySelector<HTMLElement>(".aw-chart");
if (chartElEdited?.dataset.chart) {
  const parsed = JSON.parse(chartElEdited.dataset.chart);
  parsed.title = "Продажи Q1 (ред)";
  chartElEdited.dataset.chart = JSON.stringify(parsed);
  delete chartElEdited.dataset.chartOpaque;
}
const eChart = await writeDocxNative(dom1 as unknown as HTMLElement, { ...OPT, kept: r1.kept });
const zChart = await JSZip.loadAsync(eChart.data);
const regenChart = await zChart.file("word/charts/chart1.xml")?.async("string") ?? "";
ok(/Продажи Q1 \(ред\)/.test(regenChart) && /<c:barChart>/.test(regenChart), "Edited ChartML regenerates native OOXML <c:chart>");

// ─── 6. Real repository fixture: aw005-picture-smartart.docx ────────────────
const testDir = path.dirname(fileURLToPath(import.meta.url));
const fxPath = path.resolve(testDir, "../test-fixtures/aw005/aw005-picture-smartart.docx");
if (fs.existsSync(fxPath)) {
  const fxBuf = fs.readFileSync(fxPath);
  const fxZip = await JSZip.loadAsync(fxBuf);
  const fxDiagParts = Object.keys(fxZip.files).filter((k) => /^word\/diagrams\//.test(k) && !fxZip.files[k].dir);
  const fxRead = await readDocxNative(toBuf(new Uint8Array(fxBuf)), {
    smartArt: async (frag, read, readPartRel, customModelB64, themeXml) => {
      const m = await loadSAFrag(frag, read, readPartRel, customModelB64, themeXml);
      return m ? saHTML(m) : null;
    },
  });
  const fxDom = new DOMParser().parseFromString("<body>" + fxRead.html + "</body>", "text/html").body;
  let saN = 0;
  const fxOut = await writeDocxNative(fxDom as unknown as HTMLElement, { ...OPT, kept: fxRead.kept }, { smartArt: (el, pkg) => smartArtPart(el, pkg, ++saN, "office") });
  const fxOutZip = await JSZip.loadAsync(fxOut.data);
  const fxOutDiagParts = Object.keys(fxOutZip.files).filter((k) => /^word\/diagrams\//.test(k) && !fxOutZip.files[k].dir);
  ok(fxDiagParts.length > 0 && fxOutDiagParts.length >= fxDiagParts.length, `Fixture aw005-picture-smartart.docx retains SmartArt parts (${fxOutDiagParts.length}/${fxDiagParts.length})`);
  ok(fxRead.stats.smartart >= 1, `Fixture aw005-picture-smartart.docx imported SmartArt count=${fxRead.stats.smartart}`);
} else {
  ok(false, `Fixture missing: ${fxPath}`);
}

console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED");
process.exit(fail ? 1 : 0);
