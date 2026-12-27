// Dumps every SmartArt part to /tmp/xsd/out for scripts/validate-xsd.sh
import { JSDOM } from "jsdom";
import fs from "node:fs";
const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any; g.DOMParser = dom.window.DOMParser; g.document = dom.window.document; g.window = dom.window;
const { LAYOUTS } = await import("../src/smartart/layouts");
const { defaultModel, mkNode } = await import("../src/smartart/model");
const { layoutXml, dataXml, styleXml, colorsXml } = await import("../src/smartart/ooxml");
for (const L of LAYOUTS) {
  const m = defaultModel(L.id, L.sample.map((s) => mkNode("T", (s.c ?? []).map((c) => mkNode(c)))));
  fs.writeFileSync(`/tmp/xsd/out/layout_${L.id}.xml`, layoutXml(m));
  if (L.id === "default" || L.id === "orgChart1") { fs.writeFileSync(`/tmp/xsd/out/data_${L.id}.xml`, dataXml(m, "rId1")); fs.writeFileSync(`/tmp/xsd/out/style_${L.id}.xml`, styleXml(m)); fs.writeFileSync(`/tmp/xsd/out/colors_${L.id}.xml`, colorsXml(m)); }
}
