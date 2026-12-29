import { useEffect, useState, type RefObject } from "react";

interface MarkGlyph {
  key: string;
  kind: "sp" | "nbsp" | "tab" | "br";
  x: number;
  y: number;
  w: number;
  h: number;
  fs: number;
}

const SKIP_SELECTOR = ".smartart, .pgbrk, .colbrk, .secbrk, .toc, script, style, .aw-math, [contenteditable='false']";
const BLOCK_TAGS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "BLOCKQUOTE", "DIV", "TD", "TH"]);
const MAX_MARKS = 8000;

function isSentinelBr(br: Element): boolean {
  const parent = br.parentElement;
  if (!parent || !BLOCK_TAGS.has(parent.tagName)) return false;
  // A lone <br> inside an otherwise empty block only holds caret height (Word shows ¶ only, not ↵).
  const hasVisibleContent = Array.from(parent.childNodes).some((n) => {
    if (n === br) return false;
    if (n.nodeType === Node.TEXT_NODE) return (n.textContent ?? "").length > 0;
    if (n.nodeType === Node.ELEMENT_NODE) return true;
    return false;
  });
  if (!hasVisibleContent) return true;
  // A trailing <br> right at the end of a block after inline text in contentEditable is also a browser sentinel.
  if (!br.nextSibling) return true;
  return false;
}

export function FormattingMarks({
  editorRef,
  pageRef,
  active,
  zoom,
  version,
}: {
  editorRef: RefObject<HTMLDivElement | null>;
  pageRef: RefObject<HTMLDivElement | null>;
  active: boolean;
  zoom: number;
  version: number;
}) {
  const [marks, setMarks] = useState<MarkGlyph[]>([]);

  useEffect(() => {
    if (!active) {
      setMarks([]);
      return;
    }
    const edEl = editorRef.current;
    const pgEl = pageRef.current;
    if (!edEl || !pgEl) return;

    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const host = pageRef.current;
        const root = editorRef.current;
        if (!host || !root) return;
        const hostRect = host.getBoundingClientRect();
        const scale = zoom > 0 ? zoom : 1;
        const next: MarkGlyph[] = [];
        const range = document.createRange();
        const fsCache = new WeakMap<Element, number>();

        const fontSizeOf = (el: Element | null): number => {
          if (!el) return 16;
          const hit = fsCache.get(el);
          if (hit !== undefined) return hit;
          const v = parseFloat(getComputedStyle(el).fontSize) || 16;
          fsCache.set(el, v);
          return v;
        };

        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
          acceptNode(node) {
            const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
            if (el && el.closest(SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
            if (node.nodeType === Node.ELEMENT_NODE) {
              return (node as Element).tagName === "BR" ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
            }
            const t = node.textContent;
            if (!t || (!t.includes(" ") && !t.includes("\u00a0") && !t.includes("\t"))) {
              return NodeFilter.FILTER_SKIP;
            }
            return NodeFilter.FILTER_ACCEPT;
          },
        });

        let node: Node | null;
        let idx = 0;
        while ((node = walker.nextNode()) && next.length < MAX_MARKS) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const br = node as HTMLElement;
            if (isSentinelBr(br)) continue;
            const r = br.getBoundingClientRect();
            if (r.height === 0) continue;
            const fs = fontSizeOf(br.parentElement);
            next.push({
              key: `b${idx++}`,
              kind: "br",
              x: (r.left - hostRect.left) / scale - host.clientLeft,
              y: (r.top - hostRect.top) / scale - host.clientTop,
              w: Math.max(fs * 0.7, r.width / scale),
              h: r.height / scale,
              fs,
            });
            continue;
          }

          const text = node.textContent ?? "";
          const fs = fontSizeOf(node.parentElement);
          for (let i = 0; i < text.length && next.length < MAX_MARKS; i++) {
            const ch = text[i];
            if (ch !== " " && ch !== "\u00a0" && ch !== "\t") continue;
            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const rects = range.getClientRects();
            if (!rects.length) continue;
            const r = rects[0];
            if (r.width === 0 && r.height === 0) continue;
            next.push({
              key: `t${idx++}`,
              kind: ch === "\t" ? "tab" : ch === "\u00a0" ? "nbsp" : "sp",
              x: (r.left - hostRect.left) / scale - host.clientLeft,
              y: (r.top - hostRect.top) / scale - host.clientTop,
              w: r.width / scale,
              h: r.height / scale,
              fs,
            });
          }
        }
        setMarks(next);
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(edEl);
    const mo = new MutationObserver(measure);
    mo.observe(edEl, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["style", "class", "dir"] });
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure).catch(() => {});

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [active, zoom, version, editorRef, pageRef]);

  if (!active || !marks.length) return null;

  return (
    <div className="fm-layer no-print" aria-hidden="true">
      {marks.map((m) => (
        <span
          key={m.key}
          className={`fm-sym fm-${m.kind}`}
          style={{
            left: m.x,
            top: m.y,
            width: m.w,
            height: m.h,
            fontSize: m.fs,
            lineHeight: `${m.h}px`,
          }}
        >
          {m.kind === "sp" ? "·" : m.kind === "nbsp" ? "°" : m.kind === "tab" ? "→" : "↵"}
        </span>
      ))}
    </div>
  );
}
