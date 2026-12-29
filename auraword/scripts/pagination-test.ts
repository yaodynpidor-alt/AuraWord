// AW-004: unit tests for deterministic pagination, page sizes, dynamic @page print CSS,
// header/footer slot resolution, and per-document isolated version history.
import assert from "node:assert/strict";
import { paginateSections, hfForPage, buildPrintPageCss, geometryPx, type LayoutBlock } from "../src/pagination";
import { matchPageSize, pageCmOf, type PageSettings, type HFState } from "../src/types";
import { historyKeyFor, versionStore, type DocSnapshot } from "../src/session";

let checks = 0;
let fail = 0;
const ok = (cond: boolean, name: string) => {
  checks++;
  if (!cond) {
    fail++;
    console.log("FAIL " + name);
  }
};

const basePage = (ov: Partial<PageSettings> = {}): PageSettings => ({
  size: "A4",
  landscape: false,
  margins: { t: 2.54, r: 2.54, b: 2.54, l: 2.54 },
  columns: 1,
  color: "#ffffff",
  borders: false,
  lineNumbers: false,
  ...ov,
});

const para = (lines: number, lh = 20, extra: Partial<LayoutBlock> = {}): LayoutBlock => ({
  kind: "paragraph",
  lineHeightsPx: new Array(lines).fill(lh),
  ...extra,
});

// 1. Page size matching and customCm preservation
{
  const a4 = matchPageSize(21.0, 29.7);
  ok(a4.size === "A4" && !a4.landscape && !a4.customCm, "matchPageSize A4 portrait");

  const a4l = matchPageSize(29.7, 21.0);
  ok(a4l.size === "A4" && a4l.landscape && !a4l.customCm, "matchPageSize A4 landscape");

  const letter = matchPageSize(21.59, 27.94);
  ok(letter.size === "Letter" && !letter.landscape && !letter.customCm, "matchPageSize Letter");

  const b5 = matchPageSize(17.6, 25.0);
  ok(!!b5.customCm && Math.abs(b5.customCm[0] - 17.6) < 0.01 && Math.abs(b5.customCm[1] - 25.0) < 0.01, "matchPageSize preserves custom B5 in customCm");

  const b5l = matchPageSize(25.0, 17.6);
  ok(b5l.landscape && !!b5l.customCm && Math.abs(b5l.customCm[0] - 17.6) < 0.01 && Math.abs(b5l.customCm[1] - 25.0) < 0.01, "matchPageSize preserves landscape custom B5");

  const cm = pageCmOf(basePage({ customCm: [17.6, 25.0] }));
  ok(cm[0] === 17.6 && cm[1] === 25.0, "pageCmOf honors customCm");

  const geom = geometryPx(basePage({ size: "Letter", landscape: true }));
  ok(geom.pw > geom.ph && geom.cw < geom.pw && geom.ch < geom.ph, "geometryPx swaps landscape dimensions and subtracts margins");
}

// 2. Dynamic @page print CSS
{
  const cssLetter = buildPrintPageCss(basePage({ size: "Letter", landscape: true, margins: { t: 1.5, r: 2, b: 1.5, l: 2 }, color: "#fef3c7" }));
  ok(cssLetter.includes("size: 27.94cm 21.59cm;"), "buildPrintPageCss outputs landscape Letter size");
  ok(cssLetter.includes("margin: 1.5cm 2cm 1.5cm 2cm;"), "buildPrintPageCss outputs custom margins");
  ok(cssLetter.includes("#fef3c7"), "buildPrintPageCss preserves non-white page background");

  const cssCustom = buildPrintPageCss(basePage({ customCm: [17.6, 25.0], landscape: false }));
  ok(cssCustom.includes("size: 17.6cm 25cm;"), "buildPrintPageCss outputs customCm size");
}

// 3. Single-page, 3-page, and 60-page pagination
{
  const r1 = paginateSections([{ page: basePage(), blocks: [para(3)] }]);
  ok(r1.pageCount === 1 && r1.pages[0].headerFooterSlot === "default", "single page layout");

  const r3 = paginateSections([{ page: basePage(), blocks: new Array(6).fill(null).map(() => para(20, 22)) }]);
  ok(r3.pageCount >= 2 && r3.pageCount <= 4, `multi-page layout (${r3.pageCount} pages)`);

  // 60+ pages: ~930px content height on A4 -> 46 lines of 20px per page; 60 * 46 = 2760 lines
  const ch = geometryPx(basePage()).ch;
  const linesPerPage = Math.floor(ch / 20);
  const r60 = paginateSections([{ page: basePage(), blocks: new Array(60).fill(null).map(() => para(linesPerPage, 20)) }]);
  ok(r60.pageCount === 60, `60-page deterministic layout (got ${r60.pageCount})`);
}

// 4. Explicit pageBreak, pageBreakBefore, keepWithNext, keepLines, widowControl
{
  const rExp = paginateSections([{ page: basePage(), blocks: [para(2), { kind: "pageBreak" }, para(2)] }]);
  ok(rExp.pageCount === 2 && rExp.pages[1].breakReason === "explicitPageBreak", "explicit page break creates page 2");

  const rBefore = paginateSections([{ page: basePage(), blocks: [para(2), para(2, 20, { pageBreakBefore: true })] }]);
  ok(rBefore.pageCount === 2 && rBefore.pages[1].breakReason === "pageBreakBefore", "pageBreakBefore creates page 2");

  const ch = geometryPx(basePage()).ch;
  const fillerH = ch - 45;
  const rKeep = paginateSections([{ page: basePage(), blocks: [para(1, fillerH), para(1, 24, { keepWithNext: true }), para(3, 20)] }]);
  ok(rKeep.pageCount === 2 && rKeep.pages[1].breakReason === "keepWithNext", "keepWithNext moves heading + next block together to page 2");

  const rKeepLines = paginateSections([{ page: basePage(), blocks: [para(1, ch - 40), para(4, 20, { keepLines: true })] }]);
  ok(rKeepLines.pageCount === 2 && rKeepLines.pages[1].items.length === 1 && rKeepLines.pages[1].items[0].lineStart === 0 && rKeepLines.pages[1].items[0].lineEnd === 4, "keepLines moves full paragraph to next page without splitting");

  // Widow control: leave only 1 line left over when splitting a 4-line paragraph -> pull 2 lines to next page
  const rWidow = paginateSections([{ page: basePage(), blocks: [para(1, ch - 65), para(4, 20, { widowControl: true })] }]);
  ok(rWidow.pageCount === 2, "widowControl splits onto 2 pages");
  const p0Last = rWidow.pages[0].items[rWidow.pages[0].items.length - 1];
  const p1First = rWidow.pages[1].items[0];
  ok((p0Last.lineEnd! - p0Last.lineStart!) >= 2 && (p1First.lineEnd! - p1First.lineStart!) >= 2, `widowControl keeps >=2 lines on both sides (${p0Last.lineStart}..${p0Last.lineEnd} / ${p1First.lineStart}..${p1First.lineEnd})`);
}

// 5. Multi-section mixed orientation, even/odd padding, section page numbering restart
{
  const rSec = paginateSections([
    { page: basePage({ landscape: false, titlePg: true }), blocks: [para(2)] },
    { page: basePage({ landscape: true }), breakKind: "oddPage", pageNumStart: 1, blocks: [para(2)] },
    { page: basePage({ landscape: false }), breakKind: "evenPage", blocks: [para(2)] },
  ]);
  // Page 1: sec0 (portrait, first). Next odd is page 3 -> page 2 is oddPagePad (sec0). Page 3: sec1 (landscape, sectionPageNumber=1). Page 4: sec2 (portrait, even).
  ok(rSec.pageCount === 4, `multi-section with oddPage pad produces 4 pages (got ${rSec.pageCount})`);
  ok(rSec.pages[0].headerFooterSlot === "first" && !rSec.pages[0].landscape, "sec0 page 1 is portrait with 'first' HF slot");
  ok(rSec.pages[1].breakReason === "oddPagePad", "page 2 is oddPagePad");
  ok(rSec.pages[2].landscape && rSec.pages[2].sectionIndex === 1 && rSec.pages[2].sectionPageNumber === 1, "sec1 page 3 is landscape with restarted sectionPageNumber=1");
  ok(!rSec.pages[3].landscape && rSec.pages[3].sectionIndex === 2, "sec2 page 4 is portrait");
}

// 6. Table splitting with repeating header row
{
  const rows = [
    { heightPx: 30, isHeader: true },
    ...new Array(40).fill(null).map(() => ({ heightPx: 32 })),
  ];
  const rTbl = paginateSections([{ page: basePage(), blocks: [{ kind: "table", rows }] }]);
  ok(rTbl.pageCount >= 2, `tall table splits across pages (${rTbl.pageCount})`);
  ok(rTbl.pages[0].items[0].repeatedTableHeader === false, "table page 1 does not repeat header");
  ok(rTbl.pages[1].items[0].repeatedTableHeader === true, "table page 2 repeats header row");
}

// 7. Footnote height reservation pushes content when needed
{
  const ch = geometryPx(basePage()).ch;
  const rFn = paginateSections([{ page: basePage(), blocks: [para(1, ch - 40), para(1, 24, { footnoteIds: ["1"], footnoteHeightPx: 60 })] }]);
  ok(rFn.pageCount === 2 && rFn.pages[1].footnoteHeightPx >= 60, "footnote reservation moves paragraph+footnote to next page");
}

// 8. Header/footer slot resolution
{
  const hf: HFState = { header: "DEF-H", footer: "DEF-F", firstHeader: "FIRST-H", firstFooter: "FIRST-F", evenHeader: "EVEN-H", evenFooter: "EVEN-F" };
  const pg = basePage({ titlePg: true, evenOddHeaders: true });
  const s1 = hfForPage(hf, pg, 1, 1);
  const s2 = hfForPage(hf, pg, 2, 2);
  const s3 = hfForPage(hf, pg, 3, 3);
  ok(s1.slot === "first" && s1.header === "FIRST-H" && s1.footer === "FIRST-F", "hfForPage resolves first slot");
  ok(s2.slot === "even" && s2.header === "EVEN-H" && s2.footer === "EVEN-F", "hfForPage resolves even slot");
  ok(s3.slot === "default" && s3.header === "DEF-H" && s3.footer === "DEF-F", "hfForPage resolves default slot");

  const fallback = hfForPage({ header: "D-H", footer: "D-F" }, basePage({ evenOddHeaders: true }), 2, 2);
  ok(fallback.header === "D-H" && fallback.footer === "D-F", "hfForPage falls back to default when even variant missing");
}

// 9. Per-document isolated version history (in-memory Storage mock)
{
  const mem = new Map<string, string>();
  const store = {
    get length() { return mem.size; },
    key(i: number) { return Array.from(mem.keys())[i] ?? null; },
    getItem(k: string) { return mem.get(k) ?? null; },
    setItem(k: string, v: string) { mem.set(k, v); },
    removeItem(k: string) { mem.delete(k); },
  };
  const kA = historyKeyFor("docA", "C:\\Docs\\Alpha.docx");
  const kB = historyKeyFor("docB", "C:\\Docs\\Beta.docx");
  const kU1 = historyKeyFor("u1", null);
  const kU2 = historyKeyFor("u2", null);
  ok(kA !== kB && kU1 !== kU2, "historyKeyFor isolates different documents and untitled drafts");
  ok(kA === historyKeyFor("docA2", "c:\\docs\\alpha.docx"), "historyKeyFor normalizes Windows path case");

  const snap = (title: string, html: string): DocSnapshot => ({
    v: 1, html, title, comments: [], hf: { header: "H-" + title, footer: "F-" + title }, page: basePage(), props: { title, author: "", subject: "", keywords: "", description: "", category: "" }, path: null,
  });

  for (let i = 1; i <= 15; i++) versionStore.push(kA, snap("Alpha", `<p>v${i}</p>`), i, store);
  versionStore.push(kB, snap("Beta", "<p>beta</p>"), 1, store);

  const lA = versionStore.list(kA, store);
  const lB = versionStore.list(kB, store);
  ok(lA.length === 12, `versionStore caps per-document history at 12 (got ${lA.length})`);
  ok(lA[0].snap.html === "<p>v15</p>" && lA[0].snap.hf.header === "H-Alpha", "versionStore stores full DocSnapshot newest-first");
  ok(lB.length === 1 && lB[0].snap.html === "<p>beta</p>", "versionStore isolates Beta history from Alpha");

  versionStore.clear(kA, store);
  ok(versionStore.list(kA, store).length === 0 && versionStore.list(kB, store).length === 1, "clear removes only targeted document history");

  versionStore.clearAll(store);
  ok(versionStore.list(kB, store).length === 0, "clearAll removes all document histories");
}

assert.equal(fail, 0, `${fail} failed`);
console.log(`Pagination & session test: ${checks} checks, 0 failures`);
