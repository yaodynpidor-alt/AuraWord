/* References Engine:
 * - Source Manager (full bibliographic records, localStorage + document persistence)
 * - Dynamic CITATION & BIBLIOGRAPHY (GOST R 7.0.5, APA 7th, MLA 9th, Chicago, IEEE)
 * - Captions (SEQ) & List of Figures / Tables / Equations
 * - Cross-References (REF / PAGEREF / NOTEREF)
 * - Index (XE mark + INDEX generator)
 * - Table of Authorities (TA mark + TOA generator)
 * - Footnote / Endnote Options
 * - Bookmarks helpers & Unified F9 Update All Fields
 */
import type { FieldValues, ExtraFieldCtx } from "./fields";
import { updateBodyFieldSpans } from "./fields";
import { getEffectiveScale } from "./pagination";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escA = (s: string) => esc(s).replace(/"/g, "&quot;");

/* ==================== SOURCE MANAGER ==================== */
export type SourceType = "book" | "article" | "journal" | "web" | "report" | "conference" | "thesis" | "patent";
export type CiteStyle = "gost" | "apa" | "mla" | "chicago" | "ieee";

export interface SourceEntry {
  id: string;
  tag: string;
  type: SourceType;
  authors: string;
  corporateAuthor?: string;
  title: string;
  year: string;
  city?: string;
  publisher?: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  url?: string;
  isbn?: string;
  accessDate?: string;
}

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  book: "Книга",
  article: "Статья в сборнике",
  journal: "Статья в журнале",
  web: "Веб-сайт",
  report: "Отчёт",
  conference: "Материалы конференции",
  thesis: "Диссертация",
  patent: "Патент",
};

export const CITE_STYLE_LABELS: Record<CiteStyle, string> = {
  gost: "ГОСТ Р 7.0.5",
  apa: "APA 7th",
  mla: "MLA 9th",
  chicago: "Chicago",
  ieee: "IEEE",
};

const LS_SOURCES = "auraword.sources.v1";

export const sourceStore = {
  list(): SourceEntry[] {
    try {
      const arr = JSON.parse(localStorage.getItem(LS_SOURCES) || "[]");
      return Array.isArray(arr) ? arr.filter((x) => x && x.id && x.title) : [];
    } catch { return []; }
  },
  saveAll(list: SourceEntry[]) {
    try { localStorage.setItem(LS_SOURCES, JSON.stringify(list)); } catch { /* ignore */ }
  },
  upsert(src: SourceEntry): SourceEntry[] {
    const list = sourceStore.list();
    const idx = list.findIndex((x) => x.id === src.id);
    if (idx >= 0) list[idx] = src; else list.unshift(src);
    sourceStore.saveAll(list);
    return list;
  },
  remove(id: string): SourceEntry[] {
    const next = sourceStore.list().filter((x) => x.id !== id);
    sourceStore.saveAll(next);
    return next;
  },
};

export function makeSourceTag(authors: string, year: string): string {
  const base = (authors || "Src").split(/[,;\s]+/)[0].replace(/[^a-zA-Zа-яА-ЯёЁ0-9]/g, "").slice(0, 6) || "Src";
  return `${base}${year || new Date().getFullYear()}`;
}

export function formatCitationInline(src: SourceEntry, style: CiteStyle, idx = 1): string {
  const author = (src.corporateAuthor || src.authors || "Б. а.").split(/[,;]/)[0].trim();
  if (style === "ieee") return `[${idx}]`;
  if (style === "gost") return `[${author}${src.year ? ", " + src.year : ""}]`;
  if (style === "mla") return `(${author}${src.pages ? " " + src.pages : ""})`;
  if (style === "chicago") return `(${author} ${src.year || "n.d."})`;
  return `(${author}, ${src.year || "н. д."})`;
}

export function formatBibliographyEntry(src: SourceEntry, style: CiteStyle, idx = 1): string {
  const author = src.corporateAuthor || src.authors || "Без автора";
  const yr = src.year || "";
  const title = src.title || "";
  const pub = [src.city, src.publisher].filter(Boolean).join(": ");
  const doiUrl = src.doi ? `DOI: ${src.doi}` : src.url ? `URL: ${src.url}` : "";

  if (style === "gost") {
    if (src.type === "journal" && src.journal) {
      return `${author} ${title} // ${src.journal}. — ${yr}.${src.volume ? ` — Т. ${src.volume}.` : ""}${src.issue ? ` — № ${src.issue}.` : ""}${src.pages ? ` — С. ${src.pages}.` : ""}${doiUrl ? ` — ${doiUrl}.` : ""}`;
    }
    if (src.type === "web") {
      return `${author} ${title} [Электронный ресурс].${yr ? ` — ${yr}.` : ""}${src.url ? ` — URL: ${src.url}` : ""}${src.accessDate ? ` (дата обращения: ${src.accessDate}).` : "."}`;
    }
    return `${author} ${title}.${pub ? ` — ${pub}` : ""}${yr ? `, ${yr}.` : "."}${src.pages ? ` — ${src.pages} с.` : ""}${src.isbn ? ` — ISBN ${src.isbn}.` : ""}${doiUrl ? ` — ${doiUrl}.` : ""}`;
  }
  if (style === "apa") {
    return `${author} (${yr || "n.d."}). ${title}.${src.journal ? ` ${src.journal}` : ""}${src.volume ? `, ${src.volume}` : ""}${src.issue ? `(${src.issue})` : ""}${src.pages ? `, ${src.pages}` : ""}.${src.publisher ? ` ${src.publisher}.` : ""}${doiUrl ? ` ${doiUrl}` : ""}`;
  }
  if (style === "mla") {
    return `${author}. "${title}."${src.journal ? ` ${src.journal},` : ""}${src.volume ? ` vol. ${src.volume},` : ""}${src.issue ? ` no. ${src.issue},` : ""}${src.publisher ? ` ${src.publisher},` : ""} ${yr || "n.d."}${src.pages ? `, pp. ${src.pages}` : ""}.${doiUrl ? ` ${doiUrl}.` : ""}`;
  }
  if (style === "chicago") {
    return `${author}. ${yr || "n.d."}. ${title}.${pub ? ` ${pub}.` : ""}${src.journal ? ` ${src.journal} ${src.volume ?? ""}${src.issue ? ` (${src.issue})` : ""}${src.pages ? `: ${src.pages}` : ""}.` : ""}${doiUrl ? ` ${doiUrl}.` : ""}`;
  }
  // IEEE
  return `[${idx}] ${author}, "${title},"${src.journal ? ` ${src.journal},` : ""}${src.volume ? ` vol. ${src.volume},` : ""}${src.issue ? ` no. ${src.issue},` : ""}${src.pages ? ` pp. ${src.pages},` : ""}${src.publisher ? ` ${src.publisher},` : ""} ${yr || "n.d."}.${doiUrl ? ` ${doiUrl}.` : ""}`;
}

export function updateCitationsAndBib(root: HTMLElement, style: CiteStyle, sources = sourceStore.list()): number {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const byTag = new Map(sources.map((s) => [s.tag, s]));
  const order: SourceEntry[] = [];
  const seen = new Set<string>();
  let updated = 0;

  root.querySelectorAll<HTMLElement>(".cite").forEach((el) => {
    let src: SourceEntry | undefined;
    const cid = el.getAttribute("data-cite-id");
    const ctag = el.getAttribute("data-cite-tag");
    if (cid && byId.has(cid)) src = byId.get(cid);
    else if (ctag && byTag.has(ctag)) src = byTag.get(ctag);
    else if (el.dataset.src?.startsWith("{")) {
      try {
        const j = JSON.parse(el.dataset.src);
        src = { id: j.id || j.tag || j.a, tag: j.tag || j.a, type: j.type || "book", authors: j.a || j.authors || "", title: j.t || j.title || "", year: j.y || j.year || "", publisher: j.publisher, journal: j.journal, pages: j.pages, url: j.url, doi: j.doi };
      } catch { /* ignore */ }
    }
    if (!src) return;
    if (!seen.has(src.id)) { seen.add(src.id); order.push(src); }
    const idx = order.findIndex((x) => x.id === src!.id) + 1;
    el.setAttribute("data-cite-style", style);
    el.textContent = formatCitationInline(src, style, idx);
    updated++;
  });

  const bibList = order.length ? order : sources;
  const sorted = style === "ieee" ? bibList : [...bibList].sort((a, b) => (a.corporateAuthor || a.authors).localeCompare(b.corporateAuthor || b.authors, "ru"));
  root.querySelectorAll<HTMLElement>("[data-bib]").forEach((bib) => {
    const st = (bib.getAttribute("data-bib-style") as CiteStyle) || style;
    const items = sorted.map((s, i) => `<p class="bib-item" style="text-indent:-24px;padding-left:24px;margin:2pt 0">${esc(formatBibliographyEntry(s, st, i + 1))}</p>`).join("");
    bib.innerHTML = `<p class="toc-title">Список литературы (${esc(CITE_STYLE_LABELS[st])})</p>${items || "<p><em>Источники не добавлены</em></p>"}`;
    updated++;
  });
  return updated;
}

/* ==================== CAPTIONS (SEQ) & LIST OF FIGURES ==================== */
export type CaptionLabel = "Рисунок" | "Таблица" | "Формула";

export function updateCaptions(root: HTMLElement): number {
  const counters: Record<string, number> = {};
  let total = 0;
  root.querySelectorAll<HTMLElement>(".aw-caption").forEach((el) => {
    const label = el.getAttribute("data-cap-label") || "Рисунок";
    counters[label] = (counters[label] ?? 0) + 1;
    const numEl = el.querySelector<HTMLElement>("[data-seq-num]");
    if (numEl) numEl.textContent = String(counters[label]);
    total++;
  });
  return total;
}

function estimatePageOf(root: HTMLElement, el: HTMLElement, pageHeightPx = 1122): number {
  const sy = getEffectiveScale(root).sy;
  const rRoot = root.getBoundingClientRect();
  const rEl = el.getBoundingClientRect();
  if (!rRoot.height) return 1;
  return Math.max(1, Math.floor(((rEl.top - rRoot.top) / sy) / Math.max(200, pageHeightPx)) + 1);
}

export function buildListOfFiguresHtml(root: HTMLElement, label: CaptionLabel | "all", pageHeightPx = 1122): string {
  const caps = Array.from(root.querySelectorAll<HTMLElement>(".aw-caption")).filter((el) => label === "all" || el.getAttribute("data-cap-label") === label);
  const title = label === "all" ? "Список иллюстраций и таблиц" : label === "Рисунок" ? "Список иллюстраций" : label === "Таблица" ? "Список таблиц" : "Список формул";
  if (!caps.length) return `<p class="toc-title">${title}</p><p><em>Подписи не найдены. Добавьте их через «Ссылки → Вставить подпись».</em></p>`;
  const rows = caps.map((el) => {
    if (!el.id) el.id = "cap-" + Math.random().toString(36).slice(2, 8);
    const pg = estimatePageOf(root, el, pageHeightPx);
    return `<p class="toc-row"><a href="#${escA(el.id)}">${esc((el.textContent || "").trim())}</a><span class="toc-dots"></span><span>${pg}</span></p>`;
  }).join("");
  return `<p class="toc-title">${title}</p>${rows}`;
}

export function updateListOfFigures(root: HTMLElement, pageHeightPx = 1122): number {
  let n = 0;
  root.querySelectorAll<HTMLElement>("[data-tof]").forEach((el) => {
    const lbl = (el.getAttribute("data-tof") as CaptionLabel | "all") || "all";
    el.innerHTML = buildListOfFiguresHtml(root, lbl, pageHeightPx);
    n++;
  });
  return n;
}

/* ==================== TOC OPTIONS & UPDATE ==================== */
export interface TocOptions {
  levels: number; // 1..6
  leader: "dots" | "dash" | "none";
  pageNumbers: boolean;
  hyperlinks: boolean;
  title: string;
}

export const DEFAULT_TOC_OPTS: TocOptions = {
  levels: 3,
  leader: "dots",
  pageNumbers: true,
  hyperlinks: true,
  title: "Оглавление",
};

export function buildTocHtml(root: HTMLElement, opts: TocOptions, pageHeightPx = 1122): string {
  const selector = Array.from({ length: Math.min(6, Math.max(1, opts.levels)) }, (_, i) => `h${i + 1}`).join(",");
  const headings = Array.from(root.querySelectorAll<HTMLElement>(selector));
  if (!headings.length) {
    return `<p class="toc-title">${esc(opts.title)}</p><p><em>Заголовки (Заголовок 1–${opts.levels}) не найдены.</em></p>`;
  }
  const leaderChar = opts.leader === "dots" ? "toc-dots" : opts.leader === "dash" ? "toc-dash" : "toc-none";
  const rows = headings.map((h) => {
    if (!h.id) h.id = "h-" + Math.random().toString(36).slice(2, 8);
    const lvl = parseInt(h.tagName[1], 10) || 1;
    const indent = (lvl - 1) * 16;
    const text = (h.textContent || "").trim() || "(пустой заголовок)";
    const pg = estimatePageOf(root, h, pageHeightPx);
    const label = opts.hyperlinks ? `<a href="#${escA(h.id)}">${esc(text)}</a>` : `<span>${esc(text)}</span>`;
    return `<p class="toc-row" style="padding-left:${indent}px">${label}${opts.pageNumbers ? `<span class="${leaderChar}"></span><span class="toc-pg">${pg}</span>` : ""}</p>`;
  }).join("");
  return `<p class="toc-title">${esc(opts.title)}</p>${rows}`;
}

export function updateAllTocs(root: HTMLElement, pageHeightPx = 1122): number {
  let n = 0;
  root.querySelectorAll<HTMLElement>("[data-toc]").forEach((el) => {
    let opts = DEFAULT_TOC_OPTS;
    const raw = el.getAttribute("data-toc-opts");
    if (raw) { try { opts = { ...DEFAULT_TOC_OPTS, ...JSON.parse(raw) }; } catch { /* ignore */ } }
    el.innerHTML = buildTocHtml(root, opts, pageHeightPx);
    n++;
  });
  return n;
}

/* ==================== CROSS-REFERENCES (REF / PAGEREF / NOTEREF) ==================== */
export function updateCrossRefs(root: HTMLElement, pageHeightPx = 1122): number {
  let n = 0;
  root.querySelectorAll<HTMLElement>("[data-xref]").forEach((el) => {
    const kind = el.getAttribute("data-xref") || "REF";
    const targetId = el.getAttribute("data-xref-target") || "";
    const target = targetId ? root.querySelector<HTMLElement>(`#${CSS.escape ? CSS.escape(targetId) : targetId}`) : null;
    if (!target) return;
    if (kind === "PAGEREF") el.textContent = String(estimatePageOf(root, target, pageHeightPx));
    else if (kind === "NOTEREF") el.textContent = (target.textContent || "").trim();
    else el.textContent = (target.textContent || "").trim().slice(0, 80);
    n++;
  });
  return n;
}

/* ==================== INDEX (XE / INDEX) ==================== */
export function buildIndexHtml(root: HTMLElement, pageHeightPx = 1122): string {
  const entries = Array.from(root.querySelectorAll<HTMLElement>("span.aw-xe[data-xe]"));
  if (!entries.length) return `<p class="toc-title">Предметный указатель</p><p><em>Метки XE не найдены. Выделите термин и выберите «Ссылки → Пометить элемент».</em></p>`;
  const map = new Map<string, Set<number>>();
  entries.forEach((el) => {
    const main = (el.getAttribute("data-xe") || "").trim();
    const sub = (el.getAttribute("data-xe-sub") || "").trim();
    if (!main) return;
    const key = sub ? `${main}::${sub}` : main;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key)!.add(estimatePageOf(root, el, pageHeightPx));
  });
  const sorted = Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b, "ru"));
  let lastLetter = "";
  const rows: string[] = [];
  for (const [key, pgs] of sorted) {
    const [main, sub] = key.split("::");
    const letter = main[0].toUpperCase();
    if (letter !== lastLetter) {
      lastLetter = letter;
      rows.push(`<p style="font-weight:700;margin:8pt 0 2pt">${esc(letter)}</p>`);
    }
    const list = Array.from(pgs).sort((a, b) => a - b).join(", ");
    rows.push(`<p style="margin:1pt 0;padding-left:${sub ? 18 : 0}px">${esc(sub || main)} — ${list}</p>`);
  }
  return `<p class="toc-title">Предметный указатель</p><div style="column-count:2;column-gap:24px">${rows.join("")}</div>`;
}

/* ==================== TABLE OF AUTHORITIES (TA / TOA) ==================== */
export const TOA_CATEGORIES = ["Законы", "Судебная практика", "Нормативные акты", "Статьи и монографии", "Прочее"] as const;

export function buildToaHtml(root: HTMLElement, pageHeightPx = 1122): string {
  const entries = Array.from(root.querySelectorAll<HTMLElement>("span.aw-ta[data-ta]"));
  if (!entries.length) return `<p class="toc-title">Таблица ссылок</p><p><em>Метки TA не найдены. Используйте «Ссылки → Пометить ссылку».</em></p>`;
  const byCat = new Map<string, Map<string, Set<number>>>();
  entries.forEach((el) => {
    const cat = el.getAttribute("data-ta-cat") || "Прочее";
    const text = (el.getAttribute("data-ta") || "").trim();
    if (!text) return;
    if (!byCat.has(cat)) byCat.set(cat, new Map());
    const m = byCat.get(cat)!;
    if (!m.has(text)) m.set(text, new Set());
    m.get(text)!.add(estimatePageOf(root, el, pageHeightPx));
  });
  const html: string[] = ['<p class="toc-title">Таблица ссылок</p>'];
  for (const [cat, items] of byCat) {
    html.push(`<p style="font-weight:700;margin:8pt 0 2pt">${esc(cat)}</p>`);
    Array.from(items.entries()).sort(([a], [b]) => a.localeCompare(b, "ru")).forEach(([t, pgs]) => {
      html.push(`<p style="margin:1pt 0;padding-left:14px">${esc(t)} — ${Array.from(pgs).sort((a, b) => a - b).join(", ")}</p>`);
    });
  }
  return html.join("");
}

/* ==================== FOOTNOTE / ENDNOTE OPTIONS ==================== */
export interface NoteOptions {
  fnFormat: "decimal" | "lowerRoman" | "upperRoman" | "lowerLetter" | "symbols";
  fnStart: number;
  fnRestart: "continuous" | "eachSection" | "eachPage";
  fnPlace: "pageBottom" | "belowText";
  enFormat: "lowerRoman" | "decimal" | "upperRoman" | "lowerLetter";
  enStart: number;
  enPlace: "endDoc" | "endSection";
}

export const DEFAULT_NOTE_OPTS: NoteOptions = {
  fnFormat: "decimal",
  fnStart: 1,
  fnRestart: "continuous",
  fnPlace: "pageBottom",
  enFormat: "lowerRoman",
  enStart: 1,
  enPlace: "endDoc",
};

const NOTE_SYMS = ["*", "†", "‡", "§", "‖", "¶"];
const toRoman = (n: number, upper: boolean) => {
  const t: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let s = "";
  let k = Math.max(1, n);
  for (const [v, r] of t) while (k >= v) { s += r; k -= v; }
  return upper ? s : s.toLowerCase();
};
export function formatNoteMark(n: number, fmt: NoteOptions["fnFormat"]): string {
  if (fmt === "lowerRoman") return toRoman(n, false);
  if (fmt === "upperRoman") return toRoman(n, true);
  if (fmt === "lowerLetter") return String.fromCharCode(97 + ((Math.max(1, n) - 1) % 26));
  if (fmt === "symbols") return NOTE_SYMS[(Math.max(1, n) - 1) % NOTE_SYMS.length].repeat(Math.floor((Math.max(1, n) - 1) / NOTE_SYMS.length) + 1);
  return String(n);
}

export function renumberNotes(root: HTMLElement, opts: NoteOptions): void {
  const renum = (kind: "fn" | "en", fmt: NoteOptions["fnFormat"], start: number) => {
    const refs = Array.from(root.querySelectorAll<HTMLElement>(`sup.${kind}ref`));
    const items = Array.from(root.querySelectorAll<HTMLElement>(`.${kind}-area p.note-item`));
    refs.forEach((r, i) => {
      const m = formatNoteMark(start + i, fmt);
      r.textContent = m;
      const item = items[i];
      if (item) {
        const markEl = item.querySelector("sup");
        if (markEl) markEl.textContent = m;
      }
    });
  };
  renum("fn", opts.fnFormat, opts.fnStart);
  renum("en", opts.enFormat, opts.enStart);
}

/* ==================== UNIFIED F9 UPDATE ALL FIELDS ==================== */
export function updateAllDocumentFields(
  root: HTMLElement,
  values: FieldValues,
  extra: ExtraFieldCtx = {},
  citeStyle: CiteStyle = "gost",
  pageHeightPx = 1122
): { fields: number; tocs: number; caps: number; xrefs: number; cites: number; indexes: number } {
  const caps = updateCaptions(root);
  const fields = updateBodyFieldSpans(root, values, extra);
  const tocs = updateAllTocs(root, pageHeightPx) + updateListOfFigures(root, pageHeightPx);
  const xrefs = updateCrossRefs(root, pageHeightPx);
  const cites = updateCitationsAndBib(root, citeStyle);
  let indexes = 0;
  root.querySelectorAll<HTMLElement>("[data-index]").forEach((el) => { el.innerHTML = buildIndexHtml(root, pageHeightPx); indexes++; });
  root.querySelectorAll<HTMLElement>("[data-toa]").forEach((el) => { el.innerHTML = buildToaHtml(root, pageHeightPx); indexes++; });
  return { fields, tocs, caps, xrefs, cites, indexes };
}
