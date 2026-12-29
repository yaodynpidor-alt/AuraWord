/* Section 10: Developer Modals & Panes (Control Properties, XML Mapping Pane, Macros, Add-ins). */
import { useEffect, useMemo, useState } from "react";
import { Icon } from "../icons";
import {
  addinsStore,
  applyControlProps,
  macroStore,
  parseXmlPaths,
  readControlProps,
  runMacroSteps,
  syncXmlToEditor,
  xmlStore,
  type AddinEntry,
  type ControlProps,
  type MacroEntry,
  type MacroSecurity,
} from "../developer";
import type { AppCtx } from "../types";

function ModalShell({ title, onClose, width = 600, tabs, footer, children }: { title: string; onClose: () => void; width?: number; tabs?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode }) {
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

/* ==================== 1. Content Control Properties Modal ==================== */
export function ControlPropsModal({ c, el, onClose }: { c: AppCtx; el: HTMLElement | null; onClose: () => void }) {
  const [props, setProps] = useState<ControlProps | null>(() => (el ? readControlProps(el) : null));
  const [optsText, setOptsText] = useState(() => (props ? props.options.join("\n") : ""));

  if (!el || !props) {
    return (
      <ModalShell title="Свойства элемента управления" onClose={onClose} width={400} footer={<button className="btn primary" onClick={onClose}>ОК</button>}>
        <p className="text-[12.5px] text-[#616161]">Сначала выберите элемент управления содержимым (Content Control) в документе.</p>
      </ModalShell>
    );
  }

  const save = () => {
    applyControlProps(el, { ...props, options: optsText.split("\n").map((s) => s.trim()).filter(Boolean) });
    c.ed.bump();
    c.toast("Свойства элемента обновлены");
    onClose();
  };

  return (
    <ModalShell
      title="Свойства элемента управления"
      onClose={onClose}
      width={460}
      footer={
        <>
          <button className="btn" style={{ marginRight: "auto", color: "#c4314b" }} onClick={() => { if (props.lockDelete) { c.toast("Удаление элемента заблокировано"); return; } el.remove(); c.ed.bump(); onClose(); }}>Удалить элемент</button>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={save}>ОК</button>
        </>
      }
    >
      <label className="flex flex-col gap-1"><span className="aw-lbl">Заголовок (Title)</span><input className="aw-inp" value={props.title} onChange={(e) => setProps({ ...props, title: e.target.value })} /></label>
      <label className="flex flex-col gap-1"><span className="aw-lbl">Тег (Tag)</span><input className="aw-inp" value={props.tag} onChange={(e) => setProps({ ...props, tag: e.target.value })} /></label>
      <label className="flex flex-col gap-1"><span className="aw-lbl">Заполнитель (Placeholder)</span><input className="aw-inp" value={props.placeholder} onChange={(e) => setProps({ ...props, placeholder: e.target.value })} /></label>
      <label className="flex flex-col gap-1"><span className="aw-lbl">Привязка XML (XPath)</span><input className="aw-inp" placeholder="/document/client/name" value={props.xmlBinding} onChange={(e) => setProps({ ...props, xmlBinding: e.target.value })} /></label>
      {(props.kind === "dropDown" || props.kind === "comboBox" || props.kind === "legacyDrop") && (
        <label className="flex flex-col gap-1"><span className="aw-lbl">Элементы списка (по одному на строке)</span><textarea className="aw-inp" rows={4} value={optsText} onChange={(e) => setOptsText(e.target.value)} /></label>
      )}
      <div className="flex flex-col gap-1 text-[12.5px]">
        <label><input type="checkbox" checked={props.lockDelete} onChange={(e) => setProps({ ...props, lockDelete: e.target.checked })} /> Запретить удаление элемента</label>
        <label><input type="checkbox" checked={props.lockEdit} onChange={(e) => setProps({ ...props, lockEdit: e.target.checked })} /> Запретить редактирование содержимого</label>
      </div>
    </ModalShell>
  );
}

/* ==================== 2. XML Mapping Pane (docked right) ==================== */
export function XmlMappingPane({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [xml, setXml] = useState(() => xmlStore.load());
  const [mode, setMode] = useState<"tree" | "edit">("tree");
  const parsed = useMemo(() => parseXmlPaths(xml), [xml]);

  const applyXml = () => {
    const root = c.ed.ref.current;
    if (!root) return;
    const count = syncXmlToEditor(root, xml);
    c.ed.bump();
    c.toast(`Синхронизировано привязанных полей: ${count}`);
  };

  const insertBoundControl = (path: string, val: string) => {
    c.ed.restore();
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    const label = path.split("/").pop() || "field";
    c.ed.insertHTML(`<span class="aw-sdt aw-sdt-plainText" data-sdt="plainText" data-sdt-id="xml_${Date.now()}" data-sdt-title="${esc(label)}" data-sdt-bind="${esc(path)}" contenteditable="true">${esc(val || path)}</span>&nbsp;`);
    c.toast(`Вставлено связанное поле ${path}`);
  };

  return (
    <aside className="pane pane-right no-print">
      <div className="pane-head">
        <b>Сопоставление XML</b>
        <button className="x" onClick={onClose}><Icon name="close" size={14} /></button>
      </div>
      <div className="p-2 flex gap-1" style={{ borderBottom: "1px solid var(--line)" }}>
        <button className={"aw-chip" + (mode === "tree" ? " is-active" : "")} onClick={() => setMode("tree")}>Дерево XPath</button>
        <button className={"aw-chip" + (mode === "edit" ? " is-active" : "")} onClick={() => setMode("edit")}>Редактор XML</button>
        <button className="btn primary" style={{ marginLeft: "auto", height: 24, fontSize: 11, padding: "0 8px" }} onClick={applyXml}>Обновить поля</button>
      </div>
      <div className="pane-body p-2 text-[12px]">
        {parsed.error && <div className="text-[11.5px] mb-2" style={{ color: "#c4314b" }}>{parsed.error}</div>}
        {mode === "tree" ? (
          <div className="flex flex-col gap-0.5">
            {parsed.nodes.map((n) => (
              <div key={n.path} className="flex items-center justify-between py-1 px-1 rounded hover:bg-[#f0f0f0]" style={{ paddingLeft: 4 + n.depth * 12 }}>
                <span className="truncate" title={n.path}>
                  <b>{n.name}</b>{n.value ? <span className="text-[#616161]">: {n.value}</span> : null}
                </span>
                {n.value && (
                  <button className="aw-link-btn" onClick={() => insertBoundControl(n.path, n.value)}>+</button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <textarea
            className="aw-inp"
            style={{ width: "100%", height: "calc(100vh - 280px)", fontFamily: "Consolas, monospace", fontSize: 11.5 }}
            value={xml}
            onChange={(e) => { setXml(e.target.value); xmlStore.save(e.target.value); }}
          />
        )}
      </div>
    </aside>
  );
}

/* ==================== 3. Safe Script Macros Modal ==================== */
export function MacrosModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [macros, setMacros] = useState<MacroEntry[]>(() => macroStore.loadAll());
  const [selId, setSelId] = useState(macros[0]?.id || "");
  const [sec, setSec] = useState<MacroSecurity>(() => macroStore.getSecurity());
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("replace:старый=>новый\ntrimSpaces\ntypograph");
  const [tab, setTab] = useState<"run" | "create" | "security">("run");

  const active = macros.find((m) => m.id === selId);

  const runActive = () => {
    if (!active) return;
    if (sec === "disabled") { c.toast("Выполнение макросов запрещено политикой безопасности"); return; }
    const root = c.ed.ref.current;
    if (!root) return;
    const msg = runMacroSteps(root, active);
    c.ed.bump();
    c.toast(msg);
  };

  const createMacro = () => {
    if (!newName.trim()) { c.toast("Введите название макроса"); return; }
    const m: MacroEntry = { id: `u_${Date.now()}`, name: newName.trim(), description: "Пользовательский сценарий", kind: "custom", steps: [], code: newCode };
    const next = [...macros, m];
    setMacros(next);
    macroStore.saveUser(next);
    setSelId(m.id);
    setNewName("");
    setTab("run");
    c.toast(`Макрос «${m.name}» создан`);
  };

  return (
    <ModalShell
      title="Макросы (безопасные сценарии AuraWord)"
      onClose={onClose}
      width={620}
      tabs={
        <div className="aw-mtabs">
          <button className={tab === "run" ? "is-active" : ""} onClick={() => setTab("run")}>Выполнить</button>
          <button className={tab === "create" ? "is-active" : ""} onClick={() => setTab("create")}>Создать сценарий</button>
          <button className={tab === "security" ? "is-active" : ""} onClick={() => setTab("security")}>Безопасность</button>
        </div>
      }
      footer={<><button className="btn" onClick={onClose}>Закрыть</button>{tab === "run" && <button className="btn primary" disabled={!active} onClick={runActive}>Выполнить</button>}</>}
    >
      {tab === "run" && (
        <div className="flex flex-col gap-2">
          {macros.map((m) => (
            <div key={m.id} className={"cm-card flex items-center justify-between" + (m.id === selId ? " active" : "")} style={{ margin: 0, cursor: "pointer" }} onClick={() => setSelId(m.id)}>
              <div>
                <div className="font-semibold text-[13px]">{m.name} {m.kind === "builtin" && <span className="text-[10.5px] text-[#616161]">(встроенный)</span>}</div>
                <div className="text-[12px] text-[#616161]">{m.description}</div>
              </div>
              {m.kind === "custom" && (
                <button className="x" onClick={(e) => { e.stopPropagation(); const n = macros.filter((x) => x.id !== m.id); setMacros(n); macroStore.saveUser(n); }}><Icon name="trash" size={14} /></button>
              )}
            </div>
          ))}
        </div>
      )}
      {tab === "create" && (
        <div className="flex flex-col gap-2 text-[12px]">
          <p className="text-[#616161]">Поддерживаются безопасные команды (по одной на строке): <code>replace:из=&gt;в</code>, <code>append:текст</code>, <code>trimSpaces</code>, <code>typograph</code>.</p>
          <input className="aw-inp" placeholder="Название макроса" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <textarea className="aw-inp" rows={6} style={{ fontFamily: "Consolas, monospace" }} value={newCode} onChange={(e) => setNewCode(e.target.value)} />
          <div><button className="btn primary" onClick={createMacro}>Сохранить макрос</button></div>
        </div>
      )}
      {tab === "security" && (
        <div className="flex flex-col gap-2 text-[12.5px]">
          <p className="text-[#616161]">Макросы AuraWord выполняются в изолированной декларативной среде без VBA/ActiveX.</p>
          {([["disabled", "Отключить все макросы"], ["prompt", "Разрешить локальные сценарии с уведомлением (рекомендуется)"], ["enabled", "Включить все пользовательские сценарии"]] as [MacroSecurity, string][]).map(([id, lbl]) => (
            <label key={id}><input type="radio" checked={sec === id} onChange={() => { setSec(id); macroStore.setSecurity(id); }} /> {lbl}</label>
          ))}
        </div>
      )}
    </ModalShell>
  );
}

/* ==================== 4. Add-ins Manager Modal ==================== */
export function AddinsModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [list, setList] = useState<AddinEntry[]>(() => addinsStore.load());
  const toggle = (id: string) => {
    const next = list.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a));
    setList(next);
    addinsStore.save(next);
    c.toast("Состояние надстроек обновлено");
  };

  return (
    <ModalShell title="Надстройки и расширения AuraWord" onClose={onClose} width={560} footer={<button className="btn primary" onClick={onClose}>Закрыть</button>}>
      <p className="text-[12px] text-[#616161]">Управление локальными модулями и их разрешениями. Внешний код COM/Office не запускается.</p>
      <div className="flex flex-col gap-2">
        {list.map((a) => (
          <div key={a.id} className="cm-card flex items-start justify-between gap-3" style={{ margin: 0 }}>
            <div>
              <div className="font-semibold text-[13px]">{a.name} <span className="text-[11px] text-[#616161]">v{a.version}</span></div>
              <div className="text-[12px] text-[#616161]">{a.description}</div>
              <div className="text-[11px] text-[#767676] mt-0.5">Разрешения: {a.permissions}</div>
            </div>
            <label className="flex items-center gap-1 text-[12px] whitespace-nowrap">
              <input type="checkbox" checked={a.enabled} onChange={() => toggle(a.id)} /> {a.enabled ? "Вкл." : "Выкл."}
            </label>
          </div>
        ))}
      </div>
    </ModalShell>
  );
}
