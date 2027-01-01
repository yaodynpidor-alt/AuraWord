import assert from "node:assert/strict";
import { defaultModel, tint, shade, mix, lum, readable } from "../src/smartart/model";
import { resolve, toSVG } from "../src/smartart/render";
import { shapeSVG, shapeBevelSVG } from "../src/shapes/geometry";
import { evalSafeArith, fillFields } from "../src/fields";
import { renderChartSvg } from "../src/modals/ObjectsModals";
import { shadeHex } from "../src/converters";
import { sanitizeInternal } from "../src/sanitize";

// 1. SmartArt color helpers must never produce #NaNNaNNaN
for (const c of ["#abc", "#112233", "rgb(20, 40, 200)", "rgba(255, 0, 128, 0.5)", "navy", "black", "not-a-color", ""]) {
  assert.ok(!tint(c, 0.3).includes("NaN"), `tint(${c}) produced NaN`);
  assert.ok(!shade(c, 0.3).includes("NaN"), `shade(${c}) produced NaN`);
  assert.ok(!mix(c, "#ffffff", 0.5).includes("NaN"), `mix(${c}) produced NaN`);
  assert.ok(Number.isFinite(lum(c)), `lum(${c}) not finite`);
  assert.ok(readable(c) === "#000000" || readable(c) === "#ffffff");
}

// 2. SmartArt combined fx (glow + outer shadow + soft edge) compose into a single <filter>
{
  const m = defaultModel("default", [
    {
      id: "n1",
      text: "Combined",
      children: [],
      fill: "rgb(30, 80, 160)",
      fx: {
        shadow: "outer",
        shadowBlur: 3,
        shadowDist: 4,
        shadowAngle: 45,
        shadowColor: "#111111",
        shadowAlpha: 0.4,
        glow: "#ff6600",
        glowSize: 6,
        glowAlpha: 0.8,
        soft: 2,
        reflection: true,
        depth: 32,
      },
    },
    {
      id: "n2",
      text: "Distinct1",
      children: [],
      fx: { shadow: "outer", shadowDist: 1, shadowBlur: 23 },
    },
    {
      id: "n3",
      text: "Distinct2",
      children: [],
      fx: { shadow: "outer", shadowDist: 12, shadowBlur: 3 },
    },
  ]);
  const r = resolve(m);
  const svg = toSVG(r, m.uid);
  // Combined filter has soft (feMorphology), outer shadow (feOffset), AND glow (ff6600)
  assert.match(svg, /feMorphology/, "soft edge primitive missing in combined filter");
  assert.match(svg, /feOffset/, "shadow offset primitive missing in combined filter");
  assert.match(svg, /flood-color="#ff6600"/, "glow color missing in combined filter");
  // Extrusion depth 32 is NOT capped at 16/18
  const exMatches = svg.match(/stroke-width="0\.6" stroke-linejoin="round"/g) ?? [];
  assert.equal(exMatches.length, 32, `expected 32 extrusion slices, got ${exMatches.length}`);
  // Reflection uses mask + gradient
  assert.match(svg, /<mask id="sa[^"]*_rm/, "reflection mask missing");
  // Distinct shadow params yield distinct filter IDs
  const fids = new Set((svg.match(/<filter id="([^"]+)"/g) ?? []).map((x) => x));
  assert.ok(fids.size >= 3, `expected >= 3 distinct filters, got ${fids.size}`);
  // Powder style glow is rendered automatically
  const mp = defaultModel("default", [{ id: "p1", text: "Powder", children: [] }], "accent1_2", "powder");
  const svgP = toSVG(resolve(mp), mp.uid);
  assert.match(svgP, /<filter id="sa[^"]*_fx_/, "powder style should compose shadow+glow");
}

// 3. Shapes geometry clean & valid
for (const prst of ["chord", "cloudCallout", "mathMultiply", "heart", "moon"]) {
  const s = shapeSVG({ prst, w: 120, h: 80, fill: "#185abd", line: "#0f3f87", lw: 1.5, head: "triangle", tail: "oval" });
  assert.ok(!/NaN|undefined/.test(s), `shapeSVG(${prst}) contains invalid value`);
  const b = shapeBevelSVG({ prst, w: 120, h: 80, bevel: 6, mat: "plastic", light: "threePt" });
  assert.ok(!/NaN|undefined/.test(b), `shapeBevelSVG(${prst}) contains invalid value`);
}

// 4. Fields safe arithmetic parser & fillFields robustness
assert.equal(evalSafeArith("2 + 3 * 4"), 14);
assert.equal(evalSafeArith("(10 - 2) / 4"), 2);
assert.equal(evalSafeArith("-5 + 12.5"), 7.5);
assert.equal(evalSafeArith("10 / 0"), null);
assert.equal(evalSafeArith("alert(1)"), null);
assert.equal(evalSafeArith("1 + "), null);
const filled = fillFields(`<span data-field='NUMWORDS'>x</span> <span data-field="PAGE">1</span>`, {
  page: 3, numpages: 9, section: 1, sectionpages: 9, filename: "doc", title: "T", author: "A", subject: "", keywords: "", comments: "",
});
assert.ok(filled.includes(">3</span>"), `expected filled page number in ${filled}`);

// 5. Chart SVG rendering
{
  const pieSvg = renderChartSvg({
    kind: "pie", title: "Full Pie", categories: ["Only"], series: [{ name: "S", values: [100], color: "#1f5fbf" }],
    showLegend: true, showLabels: true, showGrid: true,
  });
  assert.match(pieSvg, /<circle[^>]*r="/, "100% pie must render a <circle>");

  const barSvg = renderChartSvg({
    kind: "bar", title: "Neg & Pos Bar", categories: ["Cat A", "Cat B", "Long Category C"],
    series: [{ name: "Delta very long series name 1", values: [-20, 45, 10], color: "#1f5fbf" }, { name: "Delta very long series name 2", values: [15, -10, 30], color: "#e67e22" }],
    showLegend: true, showLabels: true, showGrid: true,
  });
  assert.ok(barSvg.includes("Cat A") && barSvg.includes("Long Category C"), "horizontal bar chart must render category labels");
  assert.ok(barSvg.includes(">-20<") && barSvg.includes(">45<"), "horizontal bar chart must render value labels");
  const legYs = [...barSvg.matchAll(/<rect x="[^"]+" y="([\d.]+)" width="10" height="10"/g)].map((m) => +m[1]);
  assert.ok(legYs.length === 2, "expected 2 legend swatches");
}

// 6. PDF shadeHex dark-fill lift & 3-digit hex support
assert.equal(shadeHex("#fff", 0.5), "#808080");
assert.notEqual(shadeHex("#000000", 0.8), "#000000", "near-black 3D fill should lift instead of crushing to #000000");
assert.notEqual(shadeHex("#0e2841", 0.72), "#0a1d2f", "very dark fill should be softly lifted");

// 7. sanitizeInternal preserves visual CSS & extended fields (skip if DOMParser unavailable in plain Node)
if (typeof DOMParser !== "undefined") {
  const dirty = `<img src="data:image/svg+xml;utf8,<svg></svg>" style="clip-path:inset(10% 0 0 0);filter:brightness(120%);opacity:0.8"><span style="background-clip:text;-webkit-background-clip:text;-webkit-text-fill-color:transparent">Grad</span><span data-field="numwords">10</span><script>alert(1)</script>`;
  const clean = sanitizeInternal(dirty);
  assert.ok(clean.includes("clip-path"), "clip-path stripped");
  assert.ok(clean.includes("filter"), "filter stripped");
  assert.ok(clean.includes("background-clip"), "background-clip stripped");
  assert.ok(clean.includes("-webkit-text-fill-color"), "-webkit-text-fill-color stripped");
  assert.ok(clean.includes('data-field="numwords"'), "extended data-field stripped");
  assert.ok(!clean.includes("<script"), "script tag not stripped");
}

// 8. SmartArt .sa-sel must NEVER default to solid black fill when stylesheets are absent
{
  const ms = defaultModel("default", [
    { id: "s1", text: "One", children: [] },
    { id: "s2", text: "Two", children: [] },
  ], "accent1_2", "moderate");
  const svgLive = toSVG(resolve(ms), ms.uid);
  const selRects = svgLive.match(/<rect class="sa-sel"[^>]*\/>/g) ?? [];
  assert.equal(selRects.length, 2, `expected 2 .sa-sel rects, got ${selRects.length}`);
  for (const rect of selRects) {
    assert.match(rect, /\bfill="none"/, `.sa-sel must declare fill="none": ${rect}`);
    assert.match(rect, /\bstroke="none"/, `.sa-sel must declare stroke="none": ${rect}`);
    assert.match(rect, /\bdisplay="none"/, `.sa-sel must declare display="none": ${rect}`);
  }
  const svgExp = toSVG(resolve(ms, { exportMode: true }), ms.uid, { selectable: false });
  assert.ok(!svgExp.includes("sa-sel"), "export SVG must omit .sa-sel completely");
  // Every <rect> outside <clipPath> must explicitly declare fill
  for (const rect of svgLive.match(/<rect\b[^>]*>/g) ?? []) {
    assert.match(rect, /\bfill=/, `SmartArt <rect> missing explicit fill attribute: ${rect}`);
  }
}

// 9. Source checks: converters.ts inlines styles before removing overlays & strips .sa-sel; session.ts guards cross-origin iframes
{
  const { readFileSync } = await import("node:fs");
  const convSrc = readFileSync(new URL("../src/converters.ts", import.meta.url), "utf8");
  const iInline = convSrc.indexOf("inlineComputedStyles(pageEl, clone);");
  const iRemove = convSrc.indexOf('clone.querySelectorAll(".fm-layer, .no-print, .sa-toolbar, .shape-handles, .resize-handle, .sa-sel").forEach');
  assert.ok(iInline > 0 && iRemove > iInline, "renderPageElToJpeg must call inlineComputedStyles BEFORE removing overlay nodes");
  assert.ok(convSrc.includes('clone.querySelectorAll<HTMLElement>(".smartart[data-sa]")'), "renderPageElToJpeg must replace .smartart with standalone export SVG image");
  const sessSrc = readFileSync(new URL("../src/session.ts", import.meta.url), "utf8");
  assert.ok(sessSrc.includes("isCrossOriginFrame"), "hasFsAccess must guard against cross-origin iframes");
}

console.log("render-audit-test: ALL PASSED");
