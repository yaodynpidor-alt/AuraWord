/* Section 9: Mailings / Mail Merge Modals (Recipients, Rules, Field Mapping, Finish & Merge, Envelopes & Labels). */
import { useEffect, useMemo, useState } from "react";
import { Icon } from "../icons";
import {
  ENVELOPE_SIZES,
  LABEL_PRESETS,
  datasetToCsv,
  guessMap,
  parseDelimitedText,
  renderMergeHtml,
  type MailDataset,
  type MailFieldMap,
} from "../mailings";
import type { AppCtx } from "../types";

function ModalShell({ title, onClose, width = 760, tabs, footer, children }: { title: string; onClose: () => void; width?: number; tabs?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode }) {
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

/* ==================== 1. Edit Recipients & CSV Import ==================== */
export function MailRecipientsModal({ c, ds, setDs, onClose }: { c: AppCtx; ds: MailDataset; setDs: (d: MailDataset) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<MailDataset>(() => JSON.parse(JSON.stringify(ds)));
  const [search, setSearch] = useState("");
  const [sortCol, setSortCol] = useState("");
  const [sortAsc, setSortAsc] = useState(true);
  const [tab, setTab] = useState<"list" | "map">("list");

  const visible = useMemo(() => {
    let rows = [...draft.records];
    const q = search.trim().toLowerCase();
    if (q) rows = rows.filter((r) => draft.columns.some((col) => (r.data[col] || "").toLowerCase().includes(q)));
    if (sortCol) {
      rows.sort((a, b) => (a.data[sortCol] || "").localeCompare(b.data[sortCol] || "", "ru") * (sortAsc ? 1 : -1));
    }
    return rows;
  }, [draft.records, draft.columns, search, sortCol, sortAsc]);

  const onImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    const parsed = parseDelimitedText(text);
    if (!parsed.columns.length) { c.toast("Файл пустой или не распознан"); return; }
    setDraft({ ...draft, sourceName: f.name, columns: parsed.columns, records: parsed.records, map: guessMap(parsed.columns) });
    c.toast(`Импортировано записей: ${parsed.records.length}`);
  };

  const dedupe = () => {
    const seen = new Set<string>();
    const kept = draft.records.filter((r) => {
      const k = draft.columns.map((col) => (r.data[col] || "").trim().toLowerCase()).join("|");
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    const removed = draft.records.length - kept.length;
    setDraft({ ...draft, records: kept });
    c.toast(`Удалено дубликатов: ${removed}`);
  };

  const addRow = () => {
    const data: Record<string, string> = {};
    draft.columns.forEach((col) => { data[col] = ""; });
    setDraft({ ...draft, records: [...draft.records, { id: `r_${Date.now()}`, selected: true, data }] });
  };

  const exportCsv = () => {
    const blob = new Blob(["\uFEFF" + datasetToCsv(draft)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "recipients.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <ModalShell
      title={`Получатели слияния — ${draft.sourceName}`}
      onClose={onClose}
      width={900}
      tabs={
        <div className="aw-mtabs">
          <button className={tab === "list" ? "is-active" : ""} onClick={() => setTab("list")}>Список получателей</button>
          <button className={tab === "map" ? "is-active" : ""} onClick={() => setTab("map")}>Сопоставление полей</button>
        </div>
      }
      footer={
        <>
          <span className="text-[12px] text-[#616161] mr-auto">
            Выбрано: {draft.records.filter((r) => r.selected).length} из {draft.records.length}
          </span>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={() => { setDs(draft); c.toast("Список получателей обновлён"); onClose(); }}>ОК</button>
        </>
      }
    >
      {tab === "list" ? (
        <>
          <div className="flex flex-wrap gap-2 items-center">
            <label className="btn" style={{ display: "inline-flex", alignItems: "center", cursor: "pointer" }}>
              Импорт CSV / TSV…
              <input type="file" accept=".csv,.tsv,.txt" hidden onChange={onImportCsv} />
            </label>
            <button className="btn" onClick={addRow}>+ Запись</button>
            <button className="btn" onClick={dedupe}>Удалить дубликаты</button>
            <button className="btn" onClick={exportCsv}>Экспорт CSV</button>
            <input className="aw-inp" style={{ marginLeft: "auto", width: 200 }} placeholder="Поиск получателей…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div style={{ overflowX: "auto", maxHeight: 360, border: "1px solid var(--line)", borderRadius: 6 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead style={{ position: "sticky", top: 0, background: "#f3f3f3", zIndex: 1 }}>
                <tr>
                  <th style={{ padding: 6, borderBottom: "1px solid var(--line)", width: 32 }}>
                    <input type="checkbox" checked={draft.records.length > 0 && draft.records.every((r) => r.selected)} onChange={(e) => setDraft({ ...draft, records: draft.records.map((r) => ({ ...r, selected: e.target.checked })) })} />
                  </th>
                  {draft.columns.map((col) => (
                    <th key={col} style={{ padding: 6, borderBottom: "1px solid var(--line)", textAlign: "left", cursor: "pointer", whiteSpace: "nowrap" }} onClick={() => { if (sortCol === col) setSortAsc(!sortAsc); else { setSortCol(col); setSortAsc(true); } }}>
                      {col} {sortCol === col ? (sortAsc ? "▲" : "▼") : ""}
                    </th>
                  ))}
                  <th style={{ width: 32, borderBottom: "1px solid var(--line)" }} />
                </tr>
              </thead>
              <tbody>
                {visible.map((rec) => (
                  <tr key={rec.id} style={{ background: rec.selected ? "#fff" : "#f7f7f7" }}>
                    <td style={{ padding: 4, borderBottom: "1px solid #eee", textAlign: "center" }}>
                      <input type="checkbox" checked={rec.selected} onChange={(e) => setDraft({ ...draft, records: draft.records.map((x) => (x.id === rec.id ? { ...x, selected: e.target.checked } : x)) })} />
                    </td>
                    {draft.columns.map((col) => (
                      <td key={col} style={{ padding: 3, borderBottom: "1px solid #eee" }}>
                        <input
                          className="aw-inp"
                          style={{ width: "100%", minWidth: 90, border: "1px solid transparent", padding: "2px 4px", background: "transparent" }}
                          value={rec.data[col] ?? ""}
                          onChange={(e) => setDraft({ ...draft, records: draft.records.map((x) => (x.id === rec.id ? { ...x, data: { ...x.data, [col]: e.target.value } } : x)) })}
                        />
                      </td>
                    ))}
                    <td style={{ padding: 4, borderBottom: "1px solid #eee", textAlign: "center" }}>
                      <button className="x" title="Удалить запись" onClick={() => setDraft({ ...draft, records: draft.records.filter((x) => x.id !== rec.id) })}><Icon name="trash" size={13} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-3 text-[12.5px]">
          {([
            ["greetingTitle", "Обращение"],
            ["firstName", "Имя"],
            ["lastName", "Фамилия"],
            ["company", "Компания"],
            ["address", "Адрес"],
            ["city", "Город"],
            ["postalCode", "Индекс"],
            ["country", "Страна"],
            ["email", "Электронная почта"],
          ] as [keyof MailFieldMap, string][]).map(([k, lbl]) => (
            <label key={k} className="flex flex-col gap-1">
              <span className="aw-lbl">{lbl}</span>
              <select className="aw-inp" value={draft.map[k] || ""} onChange={(e) => setDraft({ ...draft, map: { ...draft.map, [k]: e.target.value } })}>
                <option value="">(не сопоставлено)</option>
                {draft.columns.map((col) => <option key={col} value={col}>{col}</option>)}
              </select>
            </label>
          ))}
        </div>
      )}
    </ModalShell>
  );
}

/* ==================== 2. IF / THEN / ELSE Rule Modal ==================== */
export function MailRulesModal({ c, ds, onClose }: { c: AppCtx; ds: MailDataset; onClose: () => void }) {
  const [field, setField] = useState(ds.columns[0] || "");
  const [op, setOp] = useState("eq");
  const [val, setVal] = useState("");
  const [thenTxt, setThenTxt] = useState("");
  const [elseTxt, setElseTxt] = useState("");

  const insert = () => {
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    c.ed.restore();
    c.ed.insertHTML(`<span class="aw-merge-field" contenteditable="false" data-merge-if="${esc(field)}" data-merge-op="${esc(op)}" data-merge-val="${esc(val)}" data-merge-then="${esc(thenTxt)}" data-merge-else="${esc(elseTxt)}">«ЕСЛИ ${esc(field)}…»</span>&nbsp;`);
    c.toast("Правило IF/THEN/ELSE вставлено");
    onClose();
  };

  return (
    <ModalShell title="Правило IF… THEN… ELSE…" onClose={onClose} width={480} footer={<><button className="btn" onClick={onClose}>Отмена</button><button className="btn primary" onClick={insert}>Вставить</button></>}>
      <label className="flex flex-col gap-1"><span className="aw-lbl">Поле</span><select className="aw-inp" value={field} onChange={(e) => setField(e.target.value)}>{ds.columns.map((col) => <option key={col} value={col}>{col}</option>)}</select></label>
      <label className="flex flex-col gap-1"><span className="aw-lbl">Условие</span><select className="aw-inp" value={op} onChange={(e) => setOp(e.target.value)}>
        <option value="eq">Равно</option><option value="neq">Не равно</option><option value="contains">Содержит</option><option value="empty">Пустое</option><option value="notEmpty">Не пустое</option><option value="gt">Больше числа</option><option value="lt">Меньше числа</option>
      </select></label>
      {op !== "empty" && op !== "notEmpty" && <label className="flex flex-col gap-1"><span className="aw-lbl">Значение для сравнения</span><input className="aw-inp" value={val} onChange={(e) => setVal(e.target.value)} /></label>}
      <label className="flex flex-col gap-1"><span className="aw-lbl">Вставить этот текст, если условие истинно</span><textarea className="aw-inp" rows={2} value={thenTxt} onChange={(e) => setThenTxt(e.target.value)} /></label>
      <label className="flex flex-col gap-1"><span className="aw-lbl">Иначе вставить этот текст</span><textarea className="aw-inp" rows={2} value={elseTxt} onChange={(e) => setElseTxt(e.target.value)} /></label>
    </ModalShell>
  );
}

/* ==================== 3. Finish & Merge Modal ==================== */
export function MailFinishModal({ c, ds, onClose }: { c: AppCtx; ds: MailDataset; onClose: () => void }) {
  const [subject, setSubject] = useState("Информационное письмо");
  const selected = ds.records.filter((r) => r.selected);

  const mergeIntoSingleDoc = () => {
    if (!selected.length) { c.toast("Нет выбранных получателей"); return; }
    const tpl = c.ed.getHTML();
    const parts = selected.map((rec) => renderMergeHtml(tpl, ds, rec));
    c.ed.setHTML(parts.join('<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div>'));
    c.setMailPreview(false);
    c.toast(`Слияние завершено: ${selected.length} документ(ов)`);
    onClose();
  };

  const downloadMergedHtml = () => {
    if (!selected.length) return;
    const tpl = c.ed.getHTML();
    const body = selected.map((rec) => `<section style="page-break-after:always;padding:24px">${renderMergeHtml(tpl, ds, rec)}</section>`).join("");
    const blob = new Blob([`<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${subject}</title></head><body>${body}</body></html>`], { type: "text/html;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "merged-documents.html";
    a.click();
    URL.revokeObjectURL(a.href);
    c.toast(`Экспортировано писем: ${selected.length}`);
  };

  return (
    <ModalShell title="Завершить и объединить (Finish & Merge)" onClose={onClose} width={540} footer={<button className="btn" onClick={onClose}>Закрыть</button>}>
      <p className="text-[12.5px] text-[#616161]">Выбрано записей для объединения: <b>{selected.length}</b> из {ds.records.length}</p>
      <div className="flex flex-col gap-2">
        <button className="btn primary" style={{ justifyContent: "flex-start", height: 36 }} onClick={mergeIntoSingleDoc}>Объединить в текущий документ (с разрывами страниц)</button>
        <button className="btn" style={{ justifyContent: "flex-start", height: 36 }} onClick={downloadMergedHtml}>Экспортировать все письма в один HTML-файл…</button>
        <button className="btn" style={{ justifyContent: "flex-start", height: 36 }} onClick={() => { mergeIntoSingleDoc(); setTimeout(() => window.print(), 150); }}>Объединить и отправить на печать…</button>
      </div>
      <div className="aw-fieldset flex flex-col gap-2">
        <div className="aw-fieldset-title">Рассылка по e-mail (черновики mailto)</div>
        <label className="flex flex-col gap-1 text-[12px]"><span>Тема письма</span><input className="aw-inp" value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
        <div style={{ maxHeight: 160, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
          {selected.slice(0, 20).map((r) => {
            const to = ds.map.email ? (r.data[ds.map.email] || "") : "";
            const bodyTxt = (() => { const d = document.createElement("div"); d.innerHTML = renderMergeHtml(c.ed.getHTML(), ds, r); return d.innerText.slice(0, 800); })();
            return (
              <div key={r.id} className="flex items-center justify-between text-[12px] p-1" style={{ borderBottom: "1px solid #eee" }}>
                <span>{to || "(нет email)"} — {ds.map.firstName ? r.data[ds.map.firstName] : r.id}</span>
                <a className="aw-link-btn" href={to ? `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyTxt)}` : undefined}>Открыть черновик</a>
              </div>
            );
          })}
        </div>
      </div>
    </ModalShell>
  );
}

/* ==================== 4. Envelopes & Labels Modal ==================== */
export function EnvelopesLabelsModal({ c, initialTab = "envelope", onClose }: { c: AppCtx; initialTab?: "envelope" | "label"; onClose: () => void }) {
  const [tab, setTab] = useState<"envelope" | "label">(initialTab);
  const [envId, setEnvId] = useState("DL");
  const [lblId, setLblId] = useState("avery3x8");
  const [toAddr, setToAddr] = useState("Иван Иванов\nул. Пушкина, д. 1\n101000 Москва");
  const [fromAddr, setFromAddr] = useState("ООО «Компания»\nул. Тверская, д. 5\n125009 Москва");

  const insertDoc = () => {
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>");
    if (tab === "envelope") {
      const sz = ENVELOPE_SIZES.find((e) => e.id === envId) || ENVELOPE_SIZES[0];
      c.setPage({ size: "A4", customCm: [+(sz.hMm / 10).toFixed(1), +(sz.wMm / 10).toFixed(1)], landscape: true, margins: { t: 1, r: 1, b: 1, l: 1 } });
      c.ed.setHTML(`<p style="font-size:10pt">${esc(fromAddr)}</p><p style="margin-top:32pt;margin-left:45%;font-size:12pt"><b>${esc(toAddr)}</b></p>`);
      c.toast(`Конверт ${sz.label} создан`);
    } else {
      const p = LABEL_PRESETS.find((x) => x.id === lblId) || LABEL_PRESETS[0];
      const rows = Array.from({ length: p.rows }, () =>
        `<tr>${Array.from({ length: p.cols }, () => `<td style="border:1px dashed #aaa;padding:10px;font-size:10pt;vertical-align:top">${esc(toAddr)}</td>`).join("")}</tr>`
      ).join("");
      c.ed.setHTML(`<table class="wt" style="width:100%;border-collapse:collapse">${rows}</table>`);
      c.toast(`Лист наклеек ${p.label} создан`);
    }
    onClose();
  };

  return (
    <ModalShell
      title="Конверты и наклейки"
      onClose={onClose}
      width={540}
      tabs={
        <div className="aw-mtabs">
          <button className={tab === "envelope" ? "is-active" : ""} onClick={() => setTab("envelope")}>Конверт</button>
          <button className={tab === "label" ? "is-active" : ""} onClick={() => setTab("label")}>Наклейки</button>
        </div>
      }
      footer={<><button className="btn" onClick={onClose}>Отмена</button><button className="btn primary" onClick={insertDoc}>Создать в документе</button></>}
    >
      {tab === "envelope" ? (
        <>
          <label className="flex flex-col gap-1"><span className="aw-lbl">Размер конверта</span><select className="aw-inp" value={envId} onChange={(e) => setEnvId(e.target.value)}>{ENVELOPE_SIZES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
          <label className="flex flex-col gap-1"><span className="aw-lbl">Обратный адрес (отправитель)</span><textarea className="aw-inp" rows={3} value={fromAddr} onChange={(e) => setFromAddr(e.target.value)} /></label>
        </>
      ) : (
        <label className="flex flex-col gap-1"><span className="aw-lbl">Макет листа наклеек</span><select className="aw-inp" value={lblId} onChange={(e) => setLblId(e.target.value)}>{LABEL_PRESETS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      )}
      <label className="flex flex-col gap-1"><span className="aw-lbl">Адрес получателя</span><textarea className="aw-inp" rows={4} value={toAddr} onChange={(e) => setToAddr(e.target.value)} /></label>
    </ModalShell>
  );
}
