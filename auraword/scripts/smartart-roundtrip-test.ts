// SmartArt end-to-end test for EVERY layout: build → export to DOCX → inspect package → reopen with the REAL reader hook → compare model
// → edit (add / rename / demote / move / remove) → export → reopen → compare → resize → geometry stays inside the canvas.
// No failure is swallowed: an import/export exception FAILS the layout (there is no `catch → null → pass`).
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import assert from "node:assert/strict";
const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser; g.XMLSerializer = dom.window.XMLSerializer; g.document = dom.window.document; g.window = dom.window; g.HTMLElement = dom.window.HTMLElement; g.Node = dom.window.Node;
const { LAYOUTS } = await import("../src/smartart/layouts");
const { ops, flatten, findNode } = await import("../src/smartart/model");
const { newSA, readSA, saHTML, writeSA } = await import("../src/smartart/dom");
const { resolve } = await import("../src/smartart/render");
const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
const { smartArtPart, loadSAFrag } = await import("../src/docx");

const OPTS = { orientation: "portrait" as const, margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 } };
const outline = (m: any) => flatten(m.nodes).map((f: any) => `${f.level}:${f.node.text}${f.node.asst ? "*" : ""}`);
let layoutsPassed = 0; const failures: string[] = [];

async function exportModel(m: any): Promise<{ zip: JSZip; data: Uint8Array; doc: string }> {
  const root = dom.window.document.createElement("div");
  root.innerHTML = saHTML(m);
  let n = 0;
  const { data } = await writeDocxNative(root as any, OPTS, { smartArt: (el, pkg) => smartArtPart(el, pkg, ++n) });
  const zip = await JSZip.loadAsync(data);
  return { zip, data, doc: await zip.file("word/document.xml")!.async("string") };
}
async function reopen(data: Uint8Array): Promise<any> {
  const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  const r = await readDocxNative(buf, { smartArt: async (frag, read) => { const m = await loadSAFrag(frag, read); return m ? saHTML(m) : null; } });
  assert.equal(r.stats.smartart, 1, "reader did not recognise exactly one SmartArt");
  const holder = dom.window.document.createElement("div"); holder.innerHTML = r.html;
  const el = holder.querySelector(".smartart") as HTMLElement | null;
  assert.ok(el, "no .smartart element after reopen");
  const m = readSA(el!); assert.ok(m, "data-sa model missing after reopen");
  return m;
}
// a connector line legitimately has one zero dimension, every other shape must have positive size and stay inside the canvas
const bounds = (m: any) => { const r = resolve(m); const bad = r.items.filter((i: any) => i.s.x < -0.5 || i.s.y < -0.5 || i.s.x + i.s.w > m.w + 0.5 || i.s.y + i.s.h > m.h + 0.5 || (i.s.role !== "line" && (!(i.s.w > 0) || !(i.s.h > 0)))); return { n: r.items.length, bad }; };

for (const L of LAYOUTS) {
  try {
    const m0: any = newSA(L.id);
    // unique, XML-hostile texts so a mix-up between nodes is detected
    let k = 0; const label = (n: any) => { n.text = `${L.id} №${++k} & <b> "q"`; n.children.forEach(label); }; m0.nodes.forEach(label);
    const before = outline(m0);
    assert.ok(before.length >= 1, "empty model");

    // 1 export → package structure
    const e1 = await exportModel(m0);
    const names = Object.keys(e1.zip.files).filter((x) => x.startsWith("word/diagrams/") && !x.endsWith("/"));
    for (const part of ["data", "layout", "quickStyle", "colors", "drawing"]) assert.ok(names.some((x) => new RegExp(`${part}\\d*\\.xml$`).test(x)), `missing diagram part ${part}`);
    assert.match(e1.doc, /dgm:relIds/, "document.xml has no dgm:relIds");
    const dataXml = await e1.zip.file(names.find((x) => /\/data\d*\.xml$/.test(x))!)!.async("string");
    const dd = new dom.window.DOMParser().parseFromString(dataXml, "application/xml");
    assert.equal(dd.getElementsByTagName("parsererror").length, 0, "data part is not well-formed XML");
    const texts = new Set(Array.from(dd.getElementsByTagNameNS("*", "t")).map((t) => t.textContent));
    for (const f of before) { const t = f.replace(/^\d+:/, "").replace(/\*$/, ""); assert.ok(texts.has(t), `text missing in data part: ${t}`); }
    // every relationship of the package resolves
    for (const rn of Object.keys(e1.zip.files).filter((x) => x.endsWith(".rels"))) {
      const base = rn.replace(/_rels\/[^/]+$/, ""); const x = await e1.zip.file(rn)!.async("string");
      for (const mm of x.matchAll(/<Relationship [^>]*Target="([^"]+)"[^>]*?(TargetMode="External")?\/>/g)) {
        if (mm[2] || /^https?:|^mailto:/.test(mm[1])) continue;
        const p = (mm[1].startsWith("/") ? mm[1].slice(1) : base + mm[1]).split("/").reduce((a: string[], s) => { if (s === "..") a.pop(); else if (s !== ".") a.push(s); return a; }, []).join("/");
        assert.ok(e1.zip.file(p), `dangling relationship ${rn} → ${p}`);
      }
    }

    // 2 reopen → same model
    const m1 = await reopen(e1.data);
    assert.equal(m1.layout, L.id, "layout id lost on reopen");
    assert.deepEqual(outline(m1), before, "outline changed on reopen");
    assert.equal(m1.colors, m0.colors, "colors lost"); assert.equal(m1.style, m0.style, "style lost");

    // 3 edit through the real model operations
    let cur = m1.nodes, sel: string | null = flatten(cur)[0].node.id;
    const a = ops.addShape(cur, sel, "after"); cur = a.nodes; const added = findNode(cur, a.sel)!; added.text = "Новый узел & <1>";
    const rows = flatten(cur); const second = rows.find((r: any) => r.node.id !== sel && r.node.id !== added.id);
    if (second) { const d = ops.demote(cur, second.node.id); cur = d.nodes; const mv = ops.move(cur, added.id, -1); cur = mv.nodes; }
    const rm = flatten(cur).find((r: any) => r.node.id !== added.id && r.node.id !== sel);
    if (rm && flatten(cur).length > 2) cur = ops.remove(cur, rm.node.id).nodes;
    const m2 = { ...m1, nodes: cur };
    const expected = outline(m2);
    assert.ok(expected.some((x: string) => x.endsWith("Новый узел & <1>")), "added node missing in model");
    assert.notDeepEqual(expected, before, "edit operations changed nothing");

    // 4 export edited → reopen → equals the edited model (not the original)
    const e2 = await exportModel(m2);
    const m3 = await reopen(e2.data);
    assert.deepEqual(outline(m3), expected, "edited outline not preserved by export/reopen");

    // 5 resize: shape count stable, nothing leaves the canvas, nothing degenerates
    const base = bounds(m3);
    for (const f of [[1.5, 1], [0.75, 0.75], [1, 1.4]]) {
      const ms = { ...m3, w: Math.round(m3.w * f[0]), h: Math.round(m3.h * f[1]) };
      const b = bounds(ms);
      assert.equal(b.n, base.n, `shape count changes on resize ×${f}`);
      assert.equal(b.bad.length, 0, `resize ×${f}: ${b.bad.length} shape(s) outside canvas / degenerate (${b.bad.slice(0,2).map((x: any) => `${x.s.role}@${Math.round(x.s.x)},${Math.round(x.s.y)} ${Math.round(x.s.w)}x${Math.round(x.s.h)}`).join("; ")} canvas ${ms.w}x${ms.h})`);
    }
    // 6 resized model survives export → reopen with its size
    const e3 = await exportModel({ ...m3, w: 700, h: 300 });
    const m4 = await reopen(e3.data);
    assert.ok(Math.abs(m4.w - 700) <= 2 && Math.abs(m4.h - 300) <= 2, `size not preserved: ${m4.w}x${m4.h}`);
    assert.deepEqual(outline(m4), expected);
    layoutsPassed++;
  } catch (e) { failures.push(`${L.id}: ${(e as Error).message.split("\n")[0]}`); }
}
for (const f of failures) console.log("FAIL", f);
console.log(`SmartArt round-trip: ${layoutsPassed}/${LAYOUTS.length} layouts pass, ${failures.length} fail`);
void writeSA;
process.exit(failures.length ? 1 : 0);
