/* Word Backstage Modal (Section 1.1–1.4):
 * Tabs: new (Templates & Normal.dotm), open (Formats, Recent pin/folder/delete, AutoRecover),
 *       save (Save As DOCX/DOC/ODT/RTF/PDF/HTML/TXT with options), print (Backstage preview & settings),
 *       info (Full Properties + Custom Props, Document Inspector, Compatibility Checker, Protection),
 *       options (10-tab Word Options).
 */
import { useEffect, useState, type ReactNode } from "react";
import type { AppCtx, DocxSmartArtMode } from "../types";
import type { DocProps } from "../docProps";
import type { RecentEntry } from "../session";
import {
  normalStore,
  templateStore,
  hashPassword,
  verifyPassword,
  type DocTemplate,
  type NormalDotm,
  type ProtectionState,
  type WordOptions,
} from "../docStore";
import type { TextEncoding } from "../converters";
import { Icon } from "../icons";
import { UI_LANG_OPTIONS, t, tabLabel, type StringKey } from "../i18n";

export type BackstageTab = "new" | "open" | "save" | "print" | "info" | "options";

export interface BackstageActions {
  tab: BackstageTab;
  onClose: () => void;
  title: string;
  dirty: boolean;
  docPath: string | null;
  desktop: boolean;
  recent: RecentEntry[];
  onRefreshRecent: () => void;
  onOpenRecent: (path: string) => void;
  onOpenFile: () => void;
  onOpenTemplateFile: () => void;
  onCreateFromTemplate: (t: DocTemplate) => void;
  onSaveDocx: () => void;
  onSaveAsDocx: () => void;
  onSaveCopy: () => void;
  onExportFormat: (fmt: "doc" | "odt" | "rtf" | "html" | "html-filtered" | "txt" | "pdf", opts: { encoding: TextEncoding; crlf: boolean; pdfRange: "all" | "current" | "custom"; pdfCustom: string; pdfBookmarks: boolean; pdfTagged: boolean; pdfPageNums: boolean }) => void;
  onSaveEncrypted: (password: string) => void;
  onPrint: () => void;
  onRecovery: () => void;
  onVersions: () => void;
  onStats: () => void;
  props: DocProps;
  onUpdateProps: (next: DocProps) => void;
  protection: ProtectionState;
  onUpdateProtection: (next: ProtectionState) => void;
  options: WordOptions;
  onUpdateOptions: (next: WordOptions) => void;
  docxMode: DocxSmartArtMode;
  onSetDocxMode: (m: DocxSmartArtMode) => void;
  currentPage: number;
  allTabs: string[];
}

type OptTabId = keyof WordOptions | "tools";

const OPT_TABS: { id: OptTabId; labelKey: StringKey }[] = [
  { id: "general", labelKey: "optGeneral" },
  { id: "display", labelKey: "optDisplay" },
  { id: "proofing", labelKey: "optProofing" },
  { id: "save", labelKey: "optSave" },
  { id: "language", labelKey: "optLanguage" },
  { id: "tools", labelKey: "optTools" },
  { id: "advanced", labelKey: "optAdvanced" },
  { id: "ribbon", labelKey: "optRibbon" },
  { id: "qat", labelKey: "optQat" },
  { id: "addins", labelKey: "optAddins" },
  { id: "trust", labelKey: "optTrust" },
];

export function FileBackstageModal({ c, a }: { c: AppCtx; a: BackstageActions }) {
  const [tab, setTab] = useState<BackstageTab>(a.tab);
  const [templates, setTemplates] = useState<DocTemplate[]>(() => templateStore.listAll());
  const [tplName, setTplName] = useState(a.title || "Мой шаблон");
  const [normal, setNormal] = useState<NormalDotm>(() => normalStore.load());
  const [tplFilter, setTplFilter] = useState<string>("Все");

  // Save As state
  const [fmt, setFmt] = useState<"docx" | "doc" | "odt" | "rtf" | "pdf" | "html" | "html-filtered" | "txt">("docx");
  const [encoding, setEncoding] = useState<TextEncoding>("utf-8");
  const [crlf, setCrlf] = useState(true);
  const [pdfRange, setPdfRange] = useState<"all" | "current" | "custom">("all");
  const [pdfCustom, setPdfCustom] = useState("1");
  const [pdfBookmarks, setPdfBookmarks] = useState(true);
  const [pdfTagged, setPdfTagged] = useState(true);
  const [pdfPageNums, setPdfPageNums] = useState(true);

  // Print state
  const [copies, setCopies] = useState(1);
  const [duplex, setDuplex] = useState<"single" | "long" | "short">("single");
  const [printScale, setPrintScale] = useState(100);
  const [printPagePreview, setPrintPagePreview] = useState(1);

  // Info state
  const [infoSub, setInfoSub] = useState<"props" | "inspect" | "compat" | "protect">("props");
  const [draftProps, setDraftProps] = useState<DocProps>(() => ({ ...a.props, customProps: { ...(a.props.customProps ?? {}) } }));
  const [newPropK, setNewPropK] = useState("");
  const [newPropV, setNewPropV] = useState("");
  const [inspectReport, setInspectReport] = useState<{ comments: number; revisions: number; bookmarks: number; hidden: number; customProps: number; metadata: boolean } | null>(null);
  const [compatIssues, setCompatIssues] = useState<{ severity: "high" | "med" | "low"; msg: string }[] | null>(null);
  const [pwInput, setPwInput] = useState("");
  const [encPw, setEncPw] = useState("");

  // Options state
  const [optTab, setOptTab] = useState<OptTabId>("general");
  const [draftOpts, setDraftOpts] = useState<WordOptions>(() => JSON.parse(JSON.stringify(a.options)));
  const lang = draftOpts.language.uiLang;

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") a.onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [a]);

  const runInspect = () => {
    const root = c.ed.ref.current;
    if (!root) return;
    const revs = root.querySelectorAll("ins, del, [data-rev-id]").length;
    const bms = root.querySelectorAll("a[data-bm]").length;
    const hidden = Array.from(root.querySelectorAll<HTMLElement>("*")).filter((el) => el.style.display === "none" || el.style.visibility === "hidden").length;
    const customCount = Object.keys(a.props.customProps ?? {}).length;
    const hasMeta = !!(a.props.author || a.props.company || a.props.manager || a.props.comments || a.props.keywords);
    setInspectReport({ comments: c.comments.length, revisions: revs, bookmarks: bms, hidden, customProps: customCount, metadata: hasMeta });
  };

  const cleanInspect = (kind: "comments" | "revisions" | "bookmarks" | "hidden" | "metadata" | "custom") => {
    const root = c.ed.ref.current;
    if (!root) return;
    if (kind === "comments") {
      c.deleteComment("all");
      root.querySelectorAll(".cm").forEach((el) => el.replaceWith(...Array.from(el.childNodes)));
    } else if (kind === "revisions") {
      root.querySelectorAll("del").forEach((el) => el.remove());
      root.querySelectorAll("ins").forEach((el) => el.replaceWith(...Array.from(el.childNodes)));
    } else if (kind === "bookmarks") {
      root.querySelectorAll("a[data-bm]").forEach((el) => el.remove());
    } else if (kind === "hidden") {
      Array.from(root.querySelectorAll<HTMLElement>("*")).forEach((el) => {
        if (el.style.display === "none" || el.style.visibility === "hidden") el.remove();
      });
    } else if (kind === "metadata") {
      const cleaned = { ...a.props, author: "", lastModifiedBy: "", company: "", manager: "", keywords: "", comments: "", category: "", hyperlinkBase: "" };
      a.onUpdateProps(cleaned);
      setDraftProps(cleaned);
    } else if (kind === "custom") {
      const cleaned = { ...a.props, customProps: {} };
      a.onUpdateProps(cleaned);
      setDraftProps(cleaned);
    }
    c.ed.bump();
    runInspect();
    c.toast("Очистка выполнена");
  };

  const runCompat = () => {
    const root = c.ed.ref.current;
    if (!root) return;
    const issues: { severity: "high" | "med" | "low"; msg: string }[] = [];
    if (root.querySelector(".smartart")) issues.push({ severity: "med", msg: "SmartArt: в Word 97–2003 отображается как статический рисунок." });
    if (root.querySelector(".aw-math")) issues.push({ severity: "med", msg: "Формулы OMML: не редактируются в Word 2003 и ниже." });
    if (root.querySelector(".aw-chart")) issues.push({ severity: "med", msg: "Диаграммы AuraWord: в DOCX сохраняются с резервным изображением." });
    if (root.querySelector(".aw-ink")) issues.push({ severity: "low", msg: "Рукописные заметки экспортируются как векторное/растровое изображение." });
    if (root.querySelector(".aw-video, video, audio")) issues.push({ severity: "high", msg: "Встроенное аудио/видео может не воспроизводиться в старых версиях Word." });
    if (root.querySelectorAll(":scope > .secbrk").length > 0) issues.push({ severity: "low", msg: "Многораздельная разметка: проверьте поля и колонтитулы после открытия в сторонних редакторах." });
    if (c.page.watermark && c.page.watermark.kind !== "none") issues.push({ severity: "low", msg: "Подложка (watermark): отображается как наложенный объект." });
    if (c.page.columns > 3) issues.push({ severity: "low", msg: `Задано ${c.page.columns} колонок: проверьте читаемость при печати.` });
    if (!issues.length) issues.push({ severity: "low", msg: "Проблем совместимости с современными версиями Word не обнаружено." });
    setCompatIssues(issues);
  };

  const saveCurrentAsTemplate = () => {
    const html = c.ed.ref.current?.innerHTML || "<p><br></p>";
    templateStore.saveUser({ name: tplName.trim() || "Новый шаблон", category: "Пользовательские", description: "Сохранено из документа", html, page: c.page, hf: c.hf });
    setTemplates(templateStore.listAll());
    c.toast(`Шаблон «${tplName.trim() || "Новый шаблон"}» сохранён`);
  };

  const navBtn = (id: BackstageTab, label: string, icon: string): ReactNode => {
    const active = tab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => setTab(id)}
        style={{
          display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left",
          padding: "9px 14px", border: "none", borderLeft: active ? "3px solid var(--accent)" : "3px solid transparent",
          cursor: "pointer", fontSize: 13, borderRadius: "0 4px 4px 0",
          background: active ? "#e6e6e6" : "transparent",
          color: active ? "var(--ink)" : "#424242", fontWeight: active ? 600 : 400,
          transition: "background 100ms ease",
        }}
      >
        <Icon name={icon} size={16} color={active ? "var(--accent)" : "#505050"} />
        <span>{label}</span>
      </button>
    );
  };

  const cats = ["Все", "Базовые", "Работа", "Учёба", "Личные", "Пользовательские"];
  const visibleTpls = tplFilter === "Все" ? templates : templates.filter((t) => t.category === tplFilter);

  return (
    <div className="modal-bg" onMouseDown={a.onClose}>
      <div
        className="modal"
        style={{ width: "min(1040px, 96vw)", height: "min(700px, 90vh)", display: "flex", flexDirection: "row", padding: 0, overflow: "hidden", border: "1px solid var(--line)" }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Left Word Backstage Rail — Fluent Light Chrome */}
        <div style={{ width: 212, flexShrink: 0, background: "#f3f3f3", borderRight: "1px solid var(--line)", color: "var(--ink)", display: "flex", flexDirection: "column", padding: "10px 6px 10px 0" }}>
          <button
            type="button"
            onClick={a.onClose}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", border: "none", borderLeft: "3px solid transparent", background: "transparent", color: "var(--ink)", cursor: "pointer", marginBottom: 6, borderRadius: "0 4px 4px 0" }}
          >
            <Icon name="undo" size={16} color="var(--accent)" /> <span style={{ fontWeight: 600 }}>{t(lang, "bsBack")}</span>
          </button>
          {navBtn("info", t(lang, "bsInfo"), "info")}
          {navBtn("new", t(lang, "bsNew"), "newDoc")}
          {navBtn("open", t(lang, "bsOpen"), "open")}
          {navBtn("save", t(lang, "bsSave"), "save")}
          {navBtn("print", t(lang, "bsPrint"), "print")}
          <div style={{ flex: 1 }} />
          <div style={{ borderTop: "1px solid var(--line)", margin: "6px 8px 6px 12px" }} />
          {navBtn("options", t(lang, "bsOptions"), "settings")}
        </div>

        {/* Right Content Area */}
        <div style={{ flex: 1, background: "var(--chrome)", display: "flex", flexDirection: "column", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "13px 20px", borderBottom: "1px solid var(--line)", background: "#fff" }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: "var(--ink)" }}>
              {tab === "new" && t(lang, "bsTitleNew")}
              {tab === "open" && t(lang, "bsTitleOpen")}
              {tab === "save" && t(lang, "bsTitleSave")}
              {tab === "print" && t(lang, "bsTitlePrint")}
              {tab === "info" && t(lang, "bsTitleInfo")}
              {tab === "options" && t(lang, "bsTitleOptions")}
            </h2>
            <button className="ib" onClick={a.onClose} aria-label={t(lang, "bsClose")}><Icon name="close" size={16} /></button>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: 20 }}>
            {/* ==================== NEW / TEMPLATES ==================== */}
            {tab === "new" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                  {cats.map((cat) => (
                    <button key={cat} className={"btn" + (tplFilter === cat ? " primary" : "")} style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setTplFilter(cat)}>{cat}</button>
                  ))}
                  <div style={{ flex: 1 }} />
                  <button className="btn" onClick={() => { a.onClose(); a.onOpenTemplateFile(); }}>Открыть .dotx / .dotm…</button>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 12 }}>
                  {visibleTpls.map((t) => (
                    <div key={t.id} style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 6, padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{t.name}</div>
                      <div style={{ fontSize: 11, color: "#666", flex: 1 }}>{t.description}</div>
                      <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                        <button className="btn primary" style={{ flex: 1, fontSize: 12 }} onClick={() => { a.onClose(); a.onCreateFromTemplate(t); }}>Создать</button>
                        {!t.builtin && (
                          <>
                            <button className="ib" title="Переименовать" onClick={() => c.ask("Переименовать шаблон", [{ key: "n", label: "Новое имя", value: t.name }]).then((r) => { if (r?.n) { templateStore.renameUser(t.id, r.n); setTemplates(templateStore.listAll()); } })}><Icon name="rename" size={13} /></button>
                            <button className="ib" title="Удалить" onClick={() => { templateStore.deleteUser(t.id); setTemplates(templateStore.listAll()); }}><Icon name="trash" size={13} /></button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 6, padding: 12 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Сохранить текущий документ как шаблон</div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input className="inp" style={{ flex: 1 }} value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="Название шаблона" />
                      <button className="btn primary" onClick={saveCurrentAsTemplate}>Сохранить</button>
                    </div>
                  </div>
                  <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 6, padding: 12 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Параметры по умолчанию (Normal.dotm)</div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12 }}>
                      <input className="inp" style={{ width: 130 }} value={normal.fontFamily} onChange={(e) => setNormal({ ...normal, fontFamily: e.target.value })} placeholder="Шрифт" />
                      <input className="inp" type="number" style={{ width: 64 }} value={normal.fontSizePt} min={6} max={72} onChange={(e) => setNormal({ ...normal, fontSizePt: +e.target.value || 11 })} />
                      <span>пт</span>
                      <button className="btn" onClick={() => { normalStore.save(normal); c.toast("Параметры Normal.dotm обновлены"); }}>Применить</button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== OPEN / RECENTS / RECOVERY ==================== */}
            {tab === "open" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button className="btn primary" onClick={() => { a.onClose(); a.onOpenFile(); }}>Обзор файла…</button>
                  <button className="btn" onClick={() => { a.onClose(); a.onRecovery(); }}>Восстановить несохранённые…</button>
                  <button className="btn" onClick={() => { a.onClose(); a.onVersions(); }}>Журнал версий</button>
                  <span style={{ fontSize: 12, color: "#666", alignSelf: "center" }}>Поддерживаются: .docx, .dotx, .dotm, .doc, .rtf, .odt, .html, .txt, .md, .pdf, .awenc</span>
                </div>

                <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 6, padding: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>Недавние документы</span>
                    <button className="btn" style={{ fontSize: 11, padding: "2px 8px" }} onClick={() => { import("../session").then(({ recents }) => { recents.clearUnpinned(); a.onRefreshRecent(); }); }}>Очистить незакреплённые</button>
                  </div>
                  {a.recent.length === 0 ? (
                    <div style={{ fontSize: 12, color: "#666" }}>{a.desktop ? "Список недавних файлов пуст." : "Системные пути недавних файлов доступны в настольном приложении Windows; в браузере используйте кнопку «Обзор файла…»."}</div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      {a.recent.map((r) => (
                        <div key={r.path} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px", borderRadius: 4, border: "1px solid #eef0f3" }}>
                          <Icon name="page" size={14} />
                          <button type="button" onClick={() => { a.onClose(); a.onOpenRecent(r.path); }} style={{ flex: 1, textAlign: "left", background: "none", border: "none", cursor: "pointer", padding: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: r.pinned ? 600 : 400 }}>{r.pinned ? "📌 " : ""}{r.name}</div>
                            <div style={{ fontSize: 11, color: "#777" }}>{r.folder || r.path}</div>
                          </button>
                          <button className="ib" title="Скопировать путь папки" onClick={() => { navigator.clipboard?.writeText(r.folder || r.path); c.toast("Путь скопирован"); }}><Icon name="copy" size={13} /></button>
                          <button className="ib" title={r.pinned ? "Открепить" : "Закрепить"} onClick={() => { import("../session").then(({ recents }) => { recents.togglePin(r.path); a.onRefreshRecent(); }); }}><Icon name="bookmark" size={13} /></button>
                          <button className="ib" title="Удалить из списка" onClick={() => { import("../session").then(({ recents }) => { recents.remove(r.path); a.onRefreshRecent(); }); }}><Icon name="trash" size={13} /></button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ==================== SAVE AS / EXPORT ==================== */}
            {tab === "save" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 680 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {([
                    ["docx", "Документ Word (.docx)", "Полное сохранение форматирования OOXML"],
                    ["pdf", "PDF (.pdf)", "Нативный экспорт PDF 1.4 с закладками"],
                    ["odt", "OpenDocument (.odt)", "Формат LibreOffice / OpenOffice"],
                    ["rtf", "Rich Text (.rtf)", "Совместимый текстовый формат с Юникодом"],
                    ["doc", "Word 97–2003 (.doc)", "Экспорт для старых версий Word"],
                    ["html", "Веб-страница (.html)", "Полный HTML со стилями"],
                    ["html-filtered", "Веб-страница с фильтром (.html)", "Очищенный HTML без служебных атрибутов"],
                    ["txt", "Обычный текст (.txt)", "Только текст с выбором кодировки"],
                  ] as const).map(([id, label, desc]) => (
                    <button key={id} type="button" onClick={() => setFmt(id)} style={{ textAlign: "left", padding: 10, borderRadius: 6, border: fmt === id ? "2px solid var(--accent)" : "1px solid var(--line)", background: fmt === id ? "#f0f6fc" : "#fff", cursor: "pointer" }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{label}</div>
                      <div style={{ fontSize: 11, color: "#666" }}>{desc}</div>
                    </button>
                  ))}
                </div>

                {fmt === "docx" && (
                  <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 6, padding: 12 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Режим экспорта SmartArt в DOCX</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12 }}>
                      <label><input type="radio" checked={a.docxMode === "compat"} onChange={() => a.onSetDocxMode("compat")} /> Редактируемые фигуры Word / WPS / LibreOffice / ONLYOFFICE (рекомендуется; + повторное редактирование в AuraWord)</label>
                      {a.docxMode === "compat" && <div style={{ fontSize: 11, color: "#5f6b7a", marginLeft: 20 }}>Диаграмма экспортируется как полотно WordprocessingCanvas (wpc:wpc) с VML-фоллбэком (w:pict) — блоки остаются вместе в потоке текста без таблицы-костыля и редактируются напрямую без «Разгруппировать».</div>}
                      <label><input type="radio" checked={a.docxMode === "office"} onChange={() => a.onSetDocxMode("office")} /> Нативный SmartArt Word (dgm:* — для пользовательских макетов возможна перевёрстка в Word/WPS)</label>
                      <label><input type="radio" checked={a.docxMode === "visual"} onChange={() => a.onSetDocxMode("visual")} /> Статичный PNG (растр 1:1 без правки фигур в Word/WPS; редактируется в AuraWord)</label>
                    </div>
                  </div>
                )}

                {fmt === "pdf" && (
                  <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 6, padding: 12, display: "flex", flexDirection: "column", gap: 8, fontSize: 12 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>Параметры PDF</div>
                    <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                      <label><input type="radio" checked={pdfRange === "all"} onChange={() => setPdfRange("all")} /> Все страницы ({c.pages})</label>
                      <label><input type="radio" checked={pdfRange === "current"} onChange={() => setPdfRange("current")} /> Текущая ({a.currentPage})</label>
                      <label><input type="radio" checked={pdfRange === "custom"} onChange={() => setPdfRange("custom")} /> Диапазон:</label>
                      <input className="inp" style={{ width: 90 }} value={pdfCustom} disabled={pdfRange !== "custom"} onChange={(e) => setPdfCustom(e.target.value)} placeholder="1-3,5" />
                    </div>
                    <label><input type="checkbox" checked={pdfBookmarks} onChange={(e) => setPdfBookmarks(e.target.checked)} /> Создать закладки PDF из заголовков</label>
                    <label><input type="checkbox" checked={pdfTagged} onChange={(e) => setPdfTagged(e.target.checked)} /> Теги структуры документа (доступность)</label>
                    <label><input type="checkbox" checked={pdfPageNums} onChange={(e) => setPdfPageNums(e.target.checked)} /> Печатать номера страниц внизу</label>
                  </div>
                )}

                {(fmt === "html" || fmt === "html-filtered" || fmt === "txt") && (
                  <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 6, padding: 12, display: "flex", gap: 14, alignItems: "center", fontSize: 12 }}>
                    <label>Кодировка: <select className="sel" value={encoding} onChange={(e) => setEncoding(e.target.value as TextEncoding)}>
                      <option value="utf-8">UTF-8</option>
                      <option value="utf-8-bom">UTF-8 с BOM</option>
                      <option value="windows-1251">Windows-1251 (Кириллица)</option>
                    </select></label>
                    {fmt === "txt" && <label><input type="checkbox" checked={crlf} onChange={(e) => setCrlf(e.target.checked)} /> Переводы строк CRLF (Windows)</label>}
                  </div>
                )}

                <div style={{ display: "flex", gap: 8 }}>
                  {fmt === "docx" ? (
                    <>
                      <button className="btn primary" onClick={() => { a.onClose(); a.onSaveDocx(); }}>Сохранить</button>
                      <button className="btn" onClick={() => { a.onClose(); a.onSaveAsDocx(); }}>Сохранить как…</button>
                      <button className="btn" onClick={() => { a.onClose(); a.onSaveCopy(); }}>Сохранить копию…</button>
                    </>
                  ) : (
                    <button className="btn primary" onClick={() => { a.onClose(); a.onExportFormat(fmt, { encoding, crlf, pdfRange, pdfCustom, pdfBookmarks, pdfTagged, pdfPageNums }); }}>Экспортировать {fmt.toUpperCase()}</button>
                  )}
                </div>
              </div>
            )}

            {/* ==================== PRINT BACKSTAGE ==================== */}
            {tab === "print" && (
              <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 16, height: "100%" }}>
                <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 6, padding: 14, display: "flex", flexDirection: "column", gap: 10, fontSize: 12 }}>
                  <button className="btn primary" style={{ height: "auto", minHeight: 38, padding: "8px 12px", fontSize: 14 }} onClick={() => { a.onClose(); a.onPrint(); }}>Печать ({copies} экз.)</button>
                  <button className="btn" onClick={() => { a.onClose(); a.onExportFormat("pdf", { encoding, crlf, pdfRange, pdfCustom, pdfBookmarks, pdfTagged, pdfPageNums }); }}>Сохранить как PDF…</button>
                  <label>Копий: <input className="inp" type="number" min={1} max={99} value={copies} onChange={(e) => setCopies(Math.max(1, +e.target.value || 1))} style={{ width: 64, marginLeft: 6 }} /></label>
                  <label>Страницы:
                    <select className="sel" style={{ width: "100%", marginTop: 4 }} value={pdfRange} onChange={(e) => setPdfRange(e.target.value as "all" | "current" | "custom")}>
                      <option value="all">Все страницы ({c.pages})</option>
                      <option value="current">Только текущая ({a.currentPage})</option>
                      <option value="custom">Указанный диапазон</option>
                    </select>
                  </label>
                  {pdfRange === "custom" && <input className="inp" value={pdfCustom} onChange={(e) => setPdfCustom(e.target.value)} placeholder="Например: 1-3, 5" />}
                  <label>Двусторонняя печать:
                    <select className="sel" style={{ width: "100%", marginTop: 4 }} value={duplex} onChange={(e) => setDuplex(e.target.value as "single" | "long" | "short")}>
                      <option value="single">Односторонняя</option>
                      <option value="long">По длинному краю</option>
                      <option value="short">По короткому краю</option>
                    </select>
                  </label>
                  <label>Масштаб предпросмотра: {printScale}%
                    <input type="range" min={50} max={150} value={printScale} onChange={(e) => setPrintScale(+e.target.value)} style={{ width: "100%" }} />
                  </label>
                  <div style={{ fontSize: 11, color: "#666", borderTop: "1px solid #eee", paddingTop: 8 }}>
                    Размер: {c.page.size} ({c.page.landscape ? "альбомная" : "книжная"})<br />
                    Поля: {c.page.margins.t} / {c.page.margins.r} / {c.page.margins.b} / {c.page.margins.l} см<br />
                    Страниц в документе: {c.pages}
                  </div>
                </div>
                <div style={{ background: "#e5e8ec", borderRadius: 6, padding: 14, display: "flex", flexDirection: "column", alignItems: "center", overflow: "auto" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, fontSize: 12 }}>
                    <button className="btn" disabled={printPagePreview <= 1} onClick={() => setPrintPagePreview((p) => Math.max(1, p - 1))}>◀</button>
                    <span>{t(lang, "pageWord")} {Math.min(printPagePreview, c.pages)} {t(lang, "ofWord")} {c.pages}</span>
                    <button className="btn" disabled={printPagePreview >= c.pages} onClick={() => setPrintPagePreview((p) => Math.min(c.pages, p + 1))}>▶</button>
                  </div>
                  {(() => {
                    const sheetW = 420 * (printScale / 100);
                    const aspect = c.pageDims.h / Math.max(1, c.pageDims.w);
                    const sheetH = Math.round(sheetW * aspect);
                    const contentScale = sheetW / Math.max(1, c.pageDims.w);
                    const curIdx = Math.max(0, Math.min(c.pages - 1, printPagePreview - 1));
                    return (
                      <div style={{ width: sheetW, height: sheetH, background: "#fff", boxShadow: "0 2px 12px rgba(0,0,0,0.18)", overflow: "hidden", position: "relative", color: "#222" }}>
                        <div
                          style={{
                            position: "absolute",
                            top: -curIdx * sheetH,
                            left: 0,
                            width: c.pageDims.w,
                            padding: `${c.page.margins.t * 37.7953}px ${c.page.margins.r * 37.7953}px ${c.page.margins.b * 37.7953}px ${c.page.margins.l * 37.7953}px`,
                            boxSizing: "border-box",
                            transformOrigin: "top left",
                            transform: `scale(${contentScale})`,
                            pointerEvents: "none",
                          }}
                          dangerouslySetInnerHTML={{ __html: c.ed.ref.current?.innerHTML || "<p><br></p>" }}
                        />
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* ==================== INFO (PROPS, INSPECTOR, COMPAT, PROTECT) ==================== */}
            {tab === "info" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="bs-subtabs">
                  {([["props", "Свойства и пользовательские поля"], ["inspect", "Инспектор документа"], ["compat", "Проверка совместимости"], ["protect", "Защита документа"]] as const).map(([id, lbl]) => (
                    <button key={id} type="button" className={"bs-subtab" + (infoSub === id ? " is-active" : "")} onClick={() => { setInfoSub(id); if (id === "inspect") runInspect(); if (id === "compat") runCompat(); }}>{lbl}</button>
                  ))}
                </div>

                {infoSub === "props" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, background: "#fff", padding: 14, borderRadius: 6, border: "1px solid var(--line)", fontSize: 12 }}>
                      {([
                        ["title", "Название"], ["subject", "Тема"], ["author", "Автор"], ["manager", "Руководитель (Manager)"],
                        ["company", "Организация"], ["category", "Категория"], ["keywords", "Ключевые слова"], ["hyperlinkBase", "База гиперссылок"], ["status", "Статус документа"],
                      ] as const).map(([k, lbl]) => (
                        <label key={k} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                          <span style={{ color: "#555" }}>{lbl}</span>
                          <input className="inp" value={(draftProps[k] as string) || ""} onChange={(e) => setDraftProps({ ...draftProps, [k]: e.target.value })} />
                        </label>
                      ))}
                      <label style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: 3 }}>
                        <span style={{ color: "#555" }}>Примечания / Описание</span>
                        <textarea className="inp" rows={2} value={draftProps.comments || ""} onChange={(e) => setDraftProps({ ...draftProps, comments: e.target.value })} />
                      </label>
                    </div>
                    <div style={{ background: "#fff", padding: 14, borderRadius: 6, border: "1px solid var(--line)", fontSize: 12 }}>
                      <div style={{ fontWeight: 600, marginBottom: 8 }}>Пользовательские свойства (custom.xml)</div>
                      {Object.entries(draftProps.customProps ?? {}).map(([k, v]) => (
                        <div key={k} style={{ display: "flex", gap: 6, marginBottom: 4, alignItems: "center" }}>
                          <strong style={{ minWidth: 140 }}>{k}</strong>
                          <input className="inp" style={{ flex: 1 }} value={v} onChange={(e) => setDraftProps({ ...draftProps, customProps: { ...(draftProps.customProps ?? {}), [k]: e.target.value } })} />
                          <button className="ib" onClick={() => { const next = { ...(draftProps.customProps ?? {}) }; delete next[k]; setDraftProps({ ...draftProps, customProps: next }); }}><Icon name="trash" size={13} /></button>
                        </div>
                      ))}
                      <div style={{ display: "flex", gap: 6, marginTop: 8, alignItems: "center" }}>
                        <input className="inp" style={{ flex: 1, minWidth: 120 }} placeholder="Имя свойства" value={newPropK} onChange={(e) => setNewPropK(e.target.value)} />
                        <input className="inp" style={{ flex: 1, minWidth: 120 }} placeholder="Значение" value={newPropV} onChange={(e) => setNewPropV(e.target.value)} />
                        <button className="btn" style={{ flex: "none", whiteSpace: "nowrap" }} onClick={() => { if (!newPropK.trim()) return; setDraftProps({ ...draftProps, customProps: { ...(draftProps.customProps ?? {}), [newPropK.trim()]: newPropV } }); setNewPropK(""); setNewPropV(""); }}>Добавить</button>
                      </div>
                    </div>
                    <div>
                      <button className="btn primary" onClick={() => { a.onUpdateProps(draftProps); c.toast("Свойства документа сохранены"); }}>Сохранить свойства</button>
                    </div>
                  </div>
                )}

                {infoSub === "inspect" && inspectReport && (
                  <div style={{ background: "#fff", padding: 14, borderRadius: 6, border: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
                    {([
                      ["comments", `Примечания и комментарии: ${inspectReport.comments}`, inspectReport.comments > 0],
                      ["revisions", `Исправления (Track Changes): ${inspectReport.revisions}`, inspectReport.revisions > 0],
                      ["metadata", `Персональные метаданные (автор, компания, руководитель): ${inspectReport.metadata ? "найдены" : "нет"}`, inspectReport.metadata],
                      ["custom", `Пользовательские свойства: ${inspectReport.customProps}`, inspectReport.customProps > 0],
                      ["bookmarks", `Закладки: ${inspectReport.bookmarks}`, inspectReport.bookmarks > 0],
                      ["hidden", `Скрытые элементы: ${inspectReport.hidden}`, inspectReport.hidden > 0],
                    ] as const).map(([kind, label, found]) => (
                      <div key={kind} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 8px", border: "1px solid #eef0f3", borderRadius: 4 }}>
                        <span>{found ? "⚠ " : "✓ "}{label}</span>
                        <button className="btn" disabled={!found} onClick={() => cleanInspect(kind)}>Удалить всё</button>
                      </div>
                    ))}
                  </div>
                )}

                {infoSub === "compat" && compatIssues && (
                  <div style={{ background: "#fff", padding: 14, borderRadius: 6, border: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
                    {compatIssues.map((it, i) => (
                      <div key={i} style={{ padding: "8px 10px", borderLeft: `4px solid ${it.severity === "high" ? "#c4314b" : it.severity === "med" ? "#d97706" : "var(--accent)"}`, background: "#f5f5f5" }}>
                        {it.msg}
                      </div>
                    ))}
                  </div>
                )}

                {infoSub === "protect" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 13 }}>
                    <div style={{ background: "#fff", padding: 14, borderRadius: 6, border: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 8 }}>
                      <label><input type="checkbox" checked={a.protection.finalized} onChange={(e) => a.onUpdateProtection({ ...a.protection, finalized: e.target.checked, readOnly: e.target.checked || a.protection.readOnly })} /> Пометить как окончательный (только чтение)</label>
                      <label><input type="checkbox" checked={a.protection.readOnly} onChange={(e) => a.onUpdateProtection({ ...a.protection, readOnly: e.target.checked })} /> Режим «Только чтение»</label>
                    </div>
                    <div style={{ background: "#fff", padding: 14, borderRadius: 6, border: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ fontWeight: 600 }}>Ограничить редактирование паролем (SHA-256)</div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <input className="inp" type="password" placeholder="Пароль" value={pwInput} onChange={(e) => setPwInput(e.target.value)} />
                        {!a.protection.editPasswordHash ? (
                          <button className="btn primary" onClick={async () => {
                            if (!pwInput) return;
                            const { hash, salt } = await hashPassword(pwInput);
                            a.onUpdateProtection({ ...a.protection, readOnly: true, editPasswordHash: hash, editSalt: salt });
                            setPwInput("");
                            c.toast("Редактирование защищено паролем");
                          }}>Защитить</button>
                        ) : (
                          <button className="btn" onClick={async () => {
                            if (await verifyPassword(pwInput, a.protection.editPasswordHash!, a.protection.editSalt!)) {
                              a.onUpdateProtection({ ...a.protection, readOnly: false, editPasswordHash: undefined, editSalt: undefined });
                              setPwInput("");
                              c.toast("Защита паролем снята");
                            } else c.toast("Неверный пароль");
                          }}>Снять защиту</button>
                        )}
                      </div>
                    </div>
                    <div style={{ background: "#fff", padding: 14, borderRadius: 6, border: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ fontWeight: 600 }}>Шифрование документа паролем (AES-256-GCM, файл .awenc)</div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <input className="inp" type="password" placeholder="Пароль на открытие" value={encPw} onChange={(e) => setEncPw(e.target.value)} />
                        <button className="btn primary" onClick={() => { if (encPw.length < 4) { c.toast("Пароль должен быть не короче 4 символов"); return; } a.onSaveEncrypted(encPw); setEncPw(""); }}>Сохранить зашифрованный файл</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ==================== WORD OPTIONS (10 TABS) ==================== */}
            {tab === "options" && (
              <div style={{ display: "grid", gridTemplateColumns: "200px 1fr", gap: 14, height: "100%" }}>
                <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 6, padding: 6, display: "flex", flexDirection: "column", gap: 2 }}>
                  {OPT_TABS.map((ot) => (
                    <button key={ot.id} type="button" onClick={() => setOptTab(ot.id)} style={{ textAlign: "left", padding: "7px 10px", fontSize: 12, border: "none", borderLeft: optTab === ot.id ? "2px solid var(--accent)" : "2px solid transparent", borderRadius: 4, cursor: "pointer", background: optTab === ot.id ? "#ebebeb" : "transparent", color: "var(--ink)", fontWeight: optTab === ot.id ? 600 : 400 }}>
                      {t(lang, ot.labelKey)}
                    </button>
                  ))}
                </div>
                <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 6, padding: 16, display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
                  {optTab === "general" && (
                    <>
                      <label>Имя пользователя: <input className="inp" value={draftOpts.general.userName} onChange={(e) => setDraftOpts({ ...draftOpts, general: { ...draftOpts.general, userName: e.target.value } })} /></label>
                      <label>Инициалы: <input className="inp" style={{ width: 80 }} value={draftOpts.general.initials} onChange={(e) => setDraftOpts({ ...draftOpts, general: { ...draftOpts.general, initials: e.target.value } })} /></label>
                      <label>Шрифт по умолчанию: <input className="inp" value={draftOpts.general.defaultFont} onChange={(e) => setDraftOpts({ ...draftOpts, general: { ...draftOpts.general, defaultFont: e.target.value } })} /></label>
                      <label>Кегль (пт): <input className="inp" type="number" style={{ width: 70 }} value={draftOpts.general.defaultSizePt} onChange={(e) => setDraftOpts({ ...draftOpts, general: { ...draftOpts.general, defaultSizePt: +e.target.value || 11 } })} /></label>
                    </>
                  )}
                  {optTab === "display" && (
                    <>
                      <label><input type="checkbox" checked={draftOpts.display.showMarks} onChange={(e) => setDraftOpts({ ...draftOpts, display: { ...draftOpts.display, showMarks: e.target.checked } })} /> Показывать знаки форматирования (¶)</label>
                      <label><input type="checkbox" checked={draftOpts.display.showRuler} onChange={(e) => setDraftOpts({ ...draftOpts, display: { ...draftOpts.display, showRuler: e.target.checked } })} /> Показывать линейку</label>
                      <label>Единицы измерения: <select className="sel" value={draftOpts.display.units} onChange={(e) => setDraftOpts({ ...draftOpts, display: { ...draftOpts.display, units: e.target.value as "cm" | "in" | "pt" } })}><option value="cm">Сантиметры</option><option value="in">Дюймы</option><option value="pt">Пункты</option></select></label>
                    </>
                  )}
                  {optTab === "proofing" && (
                    <>
                      <label><input type="checkbox" checked={draftOpts.proofing.spellCheck} onChange={(e) => setDraftOpts({ ...draftOpts, proofing: { ...draftOpts.proofing, spellCheck: e.target.checked } })} /> Проверять орфографию при вводе</label>
                      <label><input type="checkbox" checked={draftOpts.proofing.autoCorrect} onChange={(e) => setDraftOpts({ ...draftOpts, proofing: { ...draftOpts.proofing, autoCorrect: e.target.checked } })} /> Включить автозамену</label>
                      <label><input type="checkbox" checked={draftOpts.proofing.ignoreAllCaps} onChange={(e) => setDraftOpts({ ...draftOpts, proofing: { ...draftOpts.proofing, ignoreAllCaps: e.target.checked } })} /> Пропускать слова из прописных букв</label>
                      <label><input type="checkbox" checked={draftOpts.proofing.ignoreWithNumbers} onChange={(e) => setDraftOpts({ ...draftOpts, proofing: { ...draftOpts.proofing, ignoreWithNumbers: e.target.checked } })} /> Пропускать слова с цифрами</label>
                    </>
                  )}
                  {optTab === "save" && (
                    <>
                      <label><input type="checkbox" checked={draftOpts.save.autoRecoverEnabled} onChange={(e) => setDraftOpts({ ...draftOpts, save: { ...draftOpts.save, autoRecoverEnabled: e.target.checked } })} /> Сохранять данные автовосстановления</label>
                      <label>Интервал автовосстановления (мин): <input className="inp" type="number" min={1} max={60} style={{ width: 70 }} value={draftOpts.save.autoRecoverMin} onChange={(e) => setDraftOpts({ ...draftOpts, save: { ...draftOpts.save, autoRecoverMin: Math.max(1, +e.target.value || 3) } })} /></label>
                      <label>Формат по умолчанию: <select className="sel" value={draftOpts.save.defaultFormat} onChange={(e) => setDraftOpts({ ...draftOpts, save: { ...draftOpts.save, defaultFormat: e.target.value as WordOptions["save"]["defaultFormat"] } })}><option value="docx">DOCX</option><option value="odt">ODT</option><option value="rtf">RTF</option><option value="html">HTML</option><option value="txt">TXT</option></select></label>
                    </>
                  )}
                  {optTab === "language" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ minWidth: 160 }}>{t(lang, "uiLanguage")}:</span>
                        <select
                          className="rb-select"
                          style={{ minWidth: 220 }}
                          value={draftOpts.language.uiLang}
                          onChange={(e) => {
                            const nextLang = e.target.value as WordOptions["language"]["uiLang"];
                            const matched = UI_LANG_OPTIONS.find((o) => o.code === nextLang);
                            const next = {
                              ...draftOpts,
                              language: {
                                uiLang: nextLang,
                                docLang: matched?.docLang ?? draftOpts.language.docLang,
                              },
                            };
                            setDraftOpts(next);
                            a.onUpdateOptions(next);
                          }}
                        >
                          {UI_LANG_OPTIONS.map((o) => (
                            <option key={o.code} value={o.code}>{o.label} ({o.short})</option>
                          ))}
                        </select>
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ minWidth: 160 }}>{t(lang, "docLanguage")}:</span>
                        <select
                          className="rb-select"
                          style={{ minWidth: 220 }}
                          value={draftOpts.language.docLang}
                          onChange={(e) => setDraftOpts({ ...draftOpts, language: { ...draftOpts.language, docLang: e.target.value } })}
                        >
                          {UI_LANG_OPTIONS.map((o) => (
                            <option key={o.docLang} value={o.docLang}>{o.label} ({o.docLang})</option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}
                  {optTab === "tools" && (() => {
                    const toggleRibbonTab = (tabId: string, show: boolean) => {
                      const nextHidden = show
                        ? draftOpts.ribbon.hiddenTabs.filter((x) => x !== tabId)
                        : Array.from(new Set([...draftOpts.ribbon.hiddenTabs, tabId]));
                      const next = { ...draftOpts, ribbon: { hiddenTabs: nextHidden } };
                      setDraftOpts(next);
                      a.onUpdateOptions(next);
                    };
                    const launch = (fn: () => void) => { a.onClose(); fn(); };
                    const mailVisible = !draftOpts.ribbon.hiddenTabs.includes("Рассылки");
                    const devVisible = !draftOpts.ribbon.hiddenTabs.includes("Разработчик");
                    return (
                      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                        <div style={{ fontSize: 12, color: "#616161", lineHeight: 1.45 }}>{t(lang, "toolsIntro")}</div>
                        <div style={{ border: "1px solid var(--line)", borderRadius: 6, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                            <strong style={{ fontSize: 13 }}>{t(lang, "mailingsHeading")}</strong>
                            <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                              <input type="checkbox" checked={mailVisible} onChange={(e) => toggleRibbonTab("Рассылки", e.target.checked)} />
                              {t(lang, "showOnRibbon")}
                            </label>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 6 }}>
                            <button type="button" className="btn" onClick={() => launch(() => c.openEnvelopesModal("envelope"))}>{t(lang, "toolEnvelopes")}</button>
                            <button type="button" className="btn" onClick={() => launch(() => c.openEnvelopesModal("label"))}>{t(lang, "toolLabels")}</button>
                            <button type="button" className="btn" onClick={() => launch(c.openMailRecipientsModal)}>{t(lang, "toolRecipients")}</button>
                            <button type="button" className="btn" onClick={() => launch(c.openMailRulesModal)}>{t(lang, "toolRules")}</button>
                            <button type="button" className="btn" onClick={() => launch(() => c.setMailPreview(!c.mailPreview))}>{t(lang, "toolPreview")}{c.mailPreview ? " ✓" : ""}</button>
                            <button type="button" className="btn" onClick={() => launch(c.openMailFinishModal)}>{t(lang, "toolFinishMerge")}</button>
                          </div>
                        </div>
                        <div style={{ border: "1px solid var(--line)", borderRadius: 6, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                            <strong style={{ fontSize: 13 }}>{t(lang, "developerHeading")}</strong>
                            <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                              <input type="checkbox" checked={devVisible} onChange={(e) => toggleRibbonTab("Разработчик", e.target.checked)} />
                              {t(lang, "showOnRibbon")}
                            </label>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 6 }}>
                            <button type="button" className="btn" onClick={() => launch(c.openMacrosModal)}>{t(lang, "toolMacros")}</button>
                            <button type="button" className="btn" onClick={() => launch(c.openAddinsModal)}>{t(lang, "toolAddins")}</button>
                            <button type="button" className="btn" onClick={() => launch(() => c.setDesignMode(!c.designMode))}>{t(lang, "toolDesignMode")}{c.designMode ? " ✓" : ""}</button>
                            <button type="button" className="btn" onClick={() => launch(c.openControlPropsModal)}>{t(lang, "toolControlProps")}</button>
                            <button type="button" className="btn" onClick={() => launch(() => c.setXmlPane(!c.xmlPane))}>{t(lang, "toolXmlPane")}{c.xmlPane ? " ✓" : ""}</button>
                            <button type="button" className="btn" onClick={() => launch(c.openOrganizerModal)}>{t(lang, "toolOrganizer")}</button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                  {optTab === "advanced" && (
                    <>
                      <label><input type="checkbox" checked={draftOpts.advanced.typingReplacesSelection} onChange={(e) => setDraftOpts({ ...draftOpts, advanced: { ...draftOpts.advanced, typingReplacesSelection: e.target.checked } })} /> Заменять выделенный фрагмент при вводе</label>
                      <label><input type="checkbox" checked={draftOpts.advanced.smartCutPaste} onChange={(e) => setDraftOpts({ ...draftOpts, advanced: { ...draftOpts.advanced, smartCutPaste: e.target.checked } })} /> Умное вырезание и вставка</label>
                      <label>Макс. шагов отмены: <input className="inp" type="number" min={20} max={500} style={{ width: 80 }} value={draftOpts.advanced.maxUndoSteps} onChange={(e) => setDraftOpts({ ...draftOpts, advanced: { ...draftOpts.advanced, maxUndoSteps: +e.target.value || 100 } })} /></label>
                    </>
                  )}
                  {optTab === "ribbon" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ fontSize: 12, color: "#666" }}>{t(lang, "optRibbon")}:</div>
                      {a.allTabs.filter((tb) => tb !== "Файл" && tb !== "Главная").map((tb) => {
                        const hidden = draftOpts.ribbon.hiddenTabs.includes(tb);
                        return (
                          <label key={tb}>
                            <input type="checkbox" checked={!hidden} onChange={(e) => {
                              const next = e.target.checked ? draftOpts.ribbon.hiddenTabs.filter((x) => x !== tb) : [...draftOpts.ribbon.hiddenTabs, tb];
                              setDraftOpts({ ...draftOpts, ribbon: { hiddenTabs: next } });
                            }} /> {tabLabel(lang, tb)}
                          </label>
                        );
                      })}
                    </div>
                  )}
                  {optTab === "qat" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ fontSize: 12, color: "#666" }}>Кнопки на панели быстрого доступа:</div>
                      {[["save", "Сохранить"], ["undo", "Отменить"], ["redo", "Повторить"], ["print", "Печать"], ["new", "Создать"], ["find", "Найти"]].map(([id, lbl]) => (
                        <label key={id}>
                          <input type="checkbox" checked={draftOpts.qat.buttons.includes(id)} onChange={(e) => {
                            const next = e.target.checked ? [...draftOpts.qat.buttons, id] : draftOpts.qat.buttons.filter((x) => x !== id);
                            setDraftOpts({ ...draftOpts, qat: { buttons: next } });
                          }} /> {lbl}
                        </label>
                      ))}
                    </div>
                  )}
                  {optTab === "addins" && (
                    <>
                      <label><input type="checkbox" checked={draftOpts.addins.markdownShortcuts} onChange={(e) => setDraftOpts({ ...draftOpts, addins: { ...draftOpts.addins, markdownShortcuts: e.target.checked } })} /> Быстрые Markdown-сокращения при вводе</label>
                      <label><input type="checkbox" checked={draftOpts.addins.autoTypography} onChange={(e) => setDraftOpts({ ...draftOpts, addins: { ...draftOpts.addins, autoTypography: e.target.checked } })} /> Автотипографика (кавычки, тире)</label>
                      <label><input type="checkbox" checked={draftOpts.addins.mathLatexMode} onChange={(e) => setDraftOpts({ ...draftOpts, addins: { ...draftOpts.addins, mathLatexMode: e.target.checked } })} /> Режим формул LaTeX</label>
                    </>
                  )}
                  {optTab === "trust" && (
                    <>
                      <label><input type="checkbox" checked={draftOpts.trust.protectedViewExternal} onChange={(e) => setDraftOpts({ ...draftOpts, trust: { ...draftOpts.trust, protectedViewExternal: e.target.checked } })} /> Защищённый просмотр для импортированных файлов (DOC, RTF, HTML, PDF)</label>
                      <label><input type="checkbox" checked={draftOpts.trust.blockExternalImages} onChange={(e) => setDraftOpts({ ...draftOpts, trust: { ...draftOpts.trust, blockExternalImages: e.target.checked } })} /> Блокировать автозагрузку внешних изображений</label>
                      <label><input type="checkbox" checked={draftOpts.trust.disableActiveContent} onChange={(e) => setDraftOpts({ ...draftOpts, trust: { ...draftOpts.trust, disableActiveContent: e.target.checked } })} /> Отключать скрипты и активное содержимое</label>
                      <label><input type="checkbox" checked={draftOpts.trust.warnBeforeSaveLoss} onChange={(e) => setDraftOpts({ ...draftOpts, trust: { ...draftOpts.trust, warnBeforeSaveLoss: e.target.checked } })} /> Предупреждать о неподдерживаемых частях пакета</label>
                    </>
                  )}
                  <div style={{ flex: 1 }} />
                  <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", borderTop: "1px solid #eee", paddingTop: 10 }}>
                    <button className="btn primary" onClick={() => { a.onUpdateOptions(draftOpts); c.toast(t(lang, "bsSavedToast")); a.onClose(); }}>{t(lang, "bsOk")}</button>
                    <button className="btn" onClick={a.onClose}>{t(lang, "bsCancel")}</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
