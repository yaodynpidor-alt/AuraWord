/* XSD-01: parts written by AuraWord are validated against the ECMA-376 transitional schemas stored in schemas/ooxml (no network at test time).
 * Negative tests prove the validator really rejects invalid OOXML (so a green run means something). */
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { validateXML } from "xmllint-wasm";
import { doc, check, done, OPTS, buildDocx, reopenSave, PNG_BYTES, PNG_1X1 } from "./lib/docx-harness";
import { writeDocxNative } from "../src/docxWrite";

const dir = path.resolve(import.meta.dirname ?? ".", "..", "schemas", "ooxml");
const load = (f: string) => fs.readFileSync(path.join(dir, f), "utf8").replace(/schemaLocation="http:\/\/www\.w3\.org\/[^"]*xml\.xsd"/g, 'schemaLocation="xml.xsd"').replace(/<xsd:import namespace="http:\/\/www\.w3\.org\/XML\/1998\/namespace"\s*\/>/g, '<xsd:import namespace="http://www.w3.org/XML/1998/namespace" schemaLocation="xml.xsd"/>');
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".xsd"));
const preload = files.filter((f) => f !== "wml.xsd").map((f) => ({ fileName: f, contents: load(f) }));
const schema = [load("wml.xsd")];

/** ONE call validates every document: the schema set is compiled once (a call per document is minutes slower and exhausts memory) */
async function validateAll(docs: { name: string; xml: string }[]): Promise<Map<string, string[]>> {
  const r = await validateXML({ xml: docs.map((d) => ({ fileName: d.name, contents: d.xml })), schema, preload, initialMemoryPages: 2048, maxMemoryPages: 8192 });
  const by = new Map<string, string[]>(docs.map((d) => [d.name, []]));
  for (const e of r.errors as any[]) {
    const raw: string = e.rawMessage ?? e.message ?? String(e);
    const owner = docs.find((d) => raw.startsWith(d.name + ":"));
    if (owner) by.get(owner.name)!.push(raw);
    else if (!/Schemas parser warning|Skipping import|fails to validate$|validates$/.test(raw)) throw new Error("schema set itself failed to compile: " + raw.slice(0, 300));
  }
  return by;
}
let results = new Map<string, string[]>();
const expectValid = (name: string) => { const e = results.get(name); assert.ok(e, `${name} was not validated`); assert.equal(e!.length, 0, `${name} violates the schema:\n` + e!.slice(0, 6).join("\n")); };
const expectInvalid = (name: string, re: RegExp) => { const e = results.get(name); assert.ok(e && e.length > 0, `${name} should have been rejected`); assert.match(e!.join("\n"), re); };

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
(async () => {
  const docs: { name: string; xml: string }[] = [];
  const add = (name: string, xml: string) => { docs.push({ name, xml }); return name; };
  add("bad1.xml", `<w:document ${W}><w:body><w:p><w:r><w:bogus/></w:r></w:p></w:body></w:document>`);
  add("bad2.xml", `<w:document ${W}><w:body><w:p><w:pPr><w:jc w:val="left"/><w:spacing w:after="0"/></w:pPr></w:p></w:body></w:document>`);
  add("bad3.xml", `<w:document ${W}><w:body><w:p><w:pPr><w:jc w:val="middle"/></w:pPr></w:p></w:body></w:document>`);
  add("bad4.xml", `<w:document ${W}><w:body><w:sectPr/><w:p/></w:body></w:document>`);
  add("ok.xml", `<w:document ${W}><w:body><w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="left"/></w:pPr><w:r><w:t>x</w:t></w:r></w:p></w:body></w:document>`);
  // ---- AuraWord output ----
  const root = doc.createElement("div");
  root.innerHTML =
    `<h1>Заголовок</h1><p style="text-align:justify;margin-left:20px;line-height:1.5"><b>Жирный</b> <i>курсив</i> <u>подчёркнутый</u> <span style="color:#c00000;font-size:14pt;font-family:Georgia">цвет</span> <a href="https://example.org/">ссылка</a></p>` +
    `<ul><li>один</li><li>два<ul><li>вложенный</li></ul></li></ul><ol><li>первый</li><li>второй</li></ol>` +
    `<table><tbody><tr><th>A</th><th>B</th></tr><tr><td>1</td><td colspan="1">2</td></tr></tbody></table>` +
    `<p>Картинка <img src="${PNG_1X1}" alt="px" style="width:40px;height:40px"><img src="${PNG_1X1}" alt="fl" data-wrap="square" data-align-h="right" style="width:30px;height:30px;float:right"></p>` +
    `<p>Правка <ins class="tc" data-rev-id="5" data-rev-author="Автор" data-rev-date="2024-01-02T03:04:05Z">вставка</ins><del class="tc" data-rev-id="6" data-rev-author="Автор" data-rev-date="2024-01-02T03:04:05Z">удалено</del></p>`;
  const w = await writeDocxNative(root, { ...OPTS, header: "<p>Колонтитул</p>", footer: "<p>Стр. <span data-field=\"page\">1</span></p>", title: "T" });
  const zip = await JSZip.loadAsync(w.data);
  const parts: string[] = [];
  for (const part of ["document", "styles", "numbering", "settings", "fontTable", "header1", "footer1"]) { const f = zip.file(`word/${part}.xml`); if (f) parts.push(add(`out-${part}.xml`, await f.async("string"))); }
  // ---- round-trip of Word-shaped input (tracked changes, rPrChange, opaque OLE object, anchored picture) ----
  const body = `<w:p><w:ins w:id="1" w:author="A" w:date="2023-03-14T09:26:53Z"><w:r><w:t>i</w:t></w:r></w:ins><w:r><w:rPr><w:i/><w:rPrChange w:id="2" w:author="B" w:date="2022-01-01T00:00:00Z"><w:rPr><w:b/></w:rPr></w:rPrChange></w:rPr><w:t>f</w:t></w:r></w:p>`;
  const seed = await buildDocx(body);
  const g = await reopenSave(seed);
  add("rev.xml", g.docXml);
  // ---- portableCanvasRun & portableGroupRun validation against wml.xsd + [MS-ODRAWXML] structure ----
  const { JSDOM } = await import("jsdom");
  const xDom = new JSDOM("<!doctype html><body></body>");
  const { defaultModel: saDef, mkNode: saMk } = await import("../src/smartart/model");
  const { portableCanvasRun, portableGroupRun } = await import("../src/smartart/ooxml");
  const NS_ALL = `${W} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"`;
  const pgModel = saDef("process1", [
    { ...saMk("Шаг 1"), tx: { font: "Georgia", color: "#FFFFFF", bold: true, italic: true, underline: true, indent: 8 } },
    saMk("Шаг 2"),
  ]);
  const pgRun = portableGroupRun(pgModel, 100);
  const pgTxbx = [...pgRun.matchAll(/<w:txbxContent>([\s\S]*?)<\/w:txbxContent>/g)].map((m) => m[1]).join("");
  add("pg-txbx.xml", `<w:document ${W}><w:body>${pgTxbx}</w:body></w:document>`);
  const pcRun = portableCanvasRun(saDef("cycleSeg", [saMk("Шаг 1"), saMk("Шаг 2"), saMk("Шаг 3")]), 200);
  const pcChoiceDrawing = /<mc:Choice\b[^>]*>([\s\S]*?)<\/mc:Choice>/.exec(pcRun)?.[1] ?? "";
  const pcFallbackPict = /<mc:Fallback>([\s\S]*?)<\/mc:Fallback>/.exec(pcRun)?.[1] ?? "";
  // Validate the REAL <w:drawing> (NEVER stripped!) and the REAL VML <w:pict> fallback against wml.xsd
  add("pc-choice.xml", `<w:document ${NS_ALL}><w:body><w:p><w:r>${pcChoiceDrawing}</w:r></w:p><w:sectPr/></w:body></w:document>`);
  add("pc-fallback.xml", `<w:document ${NS_ALL}><w:body><w:p><w:r>${pcFallbackPict}</w:r></w:p><w:sectPr/></w:body></w:document>`);
  const pcChoiceTxbx = [...pcChoiceDrawing.matchAll(/<w:txbxContent>([\s\S]*?)<\/w:txbxContent>/g)].map((m) => m[1]).join("");
  const pcFallbackTxbx = [...pcFallbackPict.matchAll(/<w:txbxContent>([\s\S]*?)<\/w:txbxContent>/g)].map((m) => m[1]).join("");
  add("pc-txbx.xml", `<w:document ${W}><w:body>${pcChoiceTxbx}${pcFallbackTxbx}</w:body></w:document>`);
  const pcEmptyRun = portableCanvasRun(saDef("process1", [saMk(""), saMk(""), saMk("")]), 300);
  const pcEmptyChoiceTxbx = [...(/<mc:Choice\b[^>]*>([\s\S]*?)<\/mc:Choice>/.exec(pcEmptyRun)?.[1] ?? "").matchAll(/<w:txbxContent>([\s\S]*?)<\/w:txbxContent>/g)].map((m) => m[1]).join("");
  const pcEmptyFallbackTxbx = [...(/<mc:Fallback>([\s\S]*?)<\/mc:Fallback>/.exec(pcEmptyRun)?.[1] ?? "").matchAll(/<w:txbxContent>([\s\S]*?)<\/w:txbxContent>/g)].map((m) => m[1]).join("");
  add("pc-empty-txbx.xml", `<w:document ${W}><w:body>${pcEmptyChoiceTxbx}${pcEmptyFallbackTxbx}</w:body></w:document>`);
  const validateCanvasStructure = (frag: string): string[] => {
    const errs: string[] = [];
    const parsed = new xDom.window.DOMParser().parseFromString(`<w:p ${NS_ALL}>${frag}</w:p>`, "application/xml");
    if (parsed.getElementsByTagName("parsererror").length > 0) return ["XML parse error"];
    const ac = parsed.getElementsByTagNameNS("http://schemas.openxmlformats.org/markup-compatibility/2006", "AlternateContent")[0];
    if (!ac) return ["missing mc:AlternateContent"];
    const choice = Array.from(ac.children).find((c) => c.localName === "Choice");
    const fallback = Array.from(ac.children).find((c) => c.localName === "Fallback");
    if (!choice || choice.getAttribute("Requires") !== "wpc") errs.push('mc:Choice must have Requires="wpc"');
    if (!fallback) errs.push("missing mc:Fallback");
    const inline = choice?.getElementsByTagNameNS("http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing", "inline")[0];
    if (!inline) errs.push("Choice must use wp:inline");
    if (choice?.getElementsByTagNameNS("http://schemas.openxmlformats.org/wordprocessingml/2006/main", "tbl").length) errs.push("Choice must not contain w:tbl");
    if (frag.includes("layoutInCell")) errs.push("Choice must not use layoutInCell anchor hack");
    const wpc = choice?.getElementsByTagNameNS("http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas", "wpc")[0];
    if (!wpc) { errs.push("missing wpc:wpc"); return errs; }
    // CT_WordprocessingCanvas strict child order: bg?, whole?, (wsp|...)*
    const wpcKids = Array.from(wpc.children).map((c) => c.localName);
    const wpcOrder = ["bg", "whole", "wsp"];
    let maxIdx = -1;
    for (const k of wpcKids) {
      const idx = wpcOrder.indexOf(k);
      if (idx < 0) errs.push(`unexpected wpc child: ${k}`);
      else if (idx < maxIdx) errs.push(`CT_WordprocessingCanvas order violation: ${k} after ${wpcOrder[maxIdx]}`);
      else maxIdx = idx;
    }
    // CT_WordprocessingShape strict child order: cNvPr?, (cNvSpPr|cNvCnPr), spPr, style?, extLst?, txbx?, bodyPr
    const wspIds = new Set<string>();
    const wspOrder = ["cNvPr", "cNvSpPr", "cNvCnPr", "spPr", "style", "extLst", "txbx", "bodyPr"];
    for (const wsp of Array.from(wpc.children).filter((c) => c.localName === "wsp")) {
      const kids = Array.from(wsp.children).map((c) => c.localName);
      let wi = -1;
      for (const k of kids) {
        const idx = wspOrder.indexOf(k);
        if (idx < 0) errs.push(`unexpected wsp child: ${k}`);
        else if (idx < wi) errs.push(`CT_WordprocessingShape order violation: ${k} after ${wspOrder[wi]}`);
        else wi = idx;
      }
      const cNvPr = Array.from(wsp.children).find((c) => c.localName === "cNvPr");
      const id = cNvPr?.getAttribute("id") || "";
      if (!id || wspIds.has(id)) errs.push(`duplicate/empty cNvPr id: ${id}`);
      wspIds.add(id);
    }
    const vGrp = fallback?.getElementsByTagNameNS("urn:schemas-microsoft-com:vml", "group")[0];
    if (!vGrp) errs.push("Fallback must contain w:pict/v:group");
    const vIds = new Set<string>();
    for (const vEl of Array.from(fallback?.getElementsByTagNameNS("urn:schemas-microsoft-com:vml", "*") ?? [])) {
      const vid = vEl.getAttribute("id");
      if (!vid) continue;
      if (vIds.has(vid)) errs.push(`duplicate VML id: ${vid}`);
      vIds.add(vid);
    }
    return errs;
  };
  void PNG_BYTES;
  results = await validateAll(docs);
  await check("NEGATIVE: unknown element inside a run is rejected", () => expectInvalid("bad1.xml", /bogus/));
  await check("NEGATIVE: wrong element ORDER inside w:pPr (jc before spacing) is rejected", () => expectInvalid("bad2.xml", /spacing|Expected|jc/));
  await check("NEGATIVE: invalid attribute value w:jc=middle is rejected", () => expectInvalid("bad3.xml", /middle|jc|val/));
  await check("NEGATIVE: w:sectPr before content is rejected", () => expectInvalid("bad4.xml", /sectPr|Expected|p/));
  await check("POSITIVE control: minimal valid document passes", () => expectValid("ok.xml"));
  for (const p of parts) await check(`AuraWord output ${p} is valid WordprocessingML (ECMA-376 transitional)`, () => expectValid(p));
  await check("round-trip with tracked changes + rPrChange stays schema-valid", () => expectValid("rev.xml"));
  await check("portableGroupRun w:txbxContent passes wml.xsd (strict CT_PPr/CT_RPr order)", () => {
    assert.ok(pgTxbx.length > 0, "expected portableGroupRun to emit w:txbxContent");
    expectValid("pg-txbx.xml");
  });
  await check("portableCanvasRun Choice <w:drawing> passes wml.xsd WITHOUT stripping <w:drawing> (except unbundled 2010 wpc XSD)", () => {
    assert.ok(pcChoiceDrawing.includes("<w:drawing>"), "expected Choice to contain <w:drawing>");
    const errs = results.get("pc-choice.xml") ?? [];
    const unexpected = errs.filter(
      (e) => !/\{http:\/\/schemas\.microsoft\.com\/office\/word\/2010\/wordprocessingCanvas\}wpc': No matching global element declaration available/.test(e),
    );
    assert.equal(unexpected.length, 0, "pc-choice.xml violates wml.xsd:\n" + unexpected.slice(0, 6).join("\n"));
  });
  await check("portableCanvasRun Fallback <w:pict> passes wml.xsd", () => {
    assert.ok(pcFallbackPict.includes("<w:pict>"), "expected Fallback to contain <w:pict>");
    expectValid("pc-fallback.xml");
  });
  await check("portableCanvasRun Choice + Fallback w:txbxContent pass wml.xsd", () => {
    assert.ok(pcChoiceTxbx.length > 0 && pcFallbackTxbx.length > 0, "expected txbxContent in both Choice and Fallback");
    expectValid("pc-txbx.xml");
  });
  await check("portableCanvasRun satisfies strict [MS-ODRAWXML] CT_WordprocessingCanvas & CT_WordprocessingShape structure", () => {
    const errs = validateCanvasStructure(pcRun);
    assert.equal(errs.length, 0, errs.join("; "));
  });
  await check("empty SmartArt portableCanvasRun emits valid editable w:txbxContent in Choice + Fallback", () => {
    assert.ok(pcEmptyChoiceTxbx.includes('<w:t xml:space="preserve"> </w:t>') && pcEmptyFallbackTxbx.includes('<w:t xml:space="preserve"> </w:t>'), "empty SmartArt must emit editable space-only textboxes in Choice and Fallback");
    expectValid("pc-empty-txbx.xml");
    const errs = validateCanvasStructure(pcEmptyRun);
    assert.equal(errs.length, 0, errs.join("; "));
  });
  await check("NEGATIVE: MS-ODRAWXML structural validator rejects bad wpc/wsp child order", () => {
    const badWpc = pcRun.replace("<wpc:bg><a:noFill/></wpc:bg><wpc:whole><a:ln><a:noFill/></a:ln><a:effectLst/></wpc:whole>", "").replace("</wpc:wpc>", "<wpc:bg><a:noFill/></wpc:bg></wpc:wpc>");
    assert.ok(validateCanvasStructure(badWpc).some((e) => e.includes("CT_WordprocessingCanvas")), "must reject wpc:bg after wps:wsp");
    const badWsp = pcRun.replace(/<wps:cNvSpPr([^>]*)\/><wps:spPr>/, "<wps:spPr/><wps:cNvSpPr$1/>");
    assert.ok(validateCanvasStructure(badWsp).length > 0, "must reject bad CT_WordprocessingShape order");
  });

  // ---- SmartArt DrawingML Diagram XSD validation (ECMA-376 dml-diagram.xsd, all 78 layouts) ----
  const { LAYOUTS } = await import("../src/smartart/layouts");
  const { defaultModel, mkNode } = await import("../src/smartart/model");
  const { dataXml, layoutXml, colorsXml, styleXml } = await import("../src/smartart/ooxml");
  const dgmSchema = [load("dml-diagram.xsd")];
  const dgmPreload = files.filter((f) => f !== "dml-diagram.xsd").map((f) => ({ fileName: f, contents: load(f) }));
  const dgmDocs: { name: string; xml: string }[] = [
    { name: "dgm-bad.xml", xml: `<dgm:dataModel xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram"><dgm:bogus/></dgm:dataModel>` },
  ];
  for (const L of LAYOUTS) {
    const m = defaultModel(L.id, L.sample.map((s) => mkNode(s.t, (s.c ?? []).map((c) => mkNode(c)))));
    dgmDocs.push({ name: `sa-${L.id}-data.xml`, xml: dataXml(m, "rId1") });
    dgmDocs.push({ name: `sa-${L.id}-layout.xml`, xml: layoutXml(m) });
    dgmDocs.push({ name: `sa-${L.id}-colors.xml`, xml: colorsXml(m) });
    dgmDocs.push({ name: `sa-${L.id}-style.xml`, xml: styleXml(m) });
  }
  const dr = await validateXML({ xml: dgmDocs.map((d) => ({ fileName: d.name, contents: d.xml })), schema: dgmSchema, preload: dgmPreload, initialMemoryPages: 2048, maxMemoryPages: 8192 });
  const dgmBy = new Map<string, string[]>(dgmDocs.map((d) => [d.name, []]));
  for (const e of dr.errors as any[]) {
    const raw: string = e.rawMessage ?? e.message ?? String(e);
    const owner = dgmDocs.find((d) => raw.startsWith(d.name + ":"));
    if (owner) dgmBy.get(owner.name)!.push(raw);
  }
  await check("NEGATIVE: invalid SmartArt diagram XML is rejected by dml-diagram.xsd", () => {
    const e = dgmBy.get("dgm-bad.xml") ?? [];
    assert.ok(e.length > 0, "expected dgm-bad.xml to fail validation");
  });
  let dgmOk = 0;
  const dgmFails: string[] = [];
  for (const d of dgmDocs.slice(1)) {
    const e = dgmBy.get(d.name) ?? [];
    if (e.length === 0) dgmOk++;
    else dgmFails.push(`${d.name}: ${e[0]}`);
  }
  await check(`All ${LAYOUTS.length} SmartArt layouts (${dgmDocs.length - 1} XML parts) pass dml-diagram.xsd`, () => {
    assert.equal(dgmFails.length, 0, `${dgmFails.length} diagram part(s) failed XSD:\n` + dgmFails.slice(0, 10).join("\n"));
    assert.equal(dgmOk, dgmDocs.length - 1);
  });

  // Regression: SmartArt with combined effects (glow + shadow + reflection + soft + 3D + text fx + negative grad angle) and extruded outline style
  const fxModel = defaultModel("process1", [
    {
      ...mkNode("Шаг 1"),
      grad: { a: "#4472c4", b: "#2f5597", angle: -45 },
      fx: { shadow: "outer", glow: "#ffc000", glowSize: 8, reflection: true, soft: 4, depth: 12, bevel: "soft", rotX: 15, rotY: -20, rotZ: 5, persp: 45 },
      tx: { color: "#ffffff", bold: true, glow: "#00b0f0", shadow: true },
    },
    {
      ...mkNode("Шаг 2"),
      fx: { shadow: "inner", glow: "#70ad47", reflection: true, soft: 2, depth: 8, bevel: "hard" },
      tx: { italic: true, glow: "#ff0000" },
    },
  ], "dark1", "brick");
  const fxData = dataXml(fxModel, "rId1");
  const fxStyle = styleXml(fxModel);
  const fxDrawing = (await import("../src/smartart/ooxml")).drawingXml(fxModel);
  dgmDocs.push({ name: "sa-fx-data.xml", xml: fxData });
  dgmDocs.push({ name: "sa-fx-style.xml", xml: fxStyle });
  const fxr = await validateXML({ xml: [{ fileName: "sa-fx-data.xml", contents: fxData }, { fileName: "sa-fx-style.xml", contents: fxStyle }], schema: dgmSchema, preload: dgmPreload, initialMemoryPages: 2048, maxMemoryPages: 8192 });
  const fxErrs = (fxr.errors as any[]).map((e) => e.rawMessage ?? e.message ?? String(e)).filter((m) => /^sa-fx-/.test(m));
  await check("SmartArt with combined fx (glow/shadow/reflection/soft/3D/negative grad angle) & extruded dark1 style passes dml-diagram.xsd", () => {
    assert.equal(fxErrs.length, 0, fxErrs.slice(0, 6).join("\n"));
    assert.match(fxData, /<a:extrusionClr>/, "node extrusionClr must be emitted even without explicit solid fill");
    assert.match(fxData, /custT="1"/, "custT must be 1 when text formatting is present");
    assert.match(fxStyle, /<a:extrusionClr>/, "extruded styleDef must emit extrusionClr");
    assert.match(fxStyle, /<a:fontRef idx="minor"><a:schemeClr val="dk1"\/>/, "dark1 outline style must use dark font");
    // Verify effectLst order in drawingXml as well: glow -> innerShdw/outerShdw -> reflection -> softEdge
    const effs = [...fxDrawing.matchAll(/<a:effectLst>(.*?)<\/a:effectLst>/g)];
    assert.ok(effs.length > 0, "drawingXml should contain effectLst");
    const order = ["blur", "fillOverlay", "glow", "innerShdw", "outerShdw", "prstShdw", "reflection", "softEdge"];
    for (const [, body] of effs) {
      const tags = [...body.matchAll(/<a:([a-zA-Z]+)\b/g)].map((m) => m[1]).filter((t) => order.includes(t));
      for (let i = 1; i < tags.length; i++) {
        assert.ok(order.indexOf(tags[i]) >= order.indexOf(tags[i - 1]), `invalid effectLst order in drawingXml: ${tags.join(", ")}`);
      }
    }
    assert.doesNotMatch(fxData, /ang="-/, "no negative gradient angles in dataXml");
    assert.doesNotMatch(fxDrawing, /ang="-/, "no negative gradient angles in drawingXml");
  });

  done("XSD-01 schema validation (wml.xsd + dml-diagram.xsd)");
})();

