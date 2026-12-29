/* Mailings (Mail Merge, Envelopes & Labels) engine — persisted locally in localStorage. */

export type MailMergeType = "letter" | "email" | "envelope" | "label" | "directory";

export interface MailRecord {
  id: string;
  selected: boolean;
  data: Record<string, string>;
}

export interface MailFieldMap {
  firstName: string;
  lastName: string;
  company: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
  email: string;
  greetingTitle: string;
}

export interface MailDataset {
  type: MailMergeType;
  sourceName: string;
  columns: string[];
  records: MailRecord[];
  map: MailFieldMap;
  greetingPrefix: string;
  greetingFallback: string;
}

const LS_MAIL = "auraword.mailings.v1";

export const DEFAULT_FIELD_MAP: MailFieldMap = {
  firstName: "Имя",
  lastName: "Фамилия",
  company: "Компания",
  address: "Адрес",
  city: "Город",
  postalCode: "Индекс",
  country: "Страна",
  email: "Email",
  greetingTitle: "Обращение",
};

export const EMPTY_DATASET: MailDataset = {
  type: "letter",
  sourceName: "Пример списка получателей",
  columns: ["Обращение", "Имя", "Фамилия", "Компания", "Адрес", "Город", "Индекс", "Страна", "Email"],
  records: [
    { id: "r1", selected: true, data: { "Обращение": "Уважаемый", "Имя": "Алексей", "Фамилия": "Смирнов", "Компания": "ООО «Север»", "Адрес": "ул. Ленина, д. 10", "Город": "Москва", "Индекс": "101000", "Страна": "Россия", "Email": "smirnov@example.com" } },
    { id: "r2", selected: true, data: { "Обращение": "Уважаемая", "Имя": "Мария", "Фамилия": "Соколова", "Компания": "АО «Волна»", "Адрес": "Невский пр., д. 45", "Город": "Санкт-Петербург", "Индекс": "191025", "Страна": "Россия", "Email": "sokolova@example.com" } },
    { id: "r3", selected: true, data: { "Обращение": "Уважаемый", "Имя": "Дмитрий", "Фамилия": "Волков", "Компания": "ИП Волков", "Адрес": "ул. Баумана, д. 18", "Город": "Казань", "Индекс": "420111", "Страна": "Россия", "Email": "volkov@example.com" } },
  ],
  map: { ...DEFAULT_FIELD_MAP },
  greetingPrefix: "Здравствуйте",
  greetingFallback: "Уважаемый(ая) получатель!",
};

export const mailStore = {
  load(): MailDataset {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_MAIL) || "null");
      if (raw && Array.isArray(raw.columns) && Array.isArray(raw.records)) {
        return { ...EMPTY_DATASET, ...raw, map: { ...DEFAULT_FIELD_MAP, ...(raw.map ?? {}) } };
      }
    } catch { /* ignore */ }
    return JSON.parse(JSON.stringify(EMPTY_DATASET));
  },
  save(ds: MailDataset) {
    try { localStorage.setItem(LS_MAIL, JSON.stringify(ds)); } catch { /* ignore */ }
  },
};

/** Parse CSV/TSV text (auto-detects delimiter ; , or \t, handles quoted cells). */
export function parseDelimitedText(text: string): { columns: string[]; records: MailRecord[] } {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter((l) => l.trim().length > 0);
  if (!lines.length) return { columns: [], records: [] };
  const sample = lines[0];
  const delim = sample.includes("\t") ? "\t" : (sample.split(";").length >= sample.split(",").length ? ";" : ",");
  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === delim && !inQ) {
        out.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  const header = parseLine(lines[0]).map((h, i) => h || `Поле ${i + 1}`);
  const records: MailRecord[] = [];
  for (let r = 1; r < lines.length; r++) {
    const vals = parseLine(lines[r]);
    const data: Record<string, string> = {};
    header.forEach((col, i) => { data[col] = vals[i] ?? ""; });
    records.push({ id: `imp_${Date.now()}_${r}`, selected: true, data });
  }
  return { columns: header, records };
}

export function datasetToCsv(ds: MailDataset): string {
  const q = (v: string) => (/[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [ds.columns.map(q).join(";"), ...ds.records.map((r) => ds.columns.map((c) => q(r.data[c] ?? "")).join(";"))].join("\r\n");
}

export function guessMap(columns: string[]): MailFieldMap {
  const find = (...pats: RegExp[]) => columns.find((c) => pats.some((p) => p.test(c))) || "";
  return {
    firstName: find(/имя|first/i),
    lastName: find(/фамил|last|surname/i),
    company: find(/компан|организац|company|org/i),
    address: find(/адрес|улиц|address|street/i),
    city: find(/город|city/i),
    postalCode: find(/индекс|zip|postal/i),
    country: find(/стран|country/i),
    email: find(/email|mail|почт/i),
    greetingTitle: find(/обращ|title|salut/i),
  };
}

export function formatAddressBlock(ds: MailDataset, rec: MailRecord): string {
  const g = (k: keyof MailFieldMap) => {
    const col = ds.map[k];
    return col ? (rec.data[col] ?? "").trim() : "";
  };
  const name = [g("firstName"), g("lastName")].filter(Boolean).join(" ");
  const cityLine = [g("postalCode"), g("city")].filter(Boolean).join(" ");
  return [name, g("company"), g("address"), cityLine, g("country")].filter(Boolean).join("\n");
}

export function formatGreetingLine(ds: MailDataset, rec: MailRecord): string {
  const g = (k: keyof MailFieldMap) => {
    const col = ds.map[k];
    return col ? (rec.data[col] ?? "").trim() : "";
  };
  const full = [g("greetingTitle"), g("firstName"), g("lastName")].filter(Boolean).join(" ");
  if (!full) return ds.greetingFallback;
  return `${ds.greetingPrefix}, ${full}!`;
}

export function evaluateRule(op: string, a: string, b: string): boolean {
  const A = a.trim().toLowerCase(), B = b.trim().toLowerCase();
  const nA = parseFloat(a), nB = parseFloat(b);
  switch (op) {
    case "eq": return A === B;
    case "neq": return A !== B;
    case "contains": return A.includes(B);
    case "empty": return A.length === 0;
    case "notEmpty": return A.length > 0;
    case "gt": return !isNaN(nA) && !isNaN(nB) && nA > nB;
    case "lt": return !isNaN(nA) && !isNaN(nB) && nA < nB;
    default: return false;
  }
}

/** Resolve all merge fields, address blocks, greeting lines, and IF/THEN/ELSE rules in HTML for a given record. */
export function renderMergeHtml(html: string, ds: MailDataset, rec: MailRecord): string {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  tpl.content.querySelectorAll<HTMLElement>("[data-merge-field]").forEach((el) => {
    const col = el.getAttribute("data-merge-field") || "";
    el.textContent = rec.data[col] ?? "";
    el.removeAttribute("data-merge-field");
    el.classList.remove("aw-merge-field");
  });
  tpl.content.querySelectorAll<HTMLElement>("[data-merge-block='address']").forEach((el) => {
    el.innerHTML = formatAddressBlock(ds, rec).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>");
    el.removeAttribute("data-merge-block");
    el.classList.remove("aw-merge-field");
  });
  tpl.content.querySelectorAll<HTMLElement>("[data-merge-block='greeting']").forEach((el) => {
    el.textContent = formatGreetingLine(ds, rec);
    el.removeAttribute("data-merge-block");
    el.classList.remove("aw-merge-field");
  });
  tpl.content.querySelectorAll<HTMLElement>("[data-merge-if]").forEach((el) => {
    const field = el.getAttribute("data-merge-if") || "";
    const op = el.getAttribute("data-merge-op") || "eq";
    const val = el.getAttribute("data-merge-val") || "";
    const tText = el.getAttribute("data-merge-then") || "";
    const fText = el.getAttribute("data-merge-else") || "";
    el.textContent = evaluateRule(op, rec.data[field] ?? "", val) ? tText : fText;
    el.removeAttribute("data-merge-if");
    el.classList.remove("aw-merge-field");
  });
  return tpl.innerHTML;
}

export const ENVELOPE_SIZES: { id: string; label: string; wMm: number; hMm: number }[] = [
  { id: "DL", label: "DL / Евро (220 × 110 мм)", wMm: 220, hMm: 110 },
  { id: "C6", label: "C6 (162 × 114 мм)", wMm: 162, hMm: 114 },
  { id: "C5", label: "C5 (229 × 162 мм)", wMm: 229, hMm: 162 },
  { id: "B5", label: "B5 (250 × 176 мм)", wMm: 250, hMm: 176 },
  { id: "C4", label: "C4 (324 × 229 мм)", wMm: 324, hMm: 229 },
  { id: "10", label: "US #10 (241 × 105 мм)", wMm: 241, hMm: 105 },
];

export const LABEL_PRESETS: { id: string; label: string; cols: number; rows: number }[] = [
  { id: "avery3x8", label: "Avery L7160 / 3×8 (24 на лист)", cols: 3, rows: 8 },
  { id: "avery2x7", label: "Avery L7163 / 2×7 (14 на лист)", cols: 2, rows: 7 },
  { id: "avery2x5", label: "Почтовые 2×5 (10 на лист)", cols: 2, rows: 5 },
  { id: "avery3x10", label: "Адресные 3×10 (30 на лист)", cols: 3, rows: 10 },
];
