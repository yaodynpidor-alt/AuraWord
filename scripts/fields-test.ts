// Header/footer fields + document properties: AuraWord → DOCX → AuraWord.   npx tsx scripts/fields-test.ts
import { JSDOM } from "jsdom";
import JSZip from "jszip";
const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser; g.XMLSerializer = dom.window.XMLSerializer; g.document = dom.window.document; g.window = dom.window; g.HTMLElement = dom.window.HTMLElement;
const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
const { fieldSpan, fillFields, formatNumber, hfOoxmlToHtml } = await import("../src/fields");
let fail = 0;
const ok = (c: boolean, m: string, info = "") => { console.log((c ? "PASS " : "FAIL ") + m + (c ? "" : "  " + info)); if (!c) fail++; };
const root = document.createElement("div"); root.innerHTML = "<p>Текст</p>";
const footer = `<p style="text-align:center">Страница ${fieldSpan("page")} из ${fieldSpan("numpages")}</p>`;
const header = `<p style="text-align:right"><b>${fieldSpan("title")}</b> — ${fieldSpan("page", "", "\\* roman")} ${fieldSpan("date")}</p>`;
const r = await writeDocxNative(root, { orientation: "portrait", margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 }, header, footer, title: "Отчёт",
  props: { title: "Отчёт", author: "Иван Иванов", lastModifiedBy: "Иван", subject: "Тема", keywords: "a, b", comments: "заметка", category: "", company: "ACME", created: "2024-01-02T03:04:05Z", modified: "" },
  appStats: { pages: 3, words: 10, characters: 50, charactersWithSpaces: 60, paragraphs: 2 },
  fieldValues: { page: 1, numpages: 3, section: 1, sectionpages: 3, filename: "x.docx", title: "Отчёт", author: "Иван Иванов", subject: "", keywords: "", comments: "" } });
const zip = await JSZip.loadAsync(r.data);
const ftr = await zip.file("word/footer1.xml")!.async("string"), hdr = await zip.file("word/header1.xml")!.async("string");
ok(/<w:instrText[^>]*> PAGE <\/w:instrText>/.test(ftr) && /<w:instrText[^>]*> NUMPAGES <\/w:instrText>/.test(ftr), "footer has real PAGE and NUMPAGES instrText");
ok((ftr.match(/fldCharType="begin"/g) || []).length === 2 && (ftr.match(/fldCharType="separate"/g) || []).length === 2 && (ftr.match(/fldCharType="end"/g) || []).length === 2, "complex field begin/separate/end balanced");
ok(/<w:jc w:val="center"\/>/.test(ftr), "footer alignment kept");
ok(/PAGE \\\* roman/.test(hdr) && /TITLE/.test(hdr) && /DATE \\@ &quot;dd.MM.yyyy&quot;|DATE \\@ "dd.MM.yyyy"/.test(hdr), "header fields with switches", hdr);
ok(/<w:b\/>/.test(hdr), "bold run kept in header");
ok(!/data-field/.test(ftr + hdr), "no editor markup leaks into WordprocessingML");
ok((r.stats.fields ?? 0) === 5, "5 fields counted", String(r.stats.fields));
const core = await zip.file("docProps/core.xml")!.async("string"), app = await zip.file("docProps/app.xml")!.async("string");
ok(/<dc:creator>Иван Иванов<\/dc:creator>/.test(core) && /<cp:keywords>a, b<\/cp:keywords>/.test(core) && /<dc:subject>Тема<\/dc:subject>/.test(core) && /<dc:description>заметка<\/dc:description>/.test(core) && /<dcterms:created[^>]*>2024-01-02T03:04:05Z</.test(core), "core.xml properties", core);
ok(/<Pages>3<\/Pages>/.test(app) && /<Words>10<\/Words>/.test(app) && /<Company>ACME<\/Company>/.test(app), "app.xml statistics");
const back = await readDocxNative(r.data.buffer.slice(r.data.byteOffset, r.data.byteOffset + r.data.byteLength) as ArrayBuffer, {});
ok(/data-field="page"/.test(back.footer ?? "") && /data-field="numpages"/.test(back.footer ?? ""), "footer fields read back as fields", back.footer);
ok(/data-fswitch="\\\* roman"/.test(back.header ?? "") && /data-field="title"/.test(back.header ?? ""), "header switches read back", back.header);
ok(back.props?.author === "Иван Иванов" && back.props?.company === "ACME" && back.props?.keywords === "a, b", "properties read back", JSON.stringify(back.props));
// field written by Word (fldSimple + complex with formatting) is understood
const wordHdr = `<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:fldSimple w:instr=" PAGE \\* MERGEFORMAT "><w:r><w:t>7</w:t></w:r></w:fldSimple><w:r><w:t xml:space="preserve"> / </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> NUMPAGES  \\* MERGEFORMAT </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>12</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> HYPERLINK "x" </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>kept text</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:hdr>`;
const wh = hfOoxmlToHtml(wordHdr);
ok(/data-field="page"/.test(wh.html) && /data-field="numpages"/.test(wh.html) && wh.fields === 2 && /kept text/.test(wh.html) && /text-align:right/.test(wh.html), "Word-authored fields (fldSimple + complex) imported", wh.html);
ok(formatNumber(4, "\\* roman") === "iv" && formatNumber(14, "\\* ROMAN") === "XIV" && formatNumber(3, "\\* ALPHABETIC") === "C" && formatNumber(27, "\\* alphabetic") === "aa" && formatNumber(5, "") === "5", "PAGEFORMAT numbering formats");
const filled = fillFields(fieldSpan("page") + fieldSpan("numpages"), { page: 2, numpages: 9, section: 1, sectionpages: 9, filename: "", title: "", author: "", subject: "", keywords: "", comments: "" });
ok(/>2<\/span>/.test(filled) && />9<\/span>/.test(filled), "fillFields updates cached values per page", filled);
console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED");
process.exit(fail ? 1 : 0);
