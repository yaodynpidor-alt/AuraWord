/* IMG-01: lossless carry of picture drawings (wp:anchor / wp:inline).
 *
 * The editor models a picture as <img> with a few data-* attributes (wrap, align, x/y). That model cannot express relativeFrom, distT/B/L/R,
 * wrapPolygon, locked, layoutInCell, allowOverlap, simplePos, relativeHeight, effectExtent, crop (a:srcRect), effects ...
 * Instead of regenerating the drawing from the simplified model, the reader stores the ORIGINAL element (serialized) plus a snapshot of the
 * geometry it derived from it. On save:
 *   - nothing changed        → the original XML is written back verbatim (only r:embed / docPr id are re-pointed to the new package)
 *   - size / position / wrap → only the touched values are patched into the original XML, everything else survives
 *   - cannot be patched safely (extra relationships such as hyperlinks on the picture, converted inline ⇄ floating) → null: the caller
 *     regenerates from the model and counts it as simplified (never silent).
 */
const NS = {
  wp: "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
  a: "http://schemas.openxmlformats.org/drawingml/2006/main",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  pic: "http://schemas.openxmlformats.org/drawingml/2006/picture",
  asvg: "http://schemas.microsoft.com/office/drawing/2016/svg/main",
};
const isSvgBlipEl = (el: Element): boolean =>
  el.localName === "svgBlip" && (!el.namespaceURI || /svg\/main$/i.test(el.namespaceURI));

export interface DrawingSnap { kind: "anchor" | "inline"; w: number; h: number; wrap: string; alignH: string; posX: string; posY: string }

const WRAP_EL = ["wrapNone", "wrapSquare", "wrapTight", "wrapThrough", "wrapTopAndBottom"];
const direct = (e: Element, name: string) => Array.from(e.children).filter((c) => c.localName === name && c.namespaceURI === NS.wp);

/** reader side: returns the data-* attribute string to put on the <img>, or "" when the drawing cannot be carried losslessly */
export function captureDrawing(host: Element, snap: DrawingSnap): string {
  if (typeof XMLSerializer === "undefined") return ""; // no serializer in this environment: fall back to the simplified model
  // Every relationship reference other than the picture a:blip (and optional asvg:svgBlip) would dangle after the package is rewritten.
  const allEls = [host, ...Array.from(host.getElementsByTagName("*"))];
  const rAttrPairs: { el: Element; at: Attr }[] = [];
  for (const el of allEls) {
    for (const at of Array.from(el.attributes)) {
      if (at.namespaceURI === NS.r) rAttrPairs.push({ el, at });
    }
  }
  const blips = host.getElementsByTagNameNS(NS.a, "blip");
  if (blips.length !== 1) return "";
  const blip = blips[0];
  if (!blip.getAttributeNS(NS.r, "embed")) return "";
  const svgBlips = allEls.filter(isSvgBlipEl);
  if (svgBlips.length > 1) return "";
  const svgBlip = svgBlips[0] ?? null;
  if (svgBlip && !svgBlip.getAttributeNS(NS.r, "embed")) return "";
  const allowedCount = svgBlip ? 2 : 1;
  if (rAttrPairs.length !== allowedCount) return "";
  const allAllowed = rAttrPairs.every(({ el, at }) =>
    at.localName === "embed" && (el === blip || el === svgBlip)
  );
  if (!allAllowed) return "";
  const xml = new XMLSerializer().serializeToString(host);
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return ` data-drawing-xml="${esc(xml)}" data-drawing-snap="${esc(JSON.stringify(snap))}"`;
}

export interface DrawingNow { w: number; h: number; wrap: string; alignH: string; posX: string; posY: string; alt: string; docPrId: number; rid: string; svgRid?: string }

const normWrap = (w: string): string => {
  const x = (w || "").toLowerCase();
  if (x === "inline") return "";
  if (x === "front") return "infront";
  if (x === "topbottom") return "topBottom";
  return x;
};
function wrapFragment(mode: string): string {
  const ns = `xmlns:wp="${NS.wp}"`;
  const m = normWrap(mode);
  if (m === "tight") return `<wp:wrapTight ${ns} wrapText="bothSides"><wp:wrapPolygon edited="0"><wp:start x="0" y="0"/><wp:lineTo x="0" y="21600"/><wp:lineTo x="21600" y="21600"/><wp:lineTo x="21600" y="0"/><wp:lineTo x="0" y="0"/></wp:wrapPolygon></wp:wrapTight>`;
  if (m === "through") return `<wp:wrapThrough ${ns} wrapText="bothSides"><wp:wrapPolygon edited="0"><wp:start x="0" y="0"/><wp:lineTo x="0" y="21600"/><wp:lineTo x="21600" y="21600"/><wp:lineTo x="21600" y="0"/><wp:lineTo x="0" y="0"/></wp:wrapPolygon></wp:wrapThrough>`;
  if (m === "topBottom") return `<wp:wrapTopAndBottom ${ns}/>`;
  if (m === "behind" || m === "infront") return `<wp:wrapNone ${ns}/>`;
  return `<wp:wrapSquare ${ns} wrapText="bothSides"/>`;
}

/** writer side: rebuild the drawing from the preserved original. Returns `<wp:anchor>…` / `<wp:inline>…` or null when the caller must regenerate. */
export function rebuildDrawing(img: Element, now: DrawingNow): { xml: string; patched: string[] } | null {
  const xml = img.getAttribute("data-drawing-xml"), snapJson = img.getAttribute("data-drawing-snap");
  if (!xml || !snapJson) return null;
  let snap: DrawingSnap;
  try { snap = JSON.parse(snapJson); } catch { return null; }
  const dom = new DOMParser().parseFromString(xml, "application/xml");
  if (dom.getElementsByTagName("parsererror").length) return null;
  const host = dom.documentElement;
  if (host.namespaceURI !== NS.wp || (host.localName !== "anchor" && host.localName !== "inline")) return null;
  const isAnchor = host.localName === "anchor";
  const patched: string[] = [];

  const snapWrap = normWrap(snap.wrap);
  const nowWrap = normWrap(now.wrap);
  // inline ⇄ floating conversion changes the element kind: regenerate
  if ((snapWrap === "") !== (nowWrap === "") || (!isAnchor && nowWrap !== "")) return null;

  // 1. relationship + ids (always)
  const blip = host.getElementsByTagNameNS(NS.a, "blip")[0];
  if (!blip) return null;
  host.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:r", NS.r); // keep the conventional r: prefix (otherwise the serializer invents ns1:)
  for (const at of Array.from(blip.attributes)) if (at.name.startsWith("xmlns:") && at.value === NS.r && at.name !== "xmlns:r") blip.removeAttribute(at.name);
  blip.removeAttributeNS(NS.r, "embed");
  blip.setAttributeNS(NS.r, "r:embed", now.rid);

  // 1b. SVG vector extension (asvg:svgBlip)
  const existingSvgBlip = Array.from(blip.getElementsByTagName("*")).find(isSvgBlipEl);
  if (now.svgRid) {
    if (existingSvgBlip) {
      const svgNs = existingSvgBlip.namespaceURI && /svg\/main$/i.test(existingSvgBlip.namespaceURI) ? existingSvgBlip.namespaceURI : NS.asvg;
      for (const at of Array.from(existingSvgBlip.attributes)) {
        if (at.name.startsWith("xmlns:") && at.value === NS.r && at.name !== "xmlns:r") existingSvgBlip.removeAttribute(at.name);
      }
      existingSvgBlip.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:asvg", svgNs);
      existingSvgBlip.removeAttributeNS(NS.r, "embed");
      existingSvgBlip.setAttributeNS(NS.r, "r:embed", now.svgRid);
    } else {
      let extLst = Array.from(blip.children).find((c) => c.localName === "extLst" && c.namespaceURI === NS.a);
      if (!extLst) {
        extLst = dom.createElementNS(NS.a, "a:extLst");
        blip.appendChild(extLst);
      }
      const extEl = dom.createElementNS(NS.a, "a:ext");
      extEl.setAttribute("uri", "{96DAC541-7B7A-43D3-8B79-37D633B846F1}");
      const sb = dom.createElementNS(NS.asvg, "asvg:svgBlip");
      sb.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:asvg", NS.asvg);
      sb.setAttributeNS(NS.r, "r:embed", now.svgRid);
      extEl.appendChild(sb);
      extLst.appendChild(extEl);
      patched.push("svgBlip");
    }
  } else if (existingSvgBlip) {
    // Original drawing had asvg:svgBlip, but the current image is no longer SVG: drop the stale ext to avoid a dangling rId.
    const extEl = existingSvgBlip.parentElement;
    const extLst = extEl?.parentElement;
    if (extEl && extEl.localName === "ext" && extLst) {
      extLst.removeChild(extEl);
      if (!extLst.children.length && extLst.parentElement) extLst.parentElement.removeChild(extLst);
    } else {
      existingSvgBlip.parentElement?.removeChild(existingSvgBlip);
    }
    patched.push("svgBlipRemoved");
  }

  const docPr = direct(host, "docPr")[0];
  if (docPr) {
    docPr.setAttribute("id", String(now.docPrId));
    const orig = docPr.getAttribute("descr") ?? "";
    if (now.alt !== orig) { docPr.setAttribute("descr", now.alt); patched.push("descr"); }
  }

  // 2. size
  if (Math.abs(now.w - snap.w) > 0.5 || Math.abs(now.h - snap.h) > 0.5) {
    const cx = String(Math.round(now.w * 9525)), cy = String(Math.round(now.h * 9525));
    const ext = direct(host, "extent")[0];
    if (ext) { ext.setAttribute("cx", cx); ext.setAttribute("cy", cy); }
    const spExt = Array.from(host.getElementsByTagNameNS(NS.a, "ext")).find((e) => e.parentElement?.localName === "xfrm" && e.parentElement.parentElement?.namespaceURI === NS.pic);
    if (spExt) { spExt.setAttribute("cx", cx); spExt.setAttribute("cy", cy); }
    patched.push("size");
  }

  if (isAnchor) {
    // 3. wrap
    if (nowWrap !== snapWrap) {
      const old = Array.from(host.children).find((c) => c.namespaceURI === NS.wp && WRAP_EL.includes(c.localName));
      const frag = new DOMParser().parseFromString(wrapFragment(nowWrap), "application/xml").documentElement;
      const imported = dom.importNode(frag, true);
      if (old) host.replaceChild(imported, old);
      else { const dp = direct(host, "docPr")[0]; host.insertBefore(imported, dp ?? null); }
      host.setAttribute("behindDoc", nowWrap === "behind" ? "1" : "0");
      patched.push("wrap");
    }
    // 4. position (only the axis that moved; relativeFrom and every other attribute stay)
    const setPos = (axis: "positionH" | "positionV", align: string, off: string) => {
      const pos = direct(host, axis)[0];
      if (!pos) return;
      while (pos.firstChild) pos.removeChild(pos.firstChild);
      const el = dom.createElementNS(NS.wp, align ? "wp:align" : "wp:posOffset");
      el.textContent = align || String(Math.round((parseFloat(off) || 0) * 9525));
      pos.appendChild(el);
    };
    const alignNow = ["left", "right", "center"].includes(now.alignH) ? now.alignH : "";
    if (alignNow !== snap.alignH || (!alignNow && now.posX !== snap.posX)) { setPos("positionH", alignNow, now.posX); patched.push("positionH"); }
    if (now.posY !== snap.posY) { setPos("positionV", "", now.posY); patched.push("positionV"); }
  }

  return { xml: new XMLSerializer().serializeToString(host), patched };
}
