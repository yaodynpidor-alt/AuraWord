/* Paragraph and Font dialogs.
 * Rules (see docs/AURAWORD_IMPLEMENTATION_REPORT.md):
 *  - values are READ from the selected paragraphs / text (never defaults); if the selection is mixed the control shows «(разные)» / is empty;
 *  - only fields the user actually changed are written (so OK on a mixed selection never flattens untouched properties);
 *  - OK = ONE logical operation (ed.batch) = ONE Ctrl+Z; Cancel does not touch the document;
 *  - reopening shows the values that were just applied (they are read back from the DOM). */
import type { AppCtx, Field } from "./types";
import { FONTS } from "./useEditor";

const PX_CM = 37.7953;
const MIX = "__mixed";
const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const hex = (css: string): string => {
  const m = css.match(/rgba?\(([^)]+)\)/);
  if (!m) return css.startsWith("#") ? css : "";
  const [r, g, b, a = "1"] = m[1].split(/[ ,/]+/).filter(Boolean);
  if (+a === 0) return "";
  return "#" + [r, g, b].map((n) => Math.round(+n).toString(16).padStart(2, "0")).join("");
};

type Rec = Record<string, string>;
const SIDES = [["top", "bt", "Top"], ["bottom", "bb", "Bottom"], ["left", "bl", "Left"], ["right", "br", "Right"]] as const;
export const BORDER_WIDTHS = ["0.25", "0.5", "0.75", "1", "1.5", "2.25", "3", "4.5", "6"];

export function readParagraph(el: HTMLElement): Rec {
  const cs = getComputedStyle(el), st = el.style;
  const ta = st.textAlign || cs.textAlign;
  const ti = parseFloat(cs.textIndent) / PX_CM || 0;
  const lhInline = st.lineHeight, rule = el.getAttribute("data-lh-rule");
  let lmode = "single", lval = "1";
  if (lhInline && /^[\d.]+$/.test(lhInline)) { lval = lhInline; lmode = lhInline === "1" ? "single" : lhInline === "1.5" ? "1.5" : lhInline === "2" ? "double" : "multiple"; }
  else if (lhInline && /(pt|px)$/.test(lhInline)) { lmode = rule === "atLeast" ? "atLeast" : "exact"; lval = String(round(lhInline.endsWith("px") ? parseFloat(lhInline) * 0.75 : parseFloat(lhInline), 1)); }
  else { const ratio = round(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize), 2); if (ratio && Number.isFinite(ratio)) { lval = String(ratio); lmode = ratio === 1 ? "single" : ratio === 1.5 ? "1.5" : ratio === 2 ? "double" : "multiple"; } }
  const r: Rec = {
    align: ta === "center" ? "center" : ta === "right" || ta === "end" ? "right" : ta === "justify" ? "justify" : "left",
    dir: cs.direction === "rtl" ? "rtl" : "ltr",
    left: String(round(parseFloat(cs.marginLeft) / PX_CM || 0)),
    right: String(round(parseFloat(cs.marginRight) / PX_CM || 0)),
    special: ti > 0.005 ? "first" : ti < -0.005 ? "hanging" : "none",
    by: String(round(Math.abs(ti))),
    before: String(round(parseFloat(cs.marginTop) * 0.75 || 0, 1)),
    after: String(round(parseFloat(cs.marginBottom) * 0.75 || 0, 1)),
    lmode, lval,
    widow: el.getAttribute("data-widow") === "0" ? "" : "1",
    kn: st.breakAfter === "avoid" || st.pageBreakAfter === "avoid" ? "1" : "",
    kl: st.breakInside === "avoid" || st.pageBreakInside === "avoid" ? "1" : "",
    pb: st.breakBefore === "page" || st.pageBreakBefore === "always" ? "1" : "",
    shd: hex(cs.backgroundColor),
    bstyle: "solid", bw: "0.75", bcol: "#000000",
  };
  let first = true;
  for (const [, key, S] of SIDES) {
    const style = (cs as unknown as Rec)[`border${S}Style`], w = parseFloat((cs as unknown as Rec)[`border${S}Width`]);
    const on = style && style !== "none" && w > 0;
    r[key] = on ? "1" : "";
    if (on && first) {
      first = false; r.bstyle = style;
      const pt = round(w * 0.75, 2); r.bw = BORDER_WIDTHS.reduce((a, b) => (Math.abs(+b - pt) < Math.abs(+a - pt) ? b : a));
      r.bcol = hex((cs as unknown as Rec)[`border${S}Color`]) || "#000000";
    }
  }
  return r;
}

export function openParagraphDialog(c: AppCtx) {
  if (c.openParagraphModal) { c.openParagraphModal(); return; }
  const { ed } = c;
  const blocks = ed.selectedBlocks();
  if (!blocks.length) return c.toast("Установите курсор в абзац");
  const all = blocks.map(readParagraph);
  const init: Rec = {};
  for (const k of Object.keys(all[0])) init[k] = all.every((x) => x[k] === all[0][k]) ? all[0][k] : MIX;
  const mixSel = (k: string, options: { v: string; l: string }[]) => (init[k] === MIX ? [{ v: MIX, l: "(разные)" }, ...options] : options);
  const val = (k: string, numeric = false) => (init[k] === MIX ? (numeric ? "" : MIX) : init[k]);
  const chk = (k: string) => (init[k] === MIX ? "" : init[k]);
  const fields: Field[] = [
    { key: "g1", label: "Общие", type: "group", cols: 2 },
    { key: "align", label: "Выравнивание", type: "select", value: val("align"), options: mixSel("align", [{ v: "left", l: "По левому краю" }, { v: "center", l: "По центру" }, { v: "right", l: "По правому краю" }, { v: "justify", l: "По ширине" }]) },
    { key: "dir", label: "Направление текста", type: "select", value: val("dir"), options: mixSel("dir", [{ v: "ltr", l: "Слева направо" }, { v: "rtl", l: "Справа налево" }]) },
    { key: "g2", label: "Отступы", type: "group" },
    { key: "left", label: "Слева", type: "number", unit: "см", step: 0.25, value: val("left", true) },
    { key: "right", label: "Справа", type: "number", unit: "см", step: 0.25, value: val("right", true) },
    { key: "special", label: "Первая строка", type: "select", value: val("special"), options: mixSel("special", [{ v: "none", l: "(нет)" }, { v: "first", l: "Отступ" }, { v: "hanging", l: "Выступ" }]) },
    { key: "by", label: "На", type: "number", unit: "см", step: 0.25, value: init.by === MIX ? "" : init.by === "0" ? "1.25" : init.by },
    { key: "g3", label: "Интервалы", type: "group" },
    { key: "before", label: "Перед абзацем", type: "number", unit: "пт", step: 1, value: val("before", true) },
    { key: "after", label: "После абзаца", type: "number", unit: "пт", step: 1, value: val("after", true) },
    { key: "lmode", label: "Междустрочный", type: "select", value: val("lmode"), options: mixSel("lmode", [{ v: "single", l: "Одинарный" }, { v: "1.5", l: "1,5 строки" }, { v: "double", l: "Двойной" }, { v: "atLeast", l: "Минимум" }, { v: "exact", l: "Точно" }, { v: "multiple", l: "Множитель" }]) },
    { key: "lval", label: "Значение (множитель; пт — для «Минимум»/«Точно»)", type: "number", step: 0.05, value: val("lval", true) },
    { key: "g4", label: "Положение на странице", type: "group" },
    { key: "widow", label: "Запрет висячих строк", type: "check", value: chk("widow") },
    { key: "kn", label: "Не отрывать от следующего", type: "check", value: chk("kn") },
    { key: "kl", label: "Не разрывать абзац", type: "check", value: chk("kl") },
    { key: "pb", label: "С новой страницы", type: "check", value: chk("pb") },
    { key: "g5", label: "Границы и заливка", type: "group" },
    { key: "bt", label: "Верхняя граница", type: "check", value: chk("bt") },
    { key: "bb", label: "Нижняя граница", type: "check", value: chk("bb") },
    { key: "bl", label: "Левая граница", type: "check", value: chk("bl") },
    { key: "br", label: "Правая граница", type: "check", value: chk("br") },
    { key: "bstyle", label: "Тип линии", type: "select", value: val("bstyle"), options: mixSel("bstyle", [{ v: "solid", l: "Сплошная" }, { v: "dashed", l: "Штриховая" }, { v: "dotted", l: "Пунктирная" }, { v: "double", l: "Двойная" }]) },
    { key: "bw", label: "Толщина", type: "select", value: val("bw"), options: mixSel("bw", BORDER_WIDTHS.map((w) => ({ v: w, l: w.replace(".", ",") + " пт" }))) },
    { key: "bcol", label: "Цвет границы", type: "color", value: val("bcol") === MIX ? "#000000" : val("bcol") },
    { key: "shd", label: "Заливка", type: "color", value: init.shd === MIX ? "" : init.shd },
  ];
  const start = Object.fromEntries(fields.map((f) => [f.key, f.value ?? ""])) as Rec;
  c.ask("Абзац", fields).then((r) => {
    if (!r) return;
    const changed = new Set(Object.keys(r).filter((k) => r[k] !== start[k]));
    if (!changed.size) return;
    const n = (k: string) => (r[k] === "" ? 0 : +r[k] || 0);
    ed.batch(() => ed.applyBlock((e) => {
      const set = (k: string, v: string) => ((e.style as unknown as Rec)[k] = v);
      if (changed.has("align") && r.align !== MIX) set("textAlign", r.align);
      if (changed.has("dir") && r.dir !== MIX) {
        if (r.dir === "rtl") { set("direction", "rtl"); e.setAttribute("dir", "rtl"); } else { set("direction", "ltr"); e.setAttribute("dir", "ltr"); }
      }
      if (changed.has("left")) set("marginLeft", n("left") + "cm");
      if (changed.has("right")) set("marginRight", n("right") + "cm");
      if (changed.has("special") || changed.has("by")) {
        const sp = r.special === MIX ? readParagraph(e).special : r.special;
        const by = Math.abs(+r.by || 0);
        set("textIndent", sp === "first" ? by + "cm" : sp === "hanging" ? -by + "cm" : "0cm");
      }
      if (changed.has("before")) set("marginTop", n("before") + "pt");
      if (changed.has("after")) set("marginBottom", n("after") + "pt");
      if (changed.has("lmode") || changed.has("lval")) {
        const mode = r.lmode === MIX ? readParagraph(e).lmode : r.lmode, v = +r.lval || 1;
        e.removeAttribute("data-lh-rule");
        if (mode === "single") set("lineHeight", "1");
        else if (mode === "1.5") set("lineHeight", "1.5");
        else if (mode === "double") set("lineHeight", "2");
        else if (mode === "multiple") set("lineHeight", String(v));
        else { set("lineHeight", v + "pt"); if (mode === "atLeast") e.setAttribute("data-lh-rule", "atLeast"); }
      }
      if (changed.has("widow")) { if (r.widow) e.removeAttribute("data-widow"); else e.setAttribute("data-widow", "0"); }
      if (changed.has("kn")) set("breakAfter", r.kn ? "avoid" : "");
      if (changed.has("kl")) set("breakInside", r.kl ? "avoid" : "");
      if (changed.has("pb")) set("breakBefore", r.pb ? "page" : "");
      if (["bt", "bb", "bl", "br", "bstyle", "bw", "bcol"].some((k) => changed.has(k))) {
        const cur = readParagraph(e);
        const pick = (k: string) => (changed.has(k) && r[k] !== MIX ? r[k] : cur[k]);
        for (const [side, key, S] of SIDES) {
          const on = changed.has(key) ? !!r[key] : !!cur[key];
          if (on) { set(`border${S}`, `${pick("bw")}pt ${pick("bstyle")} ${pick("bcol")}`); set(`padding${S}`, side === "left" || side === "right" ? "4pt" : "1pt"); }
          else { set(`border${S}`, "none"); set(`padding${S}`, ""); }
        }
      }
      if (changed.has("shd")) set("backgroundColor", r.shd || "");
    }));
  });
}

/* ---------------- Font dialog ---------------- */
// custom character attributes understood by docxWrite/docxRead (data-ul, data-ulc, data-dstrike, data-vanish, data-fx)
const UL_CSS: Record<string, string> = { double: "double", dotted: "dotted", dash: "dashed", wave: "wavy" };
const UL = [["none", "(нет)"], ["single", "Одинарное"], ["double", "Двойное"], ["thick", "Толстое"], ["dotted", "Точечное"], ["dash", "Пунктирное"], ["wave", "Волнистое"]];

/** remove a custom character attribute (+ its CSS) from every element that intersects the selection — CSS on a new span cannot cancel it */
function stripAttr(root: HTMLElement, range: Range, attr: string, css: string[]) {
  root.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((n) => {
    if (!range.intersectsNode(n)) return;
    n.removeAttribute(attr);
    css.forEach((p) => n.style.removeProperty(p));
  });
}

export function fontDialog(c: AppCtx) {
  if (c.openFontModal) { c.openFontModal(); return; }
  const { ed } = c;
  ed.restore();
  const sel = window.getSelection();
  const node = sel?.anchorNode;
  const el = (node ? (node.nodeType === 3 ? node.parentElement : (node as HTMLElement)) : null) as HTMLElement | null;
  if (!sel || !el || !ed.ref.current?.contains(el)) return c.toast("Установите курсор в текст");
  if (sel.isCollapsed) return c.toast("Выделите текст, к которому нужно применить форматирование");
  const f = ed.fmt;
  const cs = getComputedStyle(el);
  const near = (a: string) => el.closest(`[${a}]`)?.getAttribute(a) ?? "";
  const init: Rec = {
    font: f.font, size: String(f.size), b: f.bold ? "1" : "", i: f.italic ? "1" : "",
    col: hex(cs.color) || "#000000",
    ul: near("data-ul") || (f.underline ? "single" : "none"), ulc: near("data-ulc"),
    s: f.strike && !near("data-dstrike") ? "1" : "", ds: near("data-dstrike") ? "1" : "",
    sup: f.sup ? "1" : "", sub: f.sub ? "1" : "",
    sc: cs.fontVariantCaps === "small-caps" ? "1" : "", caps: cs.textTransform === "uppercase" ? "1" : "",
    hid: near("data-vanish") ? "1" : "", fx: near("data-fx").split(/\s+/)[0] ?? "",
    hl: hex(cs.backgroundColor),
    spc: String(round(parseFloat(cs.letterSpacing) * 0.75 || 0, 2)), pos: "0",
  };
  const fonts = FONTS.map((x) => ({ v: x.label, l: x.label }));
  if (!fonts.some((x) => x.v === f.font)) fonts.unshift({ v: f.font, l: f.font });
  const fields: Field[] = [
    { key: "g1", label: "Шрифт", type: "group", cols: 2 },
    { key: "font", label: "Шрифт", type: "select", value: init.font, options: fonts, wide: true },
    { key: "size", label: "Размер", type: "number", unit: "пт", step: 0.5, value: init.size },
    { key: "col", label: "Цвет текста", type: "color", value: init.col },
    { key: "b", label: "Полужирный", type: "check", value: init.b }, { key: "i", label: "Курсив", type: "check", value: init.i },
    { key: "g2", label: "Подчёркивание", type: "group" },
    { key: "ul", label: "Вид подчёркивания", type: "select", value: init.ul, options: UL.map(([v, l]) => ({ v, l })) },
    { key: "ulc", label: "Цвет подчёркивания (пусто — авто)", type: "color", value: init.ulc },
    { key: "g3", label: "Видоизменение", type: "group" },
    { key: "s", label: "Зачёркнутый", type: "check", value: init.s }, { key: "ds", label: "Двойное зачёркивание", type: "check", value: init.ds },
    { key: "sup", label: "Надстрочный", type: "check", value: init.sup }, { key: "sub", label: "Подстрочный", type: "check", value: init.sub },
    { key: "sc", label: "Малые прописные", type: "check", value: init.sc }, { key: "caps", label: "Все прописные", type: "check", value: init.caps },
    { key: "hid", label: "Скрытый", type: "check", value: init.hid },
    { key: "fx", label: "Эффект текста", type: "select", value: init.fx, options: [{ v: "", l: "(нет)" }, { v: "shadow", l: "Тень" }, { v: "outline", l: "Контур" }, { v: "emboss", l: "Рельеф" }, { v: "imprint", l: "Утопленный" }] },
    { key: "hl", label: "Цвет выделения (пусто — нет)", type: "color", value: init.hl },
    { key: "g4", label: "Интервал и положение", type: "group" },
    { key: "spc", label: "Межзнаковый интервал (+ разрежённый)", type: "number", unit: "пт", step: 0.1, value: init.spc },
    { key: "pos", label: "Смещение (+ вверх, − вниз)", type: "number", unit: "пт", step: 0.5, value: init.pos },
  ];
  const range = sel.getRangeAt(0).cloneRange();
  c.ask("Шрифт", fields).then((r) => {
    if (!r) return;
    const ch = (k: string) => r[k] !== init[k];
    if (!Object.keys(init).some(ch)) return;
    ed.batch(() => {
      const root = ed.ref.current!;
      if (ch("font")) { const fo = FONTS.find((x) => x.label === r.font); if (fo) ed.setFont(fo.stack); }
      if (ch("size") && +r.size > 0) ed.setSize(+r.size);
      if (ch("b")) ed.exec("bold");
      if (ch("i")) ed.exec("italic");
      if (ch("sup")) ed.exec("superscript");
      if (ch("sub")) ed.exec("subscript");
      if (ch("col") && r.col) ed.exec("foreColor", r.col);
      if (ch("hl")) ed.exec("hiliteColor", r.hl || "transparent");
      // strike / double strike
      if (ch("s") || ch("ds")) {
        if (init.ds && !r.ds) stripAttr(root, range, "data-dstrike", ["text-decoration-line", "text-decoration-style"]);
        if (r.ds) { if (f.strike) ed.exec("strikeThrough"); }
        else if (!!r.s !== (f.strike && !init.ds)) ed.exec("strikeThrough");
      }
      // underline
      const customUl = r.ul !== "none" && (r.ul !== "single" || !!r.ulc);
      if (ch("ul") || ch("ulc")) {
        if (init.ul !== "single" && init.ul !== "none") stripAttr(root, range, "data-ul", ["text-decoration-line", "text-decoration-style", "text-decoration-thickness", "text-decoration-color"]);
        if (init.ulc) stripAttr(root, range, "data-ulc", ["text-decoration-color"]);
        if (r.ul === "none" && f.underline) ed.exec("underline");
        else if (r.ul === "single" && !r.ulc && !f.underline) ed.exec("underline");
      }
      if (ch("hid") && !r.hid) stripAttr(root, range, "data-vanish", []);
      if (ch("fx")) stripAttr(root, range, "data-fx", ["text-shadow", "-webkit-text-stroke"]);
      if (ch("sc") && !r.sc) root.querySelectorAll<HTMLElement>("*").forEach((n) => { if (range.intersectsNode(n) && n.style.fontVariantCaps) n.style.fontVariantCaps = "normal"; });
      if (ch("caps") && !r.caps) root.querySelectorAll<HTMLElement>("*").forEach((n) => { if (range.intersectsNode(n) && n.style.textTransform === "uppercase") n.style.textTransform = "none"; });
      const spc = +r.spc || 0, pos = +r.pos || 0;
      const needInline = ((ch("ul") || ch("ulc")) && customUl) || (ch("ds") && r.ds) || (ch("sc") && r.sc) || (ch("caps") && r.caps) || (ch("hid") && r.hid) || (ch("fx") && r.fx) || ch("spc") || ch("pos");
      if (needInline) {
        ed.applyInline((sp) => {
          const lines: string[] = [];
          if ((ch("ul") || ch("ulc")) && customUl) {
            lines.push("underline");
            sp.setAttribute("data-ul", r.ul);
            sp.style.setProperty("text-decoration-style", UL_CSS[r.ul] ?? "solid");
            if (r.ul === "thick") sp.style.setProperty("text-decoration-thickness", "2px");
            if (r.ulc) { sp.setAttribute("data-ulc", r.ulc); sp.style.setProperty("text-decoration-color", r.ulc); }
          }
          if (ch("ds") && r.ds) { lines.push("line-through"); sp.setAttribute("data-dstrike", "1"); if (!lines.includes("underline")) sp.style.setProperty("text-decoration-style", "double"); }
          if (lines.length) sp.style.setProperty("text-decoration-line", lines.join(" "));
          if (ch("sc") && r.sc) sp.style.fontVariant = "small-caps";
          if (ch("caps") && r.caps) sp.style.textTransform = "uppercase";
          if (ch("hid") && r.hid) sp.setAttribute("data-vanish", "1");
          if (ch("fx") && r.fx) {
            sp.setAttribute("data-fx", r.fx);
            if (r.fx === "shadow") sp.style.textShadow = "1px 1px 2px rgba(0,0,0,.45)";
            if (r.fx === "outline") sp.style.setProperty("-webkit-text-stroke", "0.6px currentColor");
            if (r.fx === "emboss") sp.style.textShadow = "1px 1px 0 #fff,-1px -1px 0 #888";
            if (r.fx === "imprint") sp.style.textShadow = "-1px -1px 0 #fff,1px 1px 0 #888";
          }
          if (ch("spc")) sp.style.letterSpacing = spc + "pt";
          if (ch("pos")) sp.style.verticalAlign = pos + "pt";
        });
      }
    });
  });
}
