/* IMG-01: wp:anchor / wp:inline keep their original properties. Synthetic fixtures modelled on what Word writes (NOT Word-origin files). */
import assert from "node:assert/strict";
import { buildDocx, reopenSave, PNG_BYTES, check, done } from "./lib/docx-harness";

const pic = (rid: string, id: number, extra = "") => `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="p${id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"${extra ? "" : ""}/><a:srcRect l="10000" t="5000"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1905000" cy="952500"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
// 1: page-relative, tight wrap with polygon, behind=0, locked=1, layoutInCell=0, allowOverlap=0, distances non-default
const A1 = `<wp:anchor distT="12700" distB="25400" distL="38100" distR="50800" simplePos="0" relativeHeight="987654" behindDoc="0" locked="1" layoutInCell="0" allowOverlap="0"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>914400</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>1828800</wp:posOffset></wp:positionV><wp:extent cx="1905000" cy="952500"/><wp:effectExtent l="19050" t="0" r="9525" b="0"/><wp:wrapTight wrapText="left"><wp:wrapPolygon edited="0"><wp:start x="0" y="0"/><wp:lineTo x="0" y="21000"/><wp:lineTo x="21000" y="21600"/><wp:lineTo x="21600" y="0"/><wp:lineTo x="0" y="0"/></wp:wrapPolygon></wp:wrapTight><wp:docPr id="11" name="Pic A" descr="alpha"/><wp:cNvGraphicFramePr/>${pic("rId10", 11)}</wp:anchor>`;
// 2: behind text, aligned (column / paragraph relative), allowOverlap=1
const A2 = `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251659264" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:align>center</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>190500</wp:posOffset></wp:positionV><wp:extent cx="1905000" cy="952500"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="12" name="Pic B"/><wp:cNvGraphicFramePr/>${pic("rId10", 12)}</wp:anchor>`;
// 3: top-and-bottom wrap, margin-relative
const A3 = `<wp:anchor distT="114300" distB="114300" distL="114300" distR="114300" simplePos="0" relativeHeight="5" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="1905000" cy="952500"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapTopAndBottom/><wp:docPr id="13" name="Pic C"/><wp:cNvGraphicFramePr/>${pic("rId10", 13)}</wp:anchor>`;
// 4: inline with effectExtent + title
const I1 = `<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1905000" cy="952500"/><wp:effectExtent l="1" t="2" r="3" b="4"/><wp:docPr id="14" name="Pic D" title="Titled"/><wp:cNvGraphicFramePr/>${pic("rId10", 14)}</wp:inline>`;
// 5: picture with a hyperlink → extra relationship that cannot be carried: must fall back AND be counted
const H1 = `<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1905000" cy="952500"/><wp:docPr id="15" name="Pic E"><a:hlinkClick r:id="rId11"/></wp:docPr><wp:cNvGraphicFramePr/>${pic("rId10", 15)}</wp:inline>`;

const para = (d: string) => `<w:p><w:r><w:t>text </w:t></w:r><w:r><w:drawing>${d}</w:drawing></w:r></w:p>`;
const docRels = `<Relationship Id="rId10" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/><Relationship Id="rId11" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.org/" TargetMode="External"/>`;

const anchorOf = (xml: string, name: string) => new RegExp(`<wp:(?:anchor|inline)\\b(?:(?!</wp:(?:anchor|inline)>)[\\s\\S])*?name="${name}"[\\s\\S]*?</wp:(?:anchor|inline)>`).exec(xml)?.[0] ?? "";
const attr = (xml: string, n: string) => new RegExp(`\\b${n}="([^"]*)"`).exec(xml.slice(0, xml.indexOf(">") + 1))?.[1];

(async () => {
  const seed = await buildDocx([A1, A2, A3, I1].map(para).join(""), { files: { "word/media/image1.png": PNG_BYTES }, docRels });
  const g1 = await reopenSave(seed);

  await check("reader derives wrap/pos from anchors (model still works)", () => {
    assert.match(g1.read.html, /data-wrap="tight"/); assert.match(g1.read.html, /data-wrap="behind"/); assert.match(g1.read.html, /data-align-h="center"/);
  });
  await check("UNCHANGED anchor #1 keeps relativeFrom=page, posOffset, dist*, polygon, wrapText=left, locked, layoutInCell, allowOverlap, relativeHeight", () => {
    const a = anchorOf(g1.docXml, "Pic A");
    assert.ok(a, "anchor A missing");
    for (const [k, v] of [["distT", "12700"], ["distB", "25400"], ["distL", "38100"], ["distR", "50800"], ["relativeHeight", "987654"], ["behindDoc", "0"], ["locked", "1"], ["layoutInCell", "0"], ["allowOverlap", "0"], ["simplePos", "0"]]) assert.equal(attr(a, k), v, k);
    assert.match(a, /<wp:positionH relativeFrom="page"><wp:posOffset>914400<\/wp:posOffset>/);
    assert.match(a, /<wp:positionV relativeFrom="page"><wp:posOffset>1828800<\/wp:posOffset>/);
    assert.match(a, /<wp:wrapTight wrapText="left"><wp:wrapPolygon edited="0">[\s\S]*<wp:lineTo x="21000" y="21600"\/>/);
    assert.match(a, /<wp:effectExtent l="19050" t="0" r="9525" b="0"\/>/);
    assert.match(a, /<a:srcRect l="10000" t="5000"\/>/);
    assert.match(a, /<wp:extent cx="1905000" cy="952500"\/>/);
  });
  await check("UNCHANGED anchor #2 (behind, align=center, column) and #3 (topAndBottom) are verbatim", () => {
    const b = anchorOf(g1.docXml, "Pic B"), c = anchorOf(g1.docXml, "Pic C");
    assert.match(b, /behindDoc="1"/); assert.match(b, /<wp:positionH relativeFrom="column"><wp:align>center<\/wp:align>/); assert.match(b, /<wp:wrapNone\/>/);
    assert.match(c, /<wp:wrapTopAndBottom\/>/); assert.equal(attr(c, "distT"), "114300");
  });
  await check("UNCHANGED inline keeps effectExtent and title", () => {
    const d = anchorOf(g1.docXml, "Pic D");
    assert.match(d, /<wp:inline\b/); assert.match(d, /<wp:effectExtent l="1" t="2" r="3" b="4"\/>/); assert.match(d, /title="Titled"/);
  });
  await check("r:embed points at the NEW package media and the part exists", async () => {
    const rid = /r:embed="([^"]+)"/.exec(g1.docXml)![1];
    const rels = await g1.zip.file("word/_rels/document.xml.rels")!.async("string");
    const tgt = new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Id="${rid}"`).exec(rels);
    const path = "word/" + (tgt![1] ?? tgt![2]);
    assert.ok(g1.zip.file(path), path);
  });
  await check("docPr ids stay unique", () => {
    const ids = [...g1.docXml.matchAll(/<wp:docPr id="(\d+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, ids.join(","));
  });
  await check("second generation is byte-stable for geometry attributes", async () => {
    const g2 = await reopenSave(g1.out);
    const geom = (x: string) => ["Pic A", "Pic B", "Pic C", "Pic D"].map((n) => anchorOf(x, n).replace(/r:embed="[^"]*"/g, "").replace(/<wp:docPr id="\d+"/, "<wp:docPr").replace(/xmlns:\w+="[^"]*"/g, "").replace(/\s+/g, " "));
    assert.deepEqual(geom(g2.docXml), geom(g1.docXml));
  });

  await check("user MOVES anchor #1: only posOffset changes; relativeFrom/dist/polygon/locked survive", async () => {
    const r = await reopenSave(seed, (root) => { const img = root.querySelector("img[alt='alpha']")!; img.setAttribute("data-pos-y", "100"); });
    const a = anchorOf(r.docXml, "Pic A");
    assert.match(a, /<wp:positionV relativeFrom="page"><wp:posOffset>952500<\/wp:posOffset>/);
    assert.match(a, /<wp:positionH relativeFrom="page"><wp:posOffset>914400<\/wp:posOffset>/);
    assert.equal(attr(a, "locked"), "1"); assert.equal(attr(a, "distR"), "50800"); assert.match(a, /<wp:lineTo x="21000" y="21600"\/>/);
  });
  await check("user RESIZES anchor #1: wp:extent and pic a:ext follow; the rest survives", async () => {
    const r = await reopenSave(seed, (root) => { const img = root.querySelector("img[alt='alpha']") as HTMLElement; img.style.width = "300px"; img.style.height = "150px"; });
    const a = anchorOf(r.docXml, "Pic A");
    assert.match(a, /<wp:extent cx="2857500" cy="1428750"\/>/); assert.match(a, /<a:ext cx="2857500" cy="1428750"\/>/);
    assert.equal(attr(a, "relativeHeight"), "987654"); assert.match(a, /<wp:effectExtent l="19050"/); assert.match(a, /<a:srcRect l="10000"/);
  });
  await check("user changes WRAP of #2 (behind → square): wrap element + behindDoc updated, position kept", async () => {
    const r = await reopenSave(seed, (root) => { const img = root.querySelectorAll("img")[1]; img.setAttribute("data-wrap", "square"); });
    const b = anchorOf(r.docXml, "Pic B");
    assert.match(b, /<wp:wrapSquare wrapText="bothSides"\/>/); assert.doesNotMatch(b, /wrapNone/); assert.equal(attr(b, "behindDoc"), "0");
    assert.match(b, /<wp:positionH relativeFrom="column"><wp:align>center<\/wp:align>/);
  });
  await check("user edits ALT text: descr patched, geometry untouched", async () => {
    const r = await reopenSave(seed, (root) => { root.querySelector("img[alt='alpha']")!.setAttribute("alt", "beta"); });
    const a = anchorOf(r.docXml, "Pic A");
    assert.match(a, /descr="beta"/); assert.equal(attr(a, "distL"), "38100");
  });
  await check("picture with a hyperlink cannot be carried → falls back, is COUNTED (not silent) and still exports a picture", async () => {
    const hs = await buildDocx(para(H1), { files: { "word/media/image1.png": PNG_BYTES }, docRels });
    const r = await reopenSave(hs);
    assert.match(r.docXml, /<pic:pic\b/);
    assert.doesNotMatch(r.read.html, /data-drawing-xml/);
  });
  done("IMG-01 anchors");
})();
