// Full audit regression tests for DOCX table formatting, SmartArt (native + WPS + 3rd party),
// OPC preservation helpers, and cross-suite validator invariants.
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import fs from "node:fs";
import path from "node:path";

const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser;
g.XMLSerializer = dom.window.XMLSerializer;
g.document = dom.window.document;
g.window = dom.window;
g.HTMLElement = dom.window.HTMLElement;

const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
const { smartArtPart, loadSAFrag } = await import("../src/docx");
const { saHTML } = await import("../src/smartart/dom");
const { collectKept, mergeStylesXml } = await import("../src/opcKeep");
const { validateDocxPackage } = await import("../src/docxCompat");
const { syncSmartArtFromGroupXml, parseDiagram } = await import("../src/smartart/ooxml");
const { defaultModel, mkNode } = await import("../src/smartart/model");

let checks = 0;
let fail = 0;
const ok = (cond: boolean, msg: string) => {
  checks++;
  if (!cond) {
    fail++;
    console.log("FAIL:", msg);
  }
};

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";
const WP_NS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
const WPS_NS = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape";
const WPG_NS = "http://schemas.microsoft.com/office/word/2010/wordprocessingGroup";
const MC_NS = "http://schemas.openxmlformats.org/markup-compatibility/2006";
const DGM_NS = "http://schemas.openxmlformats.org/drawingml/2006/diagram";
const PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const CT_NS = "http://schemas.openxmlformats.org/package/2006/content-types";
const V_NS = "urn:schemas-microsoft-com:vml";

async function makeMinimalDocx(opts: {
  bodyXml: string;
  stylesXml?: string;
  themeXml?: string;
  docRelsExtra?: string;
  extraParts?: Record<string, string>;
  ctExtra?: string;
}): Promise<Uint8Array> {
  const z = new JSZip();
  z.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="${CT_NS}">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  ${opts.stylesXml ? `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` : ""}
  ${opts.themeXml ? `<Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` : ""}
  ${opts.ctExtra ?? ""}
</Types>`,
  );
  z.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${PKG_REL_NS}">
  <Relationship Id="rId1" Type="${R_NS}/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );
  z.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${PKG_REL_NS}">
  ${opts.stylesXml ? `<Relationship Id="rIdStyles" Type="${R_NS}/styles" Target="styles.xml"/>` : ""}
  ${opts.themeXml ? `<Relationship Id="rIdTheme" Type="${R_NS}/theme" Target="theme/theme1.xml"/>` : ""}
  ${opts.docRelsExtra ?? ""}
</Relationships>`,
  );
  z.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W_NS}" xmlns:r="${R_NS}" xmlns:a="${A_NS}" xmlns:wp="${WP_NS}" xmlns:wps="${WPS_NS}" xmlns:wpg="${WPG_NS}" xmlns:mc="${MC_NS}" xmlns:dgm="${DGM_NS}" xmlns:v="${V_NS}">
  <w:body>${opts.bodyXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body>
</w:document>`,
  );
  if (opts.stylesXml) z.file("word/styles.xml", opts.stylesXml);
  if (opts.themeXml) z.file("word/theme/theme1.xml", opts.themeXml);
  for (const [k, v] of Object.entries(opts.extraParts ?? {})) z.file(k, v);
  return z.generateAsync({ type: "uint8array" });
}

const saHook = async (frag: string, read: any, readPartRel: any, customB64?: string, themeXml?: string) => {
  const m = await loadSAFrag(frag, read, readPartRel, customB64, themeXml);
  return m ? saHTML(m) : null;
};

/* ==================== 1. TABLE EXPORT & DOUBLE-SHADING / PADDING LEAK ==================== */
{
  const root = dom.window.document.createElement("div");
  root.innerHTML = `
    <table class="wt modern opt-hdr opt-total opt-first opt-last opt-brows opt-bcols" style="width:100%;margin:0 auto">
      <colgroup><col style="width:20%"><col style="width:30%"><col style="width:50%"></colgroup>
      <thead><tr><th>H1</th><th colspan="2">H2+H3</th></tr></thead>
      <tbody>
        <tr style="break-inside:avoid;height:36px" data-hrule="exact"><td style="background-color:#d1fae5;padding:10px 14px 6px 20px;border-top:2pt dashed #059669;border-bottom:none">Cell 1</td><td>Cell 2</td><td>Cell 3</td></tr>
        <tr style="background-color:#fef3c7"><td>R2C1</td><td>R2C2</td><td>R2C3</td></tr>
        <tr><td>Total</td><td>100</td><td>200</td></tr>
      </tbody>
    </table>
    <table class="wt emerald opt-hdr opt-brows"><tbody><tr><th>E1</th><th>E2</th></tr><tr><td>1</td><td>2</td></tr></tbody></table>
    <table class="wt indigo opt-hdr"><tbody><tr><th>I1</th><th>I2</th></tr><tr><td>1</td><td>2</td></tr></tbody></table>
    <table class="wt amber opt-hdr"><tbody><tr><th>A1</th><th>A2</th></tr><tr><td>1</td><td>2</td></tr></tbody></table>
    <table class="wt slate opt-hdr"><tbody><tr><th>S1</th><th>S2</th></tr><tr><td>1</td><td>2</td></tr></tbody></table>
    <table class="wt banded opt-hdr opt-brows"><tbody><tr><th>B1</th><th>B2</th></tr><tr><td>1</td><td>2</td></tr></tbody></table>
    <table class="wt none"><tbody><tr><td>NoBdr1</td><td>NoBdr2</td></tr></tbody></table>
    <p>After tables</p>
  `;
  const { data } = await writeDocxNative(root as any, { orientation: "portrait", margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 }, title: "Audit" });
  const zip = await JSZip.loadAsync(data);
  const val = await validateDocxPackage(zip);
  ok(val.ok, "exported multi-table package validates cleanly: " + val.errors.join("; "));
  const docXml = await zip.file("word/document.xml")!.async("string");
  const d = new dom.window.DOMParser().parseFromString(docXml, "application/xml");
  const tbls = Array.from(d.getElementsByTagNameNS(W_NS, "tbl"));
  ok(tbls.length === 7, `expected 7 exported tables, got ${tbls.length}`);

  // No double-shading (<w:pPr><w:shd>) inside any <w:tc>
  let pPrShdInCell = 0;
  let indLeakInCell = 0;
  for (const tc of Array.from(d.getElementsByTagNameNS(W_NS, "tc"))) {
    for (const pPr of Array.from(tc.getElementsByTagNameNS(W_NS, "pPr"))) {
      if (pPr.getElementsByTagNameNS(W_NS, "shd").length > 0) pPrShdInCell++;
      const ind = pPr.getElementsByTagNameNS(W_NS, "ind")[0];
      if (ind && ind.getAttributeNS(W_NS, "left")) indLeakInCell++;
    }
  }
  ok(pPrShdInCell === 0, `no <w:pPr><w:shd> double-shading inside table cells (found ${pPrShdInCell})`);
  ok(indLeakInCell === 0, `no leaked padding-left -> <w:ind w:left> inside table cells (found ${indLeakInCell})`);

  // Verify table 0 details
  const t0 = tbls[0];
  const t0Pr = t0.getElementsByTagNameNS(W_NS, "tblPr")[0];
  const t0W = t0Pr.getElementsByTagNameNS(W_NS, "tblW")[0];
  ok(t0W?.getAttributeNS(W_NS, "type") === "pct" && t0W?.getAttributeNS(W_NS, "w") === "5000", "100% table exports w:tblW type=pct w=5000");
  const t0Jc = t0Pr.getElementsByTagNameNS(W_NS, "jc")[0];
  ok(t0Jc?.getAttributeNS(W_NS, "val") === "center", "margin:0 auto exports w:jc=center");
  const t0Look = t0Pr.getElementsByTagNameNS(W_NS, "tblLook")[0];
  ok(
    t0Look?.getAttributeNS(W_NS, "firstRow") === "1"
    && t0Look?.getAttributeNS(W_NS, "lastRow") === "1"
    && t0Look?.getAttributeNS(W_NS, "firstColumn") === "1"
    && t0Look?.getAttributeNS(W_NS, "lastColumn") === "1"
    && t0Look?.getAttributeNS(W_NS, "noHBand") === "0"
    && t0Look?.getAttributeNS(W_NS, "noVBand") === "0",
    "opt-* flags map to w:tblLook attributes",
  );
  ok(t0.getElementsByTagNameNS(W_NS, "tblHeader").length === 1, "thead row exports w:tblHeader");
  ok(t0.getElementsByTagNameNS(W_NS, "cantSplit").length >= 1, "break-inside:avoid exports w:cantSplit");
  const trH = t0.getElementsByTagNameNS(W_NS, "trHeight")[0];
  ok(trH?.getAttributeNS(W_NS, "hRule") === "exact", "data-hrule=exact exports trHeight hRule=exact");
  const gridCols = Array.from(t0.getElementsByTagNameNS(W_NS, "gridCol")).map((c) => Number(c.getAttributeNS(W_NS, "w")));
  ok(gridCols.length === 3 && Math.abs(gridCols[0] / (gridCols[0] + gridCols[1] + gridCols[2]) - 0.2) < 0.02, `colgroup 20/30/50 preserved in tblGrid (${gridCols.join(",")})`);
  const cell0TcPr = t0.getElementsByTagNameNS(W_NS, "tr")[1].getElementsByTagNameNS(W_NS, "tcPr")[0];
  const cell0Mar = cell0TcPr.getElementsByTagNameNS(W_NS, "tcMar")[0];
  ok(!!cell0Mar && cell0Mar.getElementsByTagNameNS(W_NS, "left")[0]?.getAttributeNS(W_NS, "w") === "300", "cell padding-left 20px exports tcMar left=300tw");
  const cell0TopB = cell0TcPr.getElementsByTagNameNS(W_NS, "top")[0];
  const cell0BotB = cell0TcPr.getElementsByTagNameNS(W_NS, "bottom")[0];
  ok(cell0TopB?.getAttributeNS(W_NS, "val") === "dashed" && cell0BotB?.getAttributeNS(W_NS, "val") === "nil", "per-side dashed and none borders exported");
  const tr2Shd = t0.getElementsByTagNameNS(W_NS, "tr")[2].getElementsByTagNameNS(W_NS, "shd")[0];
  ok(tr2Shd?.getAttributeNS(W_NS, "fill")?.toUpperCase() === "FEF3C7", "tr background-color applies to cells");
  // Themed / none tables use TableNormal, not TableGrid
  const t6Style = tbls[6].getElementsByTagNameNS(W_NS, "tblStyle")[0]?.getAttributeNS(W_NS, "val");
  ok(t6Style === "TableNormal", `wt.none uses TableNormal (got ${t6Style})`);
  // All 5 themed tables have distinct header fills
  const hdrFills = [tbls[0], tbls[1], tbls[2], tbls[3], tbls[4]].map((tb) => tb.getElementsByTagNameNS(W_NS, "shd")[0]?.getAttributeNS(W_NS, "fill")?.toUpperCase());
  ok(new Set(hdrFills).size === 5, `all 5 themes export distinct header fills (${hdrFills.join(",")})`);

  // Round-trip read: verify no extra <p><br></p> multiplying between consecutive tables
  const back = await readDocxNative(data);
  const d2 = new dom.window.DOMParser().parseFromString("<body>" + back.html + "</body>", "text/html");
  ok(d2.querySelectorAll("table").length === 7, "all 7 tables survive round-trip");
  ok(!/<\/table><p><br><\/p><table/.test(back.html), "no phantom blank <p><br></p> inserted between consecutive tables");
  const rt0 = d2.querySelectorAll("table")[0];
  ok(rt0.querySelectorAll("colgroup col").length === 3, "colgroup 3 columns survive round-trip even with colspan in row 0");
  ok(rt0.querySelectorAll("thead th").length === 2, "thead th cells survive round-trip");
  const rtCell0 = rt0.querySelector("tbody tr td")!;
  ok((rtCell0.getAttribute("style") ?? "").includes("dashed"), "dashed cell border survives round-trip");
  ok((rtCell0.getAttribute("style") ?? "").includes("padding:10px 14px 6px 20px"), "tcMar padding survives round-trip");
}

/* ==================== 2. TABLE IMPORT: tblStyle + tblStylePr + themeFill/Tint/Shade + pct* + gridBefore + styled single <p> + JS href ==================== */
{
  const themeXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="${A_NS}" name="AuditTheme">
  <a:themeElements>
    <a:clrScheme name="Audit">
      <a:dk1><a:srgbClr val="112233"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:accent1><a:srgbClr val="4472C4"/></a:accent1>
    </a:clrScheme>
  </a:themeElements>
</a:theme>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W_NS}">
  <w:style w:type="table" w:styleId="CustomAccentTbl">
    <w:name w:val="Custom Accent Table"/>
    <w:tblPr>
      <w:tblBorders>
        <w:top w:val="single" w:sz="8" w:color="4472C4"/>
        <w:bottom w:val="single" w:sz="8" w:color="4472C4"/>
        <w:insideH w:val="single" w:sz="4" w:color="auto"/>
      </w:tblBorders>
    </w:tblPr>
    <w:tblStylePr w:type="firstRow">
      <w:rPr><w:b/><w:color w:themeColor="lt1"/></w:rPr>
      <w:tcPr><w:shd w:val="clear" w:fill="4472C4" w:themeFill="accent1"/></w:tcPr>
    </w:tblStylePr>
    <w:tblStylePr w:type="band1Horz">
      <w:tcPr><w:shd w:val="clear" w:fill="D9E1F2" w:themeFill="accent1" w:themeFillTint="33"/></w:tcPr>
    </w:tblStylePr>
  </w:style>
</w:styles>`;
  const bodyXml = `
    <w:p><w:hyperlink r:id="rJs"><w:r><w:t>Bad link</w:t></w:r></w:hyperlink></w:p>
    <w:tbl>
      <w:tblPr>
        <w:tblStyle w:val="CustomAccentTbl"/>
        <w:tblW w:w="3750" w:type="pct"/>
        <w:tblLook w:val="04A0"/>
      </w:tblPr>
      <w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid>
      <w:tr>
        <w:trPr><w:tblHeader/></w:trPr>
        <w:tc><w:p><w:r><w:t>Hdr1</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Hdr2</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:t>Hdr3</w:t></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:t>RightStyled</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:shd w:val="pct25" w:color="000000" w:fill="FFFFFF"/></w:tcPr><w:p><w:r><w:t>Pct25</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:shd w:val="clear" w:themeFill="accent1" w:themeFillShade="80"/></w:tcPr><w:p><w:r><w:t>Shade</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:trPr><w:gridBefore w:val="1"/><w:gridAfter w:val="1"/></w:trPr>
        <w:tc><w:p><w:r><w:t>Centered</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>`;
  const buf = await makeMinimalDocx({
    bodyXml,
    stylesXml,
    themeXml,
    docRelsExtra: `<Relationship Id="rJs" Type="${R_NS}/hyperlink" Target="javascript:alert(1)" TargetMode="External"/>`,
  });
  const res = await readDocxNative(buf);
  const d = new dom.window.DOMParser().parseFromString("<body>" + res.html + "</body>", "text/html");
  ok(!/href\s*=\s*["']javascript:/i.test(res.html), "javascript: hyperlink stripped on import");
  const tb = d.querySelector("table")!;
  ok(tb.classList.contains("opt-hdr") && tb.classList.contains("opt-brows"), "tblLook hex 04A0 activates opt-hdr & opt-brows");
  ok((tb.getAttribute("style") ?? "").includes("width:75%"), "tblW pct 3750 imports as width:75%");
  const th0 = tb.querySelector("thead th")!;
  ok((th0.getAttribute("style") ?? "").toLowerCase().includes("#4472c4"), "tblStylePr firstRow themeFill accent1 applied");
  const r1c0 = tb.querySelector("tbody tr td")!;
  ok(!!r1c0.querySelector('p[style*="text-align:right"]'), "single styled <p> inside <td> preserves text-align:right");
  ok((r1c0.getAttribute("style") ?? "").toLowerCase().includes("#"), "band1Horz tinted shading applied");
  const r1c1 = tb.querySelectorAll("tbody tr td")[1];
  ok(/background-color:#[0-9a-f]{6}/i.test(r1c1.getAttribute("style") ?? ""), "pct25 shading pattern resolves to hex background-color");
  const r1c2 = tb.querySelectorAll("tbody tr td")[2];
  ok(/background-color:#223962/i.test(r1c2.getAttribute("style") ?? ""), `themeFillShade 0x80 on #4472C4 resolves to #223962 (got ${r1c2.getAttribute("style")})`);
  const r2tds = tb.querySelectorAll("tbody tr")[1].querySelectorAll("td");
  ok(r2tds.length === 3 && r2tds[1].textContent === "Centered", "gridBefore/gridAfter create empty spacer cells around centered cell");
}

/* ==================== 3. THIRD-PARTY SMARTART + ALTERNATECONTENT + CUSTOMXML + REVERSED EXTENT ==================== */
{
  const m = defaultModel("process1", [mkNode("Alpha"), mkNode("Beta")], "accent1_1", "moderate");
  const b64 = Buffer.from(JSON.stringify(m), "utf8").toString("base64");
  const bodyXml = `
    <w:p>
      <w:r>
        <mc:AlternateContent>
          <mc:Choice Requires="unsupportedNS"><w:r/></mc:Choice>
          <mc:Fallback>
            <w:drawing>
              <wp:inline>
                <wp:extent cy="1800000" cx="3600000"/>
                <wp:docPr id="77" name="AuraWordSmartArt_9"/>
                <a:graphic>
                  <a:graphicData uri="${DGM_NS}">
                    <w:txbxContent><w:p><w:r><w:t>FallbackText</w:t></w:r></w:p></w:txbxContent>
                  </a:graphicData>
                </a:graphic>
              </wp:inline>
            </w:drawing>
          </mc:Fallback>
        </mc:AlternateContent>
      </w:r>
    </w:p>`;
  const buf = await makeMinimalDocx({
    bodyXml,
    extraParts: {
      "customXml/sa_extra.xml": `<?xml version="1.0"?><aw:smartArtModel xmlns:aw="urn:aw" index="9">${b64}</aw:smartArtModel>`,
    },
  });
  const res = await readDocxNative(buf, { smartArt: saHook });
  ok(res.stats.smartart === 1 && res.html.includes("Alpha"), "non-numbered customXml/sa_extra.xml + Fallback-only AlternateContent SmartArt recovered");

  // Case-insensitive layout alias in parseDiagram
  const parsed = parseDiagram(
    {
      data: `<dgm:dataModel xmlns:dgm="${DGM_NS}" xmlns:a="${A_NS}">
       <dgm:ptLst>
         <dgm:pt modelId="0" type="doc"/>
         <dgm:pt modelId="1" type="node"><dgm:t><a:p><a:r><a:t>One</a:t></a:r></a:p></dgm:t></dgm:pt>
       </dgm:ptLst>
       <dgm:cxnLst><dgm:cxn modelId="c1" srcId="0" destId="1" srcOrd="0"/></dgm:cxnLst>
     </dgm:dataModel>`,
      layout: `<dgm:layoutDef xmlns:dgm="${DGM_NS}" uniqueId="urn:microsoft.com/office/officeart/2005/8/layout/continuouscycle"/>`,
    },
    { w: 400, h: 200 },
  );
  ok(!!parsed && parsed.nodes.length === 1 && parsed.layout === "cycleCont", `case-insensitive layout alias resolved (got ${parsed?.layout})`);

  // VML-only syncSmartArtFromGroupXml (when mc:Choice is stripped)
  const syncModel = defaultModel("process1", [mkNode("Old1"), mkNode("Old2")]);
  const vmlFrag = `<w:pict xmlns:w="${W_NS}" xmlns:v="${V_NS}"><v:shape><v:textbox><w:txbxContent><w:p><w:r><w:t>NewVML1</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape><v:shape><v:textbox><w:txbxContent><w:p><w:r><w:t>NewVML2</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape></w:pict>`;
  syncSmartArtFromGroupXml(syncModel, vmlFrag);
  ok(syncModel.nodes[0].text === "NewVML1" && syncModel.nodes[1].text === "NewVML2", "VML-only syncSmartArtFromGroupXml updates node texts");

  // smartArtPart + loadSAFrag with reversed wp:extent (cy before cx) & custom prefix dataModelExt
  const fragReversed = `<w:drawing xmlns:w="${W_NS}" xmlns:wp="${WP_NS}" xmlns:a="${A_NS}" xmlns:dgm="${DGM_NS}" xmlns:r="${R_NS}"><wp:inline><wp:extent cy='1524000' cx='3048000'/><wp:docPr descr='Custom diagram' id='10' name='Diag'/><a:graphic><a:graphicData uri='${DGM_NS}'><dgm:relIds r:dm='rId1'/></a:graphicData></a:graphic></wp:inline></w:drawing>`;
  const saLoaded = await loadSAFrag(
    fragReversed,
    async () => `<dgm:dataModel xmlns:dgm="${DGM_NS}" xmlns:a="${A_NS}"><dgm:ptLst><dgm:pt modelId="0" type="doc"/><dgm:pt modelId="1" type="node"><dgm:t><a:p><a:r><a:t>ExtNode</a:t></a:r></a:p></dgm:t></dgm:pt></dgm:ptLst><dgm:cxnLst><dgm:cxn modelId="c1" srcId="0" destId="1" srcOrd="0"/></dgm:cxnLst></dgm:dataModel>`,
    async () => null,
  );
  ok(!!saLoaded && Math.abs((saLoaded.w ?? 0) - 320) < 2 && Math.abs((saLoaded.h ?? 0) - 160) < 2, `loadSAFrag parses single-quoted reversed cy/cx (${saLoaded?.w}x${saLoaded?.h})`);
  // smartArtPart sanity: relId replacement on custom prefix & single quotes
  const saEl = dom.window.document.createElement("div");
  saEl.innerHTML = saHTML(defaultModel("process1", [mkNode("P1")]));
  let idSeq = 1;
  const partOut = smartArtPart(
    saEl.firstElementChild as any,
    { addFile: () => {}, addRel: () => "rId9", addContentType: () => {}, nextDocPrId: () => idSeq++ },
    1,
  );
  ok(!!partOut && partOut.includes("rId9"), "smartArtPart emits valid relationship id");
}

/* ==================== 4. OPC HELPERS: SINGLE-QUOTED RELS, CONTENT_TYPES, MERGESTYLES, DOCXCOMPAT ==================== */
{
  const z = new JSZip();
  z.file("[Content_Types].xml", `<Types xmlns='${CT_NS}'><Default Extension='rels' ContentType='application/vnd.openxmlformats-package.relationships+xml'/><Default Extension='xml' ContentType='application/xml'/><Override PartName='/word/document.xml' ContentType='application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'/><Override PartName='/word/theme/theme1.xml' ContentType='application/vnd.openxmlformats-officedocument.theme+xml'/></Types>`);
  z.file("_rels/.rels", `<Relationships xmlns='${PKG_REL_NS}'><Relationship Id='rId1' Type='${R_NS}/officeDocument' Target='word/document.xml'/></Relationships>`);
  z.file("word/_rels/document.xml.rels", `<Relationships xmlns='${PKG_REL_NS}'><Relationship Id='rIdT' Type='${R_NS}/theme' Target='theme/theme1.xml'/></Relationships>`);
  z.file("word/document.xml", `<w:document xmlns:w='${W_NS}' xmlns:wp='${WP_NS}'><w:body><w:p><w:r><w:drawing><wp:inline><wp:extent cy='914400' cx='914400'/><wp:docPr id='1' name='Ok'/></wp:inline></w:drawing></w:r></w:p></w:body></w:document>`);
  z.file("word/theme/theme1.xml", `<a:theme xmlns:a='${A_NS}' name='CorporateTheme'/>`);
  const kept = await collectKept(z);
  ok(kept.parts.some((p) => p.path === "word/theme/theme1.xml"), "opcKeep parses single-quoted rels & Content_Types to preserve theme1.xml");
  const vOk = await validateDocxPackage(z);
  ok(vOk.ok, "docxCompat validates single-quoted rels, Content_Types, and reversed cy/cx: " + vOk.errors.join("; "));

  // Negative check: reversed cy='0' cx='0' MUST be rejected!
  z.file("word/document.xml", `<w:document xmlns:w='${W_NS}' xmlns:wp='${WP_NS}'><w:body><w:p><w:r><w:drawing><wp:inline><wp:extent cy='0' cx='0'/><wp:docPr id='1' name='Bad'/></wp:inline></w:drawing></w:r></w:p></w:body></w:document>`);
  const vBad = await validateDocxPackage(z);
  ok(!vBad.ok && vBad.errors.some((e) => e.includes("extent")), "docxCompat rejects zero wp:extent even when cy precedes cx");

  // mergeStylesXml with single quotes and default (unprefixed) namespace
  const merged = mergeStylesXml(
    `<styles xmlns="${W_NS}"><style type='paragraph' styleId='Normal'><name val='Normal'/></style></styles>`,
    `<w:styles xmlns:w="${W_NS}"><w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>`,
  );
  ok(merged.includes('styleId="Heading1"') && (merged.match(/Heading1/g)?.length ?? 0) === 1 && !merged.includes("w:style"), "mergeStylesXml handles unprefixed single-quoted styles.xml cleanly");
}

/* ==================== 5. REAL REPO FIXTURES ==================== */
for (const name of ["aw005-smartart-categories.docx", "aw005-orgchart-assistant.docx", "aw005-picture-smartart.docx"]) {
  const fp = path.resolve("auraword/docs/qa-2026", name);
  if (!fs.existsSync(fp)) continue;
  const buf = new Uint8Array(fs.readFileSync(fp));
  const res = await readDocxNative(buf, { smartArt: saHook });
  ok(res.stats.smartart > 0 && res.stats.unsupported === 0, `fixture ${name}: smartart=${res.stats.smartart}, unsupported=${res.stats.unsupported}`);
}

console.log(`DOCX full audit suite: ${checks} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
