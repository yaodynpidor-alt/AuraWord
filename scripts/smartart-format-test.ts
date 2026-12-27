// SmartArt formatting / reset / OOXML round-trip tests (Node + jsdom). Run: npx tsx scripts/smartart-format-test.ts
import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><body></body>");
(globalThis as any).DOMParser = dom.window.DOMParser;
const { LAYOUTS, layoutById } = await import("../src/smartart/layouts");
const { mkNode, defaultModel, resetNodeFormat, findNode, eachNode, ops, clone } = await import("../src/smartart/model");
const { resolve, toSVG } = await import("../src/smartart/render");
const { dataXml, drawingXml, layoutXml, colorsXml, styleXml, parseDiagram } = await import("../src/smartart/ooxml");

let fail = 0, checks = 0;
const ok = (c: boolean, msg: string) => { checks++; if (!c) { fail++; console.log("FAIL", msg); } };
const xmlOk = (x: string, what: string) => {
  const d = new dom.window.DOMParser().parseFromString(x, "application/xml");
  ok(!d.getElementsByTagName("parsererror").length, `${what}: not well-formed XML`);
  return d;
};

// ---- 1. Reset semantics -------------------------------------------------
{
  const kid = mkNode("child");
  const a = mkNode("A", [kid]); a.img = "data:image/png;base64,AAAA"; a.fill = "#ff0000"; a.alpha = 0.5; a.grad = { a: "#fff", b: "#000", angle: 0 }; a.line = "#00ff00"; a.lineW = 3; a.dash = "dash"; a.fx = { glow: "#0f9ed5" }; a.tx = { bold: true, ta: "r" }; a.shape = "ellipse";
  const b = mkNode("B"); b.fill = "#123456";
  resetNodeFormat(a);
  ok(a.text === "A" && a.children.length === 1 && a.children[0] === kid, "reset keeps text + hierarchy");
  ok(a.img === "data:image/png;base64,AAAA", "reset keeps picture content");
  ok(!a.fill && !a.alpha && !a.grad && !a.line && !a.lineW && !a.dash && !a.fx && !a.tx && !a.shape, "reset clears every formatting property of the shape");
  ok(b.fill === "#123456", "reset of one shape does not touch the sibling");
}

// ---- 2. Rendering of new formatting ---------------------------------------
{
  const n = mkNode("Formatted text");
  n.alpha = 0.5; n.grad = { a: "#ffffff", b: "#156082", angle: 0 }; n.tx = { ta: "r", va: "t", strike: true, underline: true, italic: true, font: "Georgia" };
  n.dash = "dash"; n.line = "#000000"; n.lineW = 2;
  const m = defaultModel("default", [n, mkNode("second")]);
  const svg = toSVG(resolve(m), m.uid);
  ok(/fill-opacity="0\.5"/.test(svg), "alpha → fill-opacity (fill only, not the line/text)");
  ok(/<linearGradient[^>]*x1="0"[^>]*y1="0\.5"[^>]*x2="1"[^>]*y2="0\.5"/.test(svg), "gradient angle 0° is horizontal");
  ok(/text-anchor="end"/.test(svg), "text align right honoured");
  ok(/text-decoration="underline line-through"/.test(svg), "underline + strike combined");
  ok(/font-style="italic"/.test(svg) && /Georgia/.test(svg), "italic + font family");
  ok(/stroke-dasharray="8,6"/.test(svg), "dash preset scaled by line width (4,3 × 2)");
  const r = resolve(m);
  const it = r.items.find((x) => x.s.nid === n.id)!;
  const t = it.text!;
  ok(t.va === "t" && t.y0 < it.s.y + it.s.h / 2, "vertical align top moves text to the top of the shape");
}

// ---- 3. OOXML export well-formedness for every layout --------------------
const wordIdCount = LAYOUTS.filter((l) => l.wordId).length;
for (const l of LAYOUTS) {
  const nodes = Array.from({ length: Math.min(l.max, 4) }, (_, i) => mkNode("Узел & <" + i + ">", [mkNode("под \"пункт\"")]));
  const m = defaultModel(l.id, nodes);
  try {
    xmlOk(dataXml(m, "rId1"), `${l.id} data`); xmlOk(layoutXml(m), `${l.id} layout`); xmlOk(colorsXml(m), `${l.id} colors`); xmlOk(styleXml(m), `${l.id} style`); xmlOk(drawingXml(m), `${l.id} drawing`);
  } catch (e) { ok(false, `${l.id}: export threw ${e}`); }
}

// ---- 4. Standard-import round trip (AuraWord extension stripped → only DrawingML is read) ----
{
  const a = mkNode("Alpha"); a.fill = "#ff0000"; a.alpha = 0.4; a.line = "#00ff00"; a.lineW = 3; a.dash = "sysDot"; a.tx = { bold: true, italic: true, underline: true, strike: true, size: 24, color: "#0000ff", ta: "l" };
  const b = mkNode("Beta"); b.grad = { a: "#ff0000", b: "#0000ff", angle: 45 }; b.fx = { shadow: "outer" };
  const kid = mkNode("Kid"); a.children.push(kid);
  const m = defaultModel("process1", [a, b], "accent2_2", "moderate");
  let data = dataXml(m, "rId1");
  data = data.replace(/<a:ext uri="urn:auraword:smartart:1">.*?<\/a:ext>/, "");
  ok(!data.includes("urn:auraword:smartart:1"), "test strips the lossless AuraWord extension");
  const back = parseDiagram({ data, layout: layoutXml(m), colors: colorsXml(m), style: styleXml(m) }, { w: 576, h: 360 });
  ok(back.layout === "process1", "layout id restored from loTypeId (" + back.layout + ")");
  ok(back.colors === "accent2_2" && back.style === "moderate", `colours/style restored (${back.colors}/${back.style})`);
  const A = back.nodes[0], B = back.nodes[1];
  ok(A?.text === "Alpha" && A.children[0]?.text === "Kid" && B?.text === "Beta", "hierarchy + text restored");
  ok(A.fill?.toLowerCase() === "#ff0000" && Math.abs((A.alpha ?? 1) - 0.4) < 0.001, "solid fill + transparency restored");
  ok(A.line?.toLowerCase() === "#00ff00" && Math.abs((A.lineW ?? 0) - 3) < 0.01 && A.dash === "sysDot", "line colour/width/dash restored");
  ok(!!A.tx?.bold && !!A.tx?.italic && !!A.tx?.underline && !!A.tx?.strike && A.tx.ta === "l" && Math.abs((A.tx.size ?? 0) - 24) < 0.5 && A.tx.color?.toLowerCase() === "#0000ff", "run formatting restored");
  ok(!!B.grad && B.grad.angle === 45 && B.grad.a.toLowerCase() === "#ff0000", "gradient fill restored");
  const spPr = (data.match(/<dgm:spPr>.*?<\/dgm:spPr>/g) ?? []).filter((x) => x.includes("effectLst"));
  ok(spPr.every((x) => (x.match(/<a:effectLst>/g) ?? []).length === 1), "at most one a:effectLst per spPr (schema-valid)");
}

// ---- 5. Hidden nodes survive a layout switch ---------------------------------
{
  const nodes = Array.from({ length: 8 }, (_, i) => mkNode("N" + i));
  const m = defaultModel("default", nodes);
  m.layout = "matrix3"; // max 4
  const r = resolve(m);
  ok(m.nodes.length === 8 && r.hidden === 4, "8 nodes kept in the model, 4 hidden when switching to Basic Matrix");
  m.layout = "default";
  ok(resolve(m).hidden === 0, "all 8 nodes visible again after switching back");
}

// ---- 6. Operation guards (feed the disabled state of Ribbon buttons) ------------
{
  const nodes = [mkNode("A"), mkNode("B"), mkNode("C")];
  ok(ops.promote(nodes, nodes[0].id).nodes === nodes, "promote of a top-level shape is a no-op (button disabled)");
  ok(ops.demote(nodes, nodes[0].id).nodes === nodes, "demote of the first shape is a no-op (button disabled)");
  ok(ops.move(nodes, nodes[0].id, -1).nodes === nodes, "move first shape up is a no-op");
  ok(ops.move(nodes, nodes[2].id, 1).nodes === nodes, "move last shape down is a no-op");
  const d = ops.demote(nodes, nodes[1].id);
  ok(d.nodes.length === 2 && d.nodes[0].children[0].text === "B", "demote moves B under A with its subtree");
  const kid = findNode(d.nodes, nodes[1].id)!; ok(!!kid, "node id preserved through demote");
  let cnt = 0; eachNode(clone(d.nodes), () => cnt++); ok(cnt === 3, "no node lost");
}

console.log(`SmartArt format test: ${checks} checks, ${fail} failures; ${LAYOUTS.length} layouts, ${wordIdCount} with a Word uniqueId assigned (NOT verified in real Word)`);
void layoutById;
process.exit(fail ? 1 : 0);
