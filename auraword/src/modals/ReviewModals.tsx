/* Section 8: Review Pane, Compare/Combine Documents, Lock Tracking, Restrict Editing,
 * Word Editor / Proofing + Custom Dictionary, Thesaurus (RU/EN), Accessibility Checker, Read Aloud. */
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../icons";
import { hashPassword, verifyPassword, type ProtectionState, type RestrictMode } from "../docStore";
import type { AppCtx } from "../types";

const LS_DICT = "auraword.custom_dict.v1";
const loadDict = (): string[] => { try { const a = JSON.parse(localStorage.getItem(LS_DICT) || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } };
const saveDict = (l: string[]) => { try { localStorage.setItem(LS_DICT, JSON.stringify(l)); } catch { /* ignore */ } };

function ModalShell({ title, onClose, width = 620, tabs, footer, children }: { title: string; onClose: () => void; width?: number; tabs?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="aw-rich-modal" style={{ width, maxWidth: "96vw", maxHeight: "88vh" }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>{title}</span>
          <button className="x" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={14} /></button>
        </div>
        {tabs}
        <div className="modal-body" style={{ overflowY: "auto", gap: 10 }}>{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/* ==================== 1. Review Pane (docked right) ==================== */
export function ReviewPane({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [authorFilter, setAuthorFilter] = useState("all");
  void c.ed.version;
  const root = c.ed.ref.current;
  const revs = useMemo(() => {
    if (!root) return [];
    return Array.from(root.querySelectorAll<HTMLElement>("ins.tc, del.tc, span.tc-fmt")).map((el, i) => ({
      el,
      i,
      kind: el.tagName === "INS" ? "ins" : el.tagName === "DEL" ? "del" : "fmt",
      author: el.getAttribute("data-rev-author") || "Неизвестный",
      date: el.getAttribute("data-rev-date") || "",
      text: (el.textContent || "").trim().slice(0, 80),
    }));
  }, [root, c.ed.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const authors = useMemo(() => Array.from(new Set([...revs.map((r) => r.author), ...c.comments.map((x) => x.author)])), [revs, c.comments]);
  const shownRevs = authorFilter === "all" ? revs : revs.filter((r) => r.author === authorFilter);
  const shownCm = authorFilter === "all" ? c.comments : c.comments.filter((x) => x.author === authorFilter);

  const resolveOne = (el: HTMLElement, accept: boolean) => {
    if (c.trackingLocked) { c.toast("Отслеживание заблокировано паролем"); c.openLockTrackingModal(); return; }
    if (el.tagName === "INS") {
      if (accept) el.replaceWith(...Array.from(el.childNodes));
      else el.remove();
    } else if (el.tagName === "DEL") {
      if (accept) el.remove();
      else el.replaceWith(...Array.from(el.childNodes));
    } else {
      el.replaceWith(...Array.from(el.childNodes));
    }
    c.ed.bump();
  };

  return (
    <aside className="pane pane-right no-print">
      <div className="pane-head">
        <b>Область рецензирования</b>
        <button className="x" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={14} /></button>
      </div>
      <div className="p-2 flex flex-col gap-2" style={{ borderBottom: "1px solid var(--line)", background: "#fafafa" }}>
        <div className="flex items-center justify-between text-[12px]">
          <span>Правок: <b>{shownRevs.length}</b> · Примечаний: <b>{shownCm.length}</b></span>
          <select className="rb-select" style={{ height: 22, fontSize: 11 }} value={authorFilter} onChange={(e) => setAuthorFilter(e.target.value)}>
            <option value="all">Все авторы</option>
            {authors.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="flex gap-1">
          <button className="aw-tool-btn" disabled={!revs.length} onClick={() => { if (c.trackingLocked) { c.openLockTrackingModal(); return; } c.ed.resolve(true, true); }}>Принять все</button>
          <button className="aw-tool-btn" disabled={!revs.length} onClick={() => { if (c.trackingLocked) { c.openLockTrackingModal(); return; } c.ed.resolve(false, true); }}>Отклонить все</button>
        </div>
      </div>
      <div className="pane-body p-2 flex flex-col gap-2">
        {!shownRevs.length && !shownCm.length && (
          <p className="text-[12px] text-[#616161] p-2">Исправлений и примечаний нет. Включите «Отслеживать изменения» на вкладке «Рецензирование».</p>
        )}
        {shownRevs.map((r) => (
          <div key={`r-${r.i}`} className="cm-card" style={{ margin: 0, cursor: "pointer" }} onClick={() => r.el.scrollIntoView({ block: "center", behavior: "smooth" })}>
            <div className="flex items-center justify-between text-[11px] text-[#616161] mb-1">
              <b style={{ color: r.kind === "ins" ? "#107c10" : r.kind === "del" ? "#c4314b" : "var(--accent)" }}>
                {r.kind === "ins" ? "Вставка" : r.kind === "del" ? "Удаление" : "Формат"}
              </b>
              <span>{r.author}</span>
            </div>
            <div className="text-[12px]" style={{ textDecoration: r.kind === "del" ? "line-through" : undefined }}>{r.text || "(пусто)"}</div>
            {r.date && <div className="text-[10.5px] text-[#767676] mt-1">{new Date(r.date).toLocaleString(c.uiLang || document.documentElement.lang || undefined)}</div>}
            <div className="cm-actions" style={{ marginTop: 6 }}>
              <button onClick={(e) => { e.stopPropagation(); resolveOne(r.el, true); }}>Принять</button>
              <button onClick={(e) => { e.stopPropagation(); resolveOne(r.el, false); }}>Отклонить</button>
            </div>
          </div>
        ))}
        {shownCm.map((cm) => (
          <div key={`c-${cm.id}`} className={"cm-card" + (cm.resolved ? " resolved" : "")} style={{ margin: 0 }} onClick={() => c.commentAct(cm.id, "goto")}>
            <div className="flex items-center justify-between text-[11px] text-[#616161]">
              <b>Примечание · {cm.author}</b>
              <span>{cm.resolved ? "Решено" : "Открыто"}</span>
            </div>
            <div className="text-[12px] mt-1">{cm.text}</div>
            {cm.assignee && <div className="text-[11px] text-[#0f6cbd] mt-1">Назначено: @{cm.assignee}</div>}
          </div>
        ))}
      </div>
    </aside>
  );
}

/* ==================== 2. Compare & Combine Modal (LCS word diff) ==================== */
function wordDiff(aText: string, bText: string): { kind: "eq" | "add" | "del"; text: string }[] {
  const a = aText.split(/(\s+)/).filter(Boolean);
  const b = bText.split(/(\s+)/).filter(Boolean);
  const max = 450;
  const A = a.slice(0, max), B = b.slice(0, max);
  const n = A.length, m = B.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = A[i] === B[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: { kind: "eq" | "add" | "del"; text: string }[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push({ kind: "eq", text: A[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ kind: "del", text: A[i] }); i++; }
    else { out.push({ kind: "add", text: B[j] }); j++; }
  }
  while (i < n) out.push({ kind: "del", text: A[i++] });
  while (j < m) out.push({ kind: "add", text: B[j++] });
  if (a.length > max || b.length > max) out.push({ kind: "eq", text: " …(показаны первые 450 токенов)" });
  return out;
}

const escH = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function CompareModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [mode, setMode] = useState<"compare" | "combine">("compare");
  const [otherText, setOtherText] = useState("");
  const [otherAuthor, setOtherAuthor] = useState("Рецензент 2");
  const origText = c.ed.getText();
  const diff = useMemo(() => (otherText.trim() ? wordDiff(origText, otherText) : []), [origText, otherText]);
  const addedCount = diff.filter((d) => d.kind === "add" && d.text.trim()).length;
  const delCount = diff.filter((d) => d.kind === "del" && d.text.trim()).length;

  const onLoadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (/\.docx$/i.test(f.name)) {
      try {
        const { readDocx } = await import("../docx");
        const doc = await readDocx(await f.arrayBuffer());
        const tmp = document.createElement("div");
        tmp.innerHTML = doc.html;
        setOtherText(tmp.innerText || tmp.textContent || "");
        c.toast(`Загружен DOCX: ${f.name}`);
      } catch (err) { c.toast("Не удалось прочитать DOCX: " + String(err)); }
    } else {
      setOtherText(await f.text());
    }
  };

  const applyToDoc = () => {
    if (!diff.length) return;
    const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    const author = escH(mode === "combine" ? otherAuthor : c.reviewerName);
    const html = diff.map((d) => {
      const t = escH(d.text).replace(/\n/g, "<br>");
      if (d.kind === "add") return `<ins class="tc" data-rev-author="${author}" data-rev-date="${now}">${t}</ins>`;
      if (d.kind === "del") return `<del class="tc" data-rev-author="${author}" data-rev-date="${now}">${t}</del>`;
      return t;
    }).join("");
    c.ed.setHTML(`<p>${html}</p>`);
    c.setTracking(true);
    c.setMarkup("all");
    c.toast(mode === "combine" ? "Правки объединены с документом" : "Сравнение применено как исправления");
    onClose();
  };

  return (
    <ModalShell
      title="Сравнить и объединить документы"
      onClose={onClose}
      width={720}
      tabs={
        <div className="aw-mtabs">
          <button className={mode === "compare" ? "is-active" : ""} onClick={() => setMode("compare")}>Сравнить версии</button>
          <button className={mode === "combine" ? "is-active" : ""} onClick={() => setMode("combine")}>Объединить (Combine)</button>
        </div>
      }
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" disabled={!diff.length} onClick={applyToDoc}>
            {mode === "combine" ? "Объединить в документ" : "Применить различия как правки"}
          </button>
        </>
      }
    >
      <div className="flex gap-2 items-center flex-wrap text-[12px]">
        <label className="btn" style={{ display: "inline-flex", alignItems: "center", cursor: "pointer" }}>
          Выбрать файл (.docx / .txt / .html)…
          <input type="file" accept=".docx,.txt,.html,.htm,.md" hidden onChange={onLoadFile} />
        </label>
        {mode === "combine" && (
          <label className="flex items-center gap-1">Автор второй версии: <input className="aw-inp" value={otherAuthor} onChange={(e) => setOtherAuthor(e.target.value)} style={{ width: 150 }} /></label>
        )}
        <span className="text-[#616161]">или вставьте текст второй версии ниже:</span>
      </div>
      <textarea className="aw-inp" rows={5} value={otherText} onChange={(e) => setOtherText(e.target.value)} placeholder="Вставьте текст документа для сравнения…" />
      {diff.length > 0 && (
        <div className="aw-fieldset">
          <div className="aw-fieldset-title">Результат (добавлено слов: {addedCount}, удалено: {delCount})</div>
          <div style={{ maxHeight: 220, overflowY: "auto", fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-wrap", userSelect: "text" }}>
            {diff.map((d, i) => (
              <span key={i} style={d.kind === "add" ? { background: "#dff6dd", color: "#107c10", textDecoration: "underline" } : d.kind === "del" ? { background: "#fde7e9", color: "#c4314b", textDecoration: "line-through" } : undefined}>{d.text}</span>
            ))}
          </div>
        </div>
      )}
    </ModalShell>
  );
}

/* ==================== 3. Lock Tracking Password Modal ==================== */
export function LockTrackingModal({ c, protection, setProtection, onClose }: { c: AppCtx; protection: ProtectionState; setProtection: (p: ProtectionState) => void; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const locked = !!protection.lockTracking;

  const submit = async () => {
    if (!pw) { setErr("Введите пароль"); return; }
    if (!locked) {
      const { hash, salt } = await hashPassword(pw);
      setProtection({ ...protection, lockTracking: true, lockTrackingHash: hash, lockTrackingSalt: salt });
      c.setTracking(true);
      c.toast("Отслеживание изменений заблокировано паролем");
      onClose();
    } else {
      if (protection.lockTrackingHash && protection.lockTrackingSalt && await verifyPassword(pw, protection.lockTrackingHash, protection.lockTrackingSalt)) {
        setProtection({ ...protection, lockTracking: false, lockTrackingHash: undefined, lockTrackingSalt: undefined });
        c.toast("Блокировка отслеживания снята");
        onClose();
      } else {
        setErr("Неверный пароль");
      }
    }
  };

  return (
    <ModalShell
      title={locked ? "Снять блокировку отслеживания" : "Заблокировать отслеживание изменений"}
      onClose={onClose}
      width={400}
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={submit}>{locked ? "Разблокировать" : "Заблокировать"}</button>
        </>
      }
    >
      <p className="text-[12.5px] text-[#616161]">
        {locked
          ? "Введите пароль, чтобы разрешить отключение отслеживания и принятие/отклонение правок."
          : "После блокировки нельзя будет отключить Track Changes или принять/отклонить исправления без пароля."}
      </p>
      <input className="aw-inp" type="password" placeholder="Пароль" autoFocus value={pw} onChange={(e) => { setPw(e.target.value); setErr(""); }} onKeyDown={(e) => e.key === "Enter" && void submit()} />
      {err && <div className="text-[12px]" style={{ color: "#c4314b" }}>{err}</div>}
    </ModalShell>
  );
}

/* ==================== 4. Restrict Editing Modal ==================== */
export function RestrictEditingModal({ c, protection, setProtection, onClose }: { c: AppCtx; protection: ProtectionState; setProtection: (p: ProtectionState) => void; onClose: () => void }) {
  const [mode, setMode] = useState<RestrictMode>(protection.restrictMode || (protection.readOnly ? "readonly" : "none"));
  const [pw, setPw] = useState("");
  const [excUser, setExcUser] = useState("Все пользователи");
  const [err, setErr] = useState("");

  const addException = () => {
    const sel = window.getSelection();
    const root = c.ed.ref.current;
    if (!sel || sel.isCollapsed || !root?.contains(sel.anchorNode)) {
      c.toast("Выделите фрагмент текста для исключения");
      return;
    }
    const r = sel.getRangeAt(0);
    const sp = document.createElement("span");
    sp.className = "aw-edit-exc";
    sp.setAttribute("data-exc-user", excUser);
    sp.setAttribute("title", `Разрешено редактировать: ${excUser}`);
    sp.style.background = "rgba(255, 238, 173, 0.45)";
    sp.style.borderBottom = "1px dashed #b4651a";
    try { r.surroundContents(sp); c.ed.bump(); c.toast(`Исключение добавлено для: ${excUser}`); }
    catch { c.toast("Выделите текст в пределах одного абзаца"); }
  };

  const apply = async () => {
    if (protection.editPasswordHash && mode === "none") {
      if (!pw || !(await verifyPassword(pw, protection.editPasswordHash, protection.editSalt || ""))) {
        setErr("Введите верный пароль для снятия ограничений");
        return;
      }
      setProtection({ ...protection, restrictMode: "none", readOnly: false, editPasswordHash: undefined, editSalt: undefined });
      c.toast("Ограничения редактирования сняты");
      onClose();
      return;
    }
    let hash = protection.editPasswordHash, salt = protection.editSalt;
    if (pw && mode !== "none") {
      const h = await hashPassword(pw);
      hash = h.hash; salt = h.salt;
    }
    const ro = mode === "readonly" || mode === "comments" || mode === "forms";
    if (mode === "tracking") c.setTracking(true);
    setProtection({ ...protection, restrictMode: mode, readOnly: ro, editPasswordHash: hash, editSalt: salt });
    c.toast(mode === "none" ? "Режим редактирования: без ограничений" : `Включено ограничение: ${mode}`);
    onClose();
  };

  return (
    <ModalShell
      title="Ограничить редактирование"
      onClose={onClose}
      width={460}
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={apply}>{mode === "none" && protection.restrictMode !== "none" ? "Отключить защиту" : "Применить"}</button>
        </>
      }
    >
      <div className="aw-fieldset flex flex-col gap-2">
        <div className="aw-fieldset-title">Ограничения редактирования</div>
        {([
          ["none", "Без ограничений (обычное редактирование)"],
          ["readonly", "Только чтение (запрещены все правки)"],
          ["comments", "Только примечания (комментирование)"],
          ["forms", "Заполнение форм (только Content Controls)"],
          ["tracking", "Исправления (обязательное отслеживание правок)"],
        ] as [RestrictMode, string][]).map(([id, lbl]) => (
          <label key={id} className="flex items-center gap-2 text-[12.5px]">
            <input type="radio" checked={mode === id} onChange={() => setMode(id)} /> {lbl}
          </label>
        ))}
      </div>
      <div className="aw-fieldset flex flex-col gap-2">
        <div className="aw-fieldset-title">Исключения (редактируемые области)</div>
        <div className="flex gap-2">
          <input className="aw-inp" style={{ flex: 1 }} value={excUser} onChange={(e) => setExcUser(e.target.value)} />
          <button className="btn" onClick={addException}>Добавить выделение</button>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <span className="aw-lbl">{protection.editPasswordHash ? "Пароль для изменения / снятия защиты:" : "Пароль защиты (необязательно):"}</span>
        <input className="aw-inp" type="password" placeholder="Пароль" value={pw} onChange={(e) => { setPw(e.target.value); setErr(""); }} />
        {err && <span className="text-[12px]" style={{ color: "#c4314b" }}>{err}</span>}
      </div>
    </ModalShell>
  );
}

/* ==================== 5. Word Editor / Proofing Pane + Custom Dictionary ==================== */
interface ProofIssue { kind: "repeat" | "space" | "punct" | "long" | "caps" | "dict"; title: string; detail: string; fix?: () => void }

export function EditorProofPane({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [dict, setDict] = useState<string[]>(loadDict);
  const [newWord, setNewWord] = useState("");
  const [tick, setTick] = useState(0);
  void c.ed.version; void tick;

  const issues = useMemo<ProofIssue[]>(() => {
    const root = c.ed.ref.current;
    if (!root) return [];
    const text = root.innerText || "";
    const list: ProofIssue[] = [];
    const dictSet = new Set(dict.map((w) => w.toLowerCase()));

    // Repeated adjacent words
    const repRe = /\b([А-Яа-яЁёA-Za-z]{2,})\s+\1\b/gi;
    let m: RegExpExecArray | null;
    while ((m = repRe.exec(text)) && list.length < 25) {
      const word = m[1];
      if (dictSet.has(word.toLowerCase())) continue;
      list.push({
        kind: "repeat",
        title: `Повтор слова: «${word} ${word}»`,
        detail: "Удалите лишнее повторяющееся слово.",
        fix: () => { c.ed.replaceOne(`${word} ${word}`, word, false); setTick((x) => x + 1); },
      });
    }
    // Double spaces
    if (/ {2,}/.test(text)) {
      list.push({
        kind: "space",
        title: "Двойные пробелы в тексте",
        detail: "Замените множественные пробелы на одиночные.",
        fix: () => {
          const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          let n: Node | null;
          while ((n = w.nextNode())) { if (n.textContent) n.textContent = n.textContent.replace(/ {2,}/g, " "); }
          c.ed.bump();
          c.toast("Лишние пробелы удалены");
        },
      });
    }
    // Missing space after punctuation
    const puncRe = /[А-Яа-яЁёA-Za-z][,.!?;:][А-Яа-яЁёA-Za-z]/g;
    const puncHits = text.match(puncRe) || [];
    if (puncHits.length) {
      list.push({
        kind: "punct",
        title: `Нет пробела после знака препинания (${puncHits.length})`,
        detail: `Примеры: ${puncHits.slice(0, 4).join(", ")}`,
      });
    }
    // Long sentences (> 28 words)
    text.split(/[.!?]+/).forEach((sent) => {
      const wc = sent.trim().split(/\s+/).filter(Boolean).length;
      if (wc > 28 && list.length < 30) {
        list.push({ kind: "long", title: `Длинное предложение (${wc} слов)`, detail: sent.trim().slice(0, 90) + "…" });
      }
    });
    // All caps words (4+ letters)
    const caps = (text.match(/\b[А-ЯЁA-Z]{4,}\b/g) || []).filter((w) => !dictSet.has(w.toLowerCase()));
    if (caps.length) {
      const uniq = Array.from(new Set(caps)).slice(0, 5);
      list.push({ kind: "caps", title: `Слова ПРОПИСНЫМИ (${caps.length})`, detail: uniq.join(", ") });
    }
    return list;
  }, [c.ed.ref, c.ed.version, dict, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const addDictWord = () => {
    const w = newWord.trim();
    if (!w || dict.includes(w)) return;
    const next = [...dict, w];
    setDict(next);
    saveDict(next);
    setNewWord("");
    c.toast(`Добавлено в словарь: ${w}`);
  };

  const score = Math.max(40, 100 - issues.length * 6);

  return (
    <aside className="pane pane-right no-print">
      <div className="pane-head">
        <b>Редактор (Проверка текста)</b>
        <button className="x" onClick={onClose}><Icon name="close" size={14} /></button>
      </div>
      <div className="pane-body p-3 flex flex-col gap-3 text-[12px]">
        <div className="aw-fieldset" style={{ textAlign: "center" }}>
          <div className="aw-fieldset-title">Оценка редактора</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: score >= 85 ? "#107c10" : score >= 65 ? "#d97706" : "#c4314b" }}>{score}%</div>
          <div className="text-[#616161]">Найдено рекомендаций: {issues.length}</div>
        </div>
        <div className="flex flex-col gap-2">
          <div className="font-semibold">Исправления и ясность</div>
          {!issues.length && <div className="text-[#107c10]">Отлично! Проблем не обнаружено.</div>}
          {issues.map((it, i) => (
            <div key={i} className="cm-card" style={{ margin: 0 }}>
              <div className="font-semibold">{it.title}</div>
              <div className="text-[#616161] mt-0.5">{it.detail}</div>
              {it.fix && <button className="btn mt-2" style={{ height: 24, fontSize: 11 }} onClick={it.fix}>Исправить</button>}
            </div>
          ))}
        </div>
        <div className="aw-fieldset flex flex-col gap-2">
          <div className="aw-fieldset-title">Пользовательский словарь ({dict.length})</div>
          <div className="flex gap-1">
            <input className="aw-inp" style={{ flex: 1 }} placeholder="Добавить слово…" value={newWord} onChange={(e) => setNewWord(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addDictWord()} />
            <button className="btn" style={{ height: 26, padding: "0 8px" }} onClick={addDictWord}>+</button>
          </div>
          <div className="flex flex-wrap gap-1">
            {dict.map((w) => (
              <span key={w} className="aw-chip flex items-center gap-1">{w} <button style={{ border: 0, background: "transparent", cursor: "pointer", padding: 0 }} onClick={() => { const n = dict.filter((x) => x !== w); setDict(n); saveDict(n); }}>×</button></span>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}

/* ==================== 6. Thesaurus Modal (RU + EN) ==================== */
const THESAURUS_DB: Record<string, string[]> = {
  "большой": ["крупный", "огромный", "масштабный", "значительный", "обширный", "внушительный"],
  "маленький": ["небольшой", "мелкий", "крошечный", "компактный", "незначительный"],
  "хороший": ["отличный", "качественный", "прекрасный", "удачный", "достойный", "благоприятный"],
  "плохой": ["слабый", "неудачный", "неудовлетворительный", "скверный", "низкокачественный"],
  "быстрый": ["скорый", "оперативный", "стремительный", "мгновенный", "проворный"],
  "медленный": ["неспешный", "неторопливый", "постепенный", "вялый"],
  "важный": ["значимый", "ключевой", "существенный", "принципиальный", "решающий", "приоритетный"],
  "сделать": ["выполнить", "создать", "реализовать", "подготовить", "осуществить", "произвести"],
  "сказать": ["сообщить", "заявить", "отметить", "подчеркнуть", "произнести", "указать"],
  "работать": ["трудиться", "действовать", "функционировать", "заниматься"],
  "новый": ["современный", "свежий", "обновлённый", "инновационный", "актуальный"],
  "старый": ["прежний", "устаревший", "древний", "давний", "прошлый"],
  "помочь": ["содействовать", "поддержать", "способствовать", "оказать помощь"],
  "результат": ["итог", "эффект", "следствие", "исход", "достижение", "показатель"],
  "проблема": ["задача", "вопрос", "трудность", "затруднение", "неисправность", "сбой"],
  "big": ["large", "huge", "major", "significant", "substantial", "massive"],
  "small": ["tiny", "minor", "compact", "modest", "slight", "little"],
  "good": ["great", "excellent", "strong", "positive", "effective", "reliable"],
  "bad": ["poor", "weak", "negative", "flawed", "substandard"],
  "fast": ["quick", "rapid", "swift", "speedy", "prompt"],
  "important": ["crucial", "key", "vital", "essential", "critical", "significant"],
  "make": ["create", "build", "produce", "develop", "construct", "craft"],
  "show": ["display", "present", "demonstrate", "reveal", "indicate"],
  "help": ["assist", "support", "aid", "enable", "facilitate"],
};

export function ThesaurusModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const initWord = (window.getSelection()?.toString() || "").trim().split(/\s+/)[0] || "";
  const [query, setQuery] = useState(initWord);
  const key = query.trim().toLowerCase();
  const synonyms = THESAURUS_DB[key] || Object.entries(THESAURUS_DB).find(([, vals]) => vals.some((v) => v.toLowerCase() === key))?.[1] || [];

  const insertSyn = (w: string) => {
    c.ed.restore();
    c.ed.exec("insertText", w);
    c.toast(`Заменено на «${w}»`);
    onClose();
  };

  return (
    <ModalShell title="Тезаурус (синонимы)" onClose={onClose} width={440} footer={<button className="btn" onClick={onClose}>Закрыть</button>}>
      <div className="flex gap-2">
        <input className="aw-inp" style={{ flex: 1 }} autoFocus placeholder="Введите слово (например: важный, хороший, fast)…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {synonyms.length > 0 ? (
        <div className="flex flex-col gap-1">
          <div className="aw-lbl">Синонимы для «{query}»:</div>
          <div className="flex flex-wrap gap-2">
            {synonyms.map((s) => (
              <button key={s} className="btn" onClick={() => insertSyn(s)}>{s}</button>
            ))}
          </div>
        </div>
      ) : (
        <div className="text-[12px] text-[#616161]">
          {query ? `Локальные синонимы для «${query}» не найдены. Попробуйте: большой, важный, хороший, результат, проблема, fast, important.` : "Выделите слово в документе или введите его выше."}
        </div>
      )}
    </ModalShell>
  );
}

/* ==================== 7. Accessibility Checker Modal ==================== */
interface A11yIssue { severity: "error" | "warn" | "tip"; title: string; detail: string; el?: HTMLElement }

export function AccessibilityModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const issues = useMemo<A11yIssue[]>(() => {
    const root = c.ed.ref.current;
    if (!root) return [];
    const out: A11yIssue[] = [];
    root.querySelectorAll("img").forEach((img, i) => {
      if (!img.getAttribute("alt")?.trim()) {
        out.push({ severity: "error", title: `Изображение #${i + 1} без альтернативного текста`, detail: "Добавьте описание (alt text) для программ чтения с экрана.", el: img });
      }
    });
    root.querySelectorAll("table").forEach((tbl, i) => {
      if (!tbl.querySelector("th")) {
        out.push({ severity: "error", title: `Таблица #${i + 1} без строки заголовков (<th>)`, detail: "Отметьте первую строку как заголовок таблицы.", el: tbl });
      }
    });
    let prevLvl = 0;
    root.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6").forEach((h) => {
      const lvl = Number(h.tagName[1]);
      if (prevLvl > 0 && lvl - prevLvl > 1) {
        out.push({ severity: "warn", title: `Пропущен уровень заголовка (H${prevLvl} → H${lvl})`, detail: `«${(h.textContent || "").slice(0, 40)}»`, el: h });
      }
      prevLvl = lvl;
    });
    root.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((a) => {
      const t = (a.textContent || "").trim().toLowerCase();
      if (!t || /^(здесь|тут|ссылка|click here|here)$/.test(t)) {
        out.push({ severity: "warn", title: `Неинформативный текст ссылки: «${t || "(пусто)"}»`, detail: "Используйте осмысленный текст вместо «здесь» или пустой ссылки.", el: a });
      }
    });
    root.querySelectorAll<HTMLElement>(".smartart, .aw-shape").forEach((el, i) => {
      if (!el.getAttribute("aria-label") && !el.getAttribute("data-alt")) {
        out.push({ severity: "tip", title: `Графический объект #${i + 1} без описания`, detail: "Укажите alt-текст для SmartArt или фигуры.", el });
      }
    });
    // Light text contrast check
    root.querySelectorAll<HTMLElement>("[style*='color']").forEach((el) => {
      const col = el.style.color;
      if (/^(#fff|#ffffff|rgb\(255,\s*255,\s*255\)|yellow|#ffff00)$/i.test(col.trim())) {
        if (!el.style.backgroundColor) {
          out.push({ severity: "warn", title: "Возможный низкий контраст текста", detail: `Фрагмент «${(el.textContent || "").slice(0, 32)}» использует светлый цвет ${col}.`, el });
        }
      }
    });
    return out;
  }, [c.ed.ref, c.ed.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const errors = issues.filter((i) => i.severity === "error").length;
  const warns = issues.filter((i) => i.severity === "warn").length;

  return (
    <ModalShell title="Проверка доступности (Accessibility Checker)" onClose={onClose} width={580} footer={<button className="btn primary" onClick={onClose}>Закрыть</button>}>
      <div className="flex gap-3 text-[12.5px]">
        <span style={{ color: errors ? "#c4314b" : "#107c10", fontWeight: 600 }}>Ошибки: {errors}</span>
        <span style={{ color: warns ? "#d97706" : "#616161", fontWeight: 600 }}>Предупреждения: {warns}</span>
        <span className="text-[#616161]">Всего: {issues.length}</span>
      </div>
      {!issues.length ? (
        <div className="aw-fieldset text-[#107c10]">Проблем доступности не обнаружено! Документ готов для программ чтения с экрана.</div>
      ) : (
        <div className="flex flex-col gap-2">
          {issues.map((it, i) => (
            <div key={i} className="cm-card" style={{ margin: 0, borderLeft: `4px solid ${it.severity === "error" ? "#c4314b" : it.severity === "warn" ? "#d97706" : "var(--accent)"}` }}>
              <div className="font-semibold text-[12.5px]">{it.title}</div>
              <div className="text-[12px] text-[#616161]">{it.detail}</div>
              {it.el && (
                <div className="cm-actions">
                  <button onClick={() => { it.el?.scrollIntoView({ block: "center", behavior: "smooth" }); onClose(); }}>Перейти к объекту</button>
                  {it.el.tagName === "IMG" && (
                    <button onClick={() => {
                      const img = it.el as HTMLImageElement;
                      c.ask("Альтернативный текст", [{ key: "alt", label: "Описание изображения", value: img.alt || "" }]).then((r) => {
                        if (r) { img.alt = r.alt; c.ed.bump(); c.toast("Alt-текст обновлён"); }
                      });
                    }}>Задать alt-текст</button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </ModalShell>
  );
}

/* ==================== 8. Read Aloud Floating Player (Web Speech Synthesis) ==================== */
export function ReadAloudBar({ text, onClose }: { text: string; onClose: () => void }) {
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);

  const stop = () => {
    if (supported) window.speechSynthesis.cancel();
    setPlaying(false);
  };

  const play = () => {
    if (!supported) return;
    stop();
    const u = new SpeechSynthesisUtterance(text.slice(0, 8000) || "Документ пуст.");
    const langAttr = document.documentElement.lang;
    u.lang = langAttr || "en-US";
    u.rate = rate;
    u.onend = () => setPlaying(false);
    u.onerror = () => setPlaying(false);
    utterRef.current = u;
    window.speechSynthesis.speak(u);
    setPlaying(true);
  };

  useEffect(() => {
    play();
    return () => { if (supported) window.speechSynthesis.cancel(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="dict-pill no-print" style={{ gap: 10 }}>
      <Icon name="readAloud" size={18} color="var(--accent)" />
      <b className="text-[12.5px]">Прочесть вслух</b>
      {supported ? (
        <>
          <button onClick={() => (playing ? stop() : play())}>{playing ? "Пауза" : "Играть"}</button>
          <select className="rb-select" style={{ height: 26 }} value={rate} onChange={(e) => { setRate(+e.target.value); if (playing) { stop(); setTimeout(play, 60); } }}>
            <option value={0.75}>0.75×</option>
            <option value={1}>1×</option>
            <option value={1.25}>1.25×</option>
            <option value={1.5}>1.5×</option>
            <option value={2}>2×</option>
          </select>
        </>
      ) : (
        <span className="text-[11.5px] text-[#616161]">Синтез речи недоступен в этом браузере</span>
      )}
      <button onClick={() => { stop(); onClose(); }}>Закрыть</button>
    </div>
  );
}
