/* Templates, Normal.dotm defaults, Word Options (10 tabs), and local protection helpers. */
import type { HFState, PageSettings } from "./types";

export interface DocTemplate {
  id: string;
  name: string;
  category: "Базовые" | "Работа" | "Учёба" | "Личные" | "Пользовательские";
  description: string;
  html: string;
  page?: Partial<PageSettings>;
  hf?: Partial<HFState>;
  builtin?: boolean;
  updatedAt?: string;
}

const LS_TPL = "auraword.templates.v1";
const LS_NORMAL = "auraword.normal_dotm.v1";

export const BUILTIN_TEMPLATES: DocTemplate[] = [
  {
    id: "blank",
    name: "Новый документ (Normal.dotm)",
    category: "Базовые",
    description: "Чистый лист с сохранёнными параметрами по умолчанию.",
    html: "<p><br></p>",
    builtin: true,
  },
  {
    id: "report",
    name: "Отчёт",
    category: "Работа",
    description: "Шаблон с заголовком, разделами и таблицей показателей.",
    html: `<h1>Отчёт</h1><h2>1. Описание</h2><p>Введите основной текст отчёта.</p><h2>2. Таблица</h2><table style="border-collapse:collapse;width:100%"><thead><tr><th style="border:1px solid #bbb;padding:6px">Показатель</th><th style="border:1px solid #bbb;padding:6px">План</th><th style="border:1px solid #bbb;padding:6px">Факт</th></tr></thead><tbody><tr><td style="border:1px solid #bbb;padding:6px">Пункт 1</td><td style="border:1px solid #bbb;padding:6px">100</td><td style="border:1px solid #bbb;padding:6px">105</td></tr></tbody></table><h2>3. Выводы</h2><ul><li>Первый вывод</li><li>Второй вывод</li></ul>`,
    hf: { footer: '<p style="text-align:center;font-size:9pt">Стр. <span data-field="page" contenteditable="false">1</span> / <span data-field="numpages" contenteditable="false">1</span></p>' },
    builtin: true,
  },
  {
    id: "letter",
    name: "Письмо",
    category: "Работа",
    description: "Официальный бланк с полями отправителя, получателя и подписи.",
    html: `<p style="text-align:right"><strong>Организация</strong><br>Контакты<br>Дата: __.__.20__</p><p><strong>Кому:</strong> Получатель</p><h2>Тема письма</h2><p>Текст обращения.</p><p>С уважением,<br>Автор</p>`,
    builtin: true,
  },
  {
    id: "resume",
    name: "Резюме",
    category: "Личные",
    description: "Структура для описания опыта, образования и навыков.",
    html: `<h1>Имя Фамилия</h1><p>Специализация · Город · Контакты</p><hr><h2>Опыт</h2><ul><li>Период — Роль, задачи</li></ul><h2>Образование</h2><p>Учебное заведение, специальность</p><h2>Навыки</h2><p>Перечислите ключевые навыки</p>`,
    page: { margins: { t: 1.5, r: 1.5, b: 1.5, l: 1.5 } },
    builtin: true,
  },
  {
    id: "minutes",
    name: "Протокол",
    category: "Работа",
    description: "Повестка встречи, участники и таблица поручений.",
    html: `<h1>Протокол встречи</h1><p>Дата: __.__.20__ · Участники: ...</p><h2>Повестка</h2><ol><li>Вопрос 1</li><li>Вопрос 2</li></ol><h2>Решения</h2><table style="border-collapse:collapse;width:100%"><thead><tr><th style="border:1px solid #bbb;padding:6px">Задача</th><th style="border:1px solid #bbb;padding:6px">Ответственный</th><th style="border:1px solid #bbb;padding:6px">Срок</th></tr></thead><tbody><tr><td style="border:1px solid #bbb;padding:6px">Действие</td><td style="border:1px solid #bbb;padding:6px">ФИО</td><td style="border:1px solid #bbb;padding:6px">Дата</td></tr></tbody></table>`,
    builtin: true,
  },
  {
    id: "essay",
    name: "Учебная работа",
    category: "Учёба",
    description: "Титульный лист, введение, основная часть, заключение и литература.",
    html: `<h1 style="text-align:center">Тема работы</h1><p style="text-align:center">Выполнил(а): _______________</p><div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div><h2>Введение</h2><p>Цель и задачи.</p><h2>Основная часть</h2><p>Текст раздела.</p><h2>Заключение</h2><p>Итоги.</p><h2>Список литературы</h2><p>1. Источник</p>`,
    page: { margins: { t: 2, r: 1.5, b: 2, l: 3 } },
    builtin: true,
  },
];

export interface NormalDotm {
  fontFamily: string;
  fontSizePt: number;
  page: Partial<PageSettings>;
  hf?: Partial<HFState>;
  defaultTitle: string;
}

export const DEFAULT_NORMAL: NormalDotm = {
  fontFamily: "Calibri",
  fontSizePt: 11,
  page: { size: "A4", landscape: false, margins: { t: 2, r: 1.5, b: 2, l: 3 } },
  defaultTitle: "Документ 1",
};

export const normalStore = {
  load(): NormalDotm {
    try {
      const o = JSON.parse(localStorage.getItem(LS_NORMAL) || "null");
      return o && typeof o === "object" ? { ...DEFAULT_NORMAL, ...o } : DEFAULT_NORMAL;
    } catch { return DEFAULT_NORMAL; }
  },
  save(n: NormalDotm) { try { localStorage.setItem(LS_NORMAL, JSON.stringify(n)); } catch { /* ignore */ } },
  reset() { try { localStorage.removeItem(LS_NORMAL); } catch { /* ignore */ } },
};

export const templateStore = {
  listUser(): DocTemplate[] {
    try {
      const arr = JSON.parse(localStorage.getItem(LS_TPL) || "[]");
      return Array.isArray(arr) ? arr.filter((t) => t && t.id && t.name && typeof t.html === "string") : [];
    } catch { return []; }
  },
  listAll(): DocTemplate[] { return [...BUILTIN_TEMPLATES, ...templateStore.listUser()]; },
  saveUser(t: Omit<DocTemplate, "id" | "builtin" | "updatedAt"> & { id?: string }): DocTemplate {
    const list = templateStore.listUser();
    const id = t.id || "tpl_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const entry: DocTemplate = { ...t, id, category: "Пользовательские", builtin: false, updatedAt: new Date().toISOString() };
    const idx = list.findIndex((x) => x.id === id);
    if (idx >= 0) list[idx] = entry; else list.unshift(entry);
    try { localStorage.setItem(LS_TPL, JSON.stringify(list)); } catch { /* ignore */ }
    return entry;
  },
  renameUser(id: string, name: string) {
    const list = templateStore.listUser().map((t) => (t.id === id ? { ...t, name: name.trim() || t.name, updatedAt: new Date().toISOString() } : t));
    try { localStorage.setItem(LS_TPL, JSON.stringify(list)); } catch { /* ignore */ }
  },
  deleteUser(id: string) {
    try { localStorage.setItem(LS_TPL, JSON.stringify(templateStore.listUser().filter((t) => t.id !== id))); } catch { /* ignore */ }
  },
};

export interface WordOptions {
  general: { userName: string; initials: string; defaultFont: string; defaultSizePt: number; startupBlank: boolean };
  display: { showMarks: boolean; units: "cm" | "in" | "pt"; showRuler: boolean; showTooltips: boolean };
  proofing: { spellCheck: boolean; autoCorrect: boolean; ignoreAllCaps: boolean; ignoreWithNumbers: boolean };
  save: { autoRecoverEnabled: boolean; autoRecoverMin: number; defaultFormat: "docx" | "odt" | "rtf" | "html" | "txt"; keepVersions: boolean };
  language: { uiLang: "ru" | "en" | "de"; docLang: "ru-RU" | "en-US" | "de-DE" };
  advanced: { typingReplacesSelection: boolean; smartCutPaste: boolean; maxUndoSteps: number; confirmOverwrite: boolean; dragDropText: boolean };
  ribbon: { hiddenTabs: string[] };
  qat: { buttons: string[] };
  addins: { markdownShortcuts: boolean; autoTypography: boolean; mathLatexMode: boolean };
  trust: { protectedViewExternal: boolean; blockExternalImages: boolean; disableActiveContent: boolean; warnBeforeSaveLoss: boolean };
  statusBar?: { showPage: boolean; showWords: boolean; showChars: boolean; showLines: boolean; showLang: boolean; showSpell: boolean; showViewMode: boolean; showReadability: boolean };
  _v008MovedTabs?: boolean;
}

const LS_OPTS = "auraword.options.v1";
const MOVED_TABS_V008 = ["Рассылки", "Разработчик"];

export const DEFAULT_OPTIONS: WordOptions = {
  general: { userName: "Автор", initials: "А", defaultFont: "Calibri", defaultSizePt: 11, startupBlank: true },
  display: { showMarks: false, units: "cm", showRuler: true, showTooltips: true },
  proofing: { spellCheck: true, autoCorrect: true, ignoreAllCaps: true, ignoreWithNumbers: true },
  save: { autoRecoverEnabled: true, autoRecoverMin: 3, defaultFormat: "docx", keepVersions: true },
  language: { uiLang: "ru", docLang: "ru-RU" },
  advanced: { typingReplacesSelection: true, smartCutPaste: true, maxUndoSteps: 100, confirmOverwrite: true, dragDropText: true },
  ribbon: { hiddenTabs: [...MOVED_TABS_V008] },
  qat: { buttons: ["save", "undo", "redo", "print"] },
  addins: { markdownShortcuts: true, autoTypography: true, mathLatexMode: true },
  trust: { protectedViewExternal: true, blockExternalImages: true, disableActiveContent: true, warnBeforeSaveLoss: true },
  statusBar: { showPage: true, showWords: true, showChars: false, showLines: false, showLang: true, showSpell: true, showViewMode: true, showReadability: false },
  _v008MovedTabs: true,
};

export const optionsStore = {
  load(): WordOptions {
    try {
      const o = JSON.parse(localStorage.getItem(LS_OPTS) || "null");
      if (!o || typeof o !== "object") return DEFAULT_OPTIONS;
      const savedHidden: string[] = Array.isArray(o.ribbon?.hiddenTabs) ? o.ribbon.hiddenTabs : [];
      const hiddenTabs = o._v008MovedTabs
        ? savedHidden
        : Array.from(new Set([...savedHidden, ...MOVED_TABS_V008]));
      const rawLang = o.language?.uiLang;
      const uiLang: "ru" | "en" | "de" = rawLang === "en" || rawLang === "de" ? rawLang : "ru";
      return {
        general: { ...DEFAULT_OPTIONS.general, ...(o.general ?? {}) },
        display: { ...DEFAULT_OPTIONS.display, ...(o.display ?? {}) },
        proofing: { ...DEFAULT_OPTIONS.proofing, ...(o.proofing ?? {}) },
        save: { ...DEFAULT_OPTIONS.save, ...(o.save ?? {}) },
        language: { ...DEFAULT_OPTIONS.language, ...(o.language ?? {}), uiLang },
        advanced: { ...DEFAULT_OPTIONS.advanced, ...(o.advanced ?? {}) },
        ribbon: { hiddenTabs },
        qat: { ...DEFAULT_OPTIONS.qat, ...(o.qat ?? {}) },
        addins: { ...DEFAULT_OPTIONS.addins, ...(o.addins ?? {}) },
        trust: { ...DEFAULT_OPTIONS.trust, ...(o.trust ?? {}) },
        statusBar: { ...DEFAULT_OPTIONS.statusBar!, ...(o.statusBar ?? {}) },
        _v008MovedTabs: true,
      };
    } catch { return DEFAULT_OPTIONS; }
  },
  save(opts: WordOptions) { try { localStorage.setItem(LS_OPTS, JSON.stringify({ ...opts, _v008MovedTabs: true })); } catch { /* ignore */ } },
  reset(): WordOptions { try { localStorage.removeItem(LS_OPTS); } catch { /* ignore */ } return DEFAULT_OPTIONS; },
};

export type RestrictMode = "none" | "readonly" | "comments" | "forms" | "tracking";

export interface ProtectionState {
  readOnly: boolean;
  finalized: boolean;
  protectedView: boolean;
  protectedReason?: string;
  editPasswordHash?: string;
  editSalt?: string;
  restrictMode?: RestrictMode;
  lockTracking?: boolean;
  lockTrackingHash?: string;
  lockTrackingSalt?: string;
}

const bytesToHex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");

export async function hashPassword(password: string, salt?: string): Promise<{ hash: string; salt: string }> {
  const s = salt || bytesToHex(crypto.getRandomValues(new Uint8Array(12)).buffer);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s + ":" + password));
  return { hash: bytesToHex(digest), salt: s };
}

export async function verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
  return (await hashPassword(password, salt)).hash === hash;
}

export async function encryptDocumentJson(json: string, password: string): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const km = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, km, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const enc = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(json));
  return new Blob([JSON.stringify({
    aurawordEncrypted: 1,
    salt: btoa(String.fromCharCode(...salt)),
    iv: btoa(String.fromCharCode(...iv)),
    data: btoa(String.fromCharCode(...new Uint8Array(enc))),
  })], { type: "application/octet-stream" });
}

export async function decryptDocumentJson(text: string, password: string): Promise<string> {
  const pack = JSON.parse(text);
  if (!pack || pack.aurawordEncrypted !== 1) throw new Error("Неверный формат зашифрованного файла");
  const dec = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const km = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: dec(pack.salt), iterations: 100000, hash: "SHA-256" }, km, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: dec(pack.iv) }, k, dec(pack.data)));
}
