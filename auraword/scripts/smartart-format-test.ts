// SmartArt formatting / reset / OOXML round-trip tests (Node + jsdom). Run: npx tsx scripts/smartart-format-test.ts
import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><body></body>");
(globalThis as any).DOMParser = dom.window.DOMParser;
const { LAYOUTS, layoutById } = await import("../src/smartart/layouts");
const { mkNode, defaultModel, resetNodeFormat, findNode, eachNode, ops, clone } = await import("../src/smartart/model");
const { resolve, toSVG } = await import("../src/smartart/render");
const { dataXml, drawingXml, layoutXml, colorsXml, styleXml, parseDiagram, smartArtModelB64 } = await import("../src/smartart/ooxml");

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

// ---- 4b. Extended standard-import round trip (patterns, multi-stop radial grad + alpha, arrows, fx, 3D, WordArt, pPr) ----
{
  const p = mkNode("Pattern");
  p.pattern = { kind: "grid", fg: "#112233", bg: "#ddeeff" };
  p.line = "#334455"; p.lineAlpha = 0.6; p.lineW = 2; p.headEnd = "open"; p.tailEnd = "diamond";
  p.fx = { shadow: "outer", shadowBlur: 6, shadowDist: 4, shadowAngle: 90, shadowAlpha: 0.5, shadowColor: "#223344", glow: "#0f6cbd", glowSize: 10, glowAlpha: 0.7, soft: 3, reflection: true, reflAlpha: 0.4, rotX: 15, rotY: 20, rotZ: 5, persp: 600, depth: 8, bevel: "hard" };
  p.tx = { outline: "#001122", grad: ["#ff0000", "#0000ff"], shadow: true, glow: "#00ffaa", indent: 12, lh: 1.5, spaceAfter: 6, list: "number" };
  const g = mkNode("RadialGrad");
  g.grad = { a: "#ff0000", b: "#0000ff", angle: 0, type: "radial", stops: [{ offset: 0, color: "#ff0000", alpha: 0.8 }, { offset: 0.5, color: "#00ff00", alpha: 0.5 }, { offset: 1, color: "#0000ff", alpha: 0.9 }] };
  const m = defaultModel("process1", [p, g], "accent1_2", "simple");
  let data = dataXml(m, "rId1").replace(/<a:ext uri="urn:auraword:smartart:1">.*?<\/a:ext>/, "");
  xmlOk(data, "extended formatting dataXml");
  const back = parseDiagram({ data, layout: layoutXml(m), colors: colorsXml(m), style: styleXml(m) }, { w: 576, h: 360 });
  const P = back.nodes[0], G = back.nodes[1];
  ok(P.pattern?.kind === "grid" && P.pattern.fg.toLowerCase() === "#112233" && P.pattern.bg?.toLowerCase() === "#ddeeff", "pattern fill restored from DrawingML");
  ok(Math.abs((P.lineAlpha ?? 1) - 0.6) < 0.01 && P.headEnd === "open" && P.tailEnd === "diamond", "line alpha + arrow ends restored");
  ok(P.fx?.shadow === "outer" && Math.abs((P.fx.shadowBlur ?? 0) - 6) < 0.1 && Math.abs((P.fx.shadowDist ?? 0) - 4) < 0.1 && Math.abs((P.fx.shadowAngle ?? 0) - 90) < 0.5 && P.fx.shadowColor?.toLowerCase() === "#223344" && Math.abs((P.fx.shadowAlpha ?? 0) - 0.5) < 0.01, "outer shadow parameters restored");
  ok(P.fx?.glow?.toLowerCase() === "#0f6cbd" && Math.abs((P.fx.glowSize ?? 0) - 10) < 0.1 && Math.abs((P.fx.glowAlpha ?? 0) - 0.7) < 0.01, "glow parameters restored");
  ok(Math.abs((P.fx?.soft ?? 0) - 3) < 0.1 && !!P.fx?.reflection && Math.abs((P.fx.reflAlpha ?? 0) - 0.4) < 0.01, "soft edge + reflection restored");
  ok(Math.abs((P.fx?.rotX ?? 0) - 15) < 0.5 && Math.abs((P.fx?.rotY ?? 0) - 20) < 0.5 && Math.abs((P.fx?.rotZ ?? 0) - 5) < 0.5 && !!P.fx?.persp && Math.abs((P.fx?.depth ?? 0) - 8) < 0.1 && P.fx?.bevel === "hard", "3D scene + bevel + extrusion restored");
  ok(P.tx?.outline?.toLowerCase() === "#001122" && P.tx.grad?.[0].toLowerCase() === "#ff0000" && P.tx.grad?.[1].toLowerCase() === "#0000ff" && !!P.tx.shadow && P.tx.glow?.toLowerCase() === "#00ffaa", "WordArt text props restored");
  ok(Math.abs((P.tx?.indent ?? 0) - 12) < 0.5 && Math.abs((P.tx?.lh ?? 0) - 1.5) < 0.01 && Math.abs((P.tx?.spaceAfter ?? 0) - 6) < 0.2 && P.tx?.list === "number", "paragraph indent/lh/spaceAfter/list restored");
  ok(G.grad?.type === "radial" && G.grad.stops?.length === 3 && Math.abs((G.grad.stops[1].offset) - 0.5) < 0.01 && Math.abs((G.grad.stops[1].alpha ?? 1) - 0.5) < 0.01, "multi-stop radial gradient + stop alpha restored");
}

// ---- 4c. Lossless extension round trip (images/crop + geometric overrides) ----
{
  const imgNode = mkNode("Photo");
  imgNode.img = "data:image/png;base64,iVBORw0KGgo=";
  imgNode.imgSpec = { scale: 1.25, cropX: 25, cropY: -10, posX: -5, posY: 4, border: "#0f6cbd", borderW: 2, bg: "#f5f5f5" };
  imgNode.geom = { dx: 10, dy: -6, dw: 20, dh: 12, rot: 15, z: 3, pad: 8 };
  const m = defaultModel("picAccent", [imgNode]);
  const data = dataXml(m, "rId1");
  const back = parseDiagram({ data, layout: layoutXml(m), colors: colorsXml(m), style: styleXml(m) }, { w: 576, h: 360 }, undefined, smartArtModelB64(m));
  const B = back.nodes[0];
  ok(B.img === imgNode.img && B.imgSpec?.scale === 1.25 && B.imgSpec.cropX === 25 && B.imgSpec.cropY === -10 && B.imgSpec.border === "#0f6cbd", "image + crop spec preserved in lossless round-trip");
  ok(B.geom?.dx === 10 && B.geom.dy === -6 && B.geom.dw === 20 && B.geom.dh === 12 && B.geom.rot === 15 && B.geom.z === 3 && B.geom.pad === 8, "geometric overrides preserved in lossless round-trip");
  const drx = drawingXml(m, () => "rIdImg1");
  ok(drx.includes('<a:srcRect l="2500" t="0" r="0" b="1000"/>'), "image crop emitted as DrawingML a:srcRect");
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
