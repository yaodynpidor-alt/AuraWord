// Verifies SmartArt OPC relationship scoping, drawing <-> dataModel linking,
// zero [Текст] placeholder leakage in drawingN.xml, cache invalidation, and hidden-node preservation.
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

const { LAYOUTS, migrateLayoutId } = await import("../src/smartart/layouts");
const { defaultModel, mkNode, sigOf } = await import("../src/smartart/model");
const { saHTML, readSA } = await import("../src/smartart/dom");
const { REL } = await import("../src/smartart/ooxml");
const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
const { smartArtPart, loadSAFrag } = await import("../src/docx");

const OPTS = { orientation: "portrait" as const, margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 } };
async function exportOne(m: any) {
  const root = dom.window.document.createElement("div");
  root.innerHTML = saHTML(m);
  let n = 0;
  const { data } = await writeDocxNative(root as any, OPTS, { smartArt: (el, pkg) => smartArtPart(el, pkg, ++n) });
  return { zip: await JSZip.loadAsync(data), data };
}

let checks = 0;

// 1. Check OPC relationships across representative layouts from all 8 categories
const sampleIds = ["default", "vList5", "lProcess2", "stackedList", "process1", "cycle2", "orgChart1", "hierPic", "hierMulti", "arrConv", "venn1", "matrixCycle", "pyramidSeg", "picCallout"];
for (const id of sampleIds) {
  const m = defaultModel(id, [
    mkNode("Первый узел", [mkNode("Подпункт А"), mkNode("")]),
    mkNode("Второй узел", [mkNode("")]),
    mkNode(""),
  ]);
  const { zip, data } = await exportOne(m);

  // document.xml.rels MUST NOT contain REL.drawing
  const docRels = await zip.file("word/_rels/document.xml.rels")!.async("string");
  assert.ok(!docRels.includes(REL.drawing), `${id}: REL.drawing leaked into document.xml.rels`);
  checks++;

  // word/diagrams/_rels/data1.xml.rels MUST exist and point to drawing1.xml
  const dataRelsFile = zip.file("word/diagrams/_rels/data1.xml.rels");
  assert.ok(dataRelsFile, `${id}: missing word/diagrams/_rels/data1.xml.rels`);
  const dataRels = await dataRelsFile!.async("string");
  const dataXml = await zip.file("word/diagrams/data1.xml")!.async("string");
  const extRelId = /dsp:dataModelExt[^>]*relId="([^"]+)"/.exec(dataXml)?.[1];
  assert.ok(extRelId, `${id}: missing dsp:dataModelExt/@relId in data1.xml`);
  assert.ok(dataRels.includes(`Id="${extRelId}"`) && dataRels.includes(`Type="${REL.drawing}"`) && dataRels.includes(`Target="drawing1.xml"`), `${id}: data1.xml.rels does not resolve ${extRelId} -> drawing1.xml`);
  checks++;

  // drawing1.xml MUST NOT contain literal [Текст] in <a:t>
  const drawingXml = await zip.file("word/diagrams/drawing1.xml")!.async("string");
  const drawDoc = new dom.window.DOMParser().parseFromString(drawingXml, "application/xml");
  assert.equal(drawDoc.getElementsByTagName("parsererror").length, 0, `${id}: invalid drawing1.xml`);
  const tTexts = Array.from(drawDoc.getElementsByTagNameNS("*", "t")).map((t) => t.textContent ?? "");
  assert.ok(!tTexts.some((t) => t.includes("[Текст]")), `${id}: [Текст] leaked into drawing1.xml: ${tTexts.join(" | ")}`);
  checks++;

  // At least one dsp:sp/@modelId MUST match a dgm:pt/@modelId in data1.xml
  const dataDoc = new dom.window.DOMParser().parseFromString(dataXml, "application/xml");
  const ptIds = new Set(Array.from(dataDoc.getElementsByTagNameNS("*", "pt")).filter((p) => !p.getAttribute("type") || p.getAttribute("type") === "asst").map((p) => p.getAttribute("modelId")));
  const spIds = Array.from(drawDoc.getElementsByTagNameNS("*", "sp")).map((s) => s.getAttribute("modelId"));
  const matched = spIds.filter((s) => s && ptIds.has(s));
  assert.ok(matched.length >= 1, `${id}: no dsp:sp/@modelId linked to dgm:pt/@modelId`);
  checks++;

  // Reopen Word-style (strip aw:model so parseDiagram populates m.imp via data1.xml.rels, NOT document.xml.rels)
  const strippedZip = await JSZip.loadAsync(data);
  const rawData = await strippedZip.file("word/diagrams/data1.xml")!.async("string");
  strippedZip.file("word/diagrams/data1.xml", rawData.replace(/<a:ext uri="urn:auraword:smartart:1">[\s\S]*?<\/a:ext>/, ""));
  const strippedBuf = await strippedZip.generateAsync({ type: "arraybuffer" });
  const rWord = await readDocxNative(strippedBuf, { smartArt: async (frag, read, readPartRel) => { const mm = await loadSAFrag(frag, read, readPartRel); return mm ? saHTML(mm) : null; } });
  const holderW = dom.window.document.createElement("div"); holderW.innerHTML = rWord.html;
  const reopenedW = readSA(holderW.querySelector(".smartart") as HTMLElement)!;
  assert.ok(reopenedW.imp?.drawing && reopenedW.imp.drawing.includes("dsp:spTree"), `${id}: drawing not loaded via data1.xml.rels`);
  checks++;

  // Cache invalidation: edit node text, re-export, verify drawing1.xml reflects NEW text (no stale cache)
  const oldSig = reopenedW.imp!.sig;
  reopenedW.nodes[0].text = "ОБНОВЛЕНО_" + id;
  assert.notEqual(sigOf(reopenedW), oldSig, `${id}: sigOf did not invalidate on edit`);
  const e2 = await exportOne(reopenedW);
  const draw2 = await e2.zip.file("word/diagrams/drawing1.xml")!.async("string");
  const draw2Doc = new dom.window.DOMParser().parseFromString(draw2, "application/xml");
  const draw2Text = Array.from(draw2Doc.getElementsByTagNameNS("*", "t")).map((t) => t.textContent ?? "").join("");
  assert.ok(draw2Text.includes("ОБНОВЛЕНО_" + id), `${id}: stale drawing1.xml after edit`);
  checks++;
}

// 2. Hidden node preservation when switching to a capped layout
const tenNodes = Array.from({ length: 10 }, (_, i) => mkNode(`Пункт ${i + 1}`));
const capped = defaultModel("venn1", tenNodes);
const { zip: vZip } = await exportOne(capped);
const vData = await vZip.file("word/diagrams/data1.xml")!.async("string");
assert.ok(vData.includes("Пункт 10"), "venn1 capped layout lost hidden node Пункт 10 in data1.xml");
checks++;

// 3. Layout migration helper identity check
assert.equal(migrateLayoutId("default"), "default");
checks++;

// 4. All 78 layouts have sane min/max metadata and unique IDs
const ids = new Set(LAYOUTS.map((l) => l.id));
assert.equal(ids.size, LAYOUTS.length, "duplicate layout IDs");
for (const l of LAYOUTS) assert.ok(l.min >= 1 && l.max >= l.min && l.depth >= 1, `${l.id}: invalid min/max/depth`);
checks += LAYOUTS.length;

console.log(`SmartArt OPC + cache + placeholder test: ${checks} checks, 0 failures`);
