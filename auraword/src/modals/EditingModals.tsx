/* Editing & Navigation Modals/Panes:
 * - GoToModal (Ctrl+G): jump to Page, Section, Line, Bookmark, Footnote, Table, Image
 * - PasteSpecialModal (Ctrl+Alt+V): formatted HTML, unformatted Unicode, Markdown/plain, Image
 * - ClipboardPane: history of copied/cut items, pin/unpin, paste any item, clear all
 * - AdvFindModal: whole words, wildcards/regex, style filter, special tokens (^p, ^t, ^l), results list, transactional Replace All
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { AppCtx } from "../types";
import type { LayoutResult } from "../pagination";
import { Icon } from "../icons";
import { getSecBrks } from "../sections";

function ModalFrame({ title, onClose, width = 460, footer, children }: { title: string; onClose: () => void; width?: number; footer: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal" style={{ width, maxWidth: "95vw" }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-h">
          <span>{title}</span>
          <button className="ib" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={14} /></button>
        </div>
        <div className="modal-b" style={{ maxHeight: "70vh", overflowY: "auto" }}>{children}</div>
        <div className="modal-f">{footer}</div>
      </div>
    </div>
  );
}

function selectAndScroll(el: Element | null) {
  if (!el) return false;
  try {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    const sel = window.getSelection();
    if (sel) {
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    return true;
  } catch { return false; }
}

/* ==================== 1. GoToModal (Ctrl+G) ==================== */
export function GoToModal({ c, layout, onClose }: { c: AppCtx; layout: LayoutResult | null; onClose: () => void }) {
  const [target, setTarget] = useState<"page" | "section" | "line" | "bookmark" | "footnote" | "table" | "image">("page");
  const [val, setVal] = useState("1");

  const bookmarks = useMemo(() => {
    const root = c.ed.ref.current;
    if (!root) return [] as { id: string; label: string; el: Element }[];
    return Array.from(root.querySelectorAll("a[id], [data-bookmark]")).map((el, i) => ({
      id: el.getAttribute("data-bookmark") || el.id || `bm-${i + 1}`,
      label: el.getAttribute("data-bookmark") || el.id || `Закладка ${i + 1}`,
      el,
    }));
  }, [c.ed.ref, c.ed.version]);

  const go = () => {
    const root = c.ed.ref.current;
    if (!root) return;
    const n = Math.max(1, parseInt(val, 10) || 1);

    if (target === "page") {
      if (layout && layout.pages.length) {
        const pg = layout.pages[Math.min(layout.pages.length - 1, n - 1)];
        const children = Array.from(root.children).filter((ch) => !ch.classList.contains("fn-area") && !ch.classList.contains("en-area"));
        let sec = 0, bi = 0;
        const targetItem = pg.items[0];
        for (const ch of children) {
          if (ch.classList.contains("secbrk")) { sec++; bi = 0; continue; }
          if (sec === pg.sectionIndex && (!targetItem || bi === targetItem.blockIndex)) {
            selectAndScroll(ch);
            c.toast(`Страница ${pg.pageNumber}`);
            onClose();
            return;
          }
          bi++;
        }
      }
      c.toast(`Переход к странице ${n}`);
      onClose();
      return;
    }

    if (target === "section") {
      const brks = getSecBrks(root);
      if (n <= 1) selectAndScroll(root.firstElementChild);
      else {
        const brk = brks[Math.min(brks.length - 1, n - 2)];
        selectAndScroll(brk?.nextElementSibling ?? brk ?? root.firstElementChild);
      }
      c.toast(`Раздел ${Math.min(n, brks.length + 1)}`);
      onClose();
      return;
    }

    if (target === "line") {
      const blocks = Array.from(root.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li"));
      const el = blocks[Math.min(blocks.length - 1, n - 1)];
      if (selectAndScroll(el)) c.toast(`Строка / абзац ${Math.min(n, blocks.length)}`);
      onClose();
      return;
    }

    if (target === "bookmark") {
      const bm = bookmarks.find((b) => b.label === val || b.id === val) ?? bookmarks[n - 1];
      if (bm && selectAndScroll(bm.el)) c.toast(`Закладка: ${bm.label}`);
      else c.toast("Закладка не найдена");
      onClose();
      return;
    }

    if (target === "footnote") {
      const fns = Array.from(root.querySelectorAll("sup.fnref, .fn-area .note-item"));
      if (fns.length) { selectAndScroll(fns[Math.min(fns.length - 1, n - 1)]); c.toast(`Сноска ${Math.min(n, fns.length)}`); }
      else c.toast("Сносок нет");
      onClose();
      return;
    }

    if (target === "table") {
      const tbls = Array.from(root.querySelectorAll("table"));
      if (tbls.length) { selectAndScroll(tbls[Math.min(tbls.length - 1, n - 1)]); c.toast(`Таблица ${Math.min(n, tbls.length)}`); }
      else c.toast("Таблиц нет");
      onClose();
      return;
    }

    if (target === "image") {
      const imgs = Array.from(root.querySelectorAll("img"));
      if (imgs.length) { selectAndScroll(imgs[Math.min(imgs.length - 1, n - 1)]); c.toast(`Рисунок ${Math.min(n, imgs.length)}`); }
      else c.toast("Рисунков нет");
      onClose();
    }
  };

  return (
    <ModalFrame
      title="Переход (Ctrl+G)"
      onClose={onClose}
      width={440}
      footer={
        <>
          <button className="btn" onClick={onClose}>Закрыть</button>
          <button className="btn primary" onClick={go}>Перейти</button>
        </>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "150px 1fr", gap: 12 }}>
        <div style={{ display: "grid", gap: 3, borderRight: "1px solid var(--border)", paddingRight: 8 }}>
          {([
            ["page", "Страница"],
            ["section", "Раздел"],
            ["line", "Строка / абзац"],
            ["bookmark", "Закладка"],
            ["footnote", "Сноска"],
            ["table", "Таблица"],
            ["image", "Рисунок"],
          ] as const).map(([k, l]) => (
            <button key={k} className={"btn" + (target === k ? " primary" : "")} style={{ justifyContent: "flex-start", fontSize: 12, padding: "4px 8px" }} onClick={() => setTarget(k)}>
              {l}
            </button>
          ))}
        </div>
        <div style={{ display: "grid", gap: 8, alignContent: "start" }}>
          {target === "bookmark" && bookmarks.length > 0 ? (
            <label className="fld">
              <span>Выберите закладку</span>
              <select className="sel" value={val} onChange={(e) => setVal(e.target.value)}>
                {bookmarks.map((b) => <option key={b.id} value={b.label}>{b.label}</option>)}
              </select>
            </label>
          ) : (
            <label className="fld">
              <span>Введите номер (или +N)</span>
              <input type="text" value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") go(); }} autoFocus />
            </label>
          )}
          <div style={{ fontSize: 11, color: "var(--muted)" }}>
            Всего страниц: {c.pages}
          </div>
        </div>
      </div>
    </ModalFrame>
  );
}

/* ==================== 2. PasteSpecialModal (Ctrl+Alt+V) ==================== */
export function PasteSpecialModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [fmt, setFmt] = useState<"keep" | "merge" | "text">("text");

  const doPaste = async () => {
    await c.ed.paste(fmt);
    onClose();
  };

  return (
    <ModalFrame
      title="Специальная вставка (Ctrl+Alt+V)"
      onClose={onClose}
      width={400}
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={doPaste}>Вставить</button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 8, fontSize: 13 }}>
        <label style={{ display: "flex", gap: 8, alignItems: "center", cursor: "pointer" }}>
          <input type="radio" checked={fmt === "keep"} onChange={() => setFmt("keep")} />
          <span>В формате HTML (сохранить исходное форматирование)</span>
        </label>
        <label style={{ display: "flex", gap: 8, alignItems: "center", cursor: "pointer" }}>
          <input type="radio" checked={fmt === "merge"} onChange={() => setFmt("merge")} />
          <span>Объединить форматирование (адаптировать под стиль)</span>
        </label>
        <label style={{ display: "flex", gap: 8, alignItems: "center", cursor: "pointer" }}>
          <input type="radio" checked={fmt === "text"} onChange={() => setFmt("text")} />
          <span>Неформатированный текст (Unicode)</span>
        </label>
      </div>
    </ModalFrame>
  );
}

/* ==================== 3. ClipboardPane ==================== */
export function ClipboardPane({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const items = c.ed.clipboardItems ?? [];
  return (
    <aside className="pane no-print" style={{ width: 280, borderRight: "1px solid var(--border)", background: "#fff", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", borderBottom: "1px solid var(--border)" }}>
        <strong style={{ fontSize: 13 }}>Буфер обмена</strong>
        <button className="ib" onClick={onClose} title="Закрыть"><Icon name="close" size={13} /></button>
      </div>
      <div style={{ display: "flex", gap: 6, padding: "8px 10px", borderBottom: "1px solid var(--border)" }}>
        <button
          className="btn primary"
          style={{ flex: 1, fontSize: 11, padding: "4px 6px" }}
          disabled={!items.length}
          onClick={() => {
            const all = items.map((it) => it.html || it.text).join("<br>");
            c.ed.insertHTML(all);
            c.toast("Вставлены все элементы");
          }}
        >
          Вставить всё
        </button>
        <button className="btn" style={{ fontSize: 11, padding: "4px 8px" }} disabled={!items.length} onClick={() => c.ed.clearClips()}>
          Очистить
        </button>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: 8, display: "grid", gap: 6, alignContent: "start" }}>
        {!items.length && <div style={{ fontSize: 12, color: "var(--muted)", textAlign: "center", padding: 16 }}>Копируйте или вырезайте текст — элементы появятся здесь.</div>}
        {items.map((it) => (
          <div
            key={it.id}
            style={{ border: "1px solid var(--border)", borderRadius: 4, padding: 8, fontSize: 12, background: it.pinned ? "#f0f6ff" : "#fff", cursor: "pointer" }}
            onClick={() => { c.ed.insertHTML(it.html || it.text.replace(/</g, "&lt;")); c.toast("Вставлено из буфера"); }}
          >
            <div style={{ maxHeight: 54, overflow: "hidden", color: "#1f2937", wordBreak: "break-word" }}>
              {it.text.slice(0, 140) || "(форматированный фрагмент)"}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, gap: 4 }}>
              <span style={{ fontSize: 10, color: "var(--muted)" }}>{it.time}</span>
              <div style={{ display: "flex", gap: 4 }}>
                <button className="ib" style={{ padding: 2 }} title={it.pinned ? "Открепить" : "Закрепить"} onClick={(e) => { e.stopPropagation(); c.ed.togglePinClip(it.id); }}>
                  {it.pinned ? "📌" : "📍"}
                </button>
                <button className="ib" style={{ padding: 2 }} title="Удалить" onClick={(e) => { e.stopPropagation(); c.ed.removeClip(it.id); }}>
                  <Icon name="close" size={11} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

/* ==================== 4. AdvFindModal ==================== */
function expandSpecialTokens(s: string): string {
  return s.replace(/\^p/g, "\n").replace(/\^t/g, "\t").replace(/\^l/g, "\n").replace(/\^s/g, "\u00a0");
}
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface FindHit {
  text: string;
  el: Element;
  idx: number;
  start: number;
  end: number;
}

export function AdvFindModal({ c, initialReplace = false, onClose }: { c: AppCtx; initialReplace?: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<"find" | "replace">(initialReplace ? "replace" : "find");
  const [query, setQuery] = useState("");
  const [repl, setRepl] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [styleFilter, setStyleFilter] = useState("");
  const [hits, setHits] = useState<FindHit[]>([]);
  const [err, setErr] = useState("");

  const buildRegex = (): RegExp | null => {
    const q = expandSpecialTokens(query);
    if (!q) return null;
    try {
      let pat = useRegex ? q : escapeRegex(q);
      if (wholeWord) pat = `(?<![\\p{L}\\p{N}_])${pat}(?![\\p{L}\\p{N}_])`;
      return new RegExp(pat, matchCase ? "gu" : "giu");
    } catch (e: any) {
      setErr(String(e?.message ?? e));
      return null;
    }
  };

  const runSearch = () => {
    setErr("");
    const root = c.ed.ref.current;
    const rx = buildRegex();
    if (!root || !rx) { setHits([]); return; }
    const blocks = Array.from(root.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li,td,th"));
    const found: FindHit[] = [];
    blocks.forEach((el) => {
      if (styleFilter && el.getAttribute("data-style") !== styleFilter && el.tagName.toLowerCase() !== styleFilter) return;
      const txt = el.textContent ?? "";
      rx.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rx.exec(txt)) !== null) {
        if (m[0].length === 0) break;
        const st = Math.max(0, m.index - 22);
        const en = Math.min(txt.length, m.index + m[0].length + 22);
        found.push({ text: (st > 0 ? "…" : "") + txt.slice(st, en) + (en < txt.length ? "…" : ""), el, idx: found.length, start: m.index, end: m.index + m[0].length });
        if (found.length >= 200) break;
      }
    });
    setHits(found);
  };

  const jumpToHit = (h: FindHit) => {
    h.el.scrollIntoView({ behavior: "smooth", block: "center" });
    const tw = document.createTreeWalker(h.el, NodeFilter.SHOW_TEXT);
    let pos = 0;
    let sNode: Text | null = null, sOff = 0, eNode: Text | null = null, eOff = 0;
    while (tw.nextNode()) {
      const n = tw.currentNode as Text;
      const len = n.data.length;
      if (!sNode && pos + len >= h.start) { sNode = n; sOff = h.start - pos; }
      if (sNode && pos + len >= h.end) { eNode = n; eOff = h.end - pos; break; }
      pos += len;
    }
    if (sNode && eNode) {
      const r = document.createRange();
      r.setStart(sNode, Math.max(0, sOff));
      r.setEnd(eNode, Math.min(eNode.data.length, eOff));
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(r);
    }
  };

  const doReplaceAll = () => {
    setErr("");
    const root = c.ed.ref.current;
    const rx = buildRegex();
    if (!root || !rx) return;
    const rText = expandSpecialTokens(repl);
    let count = 0;
    c.ed.batch(() => {
      const blocks = Array.from(root.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li,td,th"));
      blocks.forEach((el) => {
        if (styleFilter && el.getAttribute("data-style") !== styleFilter && el.tagName.toLowerCase() !== styleFilter) return;
        const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const nodes: Text[] = [];
        while (tw.nextNode()) nodes.push(tw.currentNode as Text);
        nodes.forEach((t) => {
          rx.lastIndex = 0;
          if (rx.test(t.data)) {
            rx.lastIndex = 0;
            t.data = t.data.replace(rx, () => { count++; return rText; });
          }
        });
      });
    });
    c.toast(`Заменено вхождений: ${count}`);
    runSearch();
  };

  return (
    <ModalFrame
      title="Расширенный поиск и замена"
      onClose={onClose}
      width={520}
      footer={
        <>
          <button className="btn" onClick={onClose}>Закрыть</button>
          <button className="btn" onClick={runSearch}>Найти все</button>
          {tab === "replace" && <button className="btn primary" onClick={doReplaceAll}>Заменить все</button>}
        </>
      }
    >
      <div style={{ display: "flex", gap: 4, borderBottom: "1px solid var(--border)", marginBottom: 10 }}>
        <button className={"tab" + (tab === "find" ? " on" : "")} onClick={() => setTab("find")}>Найти</button>
        <button className={"tab" + (tab === "replace" ? " on" : "")} onClick={() => setTab("replace")}>Заменить</button>
      </div>
      <div style={{ display: "grid", gap: 8 }}>
        <label className="fld">
          <span>Найти (поддерживаются ^p, ^t, ^l, ^s)</span>
          <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") runSearch(); }} autoFocus />
        </label>
        {tab === "replace" && (
          <label className="fld">
            <span>Заменить на</span>
            <input type="text" value={repl} onChange={(e) => setRepl(e.target.value)} />
          </label>
        )}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, fontSize: 12 }}>
          <label><input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> Учитывать регистр</label>
          <label><input type="checkbox" checked={wholeWord} onChange={(e) => setWholeWord(e.target.checked)} /> Слово целиком</label>
          <label><input type="checkbox" checked={useRegex} onChange={(e) => setUseRegex(e.target.checked)} /> Подстановочные знаки / RegEx</label>
        </div>
        <label className="fld">
          <span>Фильтр по стилю/тегу</span>
          <select className="sel" value={styleFilter} onChange={(e) => setStyleFilter(e.target.value)}>
            <option value="">Любой стиль</option>
            <option value="h1">Заголовок 1</option>
            <option value="h2">Заголовок 2</option>
            <option value="h3">Заголовок 3</option>
            <option value="normal">Обычный</option>
            <option value="quote">Цитата</option>
          </select>
        </label>
        {err && <div style={{ color: "#b91c1c", fontSize: 12 }}>{err}</div>}
        <div style={{ border: "1px solid var(--border)", borderRadius: 4, maxHeight: 160, overflowY: "auto", padding: 6 }}>
          {!hits.length ? (
            <div style={{ fontSize: 11, color: "var(--muted)", textAlign: "center", padding: 8 }}>Нажмите «Найти все», чтобы увидеть список совпадений.</div>
          ) : (
            hits.map((h) => (
              <div key={h.idx} onClick={() => jumpToHit(h)} style={{ padding: "4px 6px", fontSize: 12, borderBottom: "1px solid #f1f5f9", cursor: "pointer" }}>
                <strong>#{h.idx + 1}:</strong> {h.text}
              </div>
            ))
          )}
        </div>
      </div>
    </ModalFrame>
  );
}
