/* Developer subsystem: Content Controls (SDT), Custom XML Mapping, safe Script Macros, and Add-ins Manager. */

export type ControlKind =
  | "plainText"
  | "richText"
  | "picture"
  | "comboBox"
  | "dropDown"
  | "datePicker"
  | "checkBox"
  | "buildingBlock"
  | "repeating"
  | "legacyText"
  | "legacyCheck"
  | "legacyDrop";

export const CONTROL_META: Record<ControlKind, { label: string; defaultTitle: string; placeholder: string }> = {
  plainText: { label: "Обычный текст", defaultTitle: "Текстовое поле", placeholder: "Введите текст…" },
  richText: { label: "Форматированный текст", defaultTitle: "Блок текста", placeholder: "Введите форматированный текст…" },
  picture: { label: "Рисунок", defaultTitle: "Изображение", placeholder: "Кликните для выбора рисунка" },
  comboBox: { label: "Поле со списком", defaultTitle: "Выбор или ввод", placeholder: "Выберите или введите значение" },
  dropDown: { label: "Раскрывающийся список", defaultTitle: "Список", placeholder: "Выберите элемент…" },
  datePicker: { label: "Выбор даты", defaultTitle: "Дата", placeholder: "Выберите дату" },
  checkBox: { label: "Флажок", defaultTitle: "Флажок", placeholder: "" },
  buildingBlock: { label: "Коллекция стандартных блоков", defaultTitle: "Стандартный блок", placeholder: "[Стандартный блок]" },
  repeating: { label: "Повторяющийся раздел", defaultTitle: "Повторяющийся раздел", placeholder: "Запись раздела" },
  legacyText: { label: "Текстовое поле формы (Legacy)", defaultTitle: "Поле формы", placeholder: "_____" },
  legacyCheck: { label: "Флажок формы (Legacy)", defaultTitle: "Флажок формы", placeholder: "" },
  legacyDrop: { label: "Список формы (Legacy)", defaultTitle: "Список формы", placeholder: "Выбрать" },
};

export interface ControlProps {
  id: string;
  kind: ControlKind;
  title: string;
  tag: string;
  placeholder: string;
  options: string[];
  lockDelete: boolean;
  lockEdit: boolean;
  xmlBinding: string;
  checked?: boolean;
  value?: string;
}

const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function buildControlHtml(kind: ControlKind, overrides?: Partial<ControlProps>): string {
  const m = CONTROL_META[kind];
  const id = overrides?.id || `sdt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const title = overrides?.title ?? m.defaultTitle;
  const tag = overrides?.tag ?? "";
  const placeholder = overrides?.placeholder ?? m.placeholder;
  const opts = overrides?.options ?? ["Вариант 1", "Вариант 2", "Вариант 3"];
  const attrs = `data-sdt="${kind}" data-sdt-id="${escAttr(id)}" data-sdt-title="${escAttr(title)}" data-sdt-tag="${escAttr(tag)}" data-sdt-ph="${escAttr(placeholder)}" data-sdt-opts="${escAttr(opts.join("|"))}" data-sdt-bind="${escAttr(overrides?.xmlBinding ?? "")}" data-sdt-lock-del="${overrides?.lockDelete ? "1" : "0"}" data-sdt-lock-edit="${overrides?.lockEdit ? "1" : "0"}" class="aw-sdt aw-sdt-${kind}"`;

  switch (kind) {
    case "checkBox":
    case "legacyCheck":
      return `<span ${attrs} data-sdt-checked="0" contenteditable="false" role="checkbox" aria-checked="false" title="${escAttr(title)}">☐</span>&nbsp;`;
    case "datePicker":
      return `<span ${attrs} contenteditable="false"><input type="date" class="aw-sdt-input" aria-label="${escAttr(title)}" /></span>&nbsp;`;
    case "dropDown":
    case "legacyDrop":
      return `<span ${attrs} contenteditable="false"><select class="aw-sdt-input" aria-label="${escAttr(title)}"><option value="">${escAttr(placeholder)}</option>${opts.map((o) => `<option value="${escAttr(o)}">${escAttr(o)}</option>`).join("")}</select></span>&nbsp;`;
    case "comboBox":
      return `<span ${attrs} contenteditable="false"><input type="text" class="aw-sdt-input" list="dl_${escAttr(id)}" placeholder="${escAttr(placeholder)}" aria-label="${escAttr(title)}" /><datalist id="dl_${escAttr(id)}">${opts.map((o) => `<option value="${escAttr(o)}"></option>`).join("")}</datalist></span>&nbsp;`;
    case "picture":
      return `<span ${attrs} contenteditable="false" title="Кликните для загрузки изображения">🖼 ${escAttr(placeholder)}</span>&nbsp;`;
    case "richText":
      return `<div ${attrs} contenteditable="true"><p>${escAttr(placeholder)}</p></div><p><br></p>`;
    case "repeating":
      return `<div ${attrs} contenteditable="false"><div class="aw-sdt-rep-item" contenteditable="true"><p>${escAttr(placeholder)} 1</p></div><button type="button" class="aw-sdt-rep-add" contenteditable="false">+ Добавить элемент</button></div><p><br></p>`;
    default:
      return `<span ${attrs} contenteditable="true">${escAttr(placeholder)}</span>&nbsp;`;
  }
}

export function readControlProps(el: HTMLElement): ControlProps {
  return {
    id: el.getAttribute("data-sdt-id") || "",
    kind: (el.getAttribute("data-sdt") as ControlKind) || "plainText",
    title: el.getAttribute("data-sdt-title") || "",
    tag: el.getAttribute("data-sdt-tag") || "",
    placeholder: el.getAttribute("data-sdt-ph") || "",
    options: (el.getAttribute("data-sdt-opts") || "").split("|").filter(Boolean),
    lockDelete: el.getAttribute("data-sdt-lock-del") === "1",
    lockEdit: el.getAttribute("data-sdt-lock-edit") === "1",
    xmlBinding: el.getAttribute("data-sdt-bind") || "",
    checked: el.getAttribute("data-sdt-checked") === "1",
  };
}

export function applyControlProps(el: HTMLElement, p: ControlProps) {
  el.setAttribute("data-sdt-title", p.title);
  el.setAttribute("data-sdt-tag", p.tag);
  el.setAttribute("data-sdt-ph", p.placeholder);
  el.setAttribute("data-sdt-opts", p.options.join("|"));
  el.setAttribute("data-sdt-bind", p.xmlBinding);
  el.setAttribute("data-sdt-lock-del", p.lockDelete ? "1" : "0");
  el.setAttribute("data-sdt-lock-edit", p.lockEdit ? "1" : "0");
  if (p.kind === "plainText" || p.kind === "richText" || p.kind === "legacyText" || p.kind === "buildingBlock") {
    el.setAttribute("contenteditable", p.lockEdit ? "false" : "true");
  }
  const sel = el.querySelector<HTMLSelectElement>("select.aw-sdt-input");
  if (sel) {
    const prev = sel.value;
    sel.innerHTML = `<option value="">${escAttr(p.placeholder || "Выберите…")}</option>` + p.options.map((o) => `<option value="${escAttr(o)}">${escAttr(o)}</option>`).join("");
    sel.value = prev;
  }
  const dl = el.querySelector("datalist");
  if (dl) {
    dl.innerHTML = p.options.map((o) => `<option value="${escAttr(o)}"></option>`).join("");
  }
}

/* ---------------- Custom XML Store & Mapping ---------------- */
const LS_XML = "auraword.customxml.v1";

export const DEFAULT_CUSTOM_XML = `<?xml version="1.0" encoding="UTF-8"?>
<document>
  <meta>
    <title>Коммерческое предложение</title>
    <author>Алексей Смирнов</author>
    <company>ООО «Север»</company>
    <date>2026-12-29</date>
    <version>1.0</version>
  </meta>
  <client>
    <name>АО «Волна»</name>
    <contact>Мария Соколова</contact>
    <email>sokolova@example.com</email>
  </client>
</document>`;

export const xmlStore = {
  load(): string {
    try { return localStorage.getItem(LS_XML) || DEFAULT_CUSTOM_XML; } catch { return DEFAULT_CUSTOM_XML; }
  },
  save(xml: string) {
    try { localStorage.setItem(LS_XML, xml); } catch { /* ignore */ }
  },
};

export interface XmlNodeEntry { path: string; name: string; value: string; depth: number }

export function parseXmlPaths(xml: string): { nodes: XmlNodeEntry[]; error?: string } {
  try {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const err = doc.querySelector("parsererror");
    if (err) return { nodes: [], error: err.textContent?.slice(0, 140) || "Ошибка синтаксиса XML" };
    const out: XmlNodeEntry[] = [];
    const walk = (el: Element, prefix: string, depth: number) => {
      const path = `${prefix}/${el.tagName}`;
      const children = Array.from(el.children);
      if (!children.length) {
        out.push({ path, name: el.tagName, value: (el.textContent || "").trim(), depth });
      } else {
        out.push({ path, name: el.tagName, value: "", depth });
        children.forEach((ch) => walk(ch, path, depth + 1));
      }
    };
    if (doc.documentElement) walk(doc.documentElement, "", 0);
    return { nodes: out };
  } catch (e) {
    return { nodes: [], error: String(e) };
  }
}

export function syncXmlToEditor(root: HTMLElement, xml: string): number {
  const { nodes } = parseXmlPaths(xml);
  const map = new Map(nodes.map((n) => [n.path, n.value]));
  let updated = 0;
  root.querySelectorAll<HTMLElement>("[data-sdt-bind]").forEach((el) => {
    const path = el.getAttribute("data-sdt-bind") || "";
    if (!path || !map.has(path)) return;
    const val = map.get(path)!;
    const inp = el.querySelector<HTMLInputElement | HTMLSelectElement>(".aw-sdt-input");
    if (inp) inp.value = val;
    else if (el.getAttribute("data-sdt") === "checkBox" || el.getAttribute("data-sdt") === "legacyCheck") {
      const on = /^(1|true|yes|да)$/i.test(val);
      el.setAttribute("data-sdt-checked", on ? "1" : "0");
      el.textContent = on ? "☑" : "☐";
    } else {
      el.textContent = val;
    }
    updated++;
  });
  return updated;
}

/* ---------------- Safe Script Macros ---------------- */
export interface MacroEntry {
  id: string;
  name: string;
  description: string;
  kind: "builtin" | "custom";
  steps: string[];
  code?: string;
}

export type MacroSecurity = "disabled" | "prompt" | "enabled";

const LS_MACROS = "auraword.macros.v1";
const LS_MACRO_SEC = "auraword.macro_sec.v1";

export const BUILTIN_MACROS: MacroEntry[] = [
  { id: "m_spaces", name: "Убрать двойные пробелы", description: "Заменяет повторяющиеся пробелы в документе на одиночные.", kind: "builtin", steps: ["trimSpaces"] },
  { id: "m_quotes", name: "Типографские кавычки «»", description: "Преобразует прямые кавычки \"...\" в русские «...» и дефисы в тире.", kind: "builtin", steps: ["typograph"] },
  { id: "m_upper_h", name: "Заголовки в верхний регистр", description: "Переводит все заголовки H1–H2 в прописные буквы.", kind: "builtin", steps: ["upperHeadings"] },
  { id: "m_date", name: "Вставить штамп даты и времени", description: "Вставляет текущую дату в формате ru-RU в позицию курсора.", kind: "builtin", steps: ["insertDate"] },
  { id: "m_cleanup", name: "Очистить пустые абзацы", description: "Удаляет подряд идущие пустые строки в тексте документа.", kind: "builtin", steps: ["removeEmptyParas"] },
];

export const macroStore = {
  loadAll(): MacroEntry[] {
    try {
      const user = JSON.parse(localStorage.getItem(LS_MACROS) || "[]");
      return [...BUILTIN_MACROS, ...(Array.isArray(user) ? user : [])];
    } catch { return BUILTIN_MACROS; }
  },
  saveUser(list: MacroEntry[]) {
    try { localStorage.setItem(LS_MACROS, JSON.stringify(list.filter((m) => m.kind === "custom"))); } catch { /* ignore */ }
  },
  getSecurity(): MacroSecurity {
    try {
      const v = localStorage.getItem(LS_MACRO_SEC);
      if (v === "disabled" || v === "prompt" || v === "enabled") return v;
    } catch { /* ignore */ }
    return "prompt";
  },
  setSecurity(s: MacroSecurity) {
    try { localStorage.setItem(LS_MACRO_SEC, s); } catch { /* ignore */ }
  },
};

export function runMacroSteps(root: HTMLElement, macro: MacroEntry): string {
  const walkText = (fn: (s: string) => string) => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    let changed = 0;
    while ((n = w.nextNode())) {
      const orig = n.textContent || "";
      const next = fn(orig);
      if (next !== orig) { n.textContent = next; changed++; }
    }
    return changed;
  };
  let summary = "";
  for (const st of macro.steps) {
    if (st === "trimSpaces") {
      const n = walkText((s) => s.replace(/ {2,}/g, " "));
      summary += `Пробелы очищены (${n} фрагм.). `;
    } else if (st === "typograph") {
      const n = walkText((s) => s.replace(/"([^"]+)"/g, "«$1»").replace(/ - /g, " — "));
      summary += `Типографика применена (${n} фрагм.). `;
    } else if (st === "upperHeadings") {
      const hs = root.querySelectorAll("h1, h2");
      hs.forEach((h) => { h.textContent = (h.textContent || "").toUpperCase(); });
      summary += `Обновлено заголовков: ${hs.length}. `;
    } else if (st === "insertDate") {
      const p = document.createElement("p");
      const loc = (typeof document !== "undefined" ? document.documentElement.lang : "") || undefined;
      p.textContent = new Date().toLocaleString(loc);
      root.appendChild(p);
      summary += "Дата вставлена. ";
    } else if (st === "removeEmptyParas") {
      let removed = 0;
      root.querySelectorAll("p").forEach((p) => {
        if (!p.textContent?.trim() && !p.querySelector("img, table, svg, input, select")) {
          if (p.previousElementSibling?.tagName === "P" && !p.previousElementSibling.textContent?.trim()) {
            p.remove();
            removed++;
          }
        }
      });
      summary += `Удалено пустых абзацев: ${removed}. `;
    }
  }
  if (macro.code && macro.code.trim()) {
    // Declarative safe transformations: lines like "replace:foo=>bar" or "append:text"
    const lines = macro.code.split("\n").map((l) => l.trim()).filter(Boolean);
    let ops = 0;
    for (const line of lines) {
      if (line.startsWith("replace:")) {
        const rest = line.slice(8);
        const [from, to = ""] = rest.split("=>");
        if (from) {
          walkText((s) => s.split(from).join(to));
          ops++;
        }
      } else if (line.startsWith("append:")) {
        const p = document.createElement("p");
        p.textContent = line.slice(7).trim();
        root.appendChild(p);
        ops++;
      } else if (line === "trimSpaces") {
        walkText((s) => s.replace(/ {2,}/g, " "));
        ops++;
      } else if (line === "typograph") {
        walkText((s) => s.replace(/"([^"]+)"/g, "«$1»").replace(/ - /g, " — "));
        ops++;
      }
    }
    summary += ops ? `Выполнено команд сценария: ${ops}.` : "Сценарий выполнен (нет команд replace:/append:).";
  }
  return summary.trim() || "Макрос выполнен";
}

/* ---------------- Local Add-ins Registry ---------------- */
export interface AddinEntry {
  id: string;
  name: string;
  description: string;
  version: string;
  permissions: string;
  enabled: boolean;
  builtin?: boolean;
}

const LS_ADDINS = "auraword.addins.v1";

export const DEFAULT_ADDINS: AddinEntry[] = [
  { id: "md", name: "Markdown-сокращения", description: "Автопреобразование #, **жирный**, *курсив*, - список при вводе.", version: "1.2", permissions: "Чтение/запись текста", enabled: true, builtin: true },
  { id: "typo", name: "Русская автотипографика", description: "Автоматические кавычки «елочки», тире — и неразрывные пробелы.", version: "1.1", permissions: "Запись текста", enabled: true, builtin: true },
  { id: "latex", name: "Формулы LaTeX (OMML)", description: "Редактирование математических формул в синтаксисе LaTeX.", version: "2.0", permissions: "Вставка объектов", enabled: true, builtin: true },
  { id: "readingTime", name: "Оценка времени чтения", description: "Вычисление времени чтения на основе скорости 180 слов/мин.", version: "1.0", permissions: "Только чтение", enabled: true, builtin: true },
  { id: "smartart", name: "Конструктор SmartArt OOXML", description: "Векторные схемы и диаграммы с сохранением совместимости Word.", version: "3.0", permissions: "Вставка/экспорт SVG", enabled: true, builtin: true },
];

export const addinsStore = {
  load(): AddinEntry[] {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_ADDINS) || "null");
      if (Array.isArray(saved) && saved.length) return saved;
    } catch { /* ignore */ }
    return DEFAULT_ADDINS;
  },
  save(list: AddinEntry[]) {
    try { localStorage.setItem(LS_ADDINS, JSON.stringify(list)); } catch { /* ignore */ }
  },
};
