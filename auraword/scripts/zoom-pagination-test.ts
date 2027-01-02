// Regression test: exact MS Word page dimensions (twips/px), zoom invariance across 50%-200%,
// browser-vs-Rust model parity, edit/resize/view-mode switching invariance.
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import JSZip from "jszip";

const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser;
g.XMLSerializer = dom.window.XMLSerializer;
g.document = dom.window.document;
g.window = dom.window;
g.HTMLElement = dom.window.HTMLElement;
g.Element = dom.window.Element;
g.Node = dom.window.Node;
g.getComputedStyle = dom.window.getComputedStyle;

const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
const {
  getEffectiveScale,
  measureLineHeights,
  paginateEditorDOM,
  pageOfCaret,
  buildRustDocumentModel,
  geometryPx,
  captureZoomAnchor,
  restoreZoomScroll,
} = await import("../src/pagination");
const { CM, TWIPS_PER_CM, pageCmOf } = await import("../src/types");
type PageSettings = import("../src/types").PageSettings;

let checks = 0;
let fail = 0;
const ok = (cond: boolean, name: string) => {
  checks++;
  if (!cond) {
    fail++;
    console.log("FAIL " + name);
  } else {
    console.log("PASS " + name);
  }
};

const basePage = (ov: Partial<PageSettings> = {}): PageSettings => ({
  size: "A4",
  landscape: false,
  margins: { t: 2.0, r: 1.5, b: 2.0, l: 3.0 },
  columns: 1,
  color: "#ffffff",
  borders: false,
  lineNumbers: false,
  ...ov,
});

// 1. Exact physical sheet dimensions in OOXML twips (MS Word Desktop parity specs)
{
  const cases: { label: string; page: PageSettings; expW: number; expH: number; land?: boolean }[] = [
    { label: "A4 portrait", page: basePage({ size: "A4" }), expW: 11906, expH: 16838 },
    { label: "A4 landscape", page: basePage({ size: "A4", landscape: true }), expW: 16838, expH: 11906, land: true },
    { label: "Letter portrait", page: basePage({ size: "Letter" }), expW: 12240, expH: 15840 },
    { label: "Legal portrait", page: basePage({ size: "Legal" }), expW: 12240, expH: 20160 },
    { label: "Custom B5 (17.6x25.0cm)", page: basePage({ customCm: [17.6, 25.0] }), expW: Math.round(17.6 * TWIPS_PER_CM), expH: Math.round(25.0 * TWIPS_PER_CM) },
  ];
  for (const c of cases) {
    const [wCm, hCm] = pageCmOf(c.page);
    const div = document.createElement("div");
    div.innerHTML = `<p>${c.label}</p>`;
    const out = await writeDocxNative(div, {
      orientation: c.page.landscape ? "landscape" : "portrait",
      pageTwips: [Math.round(wCm * TWIPS_PER_CM), Math.round(hCm * TWIPS_PER_CM)],
      margins: {
        top: Math.round(c.page.margins.t * TWIPS_PER_CM),
        right: Math.round(c.page.margins.r * TWIPS_PER_CM),
        bottom: Math.round(c.page.margins.b * TWIPS_PER_CM),
        left: Math.round(c.page.margins.l * TWIPS_PER_CM),
      },
      gutter: 0.75,
      headerDistCm: 1.5,
      footerDistCm: 1.1,
    });
    const z = await JSZip.loadAsync(out.data);
    const docXml = await z.file("word/document.xml")!.async("string");
    const szMatch = /<w:pgSz w:w="(\d+)" w:h="(\d+)"([^/]*)\/>/.exec(docXml);
    ok(!!szMatch && Number(szMatch[1]) === c.expW && Number(szMatch[2]) === c.expH, `${c.label}: pgSz=${szMatch?.[1]}x${szMatch?.[2]} (expected ${c.expW}x${c.expH})`);
    const marMatch = /<w:pgMar [^/]*w:header="(\d+)" w:footer="(\d+)" w:gutter="(\d+)"\/>/.exec(docXml);
    ok(
      !!marMatch &&
        Number(marMatch[1]) === Math.round(1.5 * TWIPS_PER_CM) &&
        Number(marMatch[2]) === Math.round(1.1 * TWIPS_PER_CM) &&
        Number(marMatch[3]) === Math.round(0.75 * TWIPS_PER_CM),
      `${c.label}: header/footer/gutter twips preserved exactly`,
    );
    const read = await readDocxNative(out.data);
    ok(read.page?.headerDistCm === 1.5 && read.page?.footerDistCm === 1.1 && read.page?.gutter === 0.75, `${c.label}: readDocxNative restores headerDistCm/footerDistCm/gutter`);
  }
}

// 2. Exact CM constant and gutter subtraction
{
  const pg = basePage({ size: "A4", gutter: 1.0 });
  const gPx = geometryPx(pg);
  ok(Math.abs(CM - 96 / 2.54) < 1e-12, "CM equals exact 96/2.54");
  ok(Math.abs(gPx.pw - 21 * (96 / 2.54)) < 1e-9 && Math.abs(gPx.ph - 29.7 * (96 / 2.54)) < 1e-9, "A4 physical px is unrounded exact float");
  ok(Math.abs(gPx.cw - (21 - 3.0 - 1.5 - 1.0) * (96 / 2.54)) < 1e-9, "contentWidth subtracts left + right + gutter");
}

// 3. getEffectiveScale parsing
{
  const host = document.createElement("div");
  const child = document.createElement("div");
  host.appendChild(child);
  document.body.appendChild(host);
  for (const [tf, exp] of [
    ["scale(0.5)", 0.5],
    ["scale(1.25, 1.25)", 1.25],
    ["matrix(1.5, 0, 0, 1.5, 0, 0)", 1.5],
    ["matrix3d(2,0,0,0, 0,2,0,0, 0,0,1,0, 0,0,0,1)", 2.0],
    ["none", 1.0],
  ] as const) {
    host.style.transform = tf;
    const sc = getEffectiveScale(child);
    ok(Math.abs(sc.sx - exp) < 1e-6 && Math.abs(sc.sy - exp) < 1e-6, `getEffectiveScale(${tf}) === ${exp}`);
  }
  host.style.transform = "";
  (host.style as any).zoom = "150%";
  const scZ = getEffectiveScale(child);
  ok(Math.abs(scZ.sx - 1.5) < 1e-6 && Math.abs(scZ.sy - 1.5) < 1e-6, "getEffectiveScale handles CSS zoom percentage");
  host.remove();
}

// 4. Zoom invariance across 50%, 75%, 100%, 125%, 150%, 200% + edit + resize + view switch + Rust parity
const rectOf = (top: number, left: number, width: number, height: number, scale: number): DOMRect =>
  ({
    x: left * scale,
    y: top * scale,
    top: top * scale,
    left: left * scale,
    right: (left + width) * scale,
    bottom: (top + height) * scale,
    width: width * scale,
    height: height * scale,
    toJSON: () => ({}),
  }) as DOMRect;

const buildFixtureDom = (opts: { extraParagraphs?: number; viewMode?: "print" | "web"; zoomPct?: number; winWidth?: number } = {}) => {
  const winWrap = document.createElement("div");
  winWrap.style.width = `${opts.winWidth ?? 1280}px`;
  if (opts.viewMode === "web") winWrap.className = "view-web";

  const scaleEl = document.createElement("div");
  scaleEl.className = "page-scale";
  const z = opts.viewMode === "web" ? 1 : (opts.zoomPct ?? 100) / 100;
  scaleEl.style.transform = opts.viewMode === "web" ? "none" : `scale(${z})`;

  const editor = document.createElement("div");
  editor.className = "editor";

  let cursorY = 0;
  const attachMockRect = (el: HTMLElement, h: number, lines: number, w = 620) => {
    const top = cursorY;
    Object.defineProperty(el, "offsetHeight", { value: h, configurable: true });
    Object.defineProperty(el, "offsetWidth", { value: w, configurable: true });
    el.getBoundingClientRect = () => {
      const s = getEffectiveScale(el).sy;
      return rectOf(top, 0, w, h, s);
    };
    (el as any).__mockLines = { top, h, lines, w };
    cursorY += h;
  };

  // Heading with keepWithNext
  const h1 = document.createElement("h1");
  h1.textContent = "Раздел 1. Введение";
  h1.style.lineHeight = "28px";
  h1.style.marginTop = "0px";
  h1.style.marginBottom = "12px";
  attachMockRect(h1, 28, 1);
  editor.appendChild(h1);

  // Wrapped paragraphs
  const pCount = 10 + (opts.extraParagraphs ?? 0);
  for (let i = 0; i < pCount; i++) {
    const p = document.createElement("p");
    p.textContent = `Абзац ${i + 1}. `.repeat(18);
    p.style.lineHeight = "20px";
    p.style.fontSize = "14.67px";
    p.style.marginTop = "0px";
    p.style.marginBottom = "8px";
    const lines = i % 3 === 0 ? 5 : 4;
    attachMockRect(p, lines * 20, lines);
    editor.appendChild(p);
  }

  // Table with header row + cantSplit row + tall rows
  const tbl = document.createElement("table");
  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  hr.innerHTML = "<th>№</th><th>Параметр</th>";
  attachMockRect(hr, 32, 1);
  thead.appendChild(hr);
  tbl.appendChild(thead);
  const tbody = document.createElement("tbody");
  for (let r = 0; r < 14; r++) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${r + 1}</td><td>Значение ${r + 1}</td>`;
    if (r === 5) tr.setAttribute("data-cant-split", "1");
    attachMockRect(tr, 36, 1);
    tbody.appendChild(tr);
  }
  tbl.appendChild(tbody);
  editor.appendChild(tbl);

  // Explicit page break + paragraph after it
  const pb = document.createElement("div");
  pb.className = "pgbrk";
  attachMockRect(pb, 16, 1);
  editor.appendChild(pb);

  const pAfter = document.createElement("p");
  pAfter.textContent = "Текст на новой странице после разрыва.";
  pAfter.style.lineHeight = "20px";
  pAfter.style.marginTop = "0px";
  pAfter.style.marginBottom = "8px";
  attachMockRect(pAfter, 40, 2);
  editor.appendChild(pAfter);

  // Inline SmartArt + floating shape (should be ignored in both TS and Rust model)
  const sa = document.createElement("div");
  sa.className = "smartart";
  sa.setAttribute("data-wrap", "inline");
  sa.style.marginTop = "6px";
  sa.style.marginBottom = "6px";
  attachMockRect(sa, 120, 1);
  editor.appendChild(sa);

  const flt = document.createElement("div");
  flt.className = "aw-shape";
  flt.setAttribute("data-wrap", "front");
  attachMockRect(flt, 300, 1);
  editor.appendChild(flt);

  // Footnote area
  const fnArea = document.createElement("div");
  fnArea.className = "fn-area";
  const fn1 = document.createElement("p");
  fn1.className = "note-item";
  fn1.setAttribute("data-id", "1");
  fn1.textContent = "1 Сноска для проверки";
  attachMockRect(fn1, 24, 1);
  fnArea.appendChild(fn1);
  Object.defineProperty(fnArea, "offsetHeight", { value: 38, configurable: true });
  editor.appendChild(fnArea);

  scaleEl.appendChild(editor);
  winWrap.appendChild(scaleEl);
  document.body.appendChild(winWrap);

  return { winWrap, scaleEl, editor, cleanup: () => winWrap.remove() };
};

// Mock Range.getClientRects() so multi-line blocks return zoom-scaled line boxes just like Chromium
const origCreateRange = document.createRange.bind(document);
document.createRange = () => {
  const rng = origCreateRange();
  const origSelect = rng.selectNodeContents.bind(rng);
  let targetEl: HTMLElement | null = null;
  rng.selectNodeContents = (node: Node) => {
    targetEl = node as HTMLElement;
    origSelect(node);
  };
  rng.getClientRects = () => {
    const info = targetEl ? (targetEl as any).__mockLines : null;
    if (!info) return [] as unknown as DOMRectList;
    const s = getEffectiveScale(targetEl).sy;
    const lh = info.h / info.lines;
    const arr: DOMRect[] = [];
    for (let i = 0; i < info.lines; i++) {
      arr.push(rectOf(info.top + i * lh, 0, info.w * 0.9, lh, s));
    }
    return arr as unknown as DOMRectList;
  };
  rng.getBoundingClientRect = () => {
    const info = targetEl ? (targetEl as any).__mockLines : null;
    if (!info) return rectOf(0, 0, 0, 0, 1);
    const s = getEffectiveScale(targetEl).sy;
    return rectOf(info.top, 0, 2, info.h / info.lines, s);
  };
  return rng;
};

const summarizeLayout = (editor: HTMLElement, page: PageSettings) => {
  const res = paginateEditorDOM(editor, page);
  const rust = buildRustDocumentModel(editor, page, { id: "doc-1", title: "Zoom Test" });
  return {
    pageCount: res.pageCount,
    sectionPageCounts: res.sectionPageCounts,
    pages: res.pages.map((p) => ({
      n: p.pageNumber,
      pw: +p.pageWidthPx.toFixed(6),
      ph: +p.pageHeightPx.toFixed(6),
      cw: +p.contentWidthPx.toFixed(6),
      ch: +p.contentHeightPx.toFixed(6),
      reason: p.breakReason,
      used: +p.usedHeightPx.toFixed(6),
      items: p.items.map((it) => ({
        bi: it.blockIndex,
        k: it.blockKind,
        y: +it.yOffsetPx.toFixed(6),
        h: +it.heightPx.toFixed(6),
        ls: it.lineStart,
        le: it.lineEnd,
        rs: it.rowStart,
        re: it.rowEnd,
        rh: it.repeatedTableHeader,
      })),
    })),
    rustSummary: {
      margins: rust.sections[0].page.margins,
      blockCount: rust.sections[0].blocks.length,
      blockKinds: rust.sections[0].blocks.map((b) => b.kind),
      paraLines: rust.sections[0].blocks
        .filter((b) => b.kind === "paragraph")
        .map((b) => (b.line_heights_px as number[]).map((h) => +h.toFixed(6))),
    },
  };
};

const pg = basePage({ size: "A4", gutter: 0.5, headerDistCm: 1.25, footerDistCm: 1.0 });
const zooms = [50, 75, 100, 125, 150, 200];

// Baseline before edit
let refBefore = "";
for (const z of zooms) {
  const fx = buildFixtureDom({ zoomPct: z });
  const snap = JSON.stringify(summarizeLayout(fx.editor, pg));
  if (!refBefore) {
    refBefore = snap;
    const parsed = JSON.parse(snap);
    ok(parsed.pageCount >= 2, `baseline multi-page layout (${parsed.pageCount} pages)`);
    ok(parsed.rustSummary.margins.gutter === 0.5, "Rust payload includes gutter");
    ok(parsed.rustSummary.margins.header === 1.25 && parsed.rustSummary.margins.footer === 1.0, "Rust payload includes header/footer distances");
    ok(parsed.rustSummary.blockKinds.filter((k: string) => k === "shape").length === 0, "Rust payload skips floating front/behind shapes like paginateEditorDOM");
  } else {
    ok(snap === refBefore, `zoom ${z}% matches 50% exactly (page sizes, wraps, breaks, page count, Rust payload)`);
  }
  fx.cleanup();
}

// Check measureLineHeights invariance directly
{
  const fx = buildFixtureDom({ zoomPct: 100 });
  const p0 = fx.editor.querySelector("p")!;
  const baseLines = measureLineHeights(p0).map((n) => +n.toFixed(6));
  for (const z of zooms) {
    fx.scaleEl.style.transform = `scale(${z / 100})`;
    const zl = measureLineHeights(p0).map((n) => +n.toFixed(6));
    ok(JSON.stringify(zl) === JSON.stringify(baseLines), `measureLineHeights invariant at ${z}%`);
  }
  fx.cleanup();
}

// Check pageOfCaret invariance across zoom
{
  const fx = buildFixtureDom({ zoomPct: 100 });
  const pAfter = Array.from(fx.editor.querySelectorAll("p")).find((el) => el.textContent?.includes("новой странице"))!;
  const sel = window.getSelection()!;
  const r = origCreateRange();
  r.setStart(pAfter.firstChild!, 0);
  r.collapse(true);
  r.getBoundingClientRect = () => {
    const info = (pAfter as any).__mockLines;
    const s = getEffectiveScale(pAfter).sy;
    return rectOf(info.top + 22, 0, 1, 18, s);
  };
  sel.removeAllRanges();
  sel.addRange(r);
  const layout100 = paginateEditorDOM(fx.editor, pg);
  const loc100 = pageOfCaret(fx.editor, layout100);
  for (const z of zooms) {
    fx.scaleEl.style.transform = `scale(${z / 100})`;
    const loc = pageOfCaret(fx.editor, paginateEditorDOM(fx.editor, pg));
    ok(JSON.stringify(loc) === JSON.stringify(loc100), `pageOfCaret invariant at ${z}% (page ${loc.pageNumber}, line ${loc.lineNumber})`);
  }
  fx.cleanup();
}

// After edit + window width resize + view mode switch (print -> web -> print)
{
  const refAfter = buildFixtureDom({ extraParagraphs: 4, zoomPct: 100, winWidth: 1280, viewMode: "print" });
  const snapRefAfter = JSON.stringify(summarizeLayout(refAfter.editor, pg));
  ok(snapRefAfter !== refBefore, "editing changes pagination relative to pre-edit baseline");
  refAfter.cleanup();

  for (const z of zooms) {
    const fx = buildFixtureDom({ extraParagraphs: 4, zoomPct: z, winWidth: 960, viewMode: "print" });
    // Toggle view mode to web and back to print
    fx.winWrap.className = "view-web";
    fx.scaleEl.style.transform = "none";
    fx.winWrap.className = "";
    fx.scaleEl.style.transform = `scale(${z / 100})`;
    const snap = JSON.stringify(summarizeLayout(fx.editor, pg));
    ok(snap === snapRefAfter, `post-edit + resize + view switch invariant at ${z}%`);
    fx.cleanup();
  }
}

// 5. Zoom scroll anchoring: changing zoom preserves the exact visible page/line instead of jumping to other pages
{
  const ph = 29.7 * CM;
  const pw = 21.0 * CM;
  const pageCount = 8;
  const clientW = 1000;
  const clientH = 700;
  const outerTop = 44; // canvas padding + ruler
  const outerLeftFor = (s: number) => Math.max(36, (clientW - pw * s) / 2);
  const startScale = 1.0;
  const targetDocY = 3.4 * ph; // middle of page 4
  const startScrollTop = outerTop + targetDocY * startScale - clientH / 2;
  const startAnchor = captureZoomAnchor({
    scrollTop: startScrollTop,
    scrollLeft: 0,
    clientWidth: clientW,
    clientHeight: clientH,
    outerTop,
    outerLeft: outerLeftFor(startScale),
    scale: startScale,
  });

  for (const z of [50, 75, 100, 125, 150, 200]) {
    const s = z / 100;
    const outerLeft = outerLeftFor(s);
    const scrollHeight = outerTop + pageCount * ph * s + 40;
    const scrollWidth = Math.max(clientW, pw * s + 72);
    const next = restoreZoomScroll({
      anchor: startAnchor,
      outerTop,
      outerLeft,
      scale: s,
      clientWidth: clientW,
      clientHeight: clientH,
      scrollWidth,
      scrollHeight,
    });
    const visibleCenterDocY = (next.scrollTop + clientH / 2 - outerTop) / s;
    ok(Math.abs(visibleCenterDocY - targetDocY) < 0.01, `zoom scroll anchor keeps page 4 center pinned at ${z}% (drift=${(visibleCenterDocY - targetDocY).toFixed(4)}px)`);
  }

  // Cursor-anchored Ctrl+wheel zoom keeps point under pointer stationary
  const cursorX = 640;
  const cursorY = 260;
  const wheelAnchor = captureZoomAnchor({
    scrollTop: startScrollTop,
    scrollLeft: 0,
    clientWidth: clientW,
    clientHeight: clientH,
    outerTop,
    outerLeft: outerLeftFor(1.0),
    scale: 1.0,
    anchorOffsetX: cursorX,
    anchorOffsetY: cursorY,
  });
  const s2 = 2.0;
  const nextWheel = restoreZoomScroll({
    anchor: wheelAnchor,
    outerTop,
    outerLeft: outerLeftFor(s2),
    scale: s2,
    clientWidth: clientW,
    clientHeight: clientH,
    scrollWidth: Math.max(clientW, pw * s2 + 72),
    scrollHeight: outerTop + pageCount * ph * s2 + 40,
  });
  const docXAfter = (nextWheel.scrollLeft + cursorX - outerLeftFor(s2)) / s2;
  const docYAfter = (nextWheel.scrollTop + cursorY - outerTop) / s2;
  ok(Math.abs(docXAfter - wheelAnchor.docX) < 0.01 && Math.abs(docYAfter - wheelAnchor.docY) < 0.01, "Ctrl+wheel cursor anchor preserves exact (docX, docY) under pointer at 200%");

  // Top of page 1 stays pinned at scrollTop=0
  const topAnchor = captureZoomAnchor({
    scrollTop: 0,
    scrollLeft: 0,
    clientWidth: clientW,
    clientHeight: clientH,
    outerTop,
    outerLeft: outerLeftFor(1.0),
    scale: 1.0,
  });
  const topNext = restoreZoomScroll({
    anchor: topAnchor,
    outerTop,
    outerLeft: outerLeftFor(2.0),
    scale: 2.0,
    clientWidth: clientW,
    clientHeight: clientH,
    scrollWidth: pw * 2 + 72,
    scrollHeight: outerTop + pageCount * ph * 2 + 40,
  });
  ok(topNext.scrollTop === 0, "top of page 1 stays pinned at scrollTop=0 when zooming");

  // Clamps cleanly when shrinking document smaller than viewport
  const clamped = restoreZoomScroll({
    anchor: startAnchor,
    outerTop,
    outerLeft: outerLeftFor(0.1),
    scale: 0.1,
    clientWidth: clientW,
    clientHeight: clientH,
    scrollWidth: clientW,
    scrollHeight: 600,
  });
  ok(clamped.scrollTop === 0 && clamped.scrollLeft === 0, "zoom scroll clamps cleanly to [0, max]");
}

document.createRange = origCreateRange;
assert.equal(fail, 0, `${fail} failed`);
console.log(`Zoom & page-dimensions regression test: ${checks} checks, 0 failures`);
