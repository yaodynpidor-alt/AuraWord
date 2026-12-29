import { useEffect, useMemo, useState } from "react";
import type { AppCtx } from "../types";
import { SIZES } from "../useEditor";
import {
  COLOR_THEMES,
  FONT_CATEGORY_LABELS,
  STANDARD_COLORS,
  TEXT_EFFECTS,
  TEXT_GRADIENTS,
  UNDERLINE_STYLES,
  applyDocTheme,
  applyTextEffectToSpan,
  applyTextGradientToSpan,
  buildOpenTypeString,
  canEnumerateLocalFonts,
  getAllFonts,
  getDocTheme,
  isFontAvailable,
  loadFontSubs,
  loadLocalFonts,
  loadThemeFonts,
  resolveFontStack,
  saveFontSubs,
  saveThemeFonts,
  themeMatrix,
  type FontEntry,
  type FontSubRule,
  type ThemeFonts,
} from "../fonts";
import { Icon } from "../icons";

const hex = (css: string): string => {
  const m = css.match(/rgba?\(([^)]+)\)/);
  if (!m) return css.startsWith("#") ? css : "";
  const [r, g, b, a = "1"] = m[1].split(/[ ,/]+/).filter(Boolean);
  if (+a === 0) return "";
  return "#" + [r, g, b].map((n) => Math.round(+n).toString(16).padStart(2, "0")).join("");
};
const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

function stripAttr(root: HTMLElement, range: Range, attr: string, cssProps: string[]) {
  root.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((n) => {
    if (!range.intersectsNode(n)) return;
    n.removeAttribute(attr);
    cssProps.forEach((p) => n.style.removeProperty(p));
  });
}

interface FontState {
  font: string;
  size: string;
  bold: boolean;
  italic: boolean;
  col: string;
  tgrad: string;
  hl: string;
  ul: string;
  ulc: string;
  strike: boolean;
  dstrike: boolean;
  sup: boolean;
  sub: boolean;
  smallCaps: boolean;
  allCaps: boolean;
  hidden: boolean;
  fx: string;
  scale: string;
  spacingMode: "normal" | "expanded" | "condensed";
  spacingPt: string;
  posMode: "normal" | "raised" | "lowered";
  posPt: string;
  kernOn: boolean;
  kernPt: string;
  ligatures: string;
  numSpacing: string;
  numForms: string;
  stylSet: string;
}

export function FontModal({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const { ed } = ctx;
  const [tab, setTab] = useState<"font" | "adv" | "themes">("font");
  const [localFonts, setLocalFonts] = useState<FontEntry[]>([]);
  const [loadingLocal, setLoadingLocal] = useState(false);
  const [fontFilter, setFontFilter] = useState("");
  const [themeId, setThemeId] = useState(() => getDocTheme().id);
  const [themeFonts, setThemeFonts] = useState<ThemeFonts>(() => loadThemeFonts());
  const [subs, setSubs] = useState<FontSubRule[]>(() => loadFontSubs());
  const [subFrom, setSubFrom] = useState("");
  const [subTo, setSubTo] = useState("Arial");

  const captured = useMemo(() => {
    ed.restore();
    const sel = window.getSelection();
    const node = sel?.anchorNode;
    const el = (node ? (node.nodeType === 3 ? node.parentElement : (node as HTMLElement)) : null) as HTMLElement | null;
    const valid = !!(sel && el && ed.ref.current?.contains(el));
    const hasSelection = valid && !sel!.isCollapsed;
    const range = valid && sel!.rangeCount ? sel!.getRangeAt(0).cloneRange() : null;
    const cs = valid && el ? getComputedStyle(el) : null;
    const near = (a: string) => (valid && el ? el.closest(`[${a}]`)?.getAttribute(a) ?? "" : "");
    const f = ed.fmt;
    const spcPt = cs ? round(parseFloat(cs.letterSpacing) * 0.75 || 0, 1) : 0;
    const posPtRaw = el?.closest("[data-pos]")?.getAttribute("data-pos") ?? "";
    const posPtNum = posPtRaw ? parseFloat(posPtRaw) : 0;
    const otRaw = near("data-ot");
    const init: FontState = {
      font: f.font,
      size: String(f.size),
      bold: f.bold,
      italic: f.italic,
      col: cs ? hex(cs.color) || "#000000" : "#000000",
      tgrad: near("data-tgrad"),
      hl: cs ? hex(cs.backgroundColor) : "",
      ul: near("data-ul") || (f.underline ? "single" : "none"),
      ulc: near("data-ulc"),
      strike: f.strike && !near("data-dstrike"),
      dstrike: !!near("data-dstrike"),
      sup: f.sup,
      sub: f.sub,
      smallCaps: cs ? cs.fontVariantCaps === "small-caps" : false,
      allCaps: cs ? cs.textTransform === "uppercase" : false,
      hidden: !!near("data-vanish"),
      fx: near("data-fx").split(/\s+/)[0] ?? "",
      scale: near("data-scale") || "100",
      spacingMode: spcPt > 0.05 ? "expanded" : spcPt < -0.05 ? "condensed" : "normal",
      spacingPt: String(Math.abs(spcPt) || 0),
      posMode: posPtNum > 0.05 ? "raised" : posPtNum < -0.05 ? "lowered" : "normal",
      posPt: String(Math.abs(posPtNum) || 0),
      kernOn: !!near("data-kern"),
      kernPt: near("data-kern") || "12",
      ligatures: otRaw.includes("hlig") ? "all" : otRaw.includes("calt") ? "contextual" : otRaw.includes('"liga" 1') ? "standard" : otRaw.includes('"liga" 0') ? "none" : "default",
      numSpacing: otRaw.includes("tnum") ? "tabular" : otRaw.includes("pnum") ? "proportional" : "default",
      numForms: otRaw.includes("onum") ? "oldstyle" : otRaw.includes("lnum") ? "lining" : "default",
      stylSet: (otRaw.match(/ss0[1-5]/)?.[0]) || "none",
    };
    return { valid, hasSelection, range, init };
  }, []);

  const [st, setSt] = useState<FontState>(captured.init);
  const up = <K extends keyof FontState>(k: K, v: FontState[K]) => setSt((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const allFonts = useMemo(() => getAllFonts(localFonts), [localFonts]);
  const filteredFonts = useMemo(() => {
    const q = fontFilter.trim().toLowerCase();
    if (!q) return allFonts;
    return allFonts.filter((f) => f.label.toLowerCase().includes(q) || f.family.toLowerCase().includes(q));
  }, [allFonts, fontFilter]);

  const groupedFonts = useMemo(() => {
    const map = new Map<FontEntry["category"], FontEntry[]>();
    for (const f of filteredFonts) {
      if (!map.has(f.category)) map.set(f.category, []);
      map.get(f.category)!.push(f);
    }
    return map;
  }, [filteredFonts]);

  const theme = getDocTheme(themeId);
  const matrix = useMemo(() => themeMatrix(theme), [theme]);

  const fetchLocal = async () => {
    setLoadingLocal(true);
    const list = await loadLocalFonts(true);
    setLocalFonts(list);
    setLoadingLocal(false);
    if (list.length) ctx.toast(`Загружено системных шрифтов: ${list.length}`);
    else ctx.toast("Браузер не предоставил доступ к списку установленных шрифтов");
  };

  const apply = () => {
    // Save theme & substitutions even if no text selection
    applyDocTheme(themeId);
    saveThemeFonts(themeFonts);
    saveFontSubs(subs);

    if (!captured.hasSelection || !captured.range) {
      if (tab === "themes") {
        ctx.toast("Тема шрифтов и правила подстановки сохранены");
        onClose();
        return;
      }
      ctx.toast("Выделите текст, чтобы применить параметры шрифта");
      return;
    }

    const init = captured.init;
    const range = captured.range;
    const root = ed.ref.current!;
    const ch = <K extends keyof FontState>(k: K) => st[k] !== init[k];

    ed.batch(() => {
      if (ch("font")) ed.setFont(resolveFontStack(st.font, subs, themeFonts));
      if (ch("size") && +st.size > 0) ed.setSize(+st.size);
      if (ch("bold")) ed.exec("bold");
      if (ch("italic")) ed.exec("italic");
      if (ch("sup")) ed.exec("superscript");
      if (ch("sub")) ed.exec("subscript");
      if (ch("col") && st.col && !st.tgrad) ed.exec("foreColor", st.col);
      if (ch("hl")) ed.exec("hiliteColor", st.hl || "transparent");

      if (ch("strike") || ch("dstrike")) {
        if (init.dstrike && !st.dstrike) stripAttr(root, range, "data-dstrike", ["text-decoration-line", "text-decoration-style"]);
        if (st.dstrike) { if (init.strike) ed.exec("strikeThrough"); }
        else if (st.strike !== init.strike) ed.exec("strikeThrough");
      }
      const customUl = st.ul !== "none" && (st.ul !== "single" || !!st.ulc);
      if (ch("ul") || ch("ulc")) {
        if (init.ul !== "single" && init.ul !== "none") stripAttr(root, range, "data-ul", ["text-decoration-line", "text-decoration-style", "text-decoration-thickness", "text-decoration-color"]);
        if (init.ulc) stripAttr(root, range, "data-ulc", ["text-decoration-color"]);
        if (st.ul === "none" && init.ul !== "none") ed.exec("underline");
        else if (st.ul === "single" && !st.ulc && init.ul === "none") ed.exec("underline");
      }
      if (ch("hidden") && !st.hidden) stripAttr(root, range, "data-vanish", []);
      if (ch("fx")) stripAttr(root, range, "data-fx", ["text-shadow", "-webkit-text-stroke", "-webkit-box-reflect"]);
      if (ch("tgrad") && !st.tgrad) stripAttr(root, range, "data-tgrad", ["background-image", "-webkit-background-clip", "background-clip", "-webkit-text-fill-color"]);
      if (ch("smallCaps") && !st.smallCaps) root.querySelectorAll<HTMLElement>("*").forEach((n) => { if (range.intersectsNode(n) && n.style.fontVariantCaps) n.style.fontVariantCaps = "normal"; });
      if (ch("allCaps") && !st.allCaps) root.querySelectorAll<HTMLElement>("*").forEach((n) => { if (range.intersectsNode(n) && n.style.textTransform === "uppercase") n.style.textTransform = "none"; });

      const spcVal = st.spacingMode === "expanded" ? Math.abs(+st.spacingPt || 0) : st.spacingMode === "condensed" ? -Math.abs(+st.spacingPt || 0) : 0;
      const posVal = st.posMode === "raised" ? Math.abs(+st.posPt || 0) : st.posMode === "lowered" ? -Math.abs(+st.posPt || 0) : 0;
      const scaleNum = Math.max(20, Math.min(400, +st.scale || 100));
      const otStr = buildOpenTypeString({ ligatures: st.ligatures, numSpacing: st.numSpacing, numForms: st.numForms, stylSet: st.stylSet });

      const needInline =
        ((ch("ul") || ch("ulc")) && customUl) ||
        (ch("dstrike") && st.dstrike) ||
        (ch("smallCaps") && st.smallCaps) ||
        (ch("allCaps") && st.allCaps) ||
        (ch("hidden") && st.hidden) ||
        (ch("fx") && !!st.fx) ||
        (ch("tgrad") && !!st.tgrad) ||
        ch("scale") ||
        ch("spacingMode") ||
        ch("spacingPt") ||
        ch("posMode") ||
        ch("posPt") ||
        ch("kernOn") ||
        ch("kernPt") ||
        ch("ligatures") ||
        ch("numSpacing") ||
        ch("numForms") ||
        ch("stylSet");

      if (needInline) {
        ed.applyInline((sp) => {
          const lines: string[] = [];
          if ((ch("ul") || ch("ulc")) && customUl) {
            lines.push("underline");
            const meta = UNDERLINE_STYLES.find((u) => u.v === st.ul);
            sp.setAttribute("data-ul", st.ul);
            sp.style.setProperty("text-decoration-style", meta?.css ?? "solid");
            if (meta?.thick) sp.style.setProperty("text-decoration-thickness", meta.thick);
            if (st.ulc) { sp.setAttribute("data-ulc", st.ulc); sp.style.setProperty("text-decoration-color", st.ulc); }
          }
          if (ch("dstrike") && st.dstrike) {
            lines.push("line-through");
            sp.setAttribute("data-dstrike", "1");
            if (!lines.includes("underline")) sp.style.setProperty("text-decoration-style", "double");
          }
          if (lines.length) sp.style.setProperty("text-decoration-line", lines.join(" "));
          if (ch("smallCaps") && st.smallCaps) sp.style.fontVariant = "small-caps";
          if (ch("allCaps") && st.allCaps) sp.style.textTransform = "uppercase";
          if (ch("hidden") && st.hidden) sp.setAttribute("data-vanish", "1");
          if (ch("fx")) applyTextEffectToSpan(sp, st.fx);
          if (ch("tgrad")) applyTextGradientToSpan(sp, st.tgrad);
          if (ch("scale")) {
            if (scaleNum === 100) { sp.removeAttribute("data-scale"); sp.style.removeProperty("display"); sp.style.removeProperty("transform"); sp.style.removeProperty("transform-origin"); }
            else { sp.setAttribute("data-scale", String(scaleNum)); sp.style.display = "inline-block"; sp.style.transform = `scaleX(${scaleNum / 100})`; sp.style.transformOrigin = "left baseline"; }
          }
          if (ch("spacingMode") || ch("spacingPt")) sp.style.letterSpacing = spcVal === 0 ? "normal" : `${spcVal}pt`;
          if (ch("posMode") || ch("posPt")) {
            if (posVal === 0) { sp.removeAttribute("data-pos"); sp.style.verticalAlign = "baseline"; }
            else { sp.setAttribute("data-pos", String(posVal)); sp.style.verticalAlign = `${posVal}pt`; }
          }
          if (ch("kernOn") || ch("kernPt")) {
            if (st.kernOn) { sp.setAttribute("data-kern", st.kernPt || "12"); sp.style.fontKerning = "normal"; }
            else { sp.removeAttribute("data-kern"); sp.style.fontKerning = "none"; }
          }
          if (ch("ligatures") || ch("numSpacing") || ch("numForms") || ch("stylSet")) {
            if (otStr) { sp.setAttribute("data-ot", otStr); sp.style.fontFeatureSettings = otStr; }
            else { sp.removeAttribute("data-ot"); sp.style.removeProperty("font-feature-settings"); }
          }
        });
      }
    });
    onClose();
  };

  // Live preview styles
  const ulMeta = UNDERLINE_STYLES.find((u) => u.v === st.ul);
  const gradMeta = TEXT_GRADIENTS.find((g) => g.id === st.tgrad);
  const previewStyle: React.CSSProperties = {
    fontFamily: resolveFontStack(st.font, subs, themeFonts),
    fontSize: `${Math.min(38, Math.max(9, +st.size || 12))}pt`,
    fontWeight: st.bold ? 700 : 400,
    fontStyle: st.italic ? "italic" : "normal",
    color: gradMeta?.css ? "transparent" : st.col || "#242424",
    backgroundColor: st.hl || "transparent",
    backgroundImage: gradMeta?.css || undefined,
    WebkitBackgroundClip: gradMeta?.css ? "text" : undefined,
    backgroundClip: gradMeta?.css ? "text" : undefined,
    WebkitTextFillColor: gradMeta?.css ? "transparent" : undefined,
    textDecorationLine: [st.ul !== "none" ? "underline" : "", st.strike || st.dstrike ? "line-through" : ""].filter(Boolean).join(" ") || "none",
    textDecorationStyle: (st.ul !== "none" ? ulMeta?.css : st.dstrike ? "double" : "solid") as React.CSSProperties["textDecorationStyle"],
    textDecorationColor: st.ulc || undefined,
    textDecorationThickness: ulMeta?.thick || undefined,
    fontVariantCaps: st.smallCaps ? "small-caps" : "normal",
    textTransform: st.allCaps ? "uppercase" : "none",
    letterSpacing: st.spacingMode === "expanded" ? `${+st.spacingPt || 0}pt` : st.spacingMode === "condensed" ? `-${+st.spacingPt || 0}pt` : undefined,
    verticalAlign: st.posMode === "raised" ? `${+st.posPt || 0}pt` : st.posMode === "lowered" ? `-${+st.posPt || 0}pt` : undefined,
    transform: +st.scale && +st.scale !== 100 ? `scaleX(${Math.max(20, Math.min(400, +st.scale)) / 100})` : undefined,
    fontKerning: st.kernOn ? "normal" : "none",
    fontFeatureSettings: buildOpenTypeString({ ligatures: st.ligatures, numSpacing: st.numSpacing, numForms: st.numForms, stylSet: st.stylSet }) || undefined,
    opacity: st.hidden ? 0.35 : 1,
    textShadow:
      st.fx === "shadow" ? "1.5px 1.5px 2.5px rgba(0,0,0,0.42)"
      : st.fx === "glow" ? "0 0 6px rgba(15,108,189,0.75), 0 0 12px rgba(15,108,189,0.45)"
      : st.fx === "emboss" ? "1px 1px 0 #fff, -1px -1px 0 #808080"
      : st.fx === "imprint" ? "-1px -1px 0 #fff, 1px 1px 0 #808080"
      : undefined,
    WebkitTextStroke: st.fx === "outline" ? "0.7px #242424" : undefined,
  };

  const fontMissing = useMemo(() => {
    const fam = st.font.replace(/\s*\(.*\)$/, "");
    return !isFontAvailable(fam);
  }, [st.font]);

  const addSub = () => {
    const from = subFrom.trim();
    if (!from || !subTo.trim()) return;
    setSubs((p) => [...p.filter((r) => r.from.toLowerCase() !== from.toLowerCase()), { from, to: subTo.trim() }]);
    setSubFrom("");
  };

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal aw-rich-modal" style={{ width: 640 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>Шрифт</span>
          <button className="x" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={16} /></button>
        </div>

        <div className="aw-mtabs">
          <button className={tab === "font" ? "is-active" : ""} onClick={() => setTab("font")}>Шрифт</button>
          <button className={tab === "adv" ? "is-active" : ""} onClick={() => setTab("adv")}>Дополнительно</button>
          <button className={tab === "themes" ? "is-active" : ""} onClick={() => setTab("themes")}>Темы и подстановка</button>
        </div>

        <div className="modal-body" style={{ maxHeight: "68vh", overflow: "auto", gap: 10 }}>
          {!captured.hasSelection && tab !== "themes" && (
            <div className="aw-hint-banner">Выделите фрагмент текста в документе, чтобы применить оформление. Предпросмотр доступен всегда.</div>
          )}

          {tab === "font" && (
            <>
              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-6 flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label className="aw-lbl">Шрифт:</label>
                    {canEnumerateLocalFonts() && (
                      <button className="aw-link-btn" onClick={fetchLocal} disabled={loadingLocal}>
                        {loadingLocal ? "Загрузка..." : localFonts.length ? `Системные (${localFonts.length})` : "Загрузить системные"}
                      </button>
                    )}
                  </div>
                  <input className="aw-inp" placeholder="Поиск шрифта..." value={fontFilter} onChange={(e) => setFontFilter(e.target.value)} />
                  <select className="aw-inp" size={6} style={{ height: 120 }} value={st.font} onChange={(e) => up("font", e.target.value)}>
                    {[...groupedFonts.entries()].map(([cat, items]) => (
                      <optgroup key={cat} label={FONT_CATEGORY_LABELS[cat]}>
                        {items.map((f) => (
                          <option key={f.family} value={f.label} style={{ fontFamily: f.stack }}>{f.label}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {fontMissing && <span className="text-[11px] text-amber-700">Шрифт отсутствует — будет использована подстановка.</span>}
                </div>

                <div className="col-span-3 flex flex-col gap-1">
                  <label className="aw-lbl">Начертание:</label>
                  <select
                    className="aw-inp"
                    size={4}
                    style={{ height: 148 }}
                    value={`${st.bold ? "b" : ""}${st.italic ? "i" : ""}` || "r"}
                    onChange={(e) => {
                      const v = e.target.value;
                      up("bold", v.includes("b"));
                      up("italic", v.includes("i"));
                    }}
                  >
                    <option value="r">Обычный</option>
                    <option value="i">Курсив</option>
                    <option value="b">Полужирный</option>
                    <option value="bi">Полужирный курсив</option>
                  </select>
                </div>

                <div className="col-span-3 flex flex-col gap-1">
                  <label className="aw-lbl">Размер (пт):</label>
                  <input type="number" className="aw-inp" min={1} max={400} step={0.5} value={st.size} onChange={(e) => up("size", e.target.value)} />
                  <select className="aw-inp" size={5} style={{ height: 120 }} value={st.size} onChange={(e) => up("size", e.target.value)}>
                    {SIZES.map((s) => <option key={s} value={String(s)}>{s}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-3 pt-1">
                <div className="col-span-6 flex flex-col gap-1.5">
                  <label className="aw-lbl">Цвет текста (палитра темы «{theme.name}»):</label>
                  <div className="aw-theme-grid">
                    {matrix.map((row, ri) => (
                      <div key={ri} className={"aw-theme-row" + (ri === 0 ? " is-base" : "")}>
                        {row.map((cell, ci) => (
                          <button
                            key={ci}
                            type="button"
                            className={"aw-swatch" + (st.col.toLowerCase() === cell.color.toLowerCase() && !st.tgrad ? " is-sel" : "")}
                            style={{ background: cell.color }}
                            title={`${cell.label} (${cell.color})`}
                            onClick={() => { up("col", cell.color); up("tgrad", ""); }}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 flex-wrap mt-0.5">
                    {STANDARD_COLORS.map((c) => (
                      <button key={c} type="button" className={"aw-swatch" + (st.col.toLowerCase() === c.toLowerCase() && !st.tgrad ? " is-sel" : "")} style={{ background: c }} title={c} onClick={() => { up("col", c); up("tgrad", ""); }} />
                    ))}
                    <input type="color" value={st.col || "#000000"} onChange={(e) => { up("col", e.target.value); up("tgrad", ""); }} className="w-6 h-5 border border-[#c7c7c7] rounded cursor-pointer" title="Другой цвет" />
                  </div>
                </div>

                <div className="col-span-6 flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="aw-lbl">Подчёркивание:</span>
                      <select className="aw-inp" value={st.ul} onChange={(e) => up("ul", e.target.value)}>
                        {UNDERLINE_STYLES.map((u) => <option key={u.v} value={u.v}>{u.l}</option>)}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="aw-lbl">Цвет линии:</span>
                      <div className="flex gap-1 items-center">
                        <input type="color" className="w-8 h-7 border border-[#c7c7c7] rounded" value={st.ulc || "#000000"} onChange={(e) => up("ulc", e.target.value)} />
                        <button className="aw-link-btn" onClick={() => up("ulc", "")}>Авто</button>
                      </div>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="aw-lbl">Градиент текста:</span>
                      <select className="aw-inp" value={st.tgrad} onChange={(e) => up("tgrad", e.target.value)}>
                        {TEXT_GRADIENTS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="aw-lbl">Текстовый эффект:</span>
                      <select className="aw-inp" value={st.fx} onChange={(e) => up("fx", e.target.value)}>
                        {TEXT_EFFECTS.map((fx) => <option key={fx.v} value={fx.v}>{fx.l}</option>)}
                      </select>
                    </label>
                  </div>

                  <label className="flex items-center gap-2 text-[12px]">
                    <span className="aw-lbl">Выделение цветом (маркер):</span>
                    <input type="color" className="w-7 h-6 border border-[#c7c7c7] rounded" value={st.hl || "#ffff00"} onChange={(e) => up("hl", e.target.value)} />
                    <button className="aw-link-btn" onClick={() => up("hl", "")}>Без цвета</button>
                  </label>
                </div>
              </div>

              <div className="aw-fieldset">
                <div className="aw-fieldset-title">Видоизменение</div>
                <div className="grid grid-cols-4 gap-y-1.5 gap-x-2 text-[12px]">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={st.strike} onChange={(e) => { up("strike", e.target.checked); if (e.target.checked) up("dstrike", false); }} />Зачёркнутый</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={st.dstrike} onChange={(e) => { up("dstrike", e.target.checked); if (e.target.checked) up("strike", false); }} />Двойное зачёрк.</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={st.sup} onChange={(e) => { up("sup", e.target.checked); if (e.target.checked) up("sub", false); }} />Надстрочный</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={st.sub} onChange={(e) => { up("sub", e.target.checked); if (e.target.checked) up("sup", false); }} />Подстрочный</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={st.smallCaps} onChange={(e) => { up("smallCaps", e.target.checked); if (e.target.checked) up("allCaps", false); }} />Малые прописные</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={st.allCaps} onChange={(e) => { up("allCaps", e.target.checked); if (e.target.checked) up("smallCaps", false); }} />Все прописные</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={st.hidden} onChange={(e) => up("hidden", e.target.checked)} />Скрытый текст</label>
                </div>
              </div>
            </>
          )}

          {tab === "adv" && (
            <>
              <div className="aw-fieldset">
                <div className="aw-fieldset-title">Интервал и масштаб знаков</div>
                <div className="grid grid-cols-12 gap-3 text-[12px] items-center">
                  <label className="col-span-3 aw-lbl">Масштаб (%):</label>
                  <div className="col-span-9 flex items-center gap-2">
                    <input type="number" className="aw-inp w-24" min={20} max={400} step={5} value={st.scale} onChange={(e) => up("scale", e.target.value)} />
                    <span className="text-[#616161]">По умолчанию 100%</span>
                  </div>

                  <label className="col-span-3 aw-lbl">Интервал:</label>
                  <div className="col-span-9 flex items-center gap-2">
                    <select className="aw-inp w-40" value={st.spacingMode} onChange={(e) => up("spacingMode", e.target.value as FontState["spacingMode"])}>
                      <option value="normal">Обычный</option>
                      <option value="expanded">Разрежённый</option>
                      <option value="condensed">Уплотнённый</option>
                    </select>
                    <span className="aw-lbl">на:</span>
                    <input type="number" className="aw-inp w-20" min={0} max={50} step={0.1} disabled={st.spacingMode === "normal"} value={st.spacingPt} onChange={(e) => up("spacingPt", e.target.value)} />
                    <span className="text-[#616161]">пт</span>
                  </div>

                  <label className="col-span-3 aw-lbl">Смещение:</label>
                  <div className="col-span-9 flex items-center gap-2">
                    <select className="aw-inp w-40" value={st.posMode} onChange={(e) => up("posMode", e.target.value as FontState["posMode"])}>
                      <option value="normal">Обычное</option>
                      <option value="raised">Вверх</option>
                      <option value="lowered">Вниз</option>
                    </select>
                    <span className="aw-lbl">на:</span>
                    <input type="number" className="aw-inp w-20" min={0} max={50} step={0.5} disabled={st.posMode === "normal"} value={st.posPt} onChange={(e) => up("posPt", e.target.value)} />
                    <span className="text-[#616161]">пт</span>
                  </div>

                  <label className="col-span-3 aw-lbl">Кернинг:</label>
                  <div className="col-span-9 flex items-center gap-2">
                    <input type="checkbox" checked={st.kernOn} onChange={(e) => up("kernOn", e.target.checked)} />
                    <span>Для шрифтов размером от</span>
                    <input type="number" className="aw-inp w-20" min={1} max={200} step={0.5} disabled={!st.kernOn} value={st.kernPt} onChange={(e) => up("kernPt", e.target.value)} />
                    <span className="text-[#616161]">пт</span>
                  </div>
                </div>
              </div>

              <div className="aw-fieldset">
                <div className="aw-fieldset-title">Функции OpenType</div>
                <div className="grid grid-cols-2 gap-3 text-[12px]">
                  <label className="flex flex-col gap-1">
                    <span className="aw-lbl">Лигатуры:</span>
                    <select className="aw-inp" value={st.ligatures} onChange={(e) => up("ligatures", e.target.value)}>
                      <option value="default">По умолчанию</option>
                      <option value="none">Нет</option>
                      <option value="standard">Только стандартные</option>
                      <option value="contextual">Стандартные и контекстные</option>
                      <option value="historical">Исторические и дискреционные</option>
                      <option value="all">Все лигатуры</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="aw-lbl">Интервал между цифрами:</span>
                    <select className="aw-inp" value={st.numSpacing} onChange={(e) => up("numSpacing", e.target.value)}>
                      <option value="default">По умолчанию</option>
                      <option value="proportional">Пропорциональный</option>
                      <option value="tabular">Табличный (равной ширины)</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="aw-lbl">Начертание цифр:</span>
                    <select className="aw-inp" value={st.numForms} onChange={(e) => up("numForms", e.target.value)}>
                      <option value="default">По умолчанию</option>
                      <option value="lining">Строчные ровные (lining)</option>
                      <option value="oldstyle">Минускульные (old-style)</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="aw-lbl">Стилистический набор:</span>
                    <select className="aw-inp" value={st.stylSet} onChange={(e) => up("stylSet", e.target.value)}>
                      <option value="none">По умолчанию</option>
                      <option value="ss01">Набор 1 (ss01)</option>
                      <option value="ss02">Набор 2 (ss02)</option>
                      <option value="ss03">Набор 3 (ss03)</option>
                      <option value="ss04">Набор 4 (ss04)</option>
                      <option value="ss05">Набор 5 (ss05)</option>
                    </select>
                  </label>
                </div>
              </div>
            </>
          )}

          {tab === "themes" && (
            <>
              <div className="aw-fieldset">
                <div className="aw-fieldset-title">Цветовая тема документа</div>
                <div className="grid grid-cols-2 gap-2">
                  {COLOR_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={"aw-theme-card" + (themeId === t.id ? " is-active" : "")}
                      onClick={() => setThemeId(t.id)}
                    >
                      <span className="text-[12px] font-medium">{t.name}</span>
                      <span className="flex gap-0.5 mt-1">
                        {t.colors.slice(3, 10).map((c, i) => <span key={i} className="w-4 h-3 rounded-[2px]" style={{ background: c }} />)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="aw-fieldset">
                <div className="aw-fieldset-title">Шрифты темы и системный fallback</div>
                <div className="grid grid-cols-2 gap-3 text-[12px]">
                  <label className="flex flex-col gap-1">
                    <span className="aw-lbl">Шрифт заголовков:</span>
                    <select className="aw-inp" value={themeFonts.heading} onChange={(e) => setThemeFonts((p) => ({ ...p, heading: e.target.value }))}>
                      {allFonts.map((f) => <option key={f.family} value={f.family}>{f.label}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="aw-lbl">Основной шрифт:</span>
                    <select className="aw-inp" value={themeFonts.body} onChange={(e) => setThemeFonts((p) => ({ ...p, body: e.target.value }))}>
                      {allFonts.map((f) => <option key={f.family} value={f.family}>{f.label}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 col-span-2">
                    <span className="aw-lbl">Резервный стек (fallback):</span>
                    <input className="aw-inp" value={themeFonts.fallback} onChange={(e) => setThemeFonts((p) => ({ ...p, fallback: e.target.value }))} />
                  </label>
                </div>
              </div>

              <div className="aw-fieldset">
                <div className="aw-fieldset-title">Подстановка отсутствующих шрифтов</div>
                <div className="flex gap-2 mb-2">
                  <input className="aw-inp flex-1" placeholder="Отсутствующий шрифт (напр., Helvetica Neue)" value={subFrom} onChange={(e) => setSubFrom(e.target.value)} />
                  <span className="self-center text-[#616161]">→</span>
                  <select className="aw-inp flex-1" value={subTo} onChange={(e) => setSubTo(e.target.value)}>
                    {allFonts.map((f) => <option key={f.family} value={f.family}>{f.family}</option>)}
                  </select>
                  <button className="btn" onClick={addSub}>Добавить</button>
                </div>
                {subs.length === 0 ? (
                  <div className="text-[11px] text-[#616161]">Правил подстановки пока нет.</div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {subs.map((r) => (
                      <div key={r.from} className="flex items-center justify-between text-[12px] px-2 py-1 rounded bg-[#f7f7f7] border border-[#e6e6e6]">
                        <span><b>{r.from}</b> → {r.to}</span>
                        <button className="aw-link-btn text-red-700" onClick={() => setSubs((p) => p.filter((x) => x.from !== r.from))}>Удалить</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          <div className="aw-fieldset">
            <div className="aw-fieldset-title">Образец</div>
            <div className="aw-font-preview">
              <span style={previewStyle}>АаБбВв AaBbCc 012345 — fi fl</span>
            </div>
          </div>
        </div>

        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={apply}>ОК</button>
        </div>
      </div>
    </div>
  );
}
