"use client";
import { ArrowLeft, FileDown, FilePlus, FolderOpen, Home, Info, Printer, Save, SaveAll, Settings, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { cleanHtml } from "@/lib/dom";
import { LANGUAGES, PAGE_SIZES, pageDims, CM, type PageSettings } from "@/lib/types";
import type { App } from "./AuraWord";

type Ver = { id: number; title: string; createdAt: string };

export function Backstage({ app }: { app: App }) {
  const sec = app.backstage!;
  const go = (s: string) => app.setBackstage(s);
  const { doc, docs } = app;
  const nav: [string, string, typeof Home][] = [
    ["home", "Главная", Home], ["new", "Создать", FilePlus], ["open", "Открыть", FolderOpen], ["info", "Сведения", Info],
    ["save", "Сохранить", Save], ["saveas", "Сохранить как", SaveAll], ["print", "Печать", Printer], ["export", "Экспорт", FileDown],
  ];
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector(".aw-dialog") && app.setBackstage(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [app]);

  const [versions, setVersions] = useState<Ver[]>([]);
  useEffect(() => {
    if (sec === "info" && doc.id) fetch(`/api/documents/${doc.id}/versions`).then((r) => r.json()).then(setVersions).catch(() => setVersions([]));
  }, [sec, doc.id]);

  useEffect(() => {
    if (sec === "save") {
      app.setBackstage(null);
      void app.save();
    } else if (sec === "saveas") {
      app.setBackstage(null);
      app.setDialog({ name: "saveas", asCopy: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sec]);

  const remove = async (id: number) => {
    if (!confirm("Удалить документ из хранилища безвозвратно?")) return;
    const r = await fetch(`/api/documents/${id}`, { method: "DELETE" });
    if (!r.ok) return app.toastMsg("Не удалось удалить документ", "error");
    if (id === doc.id) app.updateDoc({ id: null });
    app.refreshDocs();
  };
  const pin = async (id: number, pinned: number) => {
    await fetch(`/api/documents/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pinned: pinned ? 0 : 1 }) });
    app.refreshDocs();
  };
  const list = (
    <div>
      {docs.length === 0 && <p style={{ color: "var(--text2)" }}>Сохранённых документов пока нет. Нажмите Ctrl+S, чтобы сохранить текущий.</p>}
      {[...docs].sort((a, b) => b.pinned - a.pinned).map((d) => (
        <div key={d.id} className="aw-doc-row" onClick={() => app.openById(d.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && app.openById(d.id)}>
          <span style={{ flex: 1 }}>{d.pinned ? "📌 " : ""}<b>{d.title}</b></span>
          <small style={{ color: "var(--text2)" }}>{new Date(d.updatedAt).toLocaleString()}</small>
          <button className="aw-pbtn" onClick={(e) => { e.stopPropagation(); void pin(d.id, d.pinned); }}>{d.pinned ? "Открепить" : "Закрепить"}</button>
          <button className="aw-pbtn" onClick={(e) => { e.stopPropagation(); void remove(d.id); }}>Удалить</button>
        </div>
      ))}
    </div>
  );

  return (
    <div className="aw-backstage" role="dialog" aria-label="Представление Backstage">
      <div className="aw-bs-nav">
        <button onClick={() => app.setBackstage(null)} aria-label="Назад к документу"><ArrowLeft size={18} /> Назад</button>
        {nav.map(([id, label, I]) => <button key={id} className={sec === id ? "sel" : ""} onClick={() => go(id)}><I size={16} /> {label}</button>)}
        <button onClick={() => app.guard(() => { localStorage.removeItem("auraword.recovery"); app.loadDoc({ ...doc, id: null, title: "Документ1", comments: [], page: { ...doc.page } }, "<p><br></p>"); app.setBackstage(null); })}><XCircle size={16} /> Закрыть</button>
        <span style={{ flex: 1 }} />
        <button className={sec === "options" ? "sel" : ""} onClick={() => { app.setDialog({ name: "options" }); }}><Settings size={16} /> Параметры</button>
      </div>
      <div className="aw-bs-main">
        {sec === "home" && (
          <>
            <h2>Добрый день</h2>
            <div style={{ display: "flex", gap: 12, marginBottom: 24 }}>
              <button className="aw-pbtn" style={{ height: 80, width: 140 }} onClick={() => app.newDocument()}>＋<br />Новый документ</button>
              <button className="aw-pbtn" style={{ height: 80, width: 140 }} onClick={() => document.getElementById("aw-docx-input")?.click()}>⇪<br />Импорт DOCX</button>
            </div>
            <h3>Недавние</h3>
            {list}
          </>
        )}
        {sec === "new" && (
          <>
            <h2>Создать</h2>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              {[["Пустой документ", "<p><br></p>", {}], ["Деловое письмо", "<p style=\"text-align:right\">Город, дата</p><p><br></p><p>Уважаемый(ая) ________!</p><p>Текст письма.</p><p><br></p><p>С уважением,<br>Должность, ФИО</p>", {}], ["Отчёт", "<p class=\"title\">Название отчёта</p><p class=\"subtitle\">Подзаголовок</p><h1>Введение</h1><p>Текст.</p><h1>Основная часть</h1><h2>Раздел 1</h2><p>Текст.</p><h1>Заключение</h1><p>Выводы.</p>", {}], ["Договор (ГОСТ-поля)", "<h1 style=\"text-align:center\">ДОГОВОР № ___</h1><p style=\"text-align:center\">г. ______  «__» ________ 20__ г.</p><h2>1. Предмет договора</h2><p>1.1. …</p><h2>2. Права и обязанности сторон</h2><p>2.1. …</p>", { margins: { top: 2, bottom: 2, left: 3, right: 1.5 } }]].map(([n, h, p]) => (
                <button key={n as string} className="aw-card" style={{ width: 180, height: 140, cursor: "pointer", textAlign: "center" }} onClick={() => app.guard(() => { app.loadDoc({ ...doc, id: null, title: "Документ1", comments: [], page: { ...doc.page, ...(p as Partial<PageSettings>) } }, h as string); app.setBackstage(null); })}>
                  <div style={{ fontSize: 30 }}>📄</div>{n as string}
                </button>
              ))}
            </div>
          </>
        )}
        {sec === "open" && (
          <>
            <h2>Открыть</h2>
            <button className="aw-pbtn" onClick={() => document.getElementById("aw-docx-input")?.click()}>Обзор… (импорт .docx)</button>
            <h3>Сохранённые документы</h3>
            {list}
          </>
        )}
        {sec === "info" && (
          <>
            <h2>Сведения</h2>
            <div className="aw-form" style={{ maxWidth: 640 }}>
              <label>Название</label><input className="aw-field" value={doc.title} onChange={(e) => { app.updateDoc({ title: e.target.value }); app.markDirty(); }} />
              <label>Автор</label><input className="aw-field" value={app.settings.author} onChange={(e) => app.setSettings({ author: e.target.value })} />
              <label>Язык</label><span>{LANGUAGES.find((l) => l[0] === doc.language)?.[1] ?? doc.language}</span>
              <label>Страниц</label><span>{app.layout.pages}</span>
              <label>Слов / знаков</label><span>{app.stats.words} / {app.stats.charsWithSpaces}</span>
              <label>Хранилище</label><span>{doc.id ? `База данных, id ${doc.id}` : "Документ ещё не сохранён"}</span>
              <h4>Версии (создаются при каждом ручном сохранении)</h4>
              <div style={{ gridColumn: "1 / -1" }}>
                {versions.length === 0 ? <span style={{ color: "var(--text2)" }}>Нет версий</span> : versions.map((v) => <div key={v.id}>{new Date(v.createdAt).toLocaleString()} — {v.title}</div>)}
              </div>
            </div>
          </>
        )}
        {sec === "print" && <PrintView app={app} />}
        {sec === "export" && (
          <>
            <h2>Экспорт</h2>
            <div style={{ display: "grid", gap: 10, maxWidth: 520 }}>
              <button className="aw-pbtn" style={{ height: 44, textAlign: "left" }} onClick={() => void app.exportDocx()}><b>Документ Word (.docx)</b> — для открытия в Word и LibreOffice</button>
              <button className="aw-pbtn" style={{ height: 44, textAlign: "left" }} onClick={() => app.print()}><b>PDF</b> — в диалоге печати выберите «Сохранить как PDF»</button>
              <button className="aw-pbtn" style={{ height: 44, textAlign: "left" }} onClick={app.exportHtmlFile}><b>Веб-страница (.html)</b></button>
              <button className="aw-pbtn" style={{ height: 44, textAlign: "left" }} onClick={app.exportTxt}><b>Обычный текст (.txt)</b></button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function PrintView({ app }: { app: App }) {
  const p = app.doc.page;
  const d = pageDims(p);
  const set = app.act.pageSettings;
  const [html, setHtml] = useState("");
  useEffect(() => {
    if (app.edRef.current) setHtml(cleanHtml(app.edRef.current));
  }, [app.edRef]);
  const sc = 0.55;
  return (
    <div style={{ display: "flex", gap: 32 }}>
      <div style={{ width: 340 }}>
        <h2>Печать</h2>
        <button className="aw-pbtn primary" style={{ height: 56, width: 120, fontSize: 16 }} onClick={() => app.print()}>Печать</button>
        <p style={{ color: "var(--text2)" }}>Откроется системный диалог печати браузера: выбор принтера, число копий, диапазон страниц, двусторонняя печать и «Сохранить как PDF».</p>
        <div className="aw-form" style={{ gridTemplateColumns: "120px 1fr" }}>
          <label>Ориентация</label>
          <select className="aw-field" value={p.orientation} onChange={(e) => set({ orientation: e.target.value as PageSettings["orientation"] })}><option value="portrait">Книжная</option><option value="landscape">Альбомная</option></select>
          <label>Размер</label>
          <select className="aw-field" value={p.size} onChange={(e) => set({ size: e.target.value as PageSettings["size"] })}>{Object.entries(PAGE_SIZES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          <label>Поля, см</label>
          <select className="aw-field" onChange={(e) => { const v = Number(e.target.value); set({ margins: { top: v, bottom: v, left: v, right: v } }); }} value={p.margins.top === p.margins.left && p.margins.top === p.margins.right && p.margins.top === p.margins.bottom ? p.margins.top : 0}>
            <option value={2.54}>Обычные (2,54)</option><option value={1.27}>Узкие (1,27)</option><option value={1.91}>Умеренные (1,91)</option><option value={0}>Другие</option>
          </select>
          <label>Страниц</label><span>{app.layout.pages}</span>
        </div>
      </div>
      <div style={{ background: "var(--work)", padding: 20, flex: 1, overflow: "auto", maxHeight: "calc(100vh - 80px)" }}>
        <div style={{ width: d.w * sc, height: Math.min(d.h * sc * app.layout.pages + 20 * sc * app.layout.pages, 100000) }}>
          <div style={{ width: d.w, transform: `scale(${sc})`, transformOrigin: "top left", background: p.background, color: "#000", padding: `${p.margins.top * CM}px ${p.margins.right * CM}px ${p.margins.bottom * CM}px ${p.margins.left * CM}px`, fontFamily: `"${p.fontFamily}", Carlito, sans-serif`, fontSize: p.fontSize + "pt" }} className="aw-editor" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
    </div>
  );
}
