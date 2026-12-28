/* Document properties (File ▸ Info): core.xml (dc / cp / dcterms) and app.xml (extended properties). */
export interface DocProps { title: string; author: string; lastModifiedBy: string; subject: string; keywords: string; comments: string; category: string; company: string; created: string; modified: string }
export const emptyProps = (): DocProps => ({ title: "", author: "", lastModifiedBy: "", subject: "", keywords: "", comments: "", category: "", company: "", created: new Date().toISOString().replace(/\.\d+Z$/, "Z"), modified: new Date().toISOString().replace(/\.\d+Z$/, "Z") });

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export interface AppStats { pages: number; words: number; characters: number; charactersWithSpaces: number; paragraphs: number; lines?: number }

export function coreXml(p: DocProps, now: string): string {
  const t = (tag: string, v: string) => (v ? `<${tag}>${esc(v)}</${tag}>` : "");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${t("dc:title", p.title)}${t("dc:subject", p.subject)}${t("dc:creator", p.author || "AuraWord")}${t("cp:keywords", p.keywords)}${t("dc:description", p.comments)}${t("cp:lastModifiedBy", p.lastModifiedBy || p.author || "AuraWord")}${t("cp:category", p.category)}<dcterms:created xsi:type="dcterms:W3CDTF">${esc(p.created || now)}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
}
export function appXml(p: DocProps, s?: AppStats): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>AuraWord</Application><DocSecurity>0</DocSecurity>${s ? `<Pages>${s.pages}</Pages><Words>${s.words}</Words><Characters>${s.characters}</Characters><CharactersWithSpaces>${s.charactersWithSpaces}</CharactersWithSpaces><Paragraphs>${s.paragraphs}</Paragraphs>` : ""}${p.company ? `<Company>${esc(p.company)}</Company>` : ""}<AppVersion>16.0000</AppVersion></Properties>`;
}
/** parse docProps/core.xml + app.xml of any DOCX */
export function readProps(core?: string, app?: string): Partial<DocProps> {
  const out: Partial<DocProps> = {};
  const pick = (xml: string, local: string) => { const d = new DOMParser().parseFromString(xml, "application/xml"); const e = Array.from(d.getElementsByTagName("*")).find((n) => n.localName === local); return e?.textContent ?? undefined; };
  if (core) {
    const m: [keyof DocProps, string][] = [["title", "title"], ["subject", "subject"], ["author", "creator"], ["keywords", "keywords"], ["comments", "description"], ["lastModifiedBy", "lastModifiedBy"], ["category", "category"], ["created", "created"], ["modified", "modified"]];
    for (const [k, l] of m) { const v = pick(core, l); if (v) out[k] = v; }
  }
  if (app) { const c = pick(app, "Company"); if (c) out.company = c; }
  return out;
}
