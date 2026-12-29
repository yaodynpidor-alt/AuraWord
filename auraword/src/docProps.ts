/* Document properties (File ▸ Info): core.xml (dc / cp / dcterms), app.xml (extended properties), and custom.xml (user-defined custom properties). */
export interface DocProps {
  title: string;
  author: string;
  lastModifiedBy: string;
  subject: string;
  keywords: string;
  comments: string;
  category: string;
  company: string;
  manager?: string;
  hyperlinkBase?: string;
  status?: string;
  customProps?: Record<string, string>;
  created: string;
  modified: string;
}

export const emptyProps = (): DocProps => ({
  title: "",
  author: "",
  lastModifiedBy: "",
  subject: "",
  keywords: "",
  comments: "",
  category: "",
  company: "",
  manager: "",
  hyperlinkBase: "",
  status: "",
  customProps: {},
  created: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
  modified: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
});

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escA = (s: string) => esc(s).replace(/"/g, "&quot;");
export interface AppStats { pages: number; words: number; characters: number; charactersWithSpaces: number; paragraphs: number; lines?: number }

export function coreXml(p: DocProps, now: string): string {
  const t = (tag: string, v?: string) => (v ? `<${tag}>${esc(v)}</${tag}>` : "");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${t("dc:title", p.title)}${t("dc:subject", p.subject)}${t("dc:creator", p.author || "AuraWord")}${t("cp:keywords", p.keywords)}${t("dc:description", p.comments)}${t("cp:lastModifiedBy", p.lastModifiedBy || p.author || "AuraWord")}${t("cp:category", p.category)}${t("cp:contentStatus", p.status)}<dcterms:created xsi:type="dcterms:W3CDTF">${esc(p.created || now)}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
}

export function appXml(p: DocProps, s?: AppStats): string {
  const t = (tag: string, v?: string) => (v ? `<${tag}>${esc(v)}</${tag}>` : "");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>AuraWord</Application><DocSecurity>0</DocSecurity>${s ? `<Pages>${s.pages}</Pages><Words>${s.words}</Words><Characters>${s.characters}</Characters><CharactersWithSpaces>${s.charactersWithSpaces}</CharactersWithSpaces><Paragraphs>${s.paragraphs}</Paragraphs>` : ""}${t("Company", p.company)}${t("Manager", p.manager)}${t("HyperlinkBase", p.hyperlinkBase)}<AppVersion>16.0000</AppVersion></Properties>`;
}

export function customXml(p: DocProps): string | null {
  const entries = Object.entries(p.customProps ?? {}).filter(([k]) => k.trim());
  if (!entries.length) return null;
  const props = entries.map(([k, v], i) => `<property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="${i + 2}" name="${escA(k.trim())}"><vt:lpwstr>${esc(String(v))}</vt:lpwstr></property>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">${props}</Properties>`;
}

/** parse docProps/core.xml + app.xml + optional custom.xml of any DOCX */
export function readProps(core?: string, app?: string, custom?: string): Partial<DocProps> {
  const out: Partial<DocProps> = {};
  const pick = (xml: string, local: string) => {
    const d = new DOMParser().parseFromString(xml, "application/xml");
    const e = Array.from(d.getElementsByTagName("*")).find((n) => n.localName === local);
    return e?.textContent ?? undefined;
  };
  if (core) {
    const m: [keyof DocProps, string][] = [
      ["title", "title"],
      ["subject", "subject"],
      ["author", "creator"],
      ["keywords", "keywords"],
      ["comments", "description"],
      ["lastModifiedBy", "lastModifiedBy"],
      ["category", "category"],
      ["status", "contentStatus"],
      ["created", "created"],
      ["modified", "modified"],
    ];
    for (const [k, l] of m) {
      const v = pick(core, l);
      if (v) (out as Record<string, unknown>)[k] = v;
    }
  }
  if (app) {
    const c = pick(app, "Company"); if (c) out.company = c;
    const mg = pick(app, "Manager"); if (mg) out.manager = mg;
    const hb = pick(app, "HyperlinkBase"); if (hb) out.hyperlinkBase = hb;
  }
  if (custom) {
    const d = new DOMParser().parseFromString(custom, "application/xml");
    const map: Record<string, string> = {};
    Array.from(d.getElementsByTagName("*")).forEach((el) => {
      if (el.localName === "property") {
        const name = el.getAttribute("name")?.trim();
        const val = el.textContent ?? "";
        if (name) map[name] = val;
      }
    });
    if (Object.keys(map).length) out.customProps = map;
  }
  return out;
}
