/* Deterministic page layout / pagination engine (mirrors auraword-core::layout).
 * Replaces naive Math.ceil(totalHeight / pageHeight) with real block/line/table/section/footnote layout. */
import { CM, pageCmOf, type HFState, type PageSettings, type SectionBreakKind } from "./types";
import { getSecBrks, getSectionPage } from "./sections";

export type BreakReason =
  | "start"
  | "overflow"
  | "explicitPageBreak"
  | "pageBreakBefore"
  | "sectionBreak"
  | "evenPagePad"
  | "oddPagePad"
  | "keepWithNext";

export type HeaderFooterSlot = "default" | "first" | "even";

export interface LayoutBlock {
  kind: "paragraph" | "table" | "pageBreak" | "sectionBreak" | "image" | "shape" | "smartart" | "equation" | "opaque";
  heightPx?: number;
  lineHeightsPx?: number[];
  spaceBeforePx?: number;
  spaceAfterPx?: number;
  widowControl?: boolean;
  keepWithNext?: boolean;
  keepLines?: boolean;
  pageBreakBefore?: boolean;
  breakKind?: SectionBreakKind;
  rows?: { heightPx: number; isHeader?: boolean; cantSplit?: boolean }[];
  footnoteHeightPx?: number;
  footnoteIds?: string[];
}

export interface LayoutSectionInput {
  page: PageSettings;
  breakKind?: SectionBreakKind;
  pageNumStart?: number;
  blocks: LayoutBlock[];
}

export interface PlacedItem {
  blockIndex: number;
  blockKind: LayoutBlock["kind"];
  yOffsetPx: number;
  heightPx: number;
  lineStart?: number;
  lineEnd?: number;
  rowStart?: number;
  rowEnd?: number;
  repeatedTableHeader?: boolean;
}

export interface LayoutPage {
  pageNumber: number;
  sectionIndex: number;
  sectionPageNumber: number;
  sectionPageCount: number;
  pageWidthPx: number;
  pageHeightPx: number;
  contentWidthPx: number;
  contentHeightPx: number;
  landscape: boolean;
  headerFooterSlot: HeaderFooterSlot;
  breakReason: BreakReason;
  usedHeightPx: number;
  footnoteHeightPx: number;
  items: PlacedItem[];
}

export interface ZoomScrollAnchor {
  docX: number;
  docY: number;
  anchorOffsetX: number;
  anchorOffsetY: number;
  atTop: boolean;
}

/** Capture the unscaled document coordinates currently pinned beneath a viewport anchor point. */
export function captureZoomAnchor(opts: {
  scrollTop: number;
  scrollLeft: number;
  clientWidth: number;
  clientHeight: number;
  outerTop: number;
  outerLeft: number;
  scale: number;
  anchorOffsetX?: number;
  anchorOffsetY?: number;
}): ZoomScrollAnchor {
  const s = opts.scale > 0.01 ? opts.scale : 1;
  const atTop = opts.scrollTop <= 1;
  const anchorOffsetX =
    opts.anchorOffsetX !== undefined
      ? Math.max(0, Math.min(opts.clientWidth, opts.anchorOffsetX))
      : opts.clientWidth / 2;
  const anchorOffsetY = atTop
    ? 0
    : opts.anchorOffsetY !== undefined
      ? Math.max(0, Math.min(opts.clientHeight, opts.anchorOffsetY))
      : opts.clientHeight / 2;
  return {
    docX: (opts.scrollLeft + anchorOffsetX - opts.outerLeft) / s,
    docY: (opts.scrollTop + anchorOffsetY - opts.outerTop) / s,
    anchorOffsetX,
    anchorOffsetY,
    atTop,
  };
}

/** Compute clamped scrollTop/scrollLeft after zoom changes so the anchored document point stays stationary. */
export function restoreZoomScroll(opts: {
  anchor: ZoomScrollAnchor;
  outerTop: number;
  outerLeft: number;
  scale: number;
  clientWidth: number;
  clientHeight: number;
  scrollWidth: number;
  scrollHeight: number;
}): { scrollTop: number; scrollLeft: number } {
  const s = opts.scale > 0.01 ? opts.scale : 1;
  const maxTop = Math.max(0, opts.scrollHeight - opts.clientHeight);
  const maxLeft = Math.max(0, opts.scrollWidth - opts.clientWidth);
  const rawTop = opts.anchor.atTop ? 0 : opts.outerTop + opts.anchor.docY * s - opts.anchor.anchorOffsetY;
  const rawLeft = opts.outerLeft + opts.anchor.docX * s - opts.anchor.anchorOffsetX;
  return {
    scrollTop: Math.max(0, Math.min(maxTop, rawTop)),
    scrollLeft: Math.max(0, Math.min(maxLeft, rawLeft)),
  };
}

export interface LayoutResult {
  pageCount: number;
  pages: LayoutPage[];
  sectionPageCounts: number[];
}

export function geometryPx(page: PageSettings): { pw: number; ph: number; cw: number; ch: number } {
  const [wCm, hCm] = pageCmOf(page);
  const pw = Math.max(76, (page.landscape ? hCm : wCm) * CM);
  const ph = Math.max(76, (page.landscape ? wCm : hCm) * CM);
  const cw = Math.max(24, pw - (Math.max(0, page.margins.l) + Math.max(0, page.margins.r) + Math.max(0, page.gutter ?? 0)) * CM);
  const ch = Math.max(24, ph - (Math.max(0, page.margins.t) + Math.max(0, page.margins.b)) * CM);
  return { pw, ph, cw, ch };
}

function hfSlot(sectionPageNum: number, globalPageNum: number, page: PageSettings): HeaderFooterSlot {
  if (page.titlePg && sectionPageNum === 1) return "first";
  if (page.evenOddHeaders && globalPageNum % 2 === 0) return "even";
  return "default";
}

export function hfForPage(hf: HFState, page: PageSettings, sectionPageNum: number, globalPageNum: number): { header: string; footer: string; slot: HeaderFooterSlot } {
  const slot = hfSlot(sectionPageNum, globalPageNum, page);
  if (slot === "first") {
    return { header: hf.firstHeader ?? "", footer: hf.firstFooter ?? "", slot };
  }
  if (slot === "even") {
    return { header: hf.evenHeader ?? hf.header, footer: hf.evenFooter ?? hf.footer, slot };
  }
  return { header: hf.header, footer: hf.footer, slot };
}

function blockMinHeight(blk: LayoutBlock): number {
  if (blk.kind === "paragraph") {
    const lines = blk.lineHeightsPx?.length ? blk.lineHeightsPx : [blk.heightPx ?? 20];
    return (blk.spaceBeforePx ?? 0) + lines[0] + (lines.length > 1 ? lines[1] : 0);
  }
  if (blk.kind === "table") return blk.rows?.[0]?.heightPx ?? 24;
  if (blk.kind === "pageBreak" || blk.kind === "sectionBreak") return 0;
  return Math.max(12, blk.heightPx ?? 20);
}

/** Pure deterministic pagination across sections, breaks, keep-with-next, widow/orphan, tables, and footnotes. */
export function paginateSections(sectionsInput: LayoutSectionInput[]): LayoutResult {
  const sections: LayoutSectionInput[] = sectionsInput.length ? sectionsInput : [{ page: { size: "A4", landscape: false, margins: { t: 2.54, r: 2.54, b: 2.54, l: 2.54 }, columns: 1, color: "#fff", borders: false, lineNumbers: false }, blocks: [] }];
  const pages: LayoutPage[] = [];

  for (let secIdx = 0; secIdx < sections.length; secIdx++) {
    const sec = sections[secIdx];
    const g = geometryPx(sec.page);
    let secPageNum = Math.max(1, sec.pageNumStart ?? 1);

    const makePage = (num: number, sIdx: number, sPn: number, geom: { pw: number; ph: number; cw: number; ch: number }, pgConf: PageSettings, reason: BreakReason): LayoutPage => ({
      pageNumber: num,
      sectionIndex: sIdx,
      sectionPageNumber: sPn,
      sectionPageCount: 1,
      pageWidthPx: geom.pw,
      pageHeightPx: geom.ph,
      contentWidthPx: geom.cw,
      contentHeightPx: geom.ch,
      landscape: pgConf.landscape,
      headerFooterSlot: hfSlot(sPn, num, pgConf),
      breakReason: reason,
      usedHeightPx: 0,
      footnoteHeightPx: 0,
      items: [],
    });

    if (secIdx === 0) {
      pages.push(makePage(1, secIdx, secPageNum, g, sec.page, "start"));
    } else {
      const prev = pages[pages.length - 1];
      const sameSize = Math.abs(prev.pageWidthPx - g.pw) < 1 && Math.abs(prev.pageHeightPx - g.ph) < 1;
      if (!(sec.breakKind === "continuous" && sameSize)) {
        let nextNum = pages.length + 1;
        if (sec.breakKind === "evenPage" && nextNum % 2 === 1) {
          pages.push(makePage(nextNum, secIdx - 1, prev.sectionPageNumber + 1, { pw: prev.pageWidthPx, ph: prev.pageHeightPx, cw: prev.contentWidthPx, ch: prev.contentHeightPx }, sections[secIdx - 1].page, "evenPagePad"));
          nextNum++;
        } else if (sec.breakKind === "oddPage" && nextNum % 2 === 0) {
          pages.push(makePage(nextNum, secIdx - 1, prev.sectionPageNumber + 1, { pw: prev.pageWidthPx, ph: prev.pageHeightPx, cw: prev.contentWidthPx, ch: prev.contentHeightPx }, sections[secIdx - 1].page, "oddPagePad"));
          nextNum++;
        }
        pages.push(makePage(nextNum, secIdx, secPageNum, g, sec.page, "sectionBreak"));
      }
    }

    const pushPage = (reason: BreakReason) => {
      secPageNum++;
      pages.push(makePage(pages.length + 1, secIdx, secPageNum, g, sec.page, reason));
    };

    const cur = () => pages[pages.length - 1];
    const fnSeen = new Set<string>();

    const reserveFn = (blk: LayoutBlock): number => {
      const h = blk.footnoteHeightPx ?? 0;
      if (h <= 0) return 0;
      const ids = blk.footnoteIds ?? [];
      if (ids.length && ids.every((id) => fnSeen.has(id))) return 0;
      return h + (cur().footnoteHeightPx === 0 ? 14 : 0);
    };
    const commitFn = (blk: LayoutBlock) => {
      const add = reserveFn(blk);
      if (add > 0) {
        cur().footnoteHeightPx += add;
        for (const id of blk.footnoteIds ?? []) fnSeen.add(id);
      }
    };

    for (let bi = 0; bi < sec.blocks.length; bi++) {
      const blk = sec.blocks[bi];
      if (blk.kind === "pageBreak") {
        pushPage("explicitPageBreak");
        continue;
      }
      if (blk.kind === "sectionBreak") continue;

      if (blk.kind === "paragraph") {
        if (blk.pageBreakBefore && cur().items.length > 0) pushPage("pageBreakBefore");
        const lines = blk.lineHeightsPx?.length ? blk.lineHeightsPx.map((h) => Math.max(8, h)) : [Math.max(12, blk.heightPx ?? 20)];
        const before = Math.max(0, blk.spaceBeforePx ?? 0);
        const after = Math.max(0, blk.spaceAfterPx ?? 0);
        const totalH = before + lines.reduce((a, b) => a + b, 0) + after;

        const fnAdd = reserveFn(blk);
        const nextMin = blk.keepWithNext && bi + 1 < sec.blocks.length ? Math.min(blockMinHeight(sec.blocks[bi + 1]), g.ch * 0.4) : 0;
        const avail = Math.max(0, cur().contentHeightPx - cur().usedHeightPx - cur().footnoteHeightPx - fnAdd);
        if (blk.keepWithNext && totalH + nextMin > avail && cur().items.length > 0) {
          pushPage("keepWithNext");
        }

        const availNow = Math.max(0, cur().contentHeightPx - cur().usedHeightPx - cur().footnoteHeightPx - reserveFn(blk));
        if (totalH <= availNow) {
          commitFn(blk);
          cur().items.push({ blockIndex: bi, blockKind: "paragraph", yOffsetPx: cur().usedHeightPx, heightPx: totalH, lineStart: 0, lineEnd: lines.length });
          cur().usedHeightPx += totalH;
        } else if (blk.keepLines || lines.length <= 2) {
          if (cur().items.length > 0) pushPage("overflow");
          commitFn(blk);
          cur().items.push({ blockIndex: bi, blockKind: "paragraph", yOffsetPx: cur().usedHeightPx, heightPx: totalH, lineStart: 0, lineEnd: lines.length });
          cur().usedHeightPx += totalH;
        } else {
          const widowMin = blk.widowControl !== false && lines.length >= 4 ? 2 : 1;
          let li = 0;
          while (li < lines.length) {
            const firstChunk = li === 0;
            const padTop = firstChunk ? before : 0;
            const chunkAvail = Math.max(0, cur().contentHeightPx - cur().usedHeightPx - cur().footnoteHeightPx - (firstChunk ? reserveFn(blk) : 0));
            let used = padTop;
            let take = 0;
            while (li + take < lines.length) {
              const lh = lines[li + take];
              if (used + lh <= chunkAvail || (take === 0 && cur().items.length === 0)) {
                used += lh;
                take++;
              } else break;
            }
            const rem = lines.length - (li + take);
            if (take < widowMin && cur().items.length > 0) {
              pushPage("overflow");
              continue;
            }
            if (rem > 0 && rem < widowMin && take > widowMin) {
              take -= widowMin - rem;
              used = padTop + lines.slice(li, li + take).reduce((a, b) => a + b, 0);
            }
            if (take === 0) {
              pushPage("overflow");
              continue;
            }
            const isLast = li + take >= lines.length;
            const ch = used + (isLast ? after : 0);
            if (firstChunk) commitFn(blk);
            cur().items.push({ blockIndex: bi, blockKind: "paragraph", yOffsetPx: cur().usedHeightPx, heightPx: ch, lineStart: li, lineEnd: li + take });
            cur().usedHeightPx += ch;
            li += take;
            if (li < lines.length) pushPage("overflow");
          }
        }
        continue;
      }

      if (blk.kind === "table") {
        const rows = blk.rows ?? [];
        if (!rows.length) continue;
        let hdrCount = 0;
        let hdrH = 0;
        while (hdrCount < rows.length && rows[hdrCount].isHeader) {
          hdrH += Math.max(20, rows[hdrCount].heightPx);
          hdrCount++;
        }
        let rIdx = 0;
        let cont = false;
        while (rIdx < rows.length) {
          const repHdr = cont && hdrCount > 0 ? hdrH : 0;
          let avail = Math.max(0, cur().contentHeightPx - cur().usedHeightPx - cur().footnoteHeightPx);
          if (repHdr + Math.max(20, rows[rIdx].heightPx) > avail && cur().items.length > 0) {
            pushPage("overflow");
            avail = cur().contentHeightPx;
          }
          let used = repHdr;
          const start = rIdx;
          while (rIdx < rows.length) {
            const rh = Math.max(20, rows[rIdx].heightPx);
            if (used + rh <= avail || rIdx === start) {
              used += rh;
              rIdx++;
            } else break;
          }
          cur().items.push({ blockIndex: bi, blockKind: "table", yOffsetPx: cur().usedHeightPx, heightPx: used, rowStart: start, rowEnd: rIdx, repeatedTableHeader: cont && hdrCount > 0 });
          cur().usedHeightPx += used;
          if (rIdx < rows.length) {
            cont = true;
            pushPage("overflow");
          }
        }
        continue;
      }

      const h = Math.max(12, blk.heightPx ?? 20);
      const avail = Math.max(0, cur().contentHeightPx - cur().usedHeightPx - cur().footnoteHeightPx);
      if (h > avail && cur().items.length > 0) pushPage("overflow");
      cur().items.push({ blockIndex: bi, blockKind: blk.kind, yOffsetPx: cur().usedHeightPx, heightPx: h });
      cur().usedHeightPx += h;
    }
  }

  const sectionPageCounts = new Array(sections.length).fill(0);
  for (const p of pages) sectionPageCounts[p.sectionIndex]++;
  for (const p of pages) p.sectionPageCount = sectionPageCounts[p.sectionIndex];

  return { pageCount: pages.length, pages, sectionPageCounts };
}

/** Compute the cumulative CSS scale factor (from ancestor transforms and numeric zoom) applied to an element. */
export function getEffectiveScale(el: Element | null): { sx: number; sy: number } {
  let sx = 1;
  let sy = 1;
  if (typeof getComputedStyle !== "function") return { sx, sy };
  let cur: Element | null = el;
  while (cur) {
    const cs = getComputedStyle(cur);
    const tf = cs?.transform;
    if (tf && tf !== "none") {
      const m2 = /^matrix\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^,]+),/.exec(tf);
      if (m2) {
        const a = parseFloat(m2[1]) || 0;
        const b = parseFloat(m2[2]) || 0;
        const c = parseFloat(m2[3]) || 0;
        const d = parseFloat(m2[4]) || 0;
        const msx = Math.hypot(a, b);
        const msy = Math.hypot(c, d);
        if (msx > 0.01) sx *= msx;
        if (msy > 0.01) sy *= msy;
      } else {
        const m3 = /^matrix3d\(([^)]+)\)/.exec(tf);
        if (m3) {
          const v = m3[1].split(",").map((n) => parseFloat(n.trim()) || 0);
          if (v.length >= 16) {
            const msx = Math.hypot(v[0], v[1], v[2]);
            const msy = Math.hypot(v[4], v[5], v[6]);
            if (msx > 0.01) sx *= msx;
            if (msy > 0.01) sy *= msy;
          }
        } else {
          const sc = /^scale\(\s*([^,)]+)(?:,\s*([^)]+))?\s*\)/.exec(tf);
          if (sc) {
            const ssx = Math.abs(parseFloat(sc[1]) || 0);
            const ssy = Math.abs(sc[2] !== undefined ? parseFloat(sc[2]) || 0 : ssx);
            if (ssx > 0.01) sx *= ssx;
            if (ssy > 0.01) sy *= ssy;
          }
          const scx = /^scaleX\(\s*([^)]+)\s*\)/.exec(tf);
          if (scx) {
            const ssx = Math.abs(parseFloat(scx[1]) || 0);
            if (ssx > 0.01) sx *= ssx;
          }
          const scy = /^scaleY\(\s*([^)]+)\s*\)/.exec(tf);
          if (scy) {
            const ssy = Math.abs(parseFloat(scy[1]) || 0);
            if (ssy > 0.01) sy *= ssy;
          }
        }
      }
    }
    const zRaw = (cs as CSSStyleDeclaration & { zoom?: string })?.zoom;
    if (zRaw && zRaw !== "normal" && zRaw !== "reset") {
      const zNum = zRaw.endsWith("%") ? parseFloat(zRaw) / 100 : parseFloat(zRaw);
      if (Number.isFinite(zNum) && zNum > 0.01 && Math.abs(zNum - 1) > 1e-4) {
        sx *= zNum;
        sy *= zNum;
      }
    }
    cur = cur.parentElement;
  }
  return { sx: sx > 0.01 ? sx : 1, sy: sy > 0.01 ? sy : 1 };
}

/** Return an element's layout height in untransformed CSS pixels (immune to ancestor transform/zoom). */
export function unscaledHeight(el: HTMLElement, sy?: number): number {
  const scaleY = sy ?? getEffectiveScale(el).sy;
  const rH = el.getBoundingClientRect ? el.getBoundingClientRect().height : 0;
  if (rH > 0) return rH / scaleY;
  return el.offsetHeight || 0;
}

/** Return an element's layout width in untransformed CSS pixels (immune to ancestor transform/zoom). */
export function unscaledWidth(el: HTMLElement, sx?: number): number {
  const scaleX = sx ?? getEffectiveScale(el).sx;
  const rW = el.getBoundingClientRect ? el.getBoundingClientRect().width : 0;
  if (rW > 0) return rW / scaleX;
  return el.offsetWidth || 0;
}

/** Measure actual visual line heights of a block in untransformed CSS pixels using DOM Range.getClientRects(). */
export function measureLineHeights(el: HTMLElement, scaleY?: number): number[] {
  const sy = scaleY ?? getEffectiveScale(el).sy;
  const cs = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
  const rawH = Math.max(12, unscaledHeight(el, sy) || 20);
  const pt = cs ? parseFloat(cs.paddingTop) || 0 : 0;
  const pb = cs ? parseFloat(cs.paddingBottom) || 0 : 0;
  const innerH = Math.max(12, rawH - pt - pb);
  const lh = cs ? parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 14.67) * 1.25 : 20;

  if (typeof document !== "undefined" && typeof document.createRange === "function") {
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = Array.from(range.getClientRects())
        .map((r) => ({ top: r.top / sy, bottom: r.bottom / sy, height: r.height / sy, width: r.width }))
        .filter((r) => r.height > 1 && r.width >= 0);
      if (rects.length > 0) {
        // Group client rects belonging to the same visual line by vertical center / top band
        const bands: { top: number; bottom: number }[] = [];
        for (const r of rects) {
          const mid = r.top + r.height / 2;
          const match = bands.find((b) => mid >= b.top - 3 && mid <= b.bottom + 3);
          if (match) {
            match.top = Math.min(match.top, r.top);
            match.bottom = Math.max(match.bottom, r.bottom);
          } else {
            bands.push({ top: r.top, bottom: r.bottom });
          }
        }
        if (bands.length > 0) {
          bands.sort((a, b) => a.top - b.top);
          const heights = bands.map((b, idx) => {
            if (idx < bands.length - 1) {
              const step = bands[idx + 1].top - b.top;
              return Math.max(10, step > 0 && step < lh * 3 ? step : Math.max(b.bottom - b.top, lh));
            }
            return Math.max(10, b.bottom - b.top);
          });
          return heights;
        }
      }
    } catch { /* fallback below */ }
  }

  const lineCount = Math.max(1, Math.round(innerH / Math.max(10, lh)));
  return new Array(lineCount).fill(innerH / lineCount);
}

export interface CaretLocation {
  pageNumber: number;
  sectionIndex: number;
  lineNumber: number;
}

/** Determine the exact 1-based pageNumber, sectionIndex, and lineNumber for the current selection caret. */
export function pageOfCaret(root: HTMLElement, layout: LayoutResult): CaretLocation {
  const fallback: CaretLocation = { pageNumber: 1, sectionIndex: 0, lineNumber: 1 };
  if (typeof window === "undefined" || !layout.pages.length) return fallback;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || !root.contains(sel.anchorNode)) return fallback;

  // Map anchor node to its top-level element inside `root`
  let top: Node | null = sel.anchorNode;
  while (top && top.parentNode !== root) top = top.parentNode;
  if (!top) return fallback;

  const children = Array.from(root.children);
  let secIdx = 0;
  let bi = 0;
  for (const ch of children) {
    const el = ch as HTMLElement;
    const tag = el.tagName?.toLowerCase();
    if (!tag || el.classList.contains("fn-area") || el.classList.contains("en-area")) continue;
    if (el === top) break;
    if (el.classList.contains("secbrk")) {
      secIdx++;
      bi = 0;
      continue;
    }
    bi++;
  }

  // Estimate line offset within block using normalized (unscaled) caret rect
  let lineInBlock = 0;
  try {
    const sy = getEffectiveScale(root).sy;
    const r = sel.getRangeAt(0).getBoundingClientRect();
    const el = top as HTMLElement;
    const rH = r.height / sy;
    const rTop = r.top / sy;
    if (rH > 0 && el.getBoundingClientRect) {
      const erTop = el.getBoundingClientRect().top / sy;
      const lines = measureLineHeights(el, sy);
      let acc = erTop;
      for (let i = 0; i < lines.length; i++) {
        if (rTop < acc + lines[i] * 0.85) { lineInBlock = i; break; }
        acc += lines[i];
        lineInBlock = i;
      }
    }
  } catch { /* ignore */ }

  // Find exact LayoutPage matching (secIdx, bi, lineInBlock)
  let foundPage: LayoutPage | undefined;
  for (const p of layout.pages) {
    if (p.sectionIndex !== secIdx) continue;
    for (const item of p.items) {
      if (item.blockIndex === bi) {
        if (item.lineStart !== undefined && item.lineEnd !== undefined) {
          if (lineInBlock >= item.lineStart && lineInBlock < item.lineEnd) {
            foundPage = p;
            break;
          }
        } else {
          foundPage = p;
          break;
        }
      }
    }
    if (foundPage) break;
  }
  if (!foundPage) {
    foundPage = layout.pages.find((p) => p.sectionIndex === secIdx) ?? layout.pages[0];
  }

  // Compute approximate 1-based line number on that page
  let lineNumber = lineInBlock + 1;
  for (const item of foundPage.items) {
    if (item.blockIndex < bi) {
      if (item.lineStart !== undefined && item.lineEnd !== undefined) lineNumber += item.lineEnd - item.lineStart;
      else lineNumber += 1;
    }
  }
  return { pageNumber: foundPage.pageNumber, sectionIndex: foundPage.sectionIndex, lineNumber: Math.max(1, lineNumber) };
}

/** Measure live editor DOM blocks and run deterministic pagination with per-section page settings. */
export function paginateEditorDOM(root: HTMLElement, page: PageSettings): LayoutResult {
  const sections: LayoutSectionInput[] = [];
  const brks = getSecBrks(root);
  let secIdx = 0;
  let current: LayoutSectionInput = {
    page: getSectionPage(root, page, 0),
    pageNumStart: getSectionPage(root, page, 0).pageNumStart,
    blocks: [],
  };

  const scaleY = getEffectiveScale(root).sy;
  const fnArea = root.querySelector<HTMLElement>(".fn-area");
  const fnCount = fnArea ? fnArea.querySelectorAll(".note-item").length : 0;
  const avgFnH = fnCount > 0 && fnArea ? Math.max(18, ((fnArea.offsetHeight || unscaledHeight(fnArea, scaleY)) - 14) / fnCount) : 0;

  for (const node of Array.from(root.children)) {
    const el = node as HTMLElement;
    const tag = el.tagName?.toLowerCase();
    if (!tag || el.classList.contains("fn-area") || el.classList.contains("en-area")) continue;

    if (el.classList.contains("pgbrk")) {
      current.blocks.push({ kind: "pageBreak" });
      continue;
    }
    if (el.classList.contains("secbrk")) {
      const bk = (el.getAttribute("data-break") || "nextPage") as SectionBreakKind;
      sections.push(current);
      secIdx++;
      const nextPg = getSectionPage(root, page, Math.min(secIdx, brks.length));
      current = { page: nextPg, breakKind: bk, pageNumStart: nextPg.pageNumStart, blocks: [] };
      continue;
    }
    if (tag === "table") {
      const rows = Array.from(el.querySelectorAll(":scope > tr, :scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr")) as HTMLTableRowElement[];
      current.blocks.push({
        kind: "table",
        rows: rows.map((tr) => ({
          heightPx: Math.max(20, unscaledHeight(tr, scaleY) || 24),
          isHeader: tr.parentElement?.tagName.toLowerCase() === "thead",
          cantSplit: tr.style.breakInside === "avoid" || tr.style.pageBreakInside === "avoid" || tr.getAttribute("data-cant-split") === "1",
        })),
      });
      continue;
    }
    if (el.classList.contains("smartart")) {
      const csS = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
      const smt = csS ? (parseFloat(csS.marginTop) || 0) + (parseFloat(csS.marginBottom) || 0) : 0;
      const wrapS = el.getAttribute("data-wrap") || "inline";
      if (wrapS === "front" || wrapS === "behind") continue;
      current.blocks.push({ kind: "smartart", heightPx: Math.max(40, (el.offsetHeight || unscaledHeight(el, scaleY)) + smt) });
      continue;
    }
    if (el.classList.contains("aw-shape") || el.classList.contains("textbox")) {
      const wrapS = el.getAttribute("data-wrap") || (el.classList.contains("textbox") ? "inline" : "front");
      if (el.classList.contains("aw-shape") && (wrapS === "front" || wrapS === "behind")) continue;
      const csS = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
      const smt = csS ? (parseFloat(csS.marginTop) || 0) + (parseFloat(csS.marginBottom) || 0) : 0;
      current.blocks.push({ kind: "shape", heightPx: Math.max(24, (el.offsetHeight || unscaledHeight(el, scaleY)) + smt) });
      continue;
    }
    const cs = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
    const mt = cs ? parseFloat(cs.marginTop) || 0 : 0;
    const mb = cs ? parseFloat(cs.marginBottom) || 0 : 0;
    const lineHeightsPx = measureLineHeights(el, scaleY);
    const fnRefs = Array.from(el.querySelectorAll("sup.fnref")).map((s, idx) => s.textContent?.trim() || `${current.blocks.length}-${idx}`);
    current.blocks.push({
      kind: "paragraph",
      lineHeightsPx,
      spaceBeforePx: mt,
      spaceAfterPx: mb,
      widowControl: el.getAttribute("data-widow") !== "0",
      keepWithNext: /^h[1-6]$/.test(tag) || el.style.pageBreakAfter === "avoid" || el.style.breakAfter === "avoid",
      keepLines: el.style.pageBreakInside === "avoid" || el.style.breakInside === "avoid",
      pageBreakBefore: el.style.pageBreakBefore === "always" || el.style.breakBefore === "page",
      footnoteIds: fnRefs,
      footnoteHeightPx: fnRefs.length * avgFnH,
    });
  }

  sections.push(current);
  return paginateSections(sections);
}

/** Generate dynamic @page print CSS matching document dimensions, orientation, margins, gutter, and mirror margins. */
export function buildPrintPageCss(page: PageSettings): string {
  const [wCm, hCm] = pageCmOf(page);
  const w = page.landscape ? hCm : wCm;
  const h = page.landscape ? wCm : hCm;
  const m = page.margins;
  const gut = page.gutter ?? 0;
  const bg = page.color && !/^#?ffffff$/i.test(page.color) ? page.color : "#ffffff";
  const mirror = page.mirrorMargins
    ? ` @page :left { margin-left: ${m.r}cm; margin-right: ${m.l + gut}cm; } @page :right { margin-left: ${m.l + gut}cm; margin-right: ${m.r}cm; }`
    : "";
  return `@media print { @page { size: ${w}cm ${h}cm; margin: ${m.t}cm ${m.r}cm ${m.b}cm ${m.l + gut}cm; }${mirror} body, .page { background: ${bg} !important; } }`;
}

/* ---------------- Rust core IPC model builder ---------------- */
export interface RustDocumentPayload {
  schema_version: number;
  id: string;
  title: string;
  even_and_odd_headers: boolean;
  sections: {
    id: string;
    break_kind: SectionBreakKind;
    page: {
      size_name: string;
      width_cm: number;
      height_cm: number;
      landscape: boolean;
      margins: { top: number; right: number; bottom: number; left: number; header: number; footer: number; gutter: number };
      columns: number;
      color: string | null;
      borders: boolean;
      line_numbers: boolean;
    };
    headers_footers: {
      default_header: string;
      default_footer: string;
      title_pg: boolean;
      link_to_previous: boolean;
    };
    blocks: Record<string, unknown>[];
  }[];
  notes: { id: string; kind: "footnote" | "endnote"; text: string; measured_height_px: number }[];
}

/** Build a JSON payload conforming exactly to `auraword-core::model::Document` for Tauri `paginate_document`. */
export function buildRustDocumentModel(
  root: HTMLElement,
  page: PageSettings,
  meta: { id?: string; title?: string; header?: string; footer?: string } = {}
): RustDocumentPayload {
  const makePage = (pg: PageSettings) => {
    const [pwCm, phCm] = pageCmOf(pg);
    return {
      size_name: pg.size,
      width_cm: pwCm,
      height_cm: phCm,
      landscape: pg.landscape,
      margins: {
        top: pg.margins.t,
        right: pg.margins.r,
        bottom: pg.margins.b,
        left: pg.margins.l,
        header: pg.headerDistCm ?? 1.25,
        footer: pg.footerDistCm ?? 1.25,
        gutter: pg.gutter ?? 0,
      },
      columns: pg.columns,
      color: pg.color || null,
      borders: pg.borders,
      line_numbers: pg.lineNumbers,
    };
  };

  const scale = getEffectiveScale(root);
  const sections: RustDocumentPayload["sections"] = [];
  const brks = getSecBrks(root);
  let secIdx = 1;
  const pg0 = getSectionPage(root, page, 0);
  let current: RustDocumentPayload["sections"][number] = {
    id: `sec-${secIdx}`,
    break_kind: "nextPage",
    page: makePage(pg0),
    headers_footers: {
      default_header: meta.header ?? "",
      default_footer: meta.footer ?? "",
      title_pg: !!pg0.titlePg,
      link_to_previous: true,
    },
    blocks: [],
  };

  const notes: RustDocumentPayload["notes"] = [];
  const fnArea = root.querySelector<HTMLElement>(".fn-area");
  if (fnArea) {
    fnArea.querySelectorAll<HTMLElement>(".note-item").forEach((ni, i) => {
      const id = ni.getAttribute("data-id") || String(i + 1);
      notes.push({ id, kind: "footnote", text: ni.textContent ?? "", measured_height_px: Math.max(18, unscaledHeight(ni, scale.sy) || 20) });
    });
  }

  const csOf = (el: HTMLElement) => (typeof getComputedStyle === "function" ? getComputedStyle(el) : null);

  let bi = 0;
  for (const node of Array.from(root.children)) {
    const el = node as HTMLElement;
    const tag = el.tagName?.toLowerCase();
    if (!tag || el.classList.contains("fn-area") || el.classList.contains("en-area")) continue;

    if (el.classList.contains("pgbrk")) {
      current.blocks.push({ kind: "pageBreak" });
      continue;
    }
    if (el.classList.contains("secbrk")) {
      const bk = (el.getAttribute("data-break") || "nextPage") as SectionBreakKind;
      sections.push(current);
      secIdx++;
      const nextPg = getSectionPage(root, page, Math.min(secIdx - 1, brks.length));
      current = {
        id: `sec-${secIdx}`,
        break_kind: bk,
        page: makePage(nextPg),
        headers_footers: {
          default_header: meta.header ?? "",
          default_footer: meta.footer ?? "",
          title_pg: !!nextPg.titlePg,
          link_to_previous: el.getAttribute("data-sec-link") !== "0",
        },
        blocks: [],
      };
      continue;
    }
    if (tag === "table") {
      const rows = Array.from(el.querySelectorAll(":scope > tr, :scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr")) as HTMLTableRowElement[];
      current.blocks.push({
        kind: "table",
        id: `tbl-${++bi}`,
        rows: rows.map((tr) => ({
          height_px: Math.max(20, unscaledHeight(tr, scale.sy) || 24),
          cant_split: tr.style.breakInside === "avoid" || tr.style.pageBreakInside === "avoid" || tr.getAttribute("data-cant-split") === "1",
          is_header: tr.parentElement?.tagName.toLowerCase() === "thead",
          cells: Array.from(tr.cells).map((cell) => ({
            col_span: cell.colSpan || 1,
            row_span: cell.rowSpan || 1,
            text: cell.textContent ?? "",
          })),
        })),
      });
      continue;
    }
    if (el.classList.contains("smartart")) {
      const wrapS = el.getAttribute("data-wrap") || "inline";
      if (wrapS === "front" || wrapS === "behind") continue;
      const csS = csOf(el);
      const smt = csS ? (parseFloat(csS.marginTop) || 0) + (parseFloat(csS.marginBottom) || 0) : 0;
      let layoutId = el.getAttribute("data-layout") || "";
      if (!layoutId) {
        try {
          const parsed = JSON.parse(el.getAttribute("data-sa") || "null") as { layout?: string } | null;
          if (parsed?.layout) layoutId = parsed.layout;
        } catch { /* ignore */ }
      }
      current.blocks.push({
        kind: "smartArt",
        id: `sa-${++bi}`,
        layout_id: layoutId,
        width_px: Math.max(80, el.offsetWidth || unscaledWidth(el, scale.sx) || 480),
        height_px: Math.max(40, (el.offsetHeight || unscaledHeight(el, scale.sy) || 240) + smt),
      });
      continue;
    }
    if (el.classList.contains("aw-shape") || el.classList.contains("textbox")) {
      const wrapS = el.getAttribute("data-wrap") || (el.classList.contains("textbox") ? "inline" : "front");
      if (el.classList.contains("aw-shape") && (wrapS === "front" || wrapS === "behind")) continue;
      const csS = csOf(el);
      const smt = csS ? (parseFloat(csS.marginTop) || 0) + (parseFloat(csS.marginBottom) || 0) : 0;
      current.blocks.push({
        kind: "shape",
        id: `shp-${++bi}`,
        preset: el.getAttribute("data-prst") || el.getAttribute("data-kind") || "rect",
        width_px: Math.max(24, el.offsetWidth || unscaledWidth(el, scale.sx) || 120),
        height_px: Math.max(24, (el.offsetHeight || unscaledHeight(el, scale.sy) || 40) + smt),
        is_textbox: el.classList.contains("textbox"),
        text: el.textContent ?? "",
      });
      continue;
    }
    if (tag === "img") {
      current.blocks.push({
        kind: "image",
        id: `img-${++bi}`,
        width_px: Math.max(20, el.offsetWidth || unscaledWidth(el, scale.sx) || 120),
        height_px: Math.max(20, el.offsetHeight || unscaledHeight(el, scale.sy) || 80),
        alt: el.getAttribute("alt") || "",
        wrap: "inline",
      });
      continue;
    }

    const cs = csOf(el);
    const mtPt = (cs ? parseFloat(cs.marginTop) || 0 : 0) * 0.75;
    const mbPt = (cs ? parseFloat(cs.marginBottom) || 0 : 0) * 0.75;
    const lineHeightsPx = measureLineHeights(el, scale.sy);
    const rawH = Math.max(12, lineHeightsPx.reduce((a, b) => a + b, 0));
    const fnRefs = Array.from(el.querySelectorAll("sup.fnref")).map((s, idx) => s.textContent?.trim() || `${bi}-${idx}`);
    const hMatch = /^h([1-6])$/.exec(tag);
    current.blocks.push({
      kind: "paragraph",
      id: `p-${++bi}`,
      format: {
        align: cs?.textAlign || "left",
        widow_control: el.getAttribute("data-widow") !== "0",
        keep_with_next: !!hMatch || el.style.pageBreakAfter === "avoid" || el.style.breakAfter === "avoid",
        keep_lines: el.style.pageBreakInside === "avoid" || el.style.breakInside === "avoid",
        page_break_before: el.style.pageBreakBefore === "always" || el.style.breakBefore === "page",
        space_before_pt: mtPt,
        space_after_pt: mbPt,
        line_spacing: 1.15,
        heading_level: hMatch ? Number(hMatch[1]) : null,
      },
      runs: [{ text: el.textContent ?? "" }],
      footnote_ids: fnRefs,
      measured_height_px: rawH,
      line_heights_px: lineHeightsPx,
    });
  }

  sections.push(current);
  return {
    schema_version: 1,
    id: meta.id ?? "active-doc",
    title: meta.title ?? "",
    even_and_odd_headers: !!page.evenOddHeaders,
    sections,
    notes,
  };
}

