// SmartArt OOXML compatibility test: per-layout layoutDef, assistants, picture fill, package relationships.  npx tsx scripts/smartart-compat-test.ts
import { JSDOM } from "jsdom";
import JSZip from "jszip";
const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser; g.XMLSerializer = dom.window.XMLSerializer; g.document = dom.window.document; g.window = dom.window; g.HTMLElement = dom.window.HTMLElement;
const { LAYOUTS, layoutById, layoutCapabilities } = await import("../src/smartart/layouts");
const { defaultModel, mkNode, ops, outlineRows, resetNodeFormat } = await import("../src/smartart/model");
const { layoutXml, dataXml, styleXml, colorsXml, drawingXml, parseDiagram, layoutGeometry } = await import("../src/smartart/ooxml");
const { resolve } = await import("../src/smartart/render");
const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
const { smartArtPart } = await import("../src/docx");
const { saHTML } = await import("../src/smartart/dom");
let fail = 0, checks = 0;
const ok = (c: boolean, m: string) => { checks++; if (!c) { fail++; console.log("FAIL", m); } };
const parse = (x: string) => { const d = new dom.window.DOMParser().parseFromString(x, "application/xml"); return d.getElementsByTagName("parsererror").length ? null : d; };
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAYAAAC56t6BAAAAEUlEQVR4nGP8z8Dwn4EIAAA6SAQBhZoFJgAAAABJRU5ErkJggg==";

// 1. every layout: all five parts are well-formed XML and the layoutDef contains a real algorithm tree
const sigs = new Map<string, string[]>(), algOf = new Map<string, string[]>();
for (const L of LAYOUTS) {
  const m = defaultModel(L.id, L.sample.map((s) => mkNode("Текст", (s.c ?? []).map((c) => mkNode(c)))));
  const lo = layoutXml(m), d = parse(lo);
  ok(!!d, `${L.id}: layoutDef well-formed`);
  if (!d) continue;
  const algs = Array.from(d.getElementsByTagNameNS("*", "alg")).map((a) => a.getAttribute("type"));
  ok(d.documentElement.getAttribute("uniqueId")!.length > 10, `${L.id}: uniqueId present`);
  ok(d.getElementsByTagNameNS("*", "layoutNode").length >= 2 && algs.includes("tx"), `${L.id}: layoutNode tree with text algorithm`);
  ok(d.getElementsByTagNameNS("*", "title")[0]?.getAttribute("val") === L.name, `${L.id}: layoutDef title = layout name`);
  const geo = layoutGeometry(L);
  const expect = { hierarchy: "hierChild", pyramid: "pyra", cycle: "cycle" } as Record<string, string>;
  if (expect[L.cat]) ok(algs.includes(expect[L.cat]), `${L.id} (${L.cat}) uses algorithm ${expect[L.cat]}`);
  if (L.cat === "process" || L.cat === "list") ok(algs.includes("lin") || algs.includes("snake"), `${L.id}: lin/snake algorithm`);
  const sig = lo.replace(/uniqueId="[^"]*"/, "").replace(/<dgm:(title|desc)[^>]*>/g, "");
  sigs.set(sig, [...(sigs.get(sig) ?? []), L.id]);
  algOf.set(geo.alg, [...(algOf.get(geo.alg) ?? []), L.id]);
  for (const [n, x] of [["data", dataXml(m, "rId1")], ["style", styleXml(m)], ["colors", colorsXml(m)], ["drawing", drawingXml(m)]] as const) {
    ok(!!parse(x), `${L.id}: ${n} part well-formed`);
    ok(!/="NaN"|="undefined"|="Infinity"/.test(x), `${L.id}: ${n} has no NaN/undefined/Infinity attributes`);
  }
}
ok(new Set(LAYOUTS.map((l) => layoutXml(defaultModel(l.id, [mkNode("a")])).length)).size > 15, "layoutDefs are not one shared body (many distinct sizes)");
const shared = Array.from(sigs.values()).filter((v) => new Set(v.map((id) => layoutById(id).cat)).size > 1);
ok(shared.length === 0, "no layoutDef body is shared across different categories: " + JSON.stringify(shared));
console.log("distinct layoutDef bodies:", sigs.size, "of", LAYOUTS.length, "| algorithm families:", Array.from(algOf.entries()).map(([k, v]) => `${k}=${v.length}`).join(" "));

// 2. assistants (AW-005 Word semantics: Text Pane order AFTER regular siblings, visual position BETWEEN parent and regular children)
{
  const L = layoutById("orgChart1");
  ok(!!L.asst && !layoutById("process1").asst, "Add Assistant is enabled only for org-chart layouts");
  let nodes = [mkNode("CEO", [mkNode("A"), mkNode("B")])];
  const r = ops.addAssistant(nodes, nodes[0].id);
  nodes = r.nodes;
  ok(nodes[0].children.length === 3 && nodes[0].children[0].text === "A" && nodes[0].children[1].text === "B" && nodes[0].children[2].asst === true, "assistant appended after regular siblings in structural order");
  const r2 = ops.addAssistant(nodes, nodes[0].id);
  ok(r2.nodes[0].children.filter((c) => c.asst).length === 2 && r2.nodes[0].children[0].text === "A" && r2.nodes[0].children[3].asst === true, "second assistant goes after the first assistant, after regular children");
  const rows = outlineRows(r2.nodes);
  ok(rows.map((x) => x.node.text || (x.node.asst ? "ASST" : "?")).join(",") === "CEO,A,B,ASST,ASST", "outlineRows() puts assistants after regular siblings (Word Text Pane order)");
  // blocked operations on assistant nodes
  const blockedAsst = ops.addAssistant(nodes, nodes[0].children[2].id);
  ok(blockedAsst.nodes === nodes, "cannot add assistant under an assistant");
  const blockedAbove = ops.addShape(nodes, nodes[0].children[2].id, "above");
  ok(blockedAbove.nodes === nodes, "cannot add shape above an assistant");
  const blockedBullet = ops.addBullet(nodes, nodes[0].children[2].id);
  ok(blockedBullet.nodes === nodes, "cannot add bullet to an assistant");
  // promote clears asst when reaching level 1
  const promoted = ops.promote(nodes, nodes[0].children[2].id);
  ok(promoted.nodes.length === 2 && !promoted.nodes[1].asst, "promoting assistant to level 1 clears asst flag");

  nodes[0].children[2].text = "Помощник";
  const m = defaultModel("orgChart1", nodes);
  const dx = dataXml(m, "rId1"), dd = parse(dx)!;
  ok(Array.from(dd.getElementsByTagNameNS("*", "pt")).filter((p) => p.getAttribute("type") === "asst").length === 1, 'data model: one dgm:pt type="asst"');
  // Word-native import path (drop AuraWord's lossless extension)
  const stripped = dx.replace(/<a:ext uri="urn:auraword:smartart:1">.*?<\/a:ext>/s, "");
  const back = parseDiagram({ data: stripped, layout: layoutXml(m) }, { w: 480, h: 320 });
  ok(back.nodes[0].children[2].asst === true && back.nodes[0].children[2].text === "Помощник" && back.nodes[0].children.length === 3, "assistant survives import from standard parts only");
  const shapes = resolve(m).items.filter((i) => i.s.role === "node" && i.s.nid);
  const box = (t: string) => shapes.find((i) => i.text?.lines.join(" ") === t)!.s;
  const boxes = shapes.map((i) => i.s);
  ok(boxes.every((b) => b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= m.w + 0.5 && b.y + b.h <= m.h + 0.5), "org chart with assistant stays inside the canvas");
  ok(box("Помощник").y > box("CEO").y && box("A").y > box("Помощник").y, "assistant row lies visually between parent and regular children");
  const ov = boxes.some((a, i) => boxes.some((b, j) => j > i && a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1));
  ok(!ov, "no overlapping shapes with assistant");
}

// 2b. AW-005 Add Shape Above semantics
{
  const sub = mkNode("Lead", [mkNode("Dev1"), mkNode("Dev2")]);
  const root = [mkNode("First"), sub, mkNode("Last")];
  const rMid = ops.addShape(root, sub.id, "above");
  ok(rMid.nodes.length === 3 && rMid.nodes[0].text === "First" && rMid.nodes[2].text === "Last", "addAbove middle sibling keeps sibling slots intact");
  ok(rMid.nodes[1].id === rMid.sel && rMid.nodes[1].children.length === 1 && rMid.nodes[1].children[0].text === "Lead" && rMid.nodes[1].children[0].children.length === 2, "addAbove wraps target + entire subtree as child");
  const deep = [mkNode("L1", [mkNode("L2", [mkNode("L3")])])];
  const l3Id = deep[0].children[0].children[0].id;
  const rDeep = ops.addShape(deep, l3Id, "above");
  ok(rDeep.nodes[0].children[0].children[0].id === rDeep.sel && rDeep.nodes[0].children[0].children[0].children[0].text === "L3", "addAbove works at 3-level depth");
  const rootOnly = [mkNode("Root", [mkNode("C")])];
  const rRoot = ops.addShape(rootOnly, rootOnly[0].id, "above");
  ok(rRoot.nodes.length === 1 && rRoot.nodes[0].id === rRoot.sel && rRoot.nodes[0].children[0].text === "Root", "addAbove wraps root");
}

// 2c. AW-005 capability matrix & reset
{
  ok(layoutCapabilities(layoutById("vList2")).supportsBullets === true, "vList2 supports bullets");
  ok(layoutCapabilities(layoutById("orgChart1")).supportsBullets === false, "orgChart1 disables bullets");
  ok(layoutCapabilities(layoutById("default")).supportsBullets === false, "depth=1 default disables bullets");
  ok(layoutCapabilities(layoutById("process1")).supportsBullets === true, "depth=2 process1 supports bullets");
  const styled = { ...mkNode("KeepMe"), fill: "#112233", line: "#445566", shape: "diamond", tx: { bold: true, color: "#ff0000" }, asst: true };
  resetNodeFormat(styled);
  ok(styled.text === "KeepMe" && styled.asst === true && styled.fill === undefined && styled.line === undefined && styled.shape === undefined && styled.tx === undefined, "resetNodeFormat drops formatting while keeping text and asst structure");
}

// 3. picture fill → blipFill + relationship + media in the package
{
  const m = defaultModel("default", [mkNode("Картинка"), mkNode("Текст")]);
  m.nodes[0].img = PNG;
  const dx = drawingXml(m, () => "rIdImg1");
  ok(dx.includes('<a:blipFill') && dx.includes('r:embed="rIdImg1"') && dx.includes('xmlns:r='), "drawing: a:blipFill with r:embed for picture-filled shape");
  const root = dom.window.document.createElement("div"); root.innerHTML = saHTML(m);
  let n = 0;
  const { data } = await writeDocxNative(root as any, { orientation: "portrait", margins: { top: 1134, right: 850, bottom: 1134, left: 1701 } }, { smartArt: (el, pkg) => smartArtPart(el, pkg, ++n) });
  const zip = await JSZip.loadAsync(data), names = Object.keys(zip.files);
  const relName = names.find((x) => x.includes("diagrams/_rels/drawing1.xml.rels"));
  ok(!!relName, "drawing part has its own .rels");
  const rel = relName ? await zip.file(relName)!.async("string") : "";
  const tgt = /Target="\.\.\/media\/([^"]+)"/.exec(rel)?.[1];
  ok(!!tgt && !!zip.file("word/media/" + tgt), "relationship target exists in word/media");
  const ct = await zip.file("[Content_Types].xml")!.async("string");
  ok(!!tgt && ct.includes(`/word/media/${tgt}`), "content type registered for the picture");
  // every relationship target in the whole package resolves
  for (const rn of names.filter((x) => x.endsWith(".rels"))) {
    const base = rn.replace(/_rels\/[^/]+$/, "");
    const x = await zip.file(rn)!.async("string");
    for (const mm of x.matchAll(/<Relationship [^>]*Target="([^"]+)"[^>]*?(TargetMode="External")?\/>/g)) {
      if (mm[2] || /^https?:|^mailto:|^#/.test(mm[1])) continue;
      const path = mm[1].startsWith("/") ? mm[1].slice(1) : base + mm[1];
      const norm = path.split("/").reduce((a: string[], s) => { if (s === "..") a.pop(); else if (s !== ".") a.push(s); return a; }, []).join("/");
      ok(!!zip.file(norm), `relationship target resolves: ${rn} → ${norm}`);
    }
  }
  // the package must re-open through the REAL reader hook; an exception FAILS the test (previously `.catch(() => null)` + `back === null || …` could never fail)
  const { loadSAFrag } = await import("../src/docx");
  let back: any, readErr = "";
  try { back = await readDocxNative(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer, { smartArt: async (frag: string, read: (id: string) => Promise<string | undefined>) => { const mm = await loadSAFrag(frag, read); return mm ? saHTML(mm) : null; } } as any); } catch (e) { readErr = String(e); }
  ok(!readErr, "package re-opens without exception " + readErr);
  ok(!!back && back.stats.smartart === 1, "re-opened package contains exactly 1 recognised SmartArt (got " + back?.stats?.smartart + ")");
  ok(!!back && /data-sa=/.test(back.html), "re-opened SmartArt carries its editable model");
}
console.log(`SmartArt compat test: ${checks} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
