import { CM, GAP, pageDims, type PageSettings } from "./types";

export const BLOCK_SEL = "p,h1,h2,h3,h4,h5,h6,li,blockquote,div,pre,td,th";

export function isLeafBlock(el: Element) {
  if (!el.matches(BLOCK_SEL)) return false;
  if (el.classList.contains("aw-pagegap") || el.classList.contains("page-break")) return false;
  const inner = el.querySelector(BLOCK_SEL);
  return !inner;
}

export function blocksInRange(ed: HTMLElement, range: Range): HTMLElement[] {
  return Array.from(ed.querySelectorAll<HTMLElement>(BLOCK_SEL)).filter(
    (el) => isLeafBlock(el) && range.intersectsNode(el),
  );
}

export function currentRange(ed: HTMLElement | null): Range | null {
  if (!ed) return null;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const r = sel.getRangeAt(0);
  if (!ed.contains(r.startContainer) || !ed.contains(r.endContainer)) return null;
  return r;
}

export function elementOf(node: Node | null): HTMLElement | null {
  if (!node) return null;
  return node.nodeType === 1 ? (node as HTMLElement) : node.parentElement;
}

/* ---------- Selection offsets (for history) ---------- */
function offsetOf(ed: HTMLElement, node: Node, o: number) {
  const rg = document.createRange();
  rg.selectNodeContents(ed);
  rg.setEnd(node, o);
  return rg.toString().length;
}

export function getOffsets(ed: HTMLElement): [number, number] | null {
  const r = currentRange(ed);
  if (!r) return null;
  return [offsetOf(ed, r.startContainer, r.startOffset), offsetOf(ed, r.endContainer, r.endOffset)];
}

export function setOffsets(ed: HTMLElement, offs: [number, number] | null) {
  if (!offs) return;
  const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
  let pos = 0;
  let sNode: Text | null = null;
  let sOff = 0;
  let eNode: Text | null = null;
  let eOff = 0;
  let last: Text | null = null;
  while (walker.nextNode()) {
    const t = walker.currentNode as Text;
    last = t;
    const len = t.data.length;
    if (!sNode && offs[0] <= pos + len) {
      sNode = t;
      sOff = offs[0] - pos;
    }
    if (!eNode && offs[1] <= pos + len) {
      eNode = t;
      eOff = offs[1] - pos;
      break;
    }
    pos += len;
  }
  const range = document.createRange();
  if (!sNode || !eNode) {
    if (last) {
      range.setStart(last, last.data.length);
      range.collapse(true);
    } else {
      range.selectNodeContents(ed);
      range.collapse(true);
    }
  } else {
    range.setStart(sNode, Math.max(0, sOff));
    range.setEnd(eNode, Math.max(0, eOff));
  }
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

/** Chrome can produce invalid <p><ul>…</ul></p>; unwrap it so the structure survives re-parsing. */
export function normalizeEditor(ed: HTMLElement) {
  const bad = Array.from(ed.querySelectorAll("p")).filter((p) => {
    const kids = Array.from(p.childNodes).filter((n) => !(n.nodeType === 3 && !n.textContent?.trim()));
    return kids.length > 0 && kids.every((n) => n.nodeType === 1 && /^(UL|OL)$/.test((n as Element).tagName));
  });
  if (!bad.length) return;
  const offs = getOffsets(ed);
  bad.forEach((p) => p.replaceWith(...Array.from(p.childNodes)));
  setOffsets(ed, offs);
}

/* ---------- Clean HTML (no layout helpers) ---------- */
export function cleanHtml(ed: HTMLElement): string {
  const clone = ed.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".aw-pagegap").forEach((n) => n.remove());
  clone.querySelectorAll(".aw-selected").forEach((n) => n.classList.remove("aw-selected"));
  clone.querySelectorAll("[class='']").forEach((n) => n.removeAttribute("class"));
  return clone.innerHTML;
}

export function stripGaps(ed: HTMLElement) {
  ed.querySelectorAll(".aw-pagegap").forEach((n) => n.remove());
}

/* ---------- Sanitizer ---------- */
export function sanitizeHtml(html: string, opts: { merge?: boolean } = {}): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script,style,iframe,object,embed,link,meta,form,noscript,title,head>*").forEach((n) => n.remove());
  doc.body.querySelectorAll("*").forEach((el) => {
    for (const a of Array.from(el.attributes)) {
      const n = a.name.toLowerCase();
      if (n.startsWith("on")) el.removeAttribute(a.name);
      else if ((n === "href" || n === "src") && /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
      else if (opts.merge && (n === "style" || n === "class" || n === "id")) el.removeAttribute(a.name);
    }
    if (opts.merge && el.tagName === "FONT") el.replaceWith(...Array.from(el.childNodes));
  });
  return doc.body.innerHTML;
}

/* ---------- Font size in points ---------- */
export function fixFontSizes(ed: HTMLElement, pt: number | null) {
  if (pt == null) return;
  ed.querySelectorAll<HTMLElement>("[style*='xxx-large'], font[size='7']").forEach((el) => {
    el.style.fontSize = pt + "pt";
    if (el.tagName === "FONT") el.removeAttribute("size");
  });
}

export function wrapSelection(style: string) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
  const div = document.createElement("div");
  div.appendChild(sel.getRangeAt(0).cloneContents());
  document.execCommand("insertHTML", false, `<span style="${style}">${div.innerHTML}</span>`);
  return true;
}

export function mapTextInRange(range: Range, fn: (s: string) => string) {
  const root = range.commonAncestorContainer;
  const texts: Text[] = [];
  if (root.nodeType === 3) texts.push(root as Text);
  else {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) if (range.intersectsNode(w.currentNode)) texts.push(w.currentNode as Text);
  }
  texts.forEach((t) => {
    const s = t === range.startContainer ? range.startOffset : 0;
    const e = t === range.endContainer ? range.endOffset : t.data.length;
    t.data = t.data.slice(0, s) + fn(t.data.slice(s, e)) + t.data.slice(e);
  });
}

/* ---------- Find ---------- */
export function findRanges(ed: HTMLElement, q: string, matchCase: boolean, whole: boolean): Range[] {
  if (!q) return [];
  const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest(".aw-pagegap") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const segs: { node: Text | null; start: number; len: number }[] = [];
  let text = "";
  let lastBlock: Element | null = null;
  while (walker.nextNode()) {
    const t = walker.currentNode as Text;
    const blk = t.parentElement?.closest(BLOCK_SEL) ?? null;
    if (lastBlock && blk !== lastBlock) {
      segs.push({ node: null, start: text.length, len: 1 });
      text += "\n";
    }
    lastBlock = blk;
    segs.push({ node: t, start: text.length, len: t.data.length });
    text += t.data;
  }
  const hay = matchCase ? text : text.toLowerCase();
  const needle = matchCase ? q : q.toLowerCase();
  const isWord = (c: string | undefined) => !!c && /[\p{L}\p{N}_]/u.test(c);
  const out: Range[] = [];
  const locate = (idx: number, end: boolean) => {
    for (const s of segs) {
      if (!s.node) continue;
      if (idx >= s.start && (end ? idx <= s.start + s.len : idx < s.start + s.len)) return { n: s.node, o: idx - s.start };
    }
    return null;
  };
  let i = 0;
  while ((i = hay.indexOf(needle, i)) !== -1) {
    const j = i + needle.length;
    if (!whole || (!isWord(text[i - 1]) && !isWord(text[j]))) {
      const a = locate(i, false);
      const b = locate(j, true);
      if (a && b) {
        const r = document.createRange();
        r.setStart(a.n, a.o);
        r.setEnd(b.n, b.o);
        out.push(r);
      }
    }
    i = j > i ? j : i + 1;
  }
  return out;
}

type HL = { set(name: string, h: unknown): void; delete(name: string): void };
export function setHighlights(name: string, ranges: Range[]) {
  const reg = (CSS as unknown as { highlights?: HL }).highlights;
  const HLCtor = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  if (!reg || !HLCtor) return;
  if (!ranges.length) reg.delete(name);
  else reg.set(name, new HLCtor(...ranges));
}

/* ---------- Pagination (block-level) ---------- */
function collectUnits(ed: HTMLElement): HTMLElement[] {
  const units: HTMLElement[] = [];
  for (const child of Array.from(ed.children) as HTMLElement[]) {
    if (child.classList.contains("aw-pagegap")) continue;
    if (child.tagName === "UL" || child.tagName === "OL") {
      const lis = Array.from(child.children).filter((c) => c.tagName === "LI") as HTMLElement[];
      units.push(...(lis.length ? lis : [child]));
    } else if (child.tagName === "TABLE") {
      const rows = Array.from(child.querySelectorAll<HTMLElement>(":scope > tbody > tr, :scope > thead > tr, :scope > tr"));
      units.push(...(rows.length ? rows : [child]));
    } else units.push(child);
  }
  return units;
}

export type LayoutResult = { pages: number; stride: number; contentH: number };

export function layoutPages(ed: HTMLElement, page: PageSettings, zoom: number): LayoutResult {
  stripGaps(ed);
  const { h } = pageDims(page);
  const mt = page.margins.top * CM;
  const mb = page.margins.bottom * CM;
  const contentH = Math.max(50, h - mt - mb);
  const stride = h + GAP;
  const edRect = ed.getBoundingClientRect();
  const originY = edRect.top + mt * zoom; // content origin
  const units = collectUnits(ed);
  type M = { el: HTMLElement; top: number; bottom: number; mt: number; mb: number; forced: boolean };
  const ms: M[] = units.map((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      el,
      top: (r.top - originY) / zoom,
      bottom: (r.bottom - originY) / zoom,
      mt: parseFloat(cs.marginTop) || 0,
      mb: parseFloat(cs.marginBottom) || 0,
      forced: el.classList.contains("page-break"),
    };
  });
  if (page.columns > 1) {
    const total = ms.length ? ms[ms.length - 1].bottom : 0;
    const pages = Math.max(1, Math.ceil((total + mb) / (h - mt - mb)));
    return { pages, stride, contentH };
  }
  let shift = 0;
  let forceNext = false;
  const inserts: { before: HTMLElement; height: number; gapStart: number }[] = [];
  let prevBottom = 0;
  let prevMb = 0;
  let lastBottom = 0;
  for (const m of ms) {
    const top = m.top + shift;
    const height = m.bottom - m.top;
    const k = Math.max(0, Math.floor((top + 0.01) / stride));
    const end = k * stride + contentH;
    let target: number | null = null;
    if (forceNext && top < (k + 1) * stride) target = (k + 1) * stride;
    else if (height <= contentH && (top + height > end + 0.5 || top >= end)) target = (k + 1) * stride;
    forceNext = false;
    if (target !== null) {
      const spTop = prevBottom + prevMb;
      const spH = target - (spTop + m.mt);
      if (spH > 0.5) {
        inserts.push({ before: m.el, height: spH, gapStart: end + mb - spTop });
        shift += target - top;
      }
    }
    const nb = m.bottom + shift;
    prevBottom = nb;
    prevMb = m.mb;
    lastBottom = nb;
    if (m.forced) forceNext = true;
  }
  const ml = page.margins.left * CM;
  const mr = page.margins.right * CM;
  for (const ins of inserts) {
    const tag = ins.before.tagName;
    let sp: HTMLElement;
    if (tag === "TR") {
      sp = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 100;
      td.style.cssText = `padding:0;border:none;height:${ins.height}px;background:${gapBg(ins.gapStart, ins.height)}`;
      sp.appendChild(td);
    } else if (tag === "LI") {
      sp = document.createElement("li");
      sp.style.cssText = `list-style:none;padding:0;margin:0 -${mr}px 0 -${ml}px;height:${ins.height}px;background:${gapBg(ins.gapStart, ins.height)}`;
    } else {
      sp = document.createElement("div");
      sp.style.cssText = `height:${ins.height}px;margin:0 -${mr}px 0 -${ml}px;background:${gapBg(ins.gapStart, ins.height)}`;
    }
    sp.className = "aw-pagegap";
    sp.contentEditable = "false";
    ins.before.parentElement?.insertBefore(sp, ins.before);
  }
  const pages = Math.max(1, Math.floor(Math.max(0, lastBottom + mb - 1) / stride) + 1);
  return { pages, stride, contentH };
}

function gapBg(start: number, height: number) {
  const a = Math.max(0, Math.min(height, start));
  const b = Math.max(0, Math.min(height, start + GAP));
  return `linear-gradient(to bottom, transparent ${a}px, var(--aw-gap) ${a}px, var(--aw-gap) ${b}px, transparent ${b}px)`;
}

/**
 * Range that a pending deletion input event would remove (used by
 * Track Changes to wrap deleted text in <del> instead of deleting it).
 * Returns null for deletions we do not track (paragraph merges, at
 * document boundaries, empty selections).
 */
export function deletionRange(ed: HTMLElement, range: Range, inputType: string): Range | null {
  if (!range.collapsed) return range.cloneRange();
  const backward = inputType.includes("Backward");
  const forward = inputType.includes("Forward");
  if (!backward && !forward) return null;
  const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest(".aw-pagegap") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const segs: { node: Text | null; start: number; len: number }[] = [];
  let text = "";
  let lastBlock: Element | null = null;
  while (walker.nextNode()) {
    const t = walker.currentNode as Text;
    const blk = t.parentElement?.closest(BLOCK_SEL) ?? null;
    if (lastBlock && blk !== lastBlock) {
      segs.push({ node: null, start: text.length, len: 1 });
      text += "\n";
    }
    lastBlock = blk;
    segs.push({ node: t, start: text.length, len: t.data.length });
    text += t.data;
  }
  let pos: number | null = null;
  const sc = range.startContainer;
  if (sc.nodeType === 3) {
    const seg = segs.find((s) => s.node === sc);
    if (seg) pos = seg.start + range.startOffset;
  } else {
    const el = sc as Element;
    const pickText = (node: Node | null): Text | null => {
      if (!node) return null;
      if (node.nodeType === 3) return node as Text;
      for (const ch of Array.from(node.childNodes)) {
        const f = pickText(ch);
        if (f) return f;
      }
      return null;
    };
    const child = Array.from(el.childNodes)[range.startOffset] ?? null;
    const tNode = pickText(child) ?? pickText(el);
    const seg = tNode ? segs.find((s) => s.node === tNode) : segs.find((s) => s.node && (el.compareDocumentPosition(s.node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    if (seg) pos = seg.start;
  }
  if (pos == null) return null;
  let s = pos;
  let e = pos;
  const stepBack = (from: number) => {
    if (from <= 0) return from;
    let i = from - 1;
    const code = text.charCodeAt(i);
    if (code >= 0xdc00 && code <= 0xdfff && i > 0) i--; // surrogate pair
    return i;
  };
  const stepFwd = (from: number) => {
    if (from >= text.length) return from;
    const code = text.charCodeAt(from);
    return code >= 0xd800 && code <= 0xdbff ? from + 2 : from + 1;
  };
  if (backward) {
    if (inputType.includes("Word")) {
      const m = text.slice(0, pos).match(/(\s*\S+|\s+)$/);
      s = m ? pos - m[1].length : stepBack(pos);
    } else if (inputType.includes("Line")) {
      const nl = text.slice(0, pos).lastIndexOf("\n");
      s = nl + 1;
    } else s = stepBack(pos);
  } else {
    if (inputType.includes("Word")) {
      const m = text.slice(pos).match(/^(\S+\s*|\s+)/);
      e = m ? pos + m[1].length : stepFwd(pos);
    } else if (inputType.includes("Line")) {
      const nl = text.indexOf("\n", pos);
      e = nl === -1 ? text.length : nl;
    } else e = stepFwd(pos);
  }
  if (s >= e) return null;
  const locate = (idx: number, isEnd: boolean) => {
    for (const seg of segs) {
      if (!seg.node) continue;
      if (idx >= seg.start && (isEnd ? idx <= seg.start + seg.len : idx < seg.start + seg.len)) return { n: seg.node, o: idx - seg.start };
    }
    return null;
  };
  const a = locate(s, false);
  const b = locate(e, true);
  if (!a || !b) return null;
  const b1 = a.n.parentElement?.closest(BLOCK_SEL);
  const b2 = b.n.parentElement?.closest(BLOCK_SEL);
  if (b1 && b2 && b1 !== b2) return null; // do not track paragraph merges
  const out = document.createRange();
  out.setStart(a.n, a.o);
  out.setEnd(b.n, b.o);
  return out;
}

/* ---------- Footnotes / endnotes ---------- */

export function renumberFootnotes(ed: HTMLElement) {
  const counters: Record<string, number> = { footnote: 0, endnote: 0 };
  const byId = new Map<string, { kind: string; n: number }>();
  ed.querySelectorAll<HTMLElement>("sup.aw-fn[data-fn]").forEach((marker) => {
    const kind = marker.dataset.kind === "endnote" ? "endnote" : "footnote";
    const n = ++counters[kind];
    byId.set(marker.dataset.fn ?? "", { kind, n });
    const a = marker.querySelector("a");
    const anchor = kind === "footnote" ? "fn" : "en";
    if (a) {
      a.textContent = String(n);
      a.setAttribute("href", `#${anchor}-${n}`);
    } else marker.textContent = String(n);
  });
  ed.querySelectorAll<HTMLElement>("p.aw-fn-entry[data-fn]").forEach((entry) => {
    const known = byId.get(entry.dataset.fn ?? "");
    const kind = entry.dataset.kind === "endnote" ? "endnote" : known?.kind ?? "footnote";
    const n = known?.n ?? ++counters[kind];
    const anchor = kind === "footnote" ? "fn" : "en";
    entry.id = `${anchor}-${n}`;
    const sup = entry.querySelector(":scope > sup");
    if (sup) sup.textContent = String(n);
  });
  // Footnote sections always live at the very end of the document
  // (Word shows footnotes at page bottom / endnotes at document end).
  const sections = Array.from(ed.querySelectorAll<HTMLElement>("section.aw-footnotes"));
  sections
    .sort((a, b) => (a.dataset.kind === "endnote" ? 1 : 0) - (b.dataset.kind === "endnote" ? 1 : 0))
    .forEach((sec) => {
      if (sec.parentElement === ed) ed.appendChild(sec);
    });
}

export function textStats(text: string) {
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) ?? []).length;
  return { words, chars: text.replace(/\s/g, "").length, charsWithSpaces: text.length };
}
