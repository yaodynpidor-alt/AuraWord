import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../icons";
import { Big, ColorGrid, Group, MenuItem, MenuSep, Pop, SmallRow, Spin, Sq, TextIcon, ChevIcon } from "../ui";
import { FONTS, SIZES } from "../useEditor";
import type { AppCtx } from "../types";
import { CATS, LAYOUTS, layoutById, layoutCapabilities, type Cat, type LayoutDef } from "./layouts";
import { COLOR_GROUPS, COLOR_SCHEMES, SA_STYLES, WORDART, countAssistants, findNode, flatten, maxDepthOf, outlineRows, schemeById, styleById, type SAModel } from "./model";
import { DASHES, previewSVG, swatchSVG, thumbSVG } from "./render";
import { readSA } from "./dom";
import type { SA } from "./useSmartArt";

/* ---------------- thumbnails ---------------- */
const Svg = ({ html, className }: { html: string; className?: string }) => <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
export function LayoutThumb({ l, active, onClick, onHover, onLeave, w = 74, h = 56, onDouble }: { l: LayoutDef; active?: boolean; onClick?: () => void; onHover?: () => void; onLeave?: () => void; w?: number; h?: number; onDouble?: () => void }) {
  return (
    <button className={"sa-thumb" + (active ? " is-active" : "")} title={l.name} aria-label={l.name} aria-pressed={!!active} onClick={onClick} onDoubleClick={onDouble} onMouseEnter={onHover} onMouseLeave={onLeave}>
      <Svg html={thumbSVG(l, w, h)} />
    </button>
  );
}
function Preview({ sa, children }: { sa: SA; children: ReactNode }) {
  useEffect(() => () => sa.preview(null), []); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{children}</>;
}

/* ---------------- Insert dialog: "Выбор рисунка SmartArt" ---------------- */
export function SADialog({ c }: { c: AppCtx }) {
  const sa = c.sa;
  const mode = sa.gallery;
  const [cat, setCat] = useState<Cat | "all">("all");
  const [sel, setSel] = useState<string>(mode === "change" && sa.model ? sa.model.layout : "default");
  useEffect(() => { if (mode === "change" && sa.model) { setSel(sa.model.layout); setCat("all"); } }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!mode) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") sa.setGallery(null); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!mode) return null;
  const list = LAYOUTS.filter((l) => cat === "all" || l.cat === cat);
  const cur = layoutById(sel);
  const ok = () => { if (mode === "insert") sa.insert(sel); else sa.setLayout(sel); sa.setGallery(null); };
  return (
    <div className="modal-back" onMouseDown={(e) => e.stopPropagation()}>
      <div className="modal sa-dlg" role="dialog" aria-label="Выбор рисунка SmartArt">
        <div className="dlg-title"><span>Выбор рисунка SmartArt</span><button className="dlg-x" aria-label="Закрыть" onClick={() => sa.setGallery(null)}><Icon name="close" size={14} /></button></div>
        <div className="sa-dlg-body">
          <ul className="sa-cats" role="listbox" aria-label="Категории">
            {[{ id: "all" as const, name: "Все" }, ...CATS].map((k) => (
              <li key={k.id}><button role="option" aria-selected={cat === k.id} className={cat === k.id ? "on" : ""} onClick={() => setCat(k.id)}>{k.name}<span className="n">{k.id === "all" ? LAYOUTS.length : LAYOUTS.filter((l) => l.cat === k.id).length}</span></button></li>
            ))}
          </ul>
          <div className="sa-grid" role="listbox" aria-label="Макеты">
            {list.map((l) => <LayoutThumb key={l.id} l={l} active={sel === l.id} onClick={() => setSel(l.id)} onDouble={() => { setSel(l.id); if (mode === "insert") sa.insert(l.id); else sa.setLayout(l.id); sa.setGallery(null); }} />)}
          </div>
          <div className="sa-side">
            <div className="sa-prev"><Svg html={previewSVG(cur, mode === "change" && sa.model ? sa.model.colors : "accent1_2", mode === "change" && sa.model ? sa.model.style : "simple", 230, 150)} /></div>
            <h3>{cur.name}</h3>
            <p>{cur.desc}</p>
            <p className="sa-lim">{cur.min === cur.max ? `Фигур: ${cur.min}.` : cur.max < 99 ? `Фигур первого уровня: до ${cur.max}.` : "Количество фигур не ограничено."}{cur.depth > 1 ? ` Уровней: до ${cur.depth}.` : ""}{(() => { const caps = layoutCapabilities(cur); return caps.origin === "word-mapped" ? " · Сопоставлен с ID Word (не проверено в Word)." : " · Пользовательский макет AuraWord."; })()}</p>
            {mode === "change" && sa.model && (() => {
              const warns: string[] = [];
              if (sa.model.nodes.length > cur.max) warns.push(`Будут скрыты ${sa.model.nodes.length - cur.max} из ${sa.model.nodes.length} фигур первого уровня (текст сохранится).`);
              if (maxDepthOf(sa.model.nodes) > cur.depth) warns.push(`Текущая глубина (${maxDepthOf(sa.model.nodes)}) превышает предел макета (${cur.depth}).`);
              if (countAssistants(sa.model.nodes) > 0 && !cur.asst) warns.push("В этом макете нет поддержки помощников (данные сохранятся).");
              return warns.length ? <div className="sa-warn" role="alert" style={{ marginTop: 8, padding: "6px 8px", border: "1px solid #d9822b", background: "#fff8eb", color: "#6b3d00", fontSize: 11.5, borderRadius: 4 }}><b>Предупреждение:</b> {warns.join(" ")}</div> : null;
            })()}
          </div>
        </div>
        <div className="modal-f"><button className="btn primary" onClick={ok}>ОК</button><button className="btn" onClick={() => sa.setGallery(null)}>Отмена</button></div>
      </div>
    </div>
  );
}

/* ---------------- Text pane ---------------- */
export function TextPane({ c }: { c: AppCtx }) {
  const sa = c.sa, m = sa.model;
  const refs = useRef<Record<string, HTMLInputElement | null>>({});
  const focusId = useRef<string | null>(null);
  useLayoutEffect(() => { if (focusId.current) { refs.current[focusId.current]?.focus(); focusId.current = null; } });
  if (!sa.textPane || !m || !sa.el) return null;
  const rect = sa.el.getBoundingClientRect();
  const L = sa.layout!;
  const rows = outlineRows(m.nodes);
  const hidden = sa.hiddenIds();
  const left = Math.max(8, Math.min(window.innerWidth - 280, rect.left - 276)), top = Math.max(60, Math.min(window.innerHeight - 360, rect.top));
  const key = (e: React.KeyboardEvent, i: number) => {
    if (e.nativeEvent.isComposing) return;
    const id = rows[i].node.id;
    if (e.key === "Enter") {
      e.preventDefault();
      sa.selectNode(id);
      const created = sa.addShape("after");
      if (created) focusId.current = created;
    } else if (e.key === "Tab") {
      e.preventDefault(); sa.selectNode(id); e.shiftKey ? sa.promote() : sa.demote(); focusId.current = id;
    } else if (e.altKey && e.shiftKey && e.key === "ArrowLeft") {
      e.preventDefault(); sa.selectNode(id); sa.promote(); focusId.current = id;
    } else if (e.altKey && e.shiftKey && e.key === "ArrowRight") {
      e.preventDefault(); sa.selectNode(id); sa.demote(); focusId.current = id;
    } else if (e.altKey && e.shiftKey && e.key === "ArrowUp") {
      e.preventDefault(); sa.selectNode(id); sa.move(-1); focusId.current = id;
    } else if (e.altKey && e.shiftKey && e.key === "ArrowDown") {
      e.preventDefault(); sa.selectNode(id); sa.move(1); focusId.current = id;
    } else if ((e.key === "Backspace" || e.key === "Delete") && !rows[i].node.text && rows.length > 1) {
      e.preventDefault(); sa.selectNode(id); sa.remove(); const p = rows[Math.max(0, i - 1)].node.id; focusId.current = p;
    } else if (e.key === "ArrowDown" && rows[i + 1]) refs.current[rows[i + 1].node.id]?.focus();
    else if (e.key === "ArrowUp" && rows[i - 1]) refs.current[rows[i - 1].node.id]?.focus();
  };
  const paste = (e: React.ClipboardEvent<HTMLInputElement>, i: number) => {
    const raw = e.clipboardData?.getData("text/plain") ?? "";
    if (!/[\r\n]/.test(raw)) return;
    const lines = raw.replace(/\r\n?/g, "\n").split("\n").filter((ln) => ln.trim().length > 0);
    if (lines.length < 2) return;
    e.preventDefault();
    const baseLevel = rows[i].level;
    const parsed = lines.map((ln, idx) => {
      const mSp = ln.match(/^(\t+| +)/);
      const rawIndent = mSp ? mSp[1].replace(/\t/g, "  ").length : 0;
      const lvl = Math.max(1, Math.min(L.depth, baseLevel + Math.floor(rawIndent / 2)));
      return { node: { id: sa.nid(), text: ln.trim(), children: [] }, level: lvl, parentId: null, idx };
    });
    const nextRows = [...rows];
    nextRows[i] = { ...nextRows[i], node: { ...nextRows[i].node, text: parsed[0].node.text } };
    nextRows.splice(i + 1, 0, ...parsed.slice(1));
    sa.outlineEdit(nextRows, nextRows[i].node.id);
    focusId.current = nextRows[i].node.id;
  };
  return (
    <div className="sa-textpane no-print" style={{ left, top }} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Область текста">
      <div className="sa-tp-head"><span>Введите текст здесь</span><button className="x" aria-label="Закрыть область текста" onClick={() => sa.setTextPane(false)}><Icon name="close" size={12} /></button></div>
      {sa.hiddenCount > 0 && (
        <div className="sa-tp-warn" role="alert" style={{ padding: "6px 8px", background: "#fff4e5", borderBottom: "1px solid #e6b87d", fontSize: 11, color: "#6b3d00", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
          <span>Скрыто элементов: <b>{sa.hiddenCount}</b> (текст сохранён).</span>
          <button type="button" className="btn" style={{ padding: "1px 6px", fontSize: 10.5 }} onClick={() => sa.setGallery("change")}>Сменить макет</button>
        </div>
      )}
      {sa.legibilityWarnings.length > 0 && (
        <div className="sa-tp-warn" style={{ padding: "4px 8px", background: "#f5f7fa", borderBottom: "1px solid #d9e1eb", fontSize: 10.5, color: "#4a5568" }}>
          Мелкий текст ({sa.legibilityWarnings.length} фиг. &lt; 9 px): увеличьте размер схемы или сократите текст.
        </div>
      )}
      <div className="sa-tp-body">
        {rows.map((r, i) => {
          const hid = hidden.has(r.node.id);
          const showPic = layoutCapabilities(L).supportsImages && (L.id === "hierPic" || r.level === 1);
          return (
            <div key={r.node.id} className={"sa-tp-row" + (sa.selNode === r.node.id ? " on" : "")} style={{ paddingLeft: 8 + (r.level - 1) * 20 }}>
              <span className="mk" title={hid ? "Этот элемент не отображается в выбранном макете" : r.node.asst ? "Помощник (отображается над подчинёнными)" : ""}>{hid ? <span className="x-red">✕</span> : r.node.asst ? "↳" : r.level === 1 ? "▪" : "–"}</span>
              <input ref={(el) => { refs.current[r.node.id] = el; }} value={r.node.text} placeholder="[Текст]" onFocus={() => sa.selectNode(r.node.id)} onChange={(e) => sa.setText(r.node.id, e.target.value)} onKeyDown={(e) => key(e, i)} onPaste={(e) => paste(e, i)} aria-label={`Элемент ${i + 1}, уровень ${r.level}${r.node.asst ? ", помощник" : ""}`} />
              {showPic && <button className="pic" title="Вставить или заменить рисунок" aria-label="Вставить рисунок" onClick={() => pickImage(sa, r.node.id)}><Icon name="picture" size={14} /></button>}
              {showPic && r.node.img && <button className="pic" title="Убрать рисунок" aria-label="Убрать рисунок" onClick={() => { sa.selectNode(r.node.id); sa.patchNodes({ img: undefined }); }}><Icon name="close" size={11} /></button>}
            </div>
          );
        })}
      </div>
      <div className="sa-tp-foot"><b>{L.name}</b><br />{L.desc}</div>
    </div>
  );
}
export function pickImage(sa: SA, id: string) {
  const i = document.createElement("input"); i.type = "file"; i.accept = "image/*";
  i.onchange = () => { const f = i.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => { sa.selectNode(id); sa.patchNodes({ img: String(r.result) }); }; r.readAsDataURL(f); };
  i.click();
}

/* ---------------- on-canvas overlays: shape text editor + resize/move handles ---------------- */
export function SAOverlays({ c }: { c: AppCtx }) {
  const sa = c.sa;
  const [edit, setEdit] = useState<string | null>(null);
  const [val, setVal] = useState("");
  useEffect(() => {
    const h = (e: Event) => { const id = (e as CustomEvent<string>).detail; const n = sa.model && findNode(sa.model.nodes, id); if (n) { setEdit(id); setVal(n.text); } };
    window.addEventListener("sa-edit", h);
    return () => window.removeEventListener("sa-edit", h);
  });
  useEffect(() => {
    if (!sa.el || !sa.model || edit) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key === "F2" && sa.selNode && sa.model) {
        const n = findNode(sa.model.nodes, sa.selNode);
        if (n) { e.preventDefault(); setEdit(sa.selNode); setVal(n.text); }
      } else if (e.key === "Tab" && sa.model) {
        const hid = sa.hiddenIds();
        const visIds = flatten(sa.model.nodes).map((r) => r.node.id).filter((id) => !hid.has(id));
        if (!visIds.length) return;
        e.preventDefault();
        const idx = sa.selNode ? visIds.indexOf(sa.selNode) : -1;
        const next = e.shiftKey
          ? visIds[(idx - 1 + visIds.length) % visIds.length]
          : visIds[(idx + 1) % visIds.length];
        sa.selectNode(next);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sa.el, sa.model, sa.selNode, edit]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = (ok: boolean) => { if (edit && ok) sa.setText(edit, val); setEdit(null); };
  let box: DOMRect | null = null;
  if (edit && sa.el) { const g = sa.el.querySelector(`.sa-shp[data-nid="${edit}"] .sa-sel`); box = g ? g.getBoundingClientRect() : sa.el.getBoundingClientRect(); }
  return (
    <>
      {edit && box && <textarea autoFocus className="sa-inline" style={{ left: box.left, top: box.top, width: Math.max(box.width, 80), height: Math.max(box.height, 28) }} value={val} onChange={(e) => setVal(e.target.value)} onBlur={() => done(true)} onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); done(false); } if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); done(true); } }} onMouseDown={(e) => e.stopPropagation()} />}
      {sa.el && <Handles el={sa.el} zoom={c.zoom} onResize={(w, h) => sa.setSize(w, h)} onSelectWhole={() => sa.selectNode(null)} root={c.ed.ref.current} />}
    </>
  );
}
export function moveElement(el: HTMLElement, x: number, y: number, root: HTMLElement | null) {
  if (!root) return;
  const doc = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null };
  const r = doc.caretRangeFromPoint?.(x, y);
  let blk: Node | null = r?.startContainer ?? null;
  while (blk && blk.parentNode !== root) blk = blk.parentNode;
  if (!blk || blk === el) return;
  const b = (blk as HTMLElement).getBoundingClientRect?.();
  if (b && y > b.top + b.height / 2) (blk as HTMLElement).after(el); else (blk as HTMLElement).before(el);
}
export function Handles({ el, zoom, onResize, onSelectWhole, root, lock }: { el: HTMLElement; zoom: number; onResize: (w: number, h: number) => void; onSelectWhole?: () => void; root: HTMLElement | null; lock?: boolean }) {
  const [, f] = useState(0);
  useEffect(() => { const h = () => f((n) => n + 1); window.addEventListener("resize", h); document.addEventListener("scroll", h, true); return () => { window.removeEventListener("resize", h); document.removeEventListener("scroll", h, true); }; }, []);
  useLayoutEffect(() => { f((n) => n + 1); }, [el, zoom]);
  if (!el.isConnected) return null;
  const r = el.getBoundingClientRect();
  const s = Math.max(0.1, zoom / 100);
  const start = (dx: -1 | 0 | 1, dy: -1 | 0 | 1) => (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    const w0 = el.offsetWidth, h0 = el.offsetHeight, x0 = e.clientX, y0 = e.clientY, ratio = w0 / h0;
    let nw = w0, nh = h0;
    const mv = (ev: MouseEvent) => {
      nw = Math.max(40, w0 + (dx * (ev.clientX - x0)) / s); nh = Math.max(30, h0 + (dy * (ev.clientY - y0)) / s);
      if (lock || (dx && dy && !ev.shiftKey)) { if (dx && dy) nh = nw / ratio; else if (dx) nh = nw / ratio; else nw = nh * ratio; }
      el.style.width = nw + "px"; el.style.height = nh + "px";
    };
    const up = () => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); onResize(nw, nh); };
    window.addEventListener("mousemove", mv); window.addEventListener("mouseup", up);
  };
  const drag = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    const x0 = e.clientX, y0 = e.clientY; let moved = false;
    const mv = (ev: MouseEvent) => { if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) > 5) moved = true; el.style.opacity = moved ? ".6" : ""; };
    const up = (ev: MouseEvent) => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); el.style.opacity = ""; if (moved) { moveElement(el, ev.clientX, ev.clientY, root); onResize(el.offsetWidth, el.offsetHeight); } };
    window.addEventListener("mousemove", mv); window.addEventListener("mouseup", up);
  };
  const pts: [number, number, -1 | 0 | 1, -1 | 0 | 1, string][] = [[0, 0, -1, -1, "nwse"], [0.5, 0, 0, -1, "ns"], [1, 0, 1, -1, "nesw"], [1, 0.5, 1, 0, "ew"], [1, 1, 1, 1, "nwse"], [0.5, 1, 0, 1, "ns"], [0, 1, -1, 1, "nesw"], [0, 0.5, -1, 0, "ew"]];
  return (
    <div className="obj-frame no-print" style={{ left: r.left - 1, top: r.top - 1, width: r.width + 2, height: r.height + 2 }} onMouseDown={(e) => e.stopPropagation()}>
      <div className="obj-move" title="Нажмите, чтобы выделить объект целиком, или перетащите" onMouseDown={(e) => { onSelectWhole?.(); drag(e); }} />
      {pts.map(([px, py, dx, dy, cur], i) => <span key={i} className="obj-h" style={{ left: `${px * 100}%`, top: `${py * 100}%`, cursor: cur + "-resize" }} onMouseDown={start(dx, dy)} />)}
    </div>
  );
}

/* ---------------- ribbon: SmartArt Design ---------------- */
function LayoutGallery({ sa, close }: { sa: SA; close: () => void }) {
  return (
    <Preview sa={sa}>
      <div className="sa-pop" style={{ width: 372 }}>
        {CATS.map((k) => (
          <div key={k.id}>
            <div className="menu-head">{k.name}</div>
            <div className="sa-pop-grid">{LAYOUTS.filter((l) => l.cat === k.id).map((l) => <LayoutThumb key={l.id} l={l} w={64} h={48} active={sa.model?.layout === l.id} onHover={() => sa.preview({ layout: l.id })} onLeave={() => sa.preview(null)} onClick={() => { sa.preview(null); sa.setLayout(l.id); close(); }} />)}</div>
          </div>
        ))}
        <MenuSep />
        <MenuItem icon="smartart" label="Другие макеты…" onClick={() => { close(); sa.setGallery("change"); }} />
      </div>
    </Preview>
  );
}
function ColorsMenu({ sa, close }: { sa: SA; close: () => void }) {
  return (
    <Preview sa={sa}>
      <div className="sa-pop" style={{ width: 322 }}>
        {COLOR_GROUPS.map((g) => (
          <div key={g}>
            <div className="menu-head">{g}</div>
            <div className="sa-pop-grid sw">{COLOR_SCHEMES.filter((s) => s.group === g).map((s) => (
              <button key={s.id} className={"sa-sw" + (sa.model?.colors === s.id ? " is-active" : "")} title={s.name} aria-label={s.name} onMouseEnter={() => sa.preview({ colors: s.id })} onMouseLeave={() => sa.preview(null)} onClick={() => { sa.preview(null); sa.setColors(s.id); close(); }}><Svg html={swatchSVG(s.id, "simple", 56, 38)} /></button>
            ))}</div>
          </div>
        ))}
      </div>
    </Preview>
  );
}
function StylesGallery({ sa, close }: { sa: SA; close: () => void }) {
  return (
    <Preview sa={sa}>
      <div className="sa-pop" style={{ width: 330 }}>
        {(["2-D", "3-D"] as const).map((g) => (
          <div key={g}>
            <div className="menu-head">{g}</div>
            <div className="sa-pop-grid sw">{SA_STYLES.filter((s) => s.group === g).map((s) => (
              <button key={s.id} className={"sa-sw" + (sa.model?.style === s.id ? " is-active" : "")} title={s.name} aria-label={s.name} onMouseEnter={() => sa.preview({ style: s.id })} onMouseLeave={() => sa.preview(null)} onClick={() => { sa.preview(null); sa.setStyle(s.id); close(); }}><Svg html={swatchSVG(sa.model?.colors ?? "accent1_2", s.id, 56, 38)} /></button>
            ))}</div>
          </div>
        ))}
      </div>
    </Preview>
  );
}
export function SADesign({ c }: { c: AppCtx }) {
  const sa = c.sa, m = sa.model;
  if (!m || !sa.layout) return null;
  const L = sa.layout;
  const same = LAYOUTS.filter((l) => l.cat === L.cat);
  const startIdx = Math.max(0, Math.min(same.indexOf(L) - 2, same.length - 6));
  const strip = same.slice(startIdx, startIdx + 6);
  return (
    <>
      <Group label="Создание рисунка">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="addShape" label={"Добавить\nфигуру"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 230 }}>
              <MenuItem icon="addShape" label="Добавить фигуру после" disabled={!sa.can.add} onClick={() => { sa.addShape("after"); close(); }} />
              <MenuItem icon="addShape" label="Добавить фигуру перед" disabled={!sa.can.addBefore} onClick={() => { sa.addShape("before"); close(); }} />
              <MenuItem icon="addShape" label="Добавить фигуру выше" disabled={!sa.can.addAbove} onClick={() => { sa.addShape("above"); close(); }} />
              <MenuItem icon="addShape" label="Добавить фигуру ниже" disabled={!sa.can.addBelow} onClick={() => { sa.addShape("below"); close(); }} />
              <MenuItem icon="addShape" label="Добавить помощника" disabled={!sa.can.assistant} onClick={() => { sa.addAssistant(); close(); }} />
              <MenuSep />
              <MenuItem icon="trash" label="Удалить выбранную фигуру" disabled={!sa.can.remove} onClick={() => { sa.remove(); close(); }} />
            </div>
          )}
        </Pop>
        <div className="rb-col">
          <SmallRow icon="bullets" label="Добавить маркер" disabled={!sa.can.bullet} onClick={sa.addBullet} />
          <SmallRow icon="textPane" label="Область текста" onClick={() => sa.setTextPane(!sa.textPane)} />
          <SmallRow icon="rtlSwap" label="Справа налево" onClick={sa.toggleRtl} />
        </div>
        <div className="rb-col">
          <SmallRow icon="outdent" label="Повысить уровень" disabled={!sa.can.promote} onClick={sa.promote} />
          <SmallRow icon="indent" label="Понизить уровень" disabled={!sa.can.demote} onClick={sa.demote} />
          <div className="rb-row-pair"><SmallRow icon="moveUp" label="Вверх" disabled={!sa.can.up} onClick={() => sa.move(-1)} /><SmallRow icon="moveDown" label="Вниз" disabled={!sa.can.down} onClick={() => sa.move(1)} /></div>
        </div>
      </Group>
      <Group label="Макеты">
        <div className="sa-strip">{strip.map((l) => <LayoutThumb key={l.id} l={l} w={64} h={48} active={m.layout === l.id} onClick={() => sa.setLayout(l.id)} onHover={() => sa.preview({ layout: l.id })} onLeave={() => sa.preview(null)} />)}</div>
        <Pop trigger={({ toggle, open }) => <button className={"sa-more" + (open ? " is-open" : "")} onClick={toggle} title="Дополнительные макеты" aria-label="Дополнительные макеты"><Icon name="chevD" size={13} sw={1} /></button>}>{(close) => <LayoutGallery sa={sa} close={close} />}</Pop>
      </Group>
      <Group label="Стили SmartArt">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="colors" label={"Изменить\nцвета"} chev onClick={toggle} />}>{(close) => <ColorsMenu sa={sa} close={close} />}</Pop>
        <div className="sa-strip">{SA_STYLES.slice(0, 5).map((s) => <button key={s.id} className={"sa-sw" + (m.style === s.id ? " is-active" : "")} title={s.name} aria-label={s.name} onMouseEnter={() => sa.preview({ style: s.id })} onMouseLeave={() => sa.preview(null)} onClick={() => { sa.preview(null); sa.setStyle(s.id); }}><Svg html={swatchSVG(m.colors, s.id, 56, 38)} /></button>)}</div>
        <Pop trigger={({ toggle, open }) => <button className={"sa-more" + (open ? " is-open" : "")} onClick={toggle} title="Все стили SmartArt" aria-label="Все стили SmartArt"><Icon name="chevD" size={13} sw={1} /></button>}>{(close) => <StylesGallery sa={sa} close={close} />}</Pop>
      </Group>
      <Group label="Сброс">
        <Big icon="history" label={"Сбросить\nрисунок"} onClick={sa.reset} />
        <Big icon="trash" label="Удалить" onClick={sa.deleteObject} />
      </Group>
    </>
  );
}

/* ---------------- ribbon: SmartArt Format ---------------- */
export const SHAPE_KINDS: [string, string][] = [["rect", "Прямоугольник"], ["round", "Скруглённый прямоугольник"], ["ellipse", "Овал"], ["hexagon", "Шестиугольник"], ["diamond", "Ромб"], ["triangle", "Треугольник"], ["trapezoid", "Трапеция"], ["chevron", "Шеврон"], ["homePlate", "Пятиугольник"]];
export function FxMenu({ apply, close }: { apply: (fx: import("./model").FxSpec | null) => void; close: () => void }) {
  const go = (fx: import("./model").FxSpec | null) => () => { apply(fx); close(); };
  return (
    <div style={{ width: 230 }}>
      <MenuItem label="Без эффектов" onClick={go(null)} />
      <MenuSep /><div className="menu-head">Тень</div>
      <MenuItem label="Внешняя тень" onClick={go({ shadow: "outer" })} /><MenuItem label="Внутренняя тень" onClick={go({ shadow: "inner" })} />
      <div className="menu-head">Свечение</div>
      <div className="p-2 flex gap-1">{["#156082", "#e97132", "#196b24", "#0f9ed5", "#a02b93", "#4ea72e"].map((g) => <button key={g} className="color-cell" style={{ background: g }} title={"Свечение " + g} onClick={go({ glow: g })} />)}</div>
      <div className="menu-head">Сглаженные края</div>
      <MenuItem label="2,5 пт" onClick={go({ soft: 2.5 })} /><MenuItem label="5 пт" onClick={go({ soft: 5 })} /><MenuItem label="10 пт" onClick={go({ soft: 10 })} />
      <div className="menu-head">Рельеф</div>
      <MenuItem label="Мягкий" onClick={go({ bevel: "soft" })} /><MenuItem label="Жёсткий" onClick={go({ bevel: "hard" })} />
      <MenuSep /><MenuItem label="Отражение" onClick={go({ reflection: true })} />
    </div>
  );
}
const GRADS: [string, string, string, number][] = [["Светлый вариант — вниз", "#ffffff", "#156082", 90], ["Тёмный вариант — вниз", "#156082", "#0e2841", 90], ["Линейный вправо", "#e97132", "#ffc000", 0], ["Линейный по диагонали", "#0f9ed5", "#a02b93", 45], ["Зелёный градиент", "#92d050", "#196b24", 90]];
function SAFontCombo({ sa }: { sa: SA }) {
  const cur = sa.fmt().font;
  return (
    <Pop menuClass="menu-scroll" trigger={({ toggle, open }) => (
      <button className="rb-combo" style={{ width: 125 }} onClick={toggle} title="Шрифт текста фигуры" aria-expanded={open} aria-haspopup="listbox">
        <span className="rb-combo-txt">{cur ? cur.split(",")[0].replace(/['"]/g, "") : "Авто (по теме)"}</span><span className="rb-combo-chev"><ChevIcon /></span>
      </button>
    )}>
      {(close) => (
        <div style={{ width: 230, maxHeight: 320, overflowY: "auto" }}>
          <MenuItem label="Авто (шрифт темы)" checked={!cur} onClick={() => { sa.patchNodes({ tx: { font: undefined } }); close(); }} />
          {FONTS.map((f) => <MenuItem key={f.label} label={f.label} checked={cur === f.stack} onClick={() => { sa.patchNodes({ tx: { font: f.stack } }); close(); }} />)}
        </div>
      )}
    </Pop>
  );
}
function SASizeCombo({ sa }: { sa: SA }) {
  const cur = sa.fmt().size;
  return (
    <Pop menuClass="menu-scroll" trigger={({ toggle, open }) => (
      <button className="rb-combo" style={{ width: 56, marginRight: 3 }} onClick={toggle} title="Размер текста (пт; «Авто» — подбор по фигуре)" aria-expanded={open}>
        <span className="rb-combo-txt">{cur ? String(Math.round(cur * 0.75 * 10) / 10).replace(".", ",") : "Авто"}</span><span className="rb-combo-chev"><ChevIcon /></span>
      </button>
    )}>
      {(close) => (
        <div style={{ width: 90, maxHeight: 300, overflowY: "auto" }}>
          <MenuItem label="Авто" checked={!cur} onClick={() => { sa.patchNodes({ tx: { size: undefined } }); close(); }} />
          {SIZES.map((v) => <MenuItem key={v} label={String(v).replace(".", ",")} checked={cur === v / 0.75} onClick={() => { sa.patchNodes({ tx: { size: v / 0.75 } }); close(); }} />)}
        </div>
      )}
    </Pop>
  );
}
export function SAFormat({ c }: { c: AppCtx }) {
  const sa = c.sa, m = sa.model;
  const [lock, setLock] = useState(false);
  if (!m) return null;
  const hasSel = !!sa.selNode;
  const target = hasSel ? (sa.multi.length ? `выбранных фигур (${sa.multi.length + 1})` : "выбранной фигуры") : "всех фигур";
  const cur = sa.selNode ? findNode(m.nodes, sa.selNode) : null;
  const f = sa.fmt();
  const ratio = m.w / m.h;
  const rows = flatten(m.nodes);
  const hidden = sa.hiddenIds();
  return (
    <>
      <Group label="Фигуры">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="shapes" label={"Изменить\nфигуру"} chev disabled={!hasSel} onClick={toggle} />}>
          {(close) => <div style={{ width: 240 }}>{SHAPE_KINDS.map(([k, n]) => <MenuItem key={k} label={n} checked={cur?.shape === k} onClick={() => { sa.patchNodes({ shape: k }); close(); }} />)}<MenuSep /><MenuItem label="Исходная фигура макета" onClick={() => { sa.patchNodes({ shape: undefined }); close(); }} /></div>}
        </Pop>
        <Big icon="history" label={"Сбросить\nфигуру"} disabled={!hasSel} onClick={sa.resetShape} />
      </Group>
      <Group label="Стили фигур">
        <div className="rb-col">
          <Pop trigger={({ toggle, open }) => <SmallRow icon="fill" label="Заливка фигуры" chev open={open} onClick={toggle} title={"Заливка " + target} />}>
            {(close) => (
              <div style={{ width: 232 }}>
                <ColorGrid noneLabel="Нет заливки" close={close} onPick={(col) => sa.patchNodes({ fill: col, grad: null })} />
                <MenuSep />
                <MenuItem label="Рисунок…" icon="picture" disabled={!hasSel} onClick={() => { close(); if (sa.selNode) pickImage(sa, sa.selNode); }} />
                <div className="menu-head">Градиентная заливка</div>
                {GRADS.map(([n, a, b, ang]) => <MenuItem key={n} label={n} checked={cur?.grad?.a === a && cur?.grad?.b === b && cur?.grad?.angle === ang} onClick={() => { sa.patchNodes({ grad: { a, b, angle: ang } }); close(); }} />)}
                <MenuItem label="Без градиента" onClick={() => { sa.patchNodes({ grad: null }); close(); }} />
                <div className="menu-head">Прозрачность заливки</div>
                {[0, 25, 50, 75].map((p) => <MenuItem key={p} label={`${p} %`} checked={Math.round((1 - (cur?.alpha ?? 1)) * 100) === p} onClick={() => { sa.patchNodes({ alpha: p ? 1 - p / 100 : null }); close(); }} />)}
              </div>
            )}
          </Pop>
          <Pop trigger={({ toggle, open }) => <SmallRow icon="pencil" label="Контур фигуры" chev open={open} onClick={toggle} title={"Контур " + target} />}>
            {(close) => (
              <div style={{ width: 210 }}>
                <ColorGrid noneLabel="Нет контура" close={close} onPick={(col) => sa.patchNodes({ line: col })} />
                <MenuSep /><div className="menu-head">Толщина</div>
                {[0.25, 0.5, 1, 1.5, 2.25, 3, 4.5, 6].map((w) => <MenuItem key={w} label={`${String(w).replace(".", ",")} пт`} checked={cur?.lineW !== undefined && Math.abs(cur.lineW - w / 0.75) < 0.01} onClick={() => { sa.patchNodes({ lineW: w / 0.75 }); close(); }} />)}
                <div className="menu-head">Тип линии</div>
                {DASHES.map(([k, n]) => <MenuItem key={k} label={n} checked={(cur?.dash ?? "solid") === k} onClick={() => { sa.patchNodes({ dash: k === "solid" ? null : k }); close(); }} />)}
              </div>
            )}
          </Pop>
          <Pop trigger={({ toggle, open }) => <SmallRow icon="star" label="Эффекты фигуры" chev open={open} onClick={toggle} title={"Эффекты " + target} />}>{(close) => <FxMenu close={close} apply={(fx) => (fx ? sa.patchNodes({ fx }) : sa.clearEffects())} />}</Pop>
        </div>
      </Group>
      <Group label="Стили WordArt">
        <div className="sa-strip wa">{WORDART.slice(0, 6).map((w) => <button key={w.id} className="sa-wa" title={w.name} aria-label={w.name} onClick={() => sa.patchNodes({ tx: { wa: w.id, color: undefined } })} style={{ color: Array.isArray(w.fill) ? w.fill[0] : w.fill, WebkitTextStroke: w.stroke ? `0.6px ${w.stroke}` : undefined, fontWeight: w.bold ? 700 : 400, fontStyle: w.italic ? "italic" : undefined, textShadow: w.shadow ? "1px 1px 2px #0006" : w.glow ? `0 0 4px ${w.glow}` : undefined }}>A</button>)}</div>
        <div className="rb-col">
          <Pop trigger={({ toggle, open }) => <SmallRow icon="fontColor" label="Заливка текста" chev open={open} onClick={toggle} />}>{(close) => <ColorGrid close={close} noneLabel="Авто" onPick={(col) => sa.patchNodes({ tx: { color: col ?? undefined, wa: undefined } })} />}</Pop>
          <Pop trigger={({ toggle, open }) => <SmallRow icon="pencil" label="Контур текста" chev open={open} onClick={toggle} />}>{(close) => <ColorGrid close={close} noneLabel="Без контура" onPick={(col) => sa.patchNodes({ tx: { outline: col ?? undefined } })} />}</Pop>
          <Pop trigger={({ toggle, open }) => <SmallRow icon="star" label="Текстовые эффекты" chev open={open} onClick={toggle} />}>
            {(close) => <div style={{ width: 220 }}>{WORDART.slice(6).map((w) => <MenuItem key={w.id} label={w.name} onClick={() => { sa.patchNodes({ tx: { wa: w.id } }); close(); }} />)}<MenuSep /><MenuItem label="Убрать стиль WordArt" onClick={() => { sa.patchNodes({ tx: { wa: undefined } }); close(); }} /></div>}
          </Pop>
        </div>
      </Group>
      <Group label="Текст">
        <div className="rb-2rows">
          <div className="rb-line"><SAFontCombo sa={sa} /><SASizeCombo sa={sa} /><Sq title="Крупнее" icon="grow" onClick={() => sa.patchNodes({ tx: { size: Math.round((f.size ?? 16) * 1.12 + 1) } })} /><Sq title="Мельче" icon="shrink" onClick={() => sa.patchNodes({ tx: { size: Math.max(6, Math.round((f.size ?? 16) / 1.12 - 1)) } })} /></div>
          <div className="rb-line">
            <Sq title="Полужирный" active={!!f.bold} onClick={() => sa.patchNodes({ tx: { bold: !f.bold } })}><TextIcon kind="bold" /></Sq>
            <Sq title="Курсив" active={!!f.italic} onClick={() => sa.patchNodes({ tx: { italic: !f.italic } })}><TextIcon kind="italic" /></Sq>
            <Sq title="Подчёркнутый" active={!!f.underline} onClick={() => sa.patchNodes({ tx: { underline: !f.underline } })}><TextIcon kind="underline" /></Sq>
            <Sq title="Зачёркнутый" active={!!f.strike} onClick={() => sa.patchNodes({ tx: { strike: !f.strike } })}><TextIcon kind="strike" /></Sq>
            <Sq title="По левому краю" icon="alignLeft" active={f.ta === "l"} onClick={() => sa.patchNodes({ tx: { ta: f.ta === "l" ? undefined : "l" } })} />
            <Sq title="По центру" icon="alignCenter" active={f.ta === "c"} onClick={() => sa.patchNodes({ tx: { ta: f.ta === "c" ? undefined : "c" } })} />
            <Sq title="По правому краю" icon="alignRight" active={f.ta === "r"} onClick={() => sa.patchNodes({ tx: { ta: f.ta === "r" ? undefined : "r" } })} />
            <Pop trigger={({ toggle, open }) => <Sq title="Вертикальное выравнивание текста в фигуре" icon="textPane" active={open} onClick={toggle} />}>
              {(close) => <div style={{ width: 190 }}>{([["t", "По верхнему краю"], ["m", "По середине"], ["b", "По нижнему краю"]] as const).map(([k, n]) => <MenuItem key={k} label={n} checked={(f.va ?? "m") === k} onClick={() => { sa.patchNodes({ tx: { va: k === "m" ? undefined : k } }); close(); }} />)}</div>}
            </Pop>
          </div>
        </div>
      </Group>
      <Group label="Упорядочение">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="object" label={"Обтекание\nтекстом"} chev onClick={toggle} />}>{(close) => <WrapMenu close={close} cur={m.wrap} set={sa.setWrap} />}</Pop>
        <div className="rb-col">
          <Pop trigger={({ toggle, open }) => <SmallRow icon="textPane" label="Область выделения" chev open={open} onClick={toggle} />}>
            {(close) => (
              <div style={{ width: 260, maxHeight: 320, overflowY: "auto" }}>
                <div className="menu-head">Фигуры рисунка SmartArt</div>
                {rows.map((r, i) => <MenuItem key={r.node.id} label={`${"\u00a0\u00a0".repeat(r.level - 1)}${r.node.text || `Фигура ${i + 1}`}${hidden.has(r.node.id) ? " (скрыта в макете)" : ""}`} checked={sa.selNode === r.node.id || sa.multi.includes(r.node.id)} onClick={() => { sa.selectNode(r.node.id); close(); }} />)}
                <MenuSep /><MenuItem label="Весь рисунок SmartArt" checked={!hasSel} onClick={() => { sa.selectNode(null); close(); }} />
              </div>
            )}
          </Pop>
          <SmallRow icon="orientation" label="Повернуть на 90°" onClick={() => sa.rotate(90)} />
          <SmallRow icon="rtlSwap" label="Отразить (справа налево)" onClick={sa.toggleRtl} />
        </div>
      </Group>
      <Group label="Размер">
        <div className="rb-col wide">
          <Spin label="Высота:" icon="size" value={Math.round(m.h / 37.7953 * 100) / 100} unit="см" step={0.1} min={1} max={36} onChange={(v) => sa.setSize(lock ? v * 37.7953 * ratio : m.w, v * 37.7953)} />
          <Spin label="Ширина:" icon="size" value={Math.round(m.w / 37.7953 * 100) / 100} unit="см" step={0.1} min={1} max={36} onChange={(v) => sa.setSize(v * 37.7953, lock ? (v * 37.7953) / ratio : m.h)} />
          <label className="rb-spin-row" style={{ fontSize: 12 }}><input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} /> Сохранить пропорции</label>
        </div>
      </Group>
      <Group label="Панель">
        <Big icon="settings" label={"Формат\nобъекта"} active={c.formatPane} onClick={() => c.setFormatPane(!c.formatPane)} />
        <div className="rb-col">
          <SmallRow icon="copy" label="Копировать формат" onClick={sa.copyFormat} />
          <SmallRow icon="paste" label="Применить формат" onClick={sa.applyFormat} />
        </div>
      </Group>
    </>
  );
}
export function WrapMenu({ cur, set, close }: { cur: string; set: (w: string) => void; close: () => void }) {
  const items: [string, string][] = [["inline", "В тексте"], ["center", "По центру"], ["left", "Квадрат — слева"], ["right", "Квадрат — справа"], ["topbottom", "Сверху и снизу"], ["behind", "За текстом"], ["front", "Перед текстом"]];
  return <div style={{ width: 220 }}>{items.map(([k, n]) => <MenuItem key={k} label={n} checked={cur === k} onClick={() => { set(k); close(); }} />)}</div>;
}
export const saSummary = (m: SAModel) => `${layoutById(m.layout).name}, ${schemeById(m.colors).name}, ${styleById(m.style).name}`;
export { readSA };
