/**
 * Caret placement for clicks on the free area of the white sheet (page margins, space under the last paragraph).
 *
 * The contenteditable root is only as tall as its content, so everything around it (page-inner padding, the unused part of the
 * sheet) is NOT editable and the browser would never create a caret there. This module maps such a click to the nearest valid
 * insertion point.
 *
 * Coordinates: everything is done in viewport (client) space. getBoundingClientRect() / caretRangeFromPoint() already include the
 * CSS `transform: scale(zoom)` of .page-scale and the scroll offset of .canvas, so no manual zoom/scroll compensation is needed
 * (and none must be applied, otherwise it would be applied twice).
 */

const TEXT_BLOCK = /^(P|H[1-6]|LI|BLOCKQUOTE|PRE|DIV)$/;
const OPAQUE = ".smartart,.textbox,.aw-shape,.aw-math,table,img,hr,.pgbrk,.colbrk,figure";

const isOpaque = (el: Element) => el.matches(OPAQUE) || el.getAttribute("contenteditable") === "false" || !!el.querySelector(":scope > .smartart,:scope > table");
const isEmptyP = (el: Element) => el.tagName === "P" && !(el.textContent ?? "").replace(/\u200b/g, "").length && !el.querySelector("img,table,.smartart,hr");

function setCaret(root: HTMLElement, node: Node, offset: number) {
  const sel = window.getSelection();
  if (!sel) return;
  const r = document.createRange();
  r.setStart(node, offset);
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
  root.focus({ preventScroll: true });
  // focus() may reset the selection in some engines — re-apply
  sel.removeAllRanges();
  sel.addRange(r);
}

function caretAtBlockEdge(root: HTMLElement, block: Element, end: boolean) {
  // descend to the last/first text-capable leaf so the caret is inside the real text node when there is one
  const w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let leaf: Text | null = null;
  if (end) { let n: Node | null; while ((n = w.nextNode())) if ((n.textContent ?? "").length) leaf = n as Text; }
  else leaf = (w.nextNode() as Text | null);
  if (leaf) return setCaret(root, leaf, end ? leaf.length : 0);
  setCaret(root, block, end ? block.childNodes.length - (block.lastChild?.nodeName === "BR" ? 1 : 0) : 0);
}

function appendParagraph(root: HTMLElement, before: Element | null) {
  const p = document.createElement("p");
  p.appendChild(document.createElement("br"));
  if (before) root.insertBefore(p, before); else root.appendChild(p);
  root.dispatchEvent(new Event("input", { bubbles: true })); // let the editor refresh stats / autosave
  return p;
}

/** Returns true when the click was handled (caret placed). */
export function placeCaretFromPoint(root: HTMLElement, clientX: number, clientY: number): boolean {
  const blocks = Array.from(root.children).filter((c) => c.getBoundingClientRect().height > 0 || c.tagName === "P");
  if (!blocks.length) { const p = appendParagraph(root, null); setCaret(root, p, 0); return true; }
  const rr = root.getBoundingClientRect();
  const first = blocks[0], last = blocks[blocks.length - 1];
  const lastBottom = last.getBoundingClientRect().bottom;
  const firstTop = first.getBoundingClientRect().top;

  // 1) below the last block → end of the document
  if (clientY > lastBottom) {
    if (isOpaque(last) || !TEXT_BLOCK.test(last.tagName) && !["UL", "OL"].includes(last.tagName)) {
      const p = isEmptyP(last) ? last : appendParagraph(root, null); // never stack empty paragraphs on repeated clicks
      setCaret(root, p, 0);
    } else if (last.tagName === "UL" || last.tagName === "OL") {
      caretAtBlockEdge(root, last.lastElementChild ?? last, true);
    } else caretAtBlockEdge(root, last, true);
    return true;
  }
  // 2) above the first block → start of the document
  if (clientY < firstTop) {
    if (isOpaque(first)) { const p = appendParagraph(root, first); setCaret(root, p, 0); }
    else caretAtBlockEdge(root, first.tagName === "UL" || first.tagName === "OL" ? first.firstElementChild ?? first : first, false);
    return true;
  }
  // 3) inside the editor's vertical range but outside its box horizontally (left/right page margin) or in a gap between blocks:
  //    clamp x into the editor and let the engine resolve the nearest text position on that line.
  const x = Math.min(rr.right - 2, Math.max(rr.left + 2, clientX));
  const hit = document.elementFromPoint(x, clientY);
  if (hit && root.contains(hit) && hit !== root && hit.closest(OPAQUE)) {
    // margin click on a row occupied by a table/image/SmartArt: do not steal it, go to the nearest text block instead
    const prev = blocks.filter((b) => b.getBoundingClientRect().bottom <= clientY && !isOpaque(b)).pop();
    if (prev) { caretAtBlockEdge(root, prev, true); return true; }
    return false;
  }
  const d = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null; caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  let node: Node | null = null, off = 0;
  if (d.caretRangeFromPoint) { const r = d.caretRangeFromPoint(x, clientY); if (r) { node = r.startContainer; off = r.startOffset; } }
  else if (d.caretPositionFromPoint) { const p = d.caretPositionFromPoint(x, clientY); if (p) { node = p.offsetNode; off = p.offset; } }
  if (node && root.contains(node) && !(node instanceof Element && node.closest(OPAQUE))) {
    // a caret on the line end: when clicking right of the text the engine returns the end offset of the line already
    setCaret(root, node, off);
    return true;
  }
  // fallback: nearest block by vertical distance
  let best = blocks[0], bd = Infinity;
  for (const b of blocks) { const r = b.getBoundingClientRect(); const dd = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0; if (dd < bd && !isOpaque(b)) { bd = dd; best = b; } }
  if (isOpaque(best)) return false;
  caretAtBlockEdge(root, best, clientX >= rr.left + rr.width / 2);
  return true;
}

/** Decide whether a mousedown on the sheet should be handled as a "free area" click. */
export function isFreeSheetClick(root: HTMLElement, e: { target: EventTarget | null; button: number; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): boolean {
  if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false;
  const t = e.target as HTMLElement | null;
  if (!t || !(t instanceof HTMLElement)) return false;
  if (t.closest("button,input,select,textarea,a,.hf,.hf-edit,.page-sep,.ctx-menu,.mini-tb,.sa-handles")) return false;
  if (root.contains(t)) return false; // normal in-text click: native behaviour (selection, drag, double click, IME)
  return true;
}
