"use client";
import { useEffect, useRef, useState } from "react";
import { buildChartSvg, parseChartData, type ChartType } from "@/lib/chart";
import { blocksInRange, cleanHtml, currentRange } from "@/lib/dom";
import { linearToHtml } from "@/lib/equation";
import { mergeTemplate, parseCsv } from "@/lib/mailmerge";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings";
import { CM, FONTS, LANGUAGES, PAGE_SIZES, SIZES, pageDims, type PageSettings } from "@/lib/types";
import { buildTableHtml } from "@/lib/tables";
import type { App } from "./AuraWord";
import { ribbonTabs } from "./Ribbon";
import { Dialog } from "./ui";

export type DialogState = { name: string; next?: () => void; asCopy?: boolean };

const SYMS = Array.from({ length: 256 }, (_, i) => String.fromCodePoint(0x20 + i)).filter((c) => !/[\u007f-\u009f]/.test(c));
const GREEK = "αβγδεζηθικλμνξοπρστυφχψωΑΒΓΔΕΖΗΘΛΞΠΣΦΨΩ∑∏∫√∞≈≠≤≥±×÷∂∆∇∈∉∪∩⊂⊃→←↑↓↔⇒⇔°′″‰№€₽£¥".split("");

export function Dialogs({ app }: { app: App }) {
  const d = app.dialog;
  if (!d) return null;
  const close = () => app.setDialog(null);
  switch (d.name) {
    case "saveas": return <SaveAs app={app} d={d} close={close} />;
    case "unsaved": return <Unsaved app={app} d={d} close={close} />;
    case "wordcount": return <WordCount app={app} close={close} />;
    case "font": return <FontDlg app={app} close={close} />;
    case "paragraph": return <ParaDlg app={app} close={close} />;
    case "pagesetup": return <PageSetup app={app} close={close} />;
    case "zoom": return <ZoomDlg app={app} close={close} />;
    case "link": return <LinkDlg app={app} close={close} />;
    case "bookmark": return <BookmarkDlg app={app} close={close} />;
    case "crossref": return <CrossRefDlg app={app} close={close} />;
    case "chart": return <ChartDlg app={app} close={close} />;
    case "equation": return <EquationDlg app={app} close={close} />;
    case "mailmerge": return <MailMergeDlg app={app} close={close} />;
    case "comment": return <CommentDlg app={app} close={close} />;
    case "headerfooter": return <HFDlg app={app} close={close} />;
    case "symbol": return <SymbolDlg app={app} close={close} />;
    case "watermark": return <WatermarkDlg app={app} close={close} />;
    case "language": return <LangDlg app={app} close={close} />;
    case "inserttable": return <TableDlg app={app} close={close} />;
    case "options": return <OptionsDlg app={app} close={close} />;
    case "shortcuts": return <ShortcutsDlg app={app} close={close} />;
    case "about": return <AboutDlg close={close} />;
  }
  return null;
}

function SaveAs({ app, d, close }: { app: App; d: DialogState; close: () => void }) {
  const [name, setName] = useState(app.doc.title);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const ok = async () => {
    const n = name.trim();
    if (!n) return setErr("Введите имя файла");
    if (/[\\/:*?"<>|]/.test(n)) return setErr('Имя не может содержать символы \\ / : * ? " < > |');
    if (n.length > 200) return setErr("Имя слишком длинное (максимум 200 символов)");
    setBusy(true);
    const exists = app.docs.some((x) => x.title === n && x.id !== app.doc.id);
    if (exists && !confirm(`Документ «${n}» уже существует. Создать ещё один с таким именем?`)) return setBusy(false);
    const done = await app.saveDoc({ title: n, asCopy: !!d.asCopy && app.doc.id != null });
    setBusy(false);
    if (done) {
      close();
      d.next?.();
    }
  };
  return (
    <Dialog title="Сохранить как" width={480} onClose={close} onOk={busy ? undefined : ok} okLabel="Сохранить">
      <div className="aw-form" style={{ gridTemplateColumns: "110px 1fr" }}>
        <label htmlFor="sa-name">Имя файла</label>
        <input id="sa-name" className="aw-field" value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} />
        <label>Расположение</label><span>Хранилище AuraWord (база данных)</span>
        <label>Тип файла</label><span>Документ AuraWord (экспорт в .docx — в разделе «Экспорт»)</span>
      </div>
      {err && <p style={{ color: "var(--error)" }} role="alert">{err}</p>}
    </Dialog>
  );
}

function Unsaved({ app, d, close }: { app: App; d: DialogState; close: () => void }) {
  return (
    <Dialog title="AuraWord" width={460} onClose={close} hideCancel extra={<>
      <button className="aw-pbtn" onClick={() => { close(); localStorage.removeItem("auraword.recovery"); app.savedRev.current = app.revRef.current; d.next?.(); }}>Не сохранять</button>
      <button className="aw-pbtn" onClick={close}>Отмена</button>
    </>} onOk={async () => {
      close();
      if (app.doc.id == null) app.setDialog({ name: "saveas", next: d.next });
      else if (await app.saveDoc()) d.next?.();
    }} okLabel="Сохранить">
      <p>Сохранить изменения в документе «{app.doc.title}»?</p>
    </Dialog>
  );
}

function WordCount({ app, close }: { app: App; close: () => void }) {
  const s = app.stats;
  const rows: [string, number][] = [["Страницы", app.layout.pages], ["Слова", s.words], ["Знаки (без пробелов)", s.chars], ["Знаки (с пробелами)", s.charsWithSpaces], ["Абзацы", s.paragraphs]];
  return (
    <Dialog title="Статистика" width={420} onClose={close} onOk={close} okLabel="Закрыть" hideCancel>
      <table style={{ width: "100%" }}><tbody>{rows.map(([k, v]) => <tr key={k}><td style={{ padding: 4 }}>{k}:</td><td style={{ textAlign: "right", fontWeight: 600 }}>{v}</td></tr>)}</tbody></table>
    </Dialog>
  );
}

function FontDlg({ app, close }: { app: App; close: () => void }) {
  const f = app.fmt;
  const [font, setFont] = useState(f.font);
  const [size, setSize] = useState(String(f.size));
  const [bold, setBold] = useState(f.bold);
  const [italic, setItalic] = useState(f.italic);
  const [ul, setUl] = useState(f.underline ? "solid" : "none");
  const [strike, setStrike] = useState(f.strike);
  const [sub, setSub] = useState(f.sub);
  const [sup, setSup] = useState(f.sup);
  const [color, setColor] = useState("#000000");
  const [caps, setCaps] = useState("none");
  const ok = () => {
    const pt = parseFloat(size.replace(",", "."));
    if (isNaN(pt) || pt < 1 || pt > 1638) return app.toastMsg("Размер шрифта должен быть от 1 до 1638 пт", "error");
    close();
    setTimeout(() => {
      const c = app.commands;
      app.act.setFont(font);
      app.act.setSize(pt);
      if (bold !== f.bold) c.bold.run();
      if (italic !== f.italic) c.italic.run();
      if (strike !== f.strike) c.strike.run();
      if (sub !== f.sub) c.sub.run();
      if (sup !== f.sup) c.sup.run();
      if (ul === "none" && f.underline) c.underline.run();
      else if (ul !== "none") app.act.underlineStyle(ul);
      if (color !== "#000000") app.act.color(color);
      if (caps !== "none") app.act.textEffect(caps === "small" ? "font-variant:small-caps" : "text-transform:uppercase");
    }, 0);
  };
  return (
    <Dialog title="Шрифт" width={560} onClose={close} onOk={ok}>
      <div className="aw-form">
        <label>Шрифт</label><select className="aw-field" value={font} onChange={(e) => setFont(e.target.value)}>{[...new Set([f.font, ...FONTS])].map((x) => <option key={x}>{x}</option>)}</select>
        <label>Размер, пт</label><input className="aw-field" list="aw-sizes" value={size} onChange={(e) => setSize(e.target.value)} /><datalist id="aw-sizes">{SIZES.map((s) => <option key={s} value={s} />)}</datalist>
        <label>Цвет текста</label><input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Цвет текста" />
        <label>Подчёркивание</label><select className="aw-field" value={ul} onChange={(e) => setUl(e.target.value)}>{[["none", "Нет"], ["solid", "Одинарное"], ["double", "Двойное"], ["dotted", "Точечное"], ["dashed", "Пунктирное"], ["wavy", "Волнистое"]].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <h4>Начертание и видоизменение</h4>
        <label>Начертание</label>
        <div>
          <label className="aw-chk"><input type="checkbox" checked={bold} onChange={(e) => setBold(e.target.checked)} />Полужирный</label>
          <label className="aw-chk"><input type="checkbox" checked={italic} onChange={(e) => setItalic(e.target.checked)} />Курсив</label>
          <label className="aw-chk"><input type="checkbox" checked={strike} onChange={(e) => setStrike(e.target.checked)} />Зачёркнутый</label>
          <label className="aw-chk"><input type="checkbox" checked={sub} onChange={(e) => { setSub(e.target.checked); if (e.target.checked) setSup(false); }} />Подстрочный</label>
          <label className="aw-chk"><input type="checkbox" checked={sup} onChange={(e) => { setSup(e.target.checked); if (e.target.checked) setSub(false); }} />Надстрочный</label>
        </div>
        <label>Регистр</label><select className="aw-field" value={caps} onChange={(e) => setCaps(e.target.value)}><option value="none">Обычный</option><option value="small">Малые прописные</option><option value="all">Все прописные</option></select>
        <h4>Образец</h4>
        <div style={{ gridColumn: "1 / -1", height: 70, background: "#fff", color, display: "grid", placeItems: "center", border: "1px solid var(--line)", fontFamily: `"${font}"`, fontSize: Math.min(parseFloat(size) || 11, 36), fontWeight: bold ? 700 : 400, fontStyle: italic ? "italic" : "normal", textDecoration: [ul !== "none" ? "underline " + ul : "", strike ? "line-through" : ""].join(" "), fontVariant: caps === "small" ? "small-caps" : "normal", textTransform: caps === "all" ? "uppercase" : "none" }}>АаБбВв AaBbYyZz</div>
      </div>
    </Dialog>
  );
}

function ParaDlg({ app, close }: { app: App; close: () => void }) {
  const init = (() => {
    const ed = app.edRef.current;
    const r = currentRange(ed) ?? app.savedRange.current;
    const b = ed && r ? blocksInRange(ed, r)[0] : undefined;
    const cs = b ? getComputedStyle(b) : null;
    const lh = cs && cs.lineHeight !== "normal" ? parseFloat(cs.lineHeight) / parseFloat(cs.fontSize) : 1.08;
    return { align: cs?.textAlign === "start" ? "left" : cs?.textAlign ?? "left", left: cs ? parseFloat(cs.marginLeft) / CM : 0, right: cs ? parseFloat(cs.marginRight) / CM : 0, first: cs ? parseFloat(cs.textIndent) / CM : 0, before: cs ? parseFloat(cs.marginTop) * 0.75 : 0, after: cs ? parseFloat(cs.marginBottom) * 0.75 : 8, line: Math.round(lh * 100) / 100 };
  })();
  const [v, setV] = useState({ ...init, left: +init.left.toFixed(2), right: +init.right.toFixed(2), first: +init.first.toFixed(2), before: +init.before.toFixed(1), after: +init.after.toFixed(1) });
  const [rule, setRule] = useState("multiple");
  const [err, setErr] = useState("");
  const set = (k: keyof typeof v, val: string) => setV({ ...v, [k]: k === "align" ? val : parseFloat(val.replace(",", ".")) });
  const ok = () => {
    const nums = [v.left, v.right, v.first, v.before, v.after, v.line];
    if (nums.some((n) => isNaN(n))) return setErr("Введите числовые значения");
    if (v.left < 0 || v.right < 0 || v.before < 0 || v.after < 0 || v.line <= 0) return setErr("Значения отступов и интервалов не могут быть отрицательными");
    close();
    setTimeout(() => app.act.paragraph({ left: v.left, right: v.right, first: v.first, before: v.before, after: v.after, line: v.line, lineRule: rule, align: v.align }), 0);
  };
  return (
    <Dialog title="Абзац" width={620} onClose={close} onOk={ok}>
      <div className="aw-form">
        <h4>Общие</h4>
        <label>Выравнивание</label>
        <select className="aw-field" value={v.align} onChange={(e) => set("align", e.target.value)}>{[["left", "По левому краю"], ["center", "По центру"], ["right", "По правому краю"], ["justify", "По ширине"]].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <h4>Отступ</h4>
        <label>Слева, см</label><input className="aw-field" type="number" step={0.1} value={v.left} onChange={(e) => set("left", e.target.value)} />
        <label>Справа, см</label><input className="aw-field" type="number" step={0.1} value={v.right} onChange={(e) => set("right", e.target.value)} />
        <label>Первая строка, см (отриц. — выступ)</label><input className="aw-field" type="number" step={0.1} value={v.first} onChange={(e) => set("first", e.target.value)} />
        <h4>Интервал</h4>
        <label>Перед, пт</label><input className="aw-field" type="number" step={1} value={v.before} onChange={(e) => set("before", e.target.value)} />
        <label>После, пт</label><input className="aw-field" type="number" step={1} value={v.after} onChange={(e) => set("after", e.target.value)} />
        <label>Междустрочный</label>
        <div style={{ display: "flex", gap: 6 }}>
          <select className="aw-field" value={rule} onChange={(e) => setRule(e.target.value)}><option value="multiple">Множитель</option><option value="exact">Точно (пт)</option></select>
          <input className="aw-field" type="number" step={0.05} value={v.line} onChange={(e) => set("line", e.target.value)} style={{ width: 80 }} />
        </div>
      </div>
      {err && <p style={{ color: "var(--error)" }} role="alert">{err}</p>}
    </Dialog>
  );
}

function PageSetup({ app, close }: { app: App; close: () => void }) {
  const [p, setP] = useState<PageSettings>({ ...app.doc.page, margins: { ...app.doc.page.margins } });
  const [err, setErr] = useState("");
  const dm = pageDims(p);
  const mset = (k: keyof PageSettings["margins"], val: string) => setP({ ...p, margins: { ...p.margins, [k]: parseFloat(val.replace(",", ".")) } });
  const ok = () => {
    const m = p.margins;
    if ([m.top, m.bottom, m.left, m.right].some((x) => isNaN(x) || x < 0)) return setErr("Поля должны быть неотрицательными числами");
    if (m.left + m.right >= dm.wcm - 2) return setErr("Левое и правое поля слишком велики: на странице не остаётся места для текста");
    if (m.top + m.bottom >= dm.hcm - 2) return setErr("Верхнее и нижнее поля слишком велики: на странице не остаётся места для текста");
    close();
    app.act.pageSettings({ margins: m, orientation: p.orientation, size: p.size, columns: p.columns });
  };
  return (
    <Dialog title="Параметры страницы" width={660} onClose={close} onOk={ok}>
      <div style={{ display: "flex", gap: 20 }}>
        <div className="aw-form" style={{ flex: 1 }}>
          <h4>Поля, см</h4>
          {(["top", "bottom", "left", "right"] as const).map((k) => (
            <div key={k} style={{ display: "contents" }}>
              <label>{{ top: "Верхнее", bottom: "Нижнее", left: "Левое", right: "Правое" }[k]}</label>
              <input className="aw-field" type="number" step={0.1} min={0} value={Number.isNaN(p.margins[k]) ? "" : p.margins[k]} onChange={(e) => mset(k, e.target.value)} />
            </div>
          ))}
          <h4>Ориентация</h4>
          <label>Ориентация</label>
          <select className="aw-field" value={p.orientation} onChange={(e) => setP({ ...p, orientation: e.target.value as PageSettings["orientation"] })}><option value="portrait">Книжная</option><option value="landscape">Альбомная</option></select>
          <h4>Бумага</h4>
          <label>Размер бумаги</label>
          <select className="aw-field" value={p.size} onChange={(e) => setP({ ...p, size: e.target.value as PageSettings["size"] })}>{Object.entries(PAGE_SIZES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          <label>Колонки</label>
          <select className="aw-field" value={p.columns} onChange={(e) => setP({ ...p, columns: Number(e.target.value) })}><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option></select>
        </div>
        <div style={{ width: 200, display: "grid", placeItems: "center", background: "var(--work)" }}>
          <div style={{ width: dm.wcm * 6, height: dm.hcm * 6, background: "#fff", position: "relative", boxShadow: "0 1px 4px rgba(0,0,0,.3)" }}>
            <div style={{ position: "absolute", border: "1px dashed #888", top: (p.margins.top || 0) * 6, bottom: (p.margins.bottom || 0) * 6, left: (p.margins.left || 0) * 6, right: (p.margins.right || 0) * 6 }} />
          </div>
        </div>
      </div>
      {err && <p style={{ color: "var(--error)" }} role="alert">{err}</p>}
    </Dialog>
  );
}

function ZoomDlg({ app, close }: { app: App; close: () => void }) {
  const [mode, setMode] = useState("pct");
  const [pct, setPct] = useState(String(Math.round(app.zoom * 100)));
  const ok = () => {
    if (mode === "width") app.fitWidth();
    else if (mode === "page") app.fitPage();
    else {
      const v = parseFloat(pct);
      if (isNaN(v) || v < 10 || v > 500) return app.toastMsg("Масштаб должен быть от 10% до 500%", "error");
      app.setZoom(v / 100);
    }
    close();
  };
  return (
    <Dialog title="Масштаб" width={420} onClose={close} onOk={ok}>
      <div style={{ display: "grid", gap: 6 }}>
        {[["200", "200%"], ["100", "100%"], ["75", "75%"]].map(([k, n]) => <label key={k} className="aw-chk"><input type="radio" name="z" checked={mode === "pct" && pct === k} onChange={() => { setMode("pct"); setPct(k); }} />{n}</label>)}
        <label className="aw-chk"><input type="radio" name="z" checked={mode === "width"} onChange={() => setMode("width")} />По ширине страницы</label>
        <label className="aw-chk"><input type="radio" name="z" checked={mode === "page"} onChange={() => setMode("page")} />Страница целиком</label>
        <label className="aw-chk"><input type="radio" name="z" checked={mode === "pct" && !["200", "100", "75"].includes(pct)} onChange={() => setMode("pct")} />Произвольный: <input className="aw-field" style={{ width: 70 }} type="number" min={10} max={500} value={pct} onChange={(e) => { setPct(e.target.value); setMode("pct"); }} /> %</label>
      </div>
    </Dialog>
  );
}

function LinkDlg({ app, close }: { app: App; close: () => void }) {
  const sel = app.savedRange.current?.toString() ?? "";
  const [url, setUrl] = useState("https://");
  const [text, setText] = useState(sel);
  const [err, setErr] = useState("");
  const ok = () => {
    if (!/^(https?:\/\/|mailto:|#)[^\s]+$/i.test(url.trim())) return setErr("Введите корректный адрес (http://, https://, mailto: или #закладка)");
    close();
    setTimeout(() => app.act.link(url.trim(), sel ? "" : text), 0);
  };
  return (
    <Dialog title="Вставка гиперссылки" width={480} onClose={close} onOk={ok}>
      <div className="aw-form" style={{ gridTemplateColumns: "110px 1fr" }}>
        <label>Текст</label><input className="aw-field" value={text} onChange={(e) => setText(e.target.value)} disabled={!!sel} placeholder={sel ? "Используется выделенный текст" : ""} />
        <label>Адрес</label><input className="aw-field" value={url} onChange={(e) => { setUrl(e.target.value); setErr(""); }} />
      </div>
      {err && <p style={{ color: "var(--error)" }} role="alert">{err}</p>}
      <small style={{ color: "var(--text2)" }}>Для перехода по ссылке в документе нажмите Ctrl+клик.</small>
    </Dialog>
  );
}

function BookmarkDlg({ app, close }: { app: App; close: () => void }) {
  const [name, setName] = useState("");
  const ok = () => {
    if (!/^[\p{L}][\p{L}\p{N}_]*$/u.test(name)) return app.toastMsg("Имя закладки должно начинаться с буквы и содержать только буквы, цифры и _", "error");
    close();
    setTimeout(() => app.act.bookmark(name), 0);
  };
  return <Dialog title="Закладка" width={420} onClose={close} onOk={ok}><div className="aw-form" style={{ gridTemplateColumns: "110px 1fr" }}><label>Имя закладки</label><input className="aw-field" value={name} onChange={(e) => setName(e.target.value)} /></div><small style={{ color: "var(--text2)" }}>Ссылка на закладку: адрес вида #bm-имя.</small></Dialog>;
}

function CrossRefDlg({ app, close }: { app: App; close: () => void }) {
  const ed = app.edRef.current;
  const [targets] = useState(() => {
    const list: { id: string; label: string; text: string }[] = [];
    ed?.querySelectorAll("h1,h2,h3,h4,h5,h6").forEach((h, i) => {
      const el = h as HTMLElement;
      if (!el.id) el.id = `aw-h-${i + 1}`;
      list.push({ id: el.id, label: `Заголовок ${el.tagName[1]}`, text: el.textContent?.trim() ?? "" });
    });
    ed?.querySelectorAll("a[data-bookmark]").forEach((b) => {
      const el = b as HTMLElement;
      if (el.id) list.push({ id: el.id, label: "Закладка", text: el.getAttribute("data-bookmark") ?? el.id });
    });
    ed?.querySelectorAll("p.caption").forEach((c, i) => {
      const el = c as HTMLElement;
      if (!el.id) el.id = `aw-cap-${i + 1}`;
      list.push({ id: el.id, label: "Название", text: el.textContent?.trim() ?? "" });
    });
    ed?.querySelectorAll("p.aw-fn-entry").forEach((c) => {
      const el = c as HTMLElement;
      if (el.id) list.push({ id: el.id, label: "Сноска", text: el.textContent?.trim().slice(0, 60) ?? "" });
    });
    return list;
  });
  const [sel, setSel] = useState(0);
  const [text, setText] = useState("");
  const ok = () => {
    const t = targets[sel];
    if (!t) return app.toastMsg("В документе нет заголовков, закладок или названий для ссылки", "error");
    const display = (text.trim() || t.text || t.id).replace(/</g, "&lt;");
    close();
    setTimeout(() => app.act.html(`<a class="aw-xref" href="#${t.id}">${display}</a>`), 0);
  };
  return (
    <Dialog title="Перекрёстная ссылка" width={520} onClose={close} onOk={ok} okLabel="Вставить">
      {targets.length === 0 ? (
        <p style={{ color: "var(--warning)" }}>Нет объектов: примените стили заголовков, вставьте закладку (Вставка → Закладка) или название объекта.</p>
      ) : (
        <>
          <label>Ссылка на</label>
          <select className="aw-field" size={8} style={{ width: "100%", height: 170, margin: "6px 0" }} value={sel} onChange={(e) => setSel(Number(e.target.value))} aria-label="Объект перекрёстной ссылки">
            {targets.map((t, i) => <option key={t.id + i} value={i}>{t.label}: {t.text || t.id}</option>)}
          </select>
          <div className="aw-form" style={{ gridTemplateColumns: "110px 1fr" }}>
            <label>Вставить текст ссылки</label>
            <input className="aw-field" value={text} onChange={(e) => setText(e.target.value)} placeholder={targets[sel]?.text ?? ""} />
          </div>
        </>
      )}
    </Dialog>
  );
}

function ChartDlg({ app, close }: { app: App; close: () => void }) {
  const [type, setType] = useState<ChartType>("bar");
  const [dataText, setDataText] = useState("Январь: 12\nФевраль: 19\nМарт: 7\nАпрель: 15");
  const [caption, setCaption] = useState("Динамика по месяцам");
  const data = parseChartData(dataText);
  const ok = () => {
    if (!data.values.length) return app.toastMsg("Не удалось прочитать данные: формат строки «Метка: значение»", "error");
    close();
    setTimeout(() => app.act.chart(data, type, caption.trim() || "Диаграмма"), 0);
  };
  return (
    <Dialog title="Диаграмма" width={640} onClose={close} onOk={ok} okLabel="Вставить">
      <div className="aw-form" style={{ gridTemplateColumns: "110px 1fr" }}>
        <label>Тип</label>
        <select className="aw-field" value={type} onChange={(e) => setType(e.target.value as ChartType)}>
          <option value="bar">Гистограмма</option><option value="line">График (линейная)</option><option value="pie">Круговая</option>
        </select>
        <label>Данные</label>
        <textarea className="aw-field" style={{ height: 110, padding: 6 }} value={dataText} onChange={(e) => setDataText(e.target.value)} aria-label="Данные диаграммы" />
        <label>Название</label>
        <input className="aw-field" value={caption} onChange={(e) => setCaption(e.target.value)} />
      </div>
      <p style={{ color: "var(--text2)" }}>Строки вида «Метка: значение» (также допустимы ; , или таб). Предпросмотр:</p>
      <div style={{ textAlign: "center", border: "1px solid var(--line)", padding: 8, overflow: "auto" }} dangerouslySetInnerHTML={{ __html: buildChartSvg(data, type) }} />
    </Dialog>
  );
}

function EquationDlg({ app, close }: { app: App; close: () => void }) {
  const [src, setSrc] = useState("a^2 + b_1 = c^2");
  const html = linearToHtml(src);
  const ok = () => {
    if (!html) return app.toastMsg("Введите уравнение, например: a^2 + x/y = √(a+b)", "error");
    close();
    setTimeout(() => app.act.equation(html), 0);
  };
  return (
    <Dialog title="Уравнение" width={560} onClose={close} onOk={ok} okLabel="Вставить">
      <div className="aw-form" style={{ gridTemplateColumns: "120px 1fr" }}>
        <label>Линейная запись</label>
        <input className="aw-field" value={src} onChange={(e) => setSrc(e.target.value)} aria-label="Уравнение линейной записью" placeholder="a^2 + b_1 = c^2, x/y, √(a+b)" />
      </div>
      <p style={{ color: "var(--text2)" }}>Поддерживаются: ^ степень, _ индекс, / дробь, √(…) корень, скобки. Предпросмотр:</p>
      <div className="aw-equation" style={{ textAlign: "center", fontSize: 20, border: "1px solid var(--line)", padding: "10px 6px", minHeight: 44 }} dangerouslySetInnerHTML={{ __html: html || "…" }} />
    </Dialog>
  );
}

function MailMergeDlg({ app, close }: { app: App; close: () => void }) {
  const [csv, setCsv] = useState("Имя;Город;Сумма\nИван Петров;Москва;1500\nАнна Соколова;Казань;2300");
  const [busy, setBusy] = useState(false);
  const parsed = parseCsv(csv);
  const insertField = (h: string) => {
    app.act.text(`{{${h}}}`);
    setTimeout(() => document.querySelector<HTMLTextAreaElement>('[aria-label="CSV данные слияния"]')?.focus(), 30);
  };
  const run = async () => {
    if (!parsed.rows.length) return app.toastMsg("Нет строк данных: нужна первая строка заголовков и хотя бы одна строка", "error");
    if (parsed.rows.length > 200) return app.toastMsg("За один запуск создаётся не более 200 документов", "error");
    const ed = app.edRef.current;
    if (!ed) return;
    const template = cleanHtml(ed);
    if (!/\{\{[^}]+\}\}/.test(template)) {
      app.toastMsg("В шаблоне нет полей вида {{Имя}} — вставьте поля кнопками ниже или вручную в текст документа", "error");
      return;
    }
    setBusy(true);
    close();
    let created = 0;
    let failed = 0;
    for (let i = 0; i < parsed.rows.length; i++) {
      const row = parsed.rows[i];
      const title = `${app.doc.title} — ${row[parsed.headers[0]] || String(i + 1)}`.slice(0, 200);
      try {
        const r = await fetch("/api/documents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, html: mergeTemplate(template, row), page: app.doc.page, comments: [], language: app.doc.language }),
        });
        if (!r.ok) throw new Error(await r.text());
        created++;
      } catch {
        failed++;
      }
    }
    app.refreshDocs();
    app.toastMsg(`Слияние выполнено: создано документов ${created}${failed ? `, ошибок: ${failed}` : ""}. Найти их можно в Файл → Открыть.`, failed ? "error" : "ok");
  };
  return (
    <Dialog title="Слияние почты" width={640} onClose={close} onOk={busy ? undefined : () => void run()} okLabel={busy ? "Создание…" : "Создать документы"}>
      <p style={{ color: "var(--text2)", marginTop: 0 }}>
        1) В тексте шаблона вставьте поля вида <b>{"{{Имя}}"}</b> кнопками ниже (курсор — в документе). 2) Вставьте CSV (разделитель , или ;) или выберите файл.
        3) Нажмите «Создать документы» — для каждой строки будет создан отдельный документ в хранилище.
      </p>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        {parsed.headers.map((h) => (
          <button key={h} className="aw-pbtn" onClick={() => insertField(h)} aria-label={`Вставить поле ${h}`}>{`{{${h}}}`}</button>
        ))}
        <label className="aw-pbtn" style={{ display: "inline-flex", alignItems: "center", cursor: "pointer" }}>
          Файл CSV…
          <input type="file" accept=".csv,text/csv" hidden onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            f.text().then(setCsv).catch(() => app.toastMsg("Не удалось прочитать CSV", "error"));
            e.target.value = "";
          }} />
        </label>
      </div>
      <textarea className="aw-field" style={{ width: "100%", height: 130, padding: 6 }} value={csv} onChange={(e) => setCsv(e.target.value)} aria-label="CSV данные слияния" />
      <p style={{ color: "var(--text2)" }}>Столбцы: {parsed.headers.join(", ") || "—"}. Строк данных: <b>{parsed.rows.length}</b>.</p>
    </Dialog>
  );
}

function CommentDlg({ app, close }: { app: App; close: () => void }) {
  const [t, setT] = useState("");
  const has = !!app.savedRange.current && !app.savedRange.current.collapsed;
  const ok = () => {
    if (!has) return app.toastMsg("Сначала выделите фрагмент текста", "error");
    if (!t.trim()) return app.toastMsg("Введите текст примечания", "error");
    close();
    setTimeout(() => app.act.comment(t.trim()), 0);
  };
  return (
    <Dialog title="Создать примечание" width={460} onClose={close} onOk={ok} okLabel="Добавить">
      {!has && <p style={{ color: "var(--warning)" }}>Нет выделенного текста — выделите фрагмент в документе.</p>}
      <textarea className="aw-field" style={{ width: "100%", height: 100, padding: 6 }} value={t} onChange={(e) => setT(e.target.value)} aria-label="Текст примечания" />
    </Dialog>
  );
}

function HFDlg({ app, close }: { app: App; close: () => void }) {
  const [h, setH] = useState(app.doc.page.header);
  const [f, setF] = useState(app.doc.page.footer);
  const [n, setN] = useState(app.doc.page.pageNumbers);
  return (
    <Dialog title="Колонтитулы" width={520} onClose={close} onOk={() => { close(); app.act.pageSettings({ header: h, footer: f, pageNumbers: n }); }}>
      <div className="aw-form" style={{ gridTemplateColumns: "130px 1fr" }}>
        <label>Верхний колонтитул</label><input className="aw-field" value={h} onChange={(e) => setH(e.target.value)} />
        <label>Нижний колонтитул</label><input className="aw-field" value={f} onChange={(e) => setF(e.target.value)} />
        <label>Номера страниц</label><label className="aw-chk"><input type="checkbox" checked={n} onChange={(e) => setN(e.target.checked)} />Показывать внизу страницы</label>
      </div>
      <small style={{ color: "var(--text2)" }}>Колонтитулы одинаковы для всех страниц документа (разные колонтитулы по разделам не поддерживаются).</small>
    </Dialog>
  );
}

function SymbolDlg({ app, close }: { app: App; close: () => void }) {
  const [sel, setSel] = useState("");
  return (
    <Dialog title="Символ" width={560} onClose={close} onOk={() => { if (!sel) return; close(); setTimeout(() => app.act.text(sel), 0); }} okLabel="Вставить">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(16, 1fr)", gap: 2, maxHeight: 260, overflow: "auto" }}>
        {[...SYMS, ...GREEK].map((c, i) => <button key={i} className={`aw-btn ${sel === c ? "active" : ""}`} style={{ width: "100%", fontSize: 15 }} onClick={() => setSel(c)} onDoubleClick={() => { close(); setTimeout(() => app.act.text(c), 0); }} aria-label={`Символ ${c} U+${c.codePointAt(0)!.toString(16).toUpperCase()}`}>{c}</button>)}
      </div>
      <p>Выбрано: <b style={{ fontSize: 20 }}>{sel}</b> {sel && `U+${sel.codePointAt(0)!.toString(16).toUpperCase()}`}</p>
    </Dialog>
  );
}

function WatermarkDlg({ app, close }: { app: App; close: () => void }) {
  const [t, setT] = useState(app.doc.page.watermark);
  return (
    <Dialog title="Подложка" width={420} onClose={close} onOk={() => { close(); app.act.pageSettings({ watermark: t.trim() }); }}>
      <div className="aw-form" style={{ gridTemplateColumns: "90px 1fr" }}><label>Текст</label><input className="aw-field" value={t} onChange={(e) => setT(e.target.value)} placeholder="Например: ЧЕРНОВИК (пусто — удалить)" /></div>
    </Dialog>
  );
}

function LangDlg({ app, close }: { app: App; close: () => void }) {
  const [l, setL] = useState(app.doc.language);
  return (
    <Dialog title="Язык" width={400} onClose={close} onOk={() => { close(); app.updateDoc({ language: l }); app.markDirty(); }}>
      <select className="aw-field" size={8} style={{ width: "100%", height: 180 }} value={l} onChange={(e) => setL(e.target.value)}>{LANGUAGES.map(([k, n]) => <option key={k} value={k}>{n} ({k})</option>)}</select>
      <small style={{ color: "var(--text2)" }}>Язык записывается в атрибут lang документа (влияет на проверку орфографии браузера и переносы).</small>
    </Dialog>
  );
}

function TableDlg({ app, close }: { app: App; close: () => void }) {
  const [r, setR] = useState("3");
  const [c, setC] = useState("3");
  const ok = () => {
    const rr = parseInt(r), cc = parseInt(c);
    if (!(rr >= 1 && rr <= 200 && cc >= 1 && cc <= 63)) return app.toastMsg("Строк: 1–200, столбцов: 1–63", "error");
    close();
    setTimeout(() => app.act.html(buildTableHtml(rr, cc)), 0);
  };
  return <Dialog title="Вставка таблицы" width={360} onClose={close} onOk={ok}><div className="aw-form" style={{ gridTemplateColumns: "130px 1fr" }}><label>Число столбцов</label><input className="aw-field" type="number" min={1} max={63} value={c} onChange={(e) => setC(e.target.value)} /><label>Число строк</label><input className="aw-field" type="number" min={1} max={200} value={r} onChange={(e) => setR(e.target.value)} /></div></Dialog>;
}

const QAT_CHOICES = ["new", "open", "save", "undo", "redo", "print", "find", "bold", "italic", "underline"];

function OptionsDlg({ app, close }: { app: App; close: () => void }) {
  const [s, setS] = useState<Settings>({ ...app.settings });
  const [cat, setCat] = useState("general");
  const cats: [string, string][] = [["general", "Общие"], ["display", "Экран"], ["proofing", "Правописание"], ["save", "Сохранение"], ["language", "Язык"], ["access", "Специальные возможности"], ["advanced", "Дополнительно"], ["ribbon", "Настроить ленту"], ["qat", "Панель быстрого доступа"], ["addins", "Надстройки"], ["trust", "Центр управления безопасностью"]];
  const up = (p: Partial<Settings>) => setS({ ...s, ...p });
  const chk = (k: keyof Settings, label: string) => <label className="aw-chk"><input type="checkbox" checked={!!s[k]} onChange={(e) => up({ [k]: e.target.checked } as Partial<Settings>)} />{label}</label>;
  const note = (t: string) => <p style={{ color: "var(--text2)" }}>{t}</p>;
  const ok = () => {
    const a = Number(s.autosaveSec);
    if (!Number.isFinite(a) || a < 0 || (a > 0 && a < 5) || a > 3600) return app.toastMsg("Интервал автосохранения: 0 (выкл.) или от 5 до 3600 секунд", "error");
    if (!s.author.trim()) return app.toastMsg("Введите имя пользователя", "error");
    if (s.defaultZoom < 10 || s.defaultZoom > 500) return app.toastMsg("Масштаб по умолчанию: 10–500%", "error");
    app.setSettings(s);
    close();
  };
  return (
    <Dialog title="Параметры AuraWord" width={850} onClose={close} onOk={ok} extra={<button className="aw-pbtn" onClick={() => setS({ ...DEFAULT_SETTINGS })}>Сбросить</button>}>
      <div style={{ display: "flex", gap: 16, minHeight: 420 }}>
        <nav style={{ width: 230, borderRight: "1px solid var(--line)", paddingRight: 8 }} aria-label="Категории параметров">
          {cats.map(([k, n]) => <button key={k} className={`aw-mi ${cat === k ? "checked" : ""}`} onClick={() => setCat(k)}>{n}</button>)}
        </nav>
        <div style={{ flex: 1 }}>
          <p style={{ color: "var(--text2)", marginTop: 0 }}>Показаны только параметры, которые реально работают в AuraWord. Остальные параметры Word не реализованы (см. AURAWORD_WORD_PARITY_CATALOG.md).</p>
          {cat === "general" && (
            <div className="aw-form">
              <h4>Параметры пользовательского интерфейса</h4>
              <label>Тема</label><select className="aw-field" value={s.theme} onChange={(e) => up({ theme: e.target.value as Settings["theme"] })}><option value="light">Светлая</option><option value="dark">Тёмная</option><option value="system">Системная</option></select>
              <h4>Личная настройка</h4>
              <label>Имя пользователя</label><input className="aw-field" value={s.author} onChange={(e) => up({ author: e.target.value })} />
              <label>Масштаб при запуске, %</label><input className="aw-field" type="number" min={10} max={500} value={s.defaultZoom} onChange={(e) => up({ defaultZoom: Number(e.target.value) })} />
            </div>
          )}
          {cat === "display" && (
            <div style={{ display: "grid", gap: 4 }}>
              <h4 style={{ margin: 0 }}>Параметры отображения страницы</h4>
              {chk("showRuler", "Показывать линейку")}{chk("showNav", "Показывать область навигации")}
              <h4>Всегда показывать эти знаки форматирования</h4>
              {chk("showMarks", "Отображать все знаки форматирования (¶)")}
              {chk("collapsedRibbon", "Автоматически скрывать ленту")}
            </div>
          )}
          {cat === "proofing" && <div style={{ display: "grid", gap: 4 }}><h4 style={{ margin: 0 }}>При исправлении орфографии в Word</h4>{chk("spellcheck", "Проверять орфографию в процессе набора (словарь браузера)")}{note("Грамматика, автозамена и пользовательские словари не реализованы.")}</div>}
          {cat === "save" && (
            <div className="aw-form">
              <h4>Сохранение документов</h4>
              <label>Автосохранение, сек (0 — выкл.)</label><input className="aw-field" type="number" min={0} max={3600} value={s.autosaveSec} onChange={(e) => up({ autosaveSec: Number(e.target.value) })} />
              <label>Формат по умолчанию</label><span>Хранилище AuraWord; экспорт в DOCX/HTML/TXT</span>
              <h4>Восстановление</h4>
              <div style={{ gridColumn: "1 / -1", color: "var(--text2)" }}>Копия несохранённых изменений записывается в локальное хранилище браузера при каждом изменении и восстанавливается при следующем запуске.</div>
            </div>
          )}
          {cat === "language" && note("Язык интерфейса: русский. Выбор других языков интерфейса не реализован. Язык документа выбирается в Рецензирование → Язык.")}
          {cat === "access" && note("Отдельные параметры специальных возможностей не реализованы. Интерфейс поддерживает навигацию с клавиатуры, видимый фокус и подписи ARIA.")}
          {cat === "advanced" && (
            <div className="aw-form">
              <h4>Вырезание, копирование и вставка</h4>
              <label>Вставка по умолчанию</label>
              <select className="aw-field" value={s.pasteDefault} onChange={(e) => up({ pasteDefault: e.target.value as Settings["pasteDefault"] })}><option value="keep">Сохранить исходное форматирование</option><option value="merge">Объединить форматирование</option><option value="text">Сохранить только текст</option></select>
              <h4>Сохранение</h4>
              <label>Расположение</label><span>База данных</span>
            </div>
          )}
          {cat === "ribbon" && (
            <div style={{ display: "grid", gap: 4 }}>
              <h4 style={{ margin: 0 }}>Основные вкладки</h4>
              {ribbonTabs.map((t) => <label key={t.id} className="aw-chk"><input type="checkbox" checked={!s.hiddenTabs.includes(t.id)} onChange={(e) => up({ hiddenTabs: e.target.checked ? s.hiddenTabs.filter((x) => x !== t.id) : [...s.hiddenTabs, t.id] })} />{t.label}</label>)}
              {note("Создание пользовательских вкладок и групп не реализовано.")}
            </div>
          )}
          {cat === "qat" && (
            <div style={{ display: "grid", gap: 4 }}>
              <h4 style={{ margin: 0 }}>Команды на панели быстрого доступа</h4>
              {QAT_CHOICES.map((id) => <label key={id} className="aw-chk"><input type="checkbox" checked={s.qat.includes(id)} onChange={(e) => up({ qat: e.target.checked ? [...s.qat, id] : s.qat.filter((x) => x !== id) })} />{app.commands[id]?.label}</label>)}
              {chk("qatBelow", "Показывать панель быстрого доступа под лентой")}
            </div>
          )}
          {cat === "addins" && note("Надстройки не поддерживаются. Установленных надстроек нет.")}
          {cat === "trust" && note("Макросы, элементы ActiveX и внешнее содержимое не поддерживаются, поэтому настроек безопасности нет. Вставляемый из буфера HTML очищается от скриптов и обработчиков событий.")}
        </div>
      </div>
    </Dialog>
  );
}

function ShortcutsDlg({ app, close }: { app: App; close: () => void }) {
  const list = Object.values(app.commands).filter((c) => c.shortcut);
  return (
    <Dialog title="Сочетания клавиш" width={520} onClose={close} onOk={close} okLabel="Закрыть" hideCancel>
      <table style={{ width: "100%" }}><tbody>
        {list.map((c) => <tr key={c.id}><td style={{ padding: 3 }}>{c.label}</td><td style={{ textAlign: "right", fontFamily: "monospace" }}>{c.shortcut}</td></tr>)}
        <tr><td style={{ padding: 3 }}>Tab / Shift+Tab (в таблице)</td><td style={{ textAlign: "right", fontFamily: "monospace" }}>след./пред. ячейка</td></tr>
        <tr><td style={{ padding: 3 }}>Ctrl+клик по ссылке</td><td style={{ textAlign: "right", fontFamily: "monospace" }}>перейти</td></tr>
      </tbody></table>
    </Dialog>
  );
}

function AboutDlg({ close }: { close: () => void }) {
  return (
    <Dialog title="О программе AuraWord" width={520} onClose={close} onOk={close} okLabel="Закрыть" hideCancel>
      <p><b>AuraWord 0.1</b> — текстовый процессор в стиле Microsoft Word.</p>
      <p>Это веб-приложение (Next.js + PostgreSQL), а не нативная программа на Rust: сборка Windows .exe в данной среде была невозможна. Подробные ограничения — в файлах AURAWORD_FEATURE_MATRIX.md и AURAWORD_FINAL_REPORT.md.</p>
    </Dialog>
  );
}

export function FindPanel({ app }: { app: App }) {
  const { find } = app;
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="aw-dialog" style={{ position: "fixed", top: 150, right: 30, width: 360, zIndex: 1100 }} role="dialog" aria-label="Найти и заменить" onKeyDown={(e) => { if (e.key === "Escape") app.setShowFind(false); }}>
      <header><span>Найти и заменить</span><button className="aw-btn" aria-label="Закрыть" onClick={() => app.setShowFind(false)}>✕</button></header>
      <div className="body">
        <div className="aw-form" style={{ gridTemplateColumns: "80px 1fr" }}>
          <label>Найти</label><input ref={ref} className="aw-field" value={find.q} onChange={(e) => app.setFind({ q: e.target.value })} onKeyDown={(e) => e.key === "Enter" && app.findStep(e.shiftKey ? -1 : 1)} />
          <label>Заменить на</label><input className="aw-field" value={find.r} onChange={(e) => app.setFind({ r: e.target.value })} onKeyDown={(e) => e.key === "Enter" && app.replaceOne()} />
        </div>
        <div style={{ margin: "10px 0" }}>
          <label className="aw-chk"><input type="checkbox" checked={find.matchCase} onChange={(e) => app.setFind({ matchCase: e.target.checked })} />Учитывать регистр</label>
          <label className="aw-chk"><input type="checkbox" checked={find.whole} onChange={(e) => app.setFind({ whole: e.target.checked })} />Только слово целиком</label>
        </div>
        <div style={{ color: "var(--text2)", marginBottom: 8 }}>{find.q ? `Найдено: ${find.count}${find.cur ? ` (текущее ${find.cur})` : ""}` : "Введите искомый текст"}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button className="aw-pbtn" onClick={() => app.findStep(-1)}>↑ Назад</button>
          <button className="aw-pbtn" onClick={() => app.findStep(1)}>↓ Далее</button>
          <button className="aw-pbtn" onClick={() => app.replaceOne()}>Заменить</button>
          <button className="aw-pbtn" onClick={() => app.replaceAll()}>Заменить все</button>
        </div>
      </div>
    </div>
  );
}
