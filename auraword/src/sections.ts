/* Per-section layout & header/footer helpers.
 * AuraWord stores per-section overrides on each `.secbrk` element via:
 *   - `data-sec-page`: JSON-encoded Partial<PageSettings> for the section that ENDS at that break
 *   - `data-sec-hf`: JSON-encoded Partial<HFState> for that section
 *   - `data-sec-link`: "0" when "Link to Previous" is disabled for that section's headers/footers
 * Wait: in WordprocessingML, section N's properties live on the break that TERMINATES section N.
 * For readability and safe editing in the DOM, AuraWord adopts the same OOXML convention:
 *   - Elements BEFORE `.secbrk[0]` belong to Section 0 (settings stored on `.secbrk[0]` if present, else doc `page`).
 *   - Elements AFTER the last `.secbrk` belong to the final Section (settings stored on doc `page`).
 *   - When inserting a new section break, we preserve existing settings cleanly.
 */
import type { HFState, PageSettings } from "./types";

export interface SectionHFMeta {
  hf?: Partial<HFState>;
  linkToPrevious?: boolean;
}

export function parseSecPage(el: Element | null | undefined): Partial<PageSettings> | null {
  if (!el) return null;
  const raw = el.getAttribute("data-sec-page");
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    return obj && typeof obj === "object" ? (obj as Partial<PageSettings>) : null;
  } catch {
    return null;
  }
}

export function serializeSecPage(p: Partial<PageSettings>): string {
  return JSON.stringify(p);
}

export function parseSecHF(el: Element | null | undefined): SectionHFMeta {
  if (!el) return { linkToPrevious: true };
  const link = el.getAttribute("data-sec-link") !== "0";
  const raw = el.getAttribute("data-sec-hf");
  if (!raw) return { linkToPrevious: link };
  try {
    const obj = JSON.parse(raw);
    return { hf: obj && typeof obj === "object" ? (obj as Partial<HFState>) : undefined, linkToPrevious: link };
  } catch {
    return { linkToPrevious: link };
  }
}

export function mergePageSettings(base: PageSettings, override?: Partial<PageSettings> | null): PageSettings {
  if (!override) return base;
  return {
    ...base,
    ...override,
    margins: override.margins ? { ...base.margins, ...override.margins } : base.margins,
    pageBorderCfg: override.pageBorderCfg ? { ...override.pageBorderCfg, sides: { ...override.pageBorderCfg.sides } } : base.pageBorderCfg,
    pageBg: override.pageBg ? { ...override.pageBg } : base.pageBg,
    watermark: override.watermark ? { ...override.watermark } : base.watermark,
  };
}

/** List all top-level `.secbrk` elements in document order. */
export function getSecBrks(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll(":scope > .secbrk")) as HTMLElement[];
}

/** Returns the 0-based section index containing the current caret (or node). */
export function activeSectionIndex(root: HTMLElement, targetNode?: Node | null): number {
  const brks = getSecBrks(root);
  if (!brks.length) return 0;
  let node: Node | null = targetNode ?? null;
  if (!node && typeof window !== "undefined") {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && root.contains(sel.anchorNode)) node = sel.anchorNode;
  }
  if (!node) return 0;
  let top: Node | null = node;
  while (top && top.parentNode !== root) top = top.parentNode;
  if (!top) return 0;
  let sec = 0;
  for (const child of Array.from(root.children)) {
    if (child === top) break;
    if (child.classList.contains("secbrk")) sec++;
  }
  return sec;
}

/** Read effective PageSettings for section index `secIdx` (0-based). */
export function getSectionPage(root: HTMLElement, docPage: PageSettings, secIdx: number): PageSettings {
  const brks = getSecBrks(root);
  if (secIdx < brks.length) {
    const ov = parseSecPage(brks[secIdx]);
    return mergePageSettings(docPage, ov);
  }
  return docPage;
}

/** Read effective HFState for section index `secIdx` (honoring `linkToPrevious`). */
export function getSectionHF(root: HTMLElement, docHF: HFState, secIdx: number): { hf: HFState; linked: boolean } {
  const brks = getSecBrks(root);
  if (!brks.length) return { hf: docHF, linked: false };
  const target = secIdx < brks.length ? parseSecHF(brks[secIdx]) : { linkToPrevious: true };
  if (secIdx === 0) {
    return { hf: target.hf ? { ...docHF, ...target.hf } : docHF, linked: false };
  }
  if (target.linkToPrevious !== false) {
    // Walk back to find nearest unlinked section
    for (let i = secIdx - 1; i >= 0; i--) {
      const m = i < brks.length ? parseSecHF(brks[i]) : { linkToPrevious: true };
      if (i === 0 || m.linkToPrevious === false) {
        return { hf: m.hf ? { ...docHF, ...m.hf } : docHF, linked: true };
      }
    }
    return { hf: docHF, linked: true };
  }
  return { hf: target.hf ? { ...docHF, ...target.hf } : docHF, linked: false };
}

/** Apply PageSettings patch to the requested scope ("section" | "forward" | "document"). */
export function applySectionPagePatch(
  root: HTMLElement,
  docPage: PageSettings,
  setDocPage: (p: Partial<PageSettings>) => void,
  scope: "section" | "forward" | "document",
  patch: Partial<PageSettings>,
  secIdx?: number,
): void {
  const brks = getSecBrks(root);
  const totalSections = brks.length + 1;
  const idx = secIdx ?? activeSectionIndex(root);

  if (scope === "document" || !brks.length) {
    setDocPage(patch);
    // Clear conflicting per-section overrides for the keys being patched
    for (const brk of brks) {
      const cur = parseSecPage(brk);
      if (!cur) continue;
      const next = { ...cur };
      for (const k of Object.keys(patch) as (keyof PageSettings)[]) delete next[k];
      if (Object.keys(next).length) brk.setAttribute("data-sec-page", serializeSecPage(next));
      else brk.removeAttribute("data-sec-page");
    }
    return;
  }

  const start = idx;
  const end = scope === "forward" ? totalSections - 1 : idx;

  // Ensure every non-target intermediate section preserves current docPage values for patched keys
  for (let s = 0; s < totalSections; s++) {
    if (s >= start && s <= end) {
      if (s < brks.length) {
        const cur = mergePageSettings(docPage, parseSecPage(brks[s]));
        const next = mergePageSettings(cur, patch);
        brks[s].setAttribute("data-sec-page", serializeSecPage(next));
      } else {
        // Final section uses docPage — make sure earlier sections that had no override keep the old docPage
        for (let prev = 0; prev < brks.length; prev++) {
          if (prev >= start && prev <= end) continue;
          if (!parseSecPage(brks[prev])) {
            brks[prev].setAttribute("data-sec-page", serializeSecPage(docPage));
          }
        }
        setDocPage(patch);
      }
    } else if (s < brks.length && !parseSecPage(brks[s]) && end === totalSections - 1) {
      brks[s].setAttribute("data-sec-page", serializeSecPage(docPage));
    }
  }
}

/** Update a section's header/footer metadata or linkToPrevious flag. */
export function setSectionHF(
  root: HTMLElement,
  secIdx: number,
  hfPatch: Partial<HFState>,
  linkToPrevious?: boolean,
): void {
  const brks = getSecBrks(root);
  if (secIdx >= brks.length) return;
  const brk = brks[secIdx];
  const cur = parseSecHF(brk);
  const nextHF = { ...(cur.hf ?? {}), ...hfPatch };
  brk.setAttribute("data-sec-hf", JSON.stringify(nextHF));
  if (linkToPrevious !== undefined) brk.setAttribute("data-sec-link", linkToPrevious ? "1" : "0");
}

/** Read background CSS string from PageSettings (solid / gradient / pattern / image). */
export function pageBgCss(page: PageSettings): string {
  const bg = page.pageBg;
  if (!bg) return page.color || "#ffffff";
  if (bg.kind === "solid") return bg.value || page.color || "#ffffff";
  if (bg.kind === "gradient") return bg.value;
  if (bg.kind === "pattern") return bg.value;
  if (bg.kind === "image") return bg.value ? `url("${bg.value}") center/cover no-repeat` : page.color || "#ffffff";
  return page.color || "#ffffff";
}

/** Read CSS border string for one side from PageBorderConfig. */
export function pageBorderSideCss(cfg: PageSettings["pageBorderCfg"], side: "t" | "r" | "b" | "l"): string {
  if (!cfg || !cfg.sides[side]) return "none";
  const cssStyle =
    cfg.style === "double" ? "double"
    : cfg.style === "dashed" || cfg.style === "dotDash" ? "dashed"
    : cfg.style === "dotted" ? "dotted"
    : "solid";
  const w = cfg.style === "thick" ? Math.max(2, cfg.widthPt * 1.5) : cfg.style === "triple" ? Math.max(3, cfg.widthPt * 1.5) : cfg.widthPt;
  return `${Math.max(0.5, w)}pt ${cssStyle} ${cfg.color || "#000000"}`;
}
