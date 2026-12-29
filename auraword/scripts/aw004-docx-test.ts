// AW-004: DOCX round-trip and ECMA-376 XSD validation for custom w:pgSz,
// mid-document section breaks (.secbrk -> w:pPr/w:sectPr), and default/first/even headers & footers.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import { validateXML } from "xmllint-wasm";

const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser;
g.XMLSerializer = dom.window.XMLSerializer;
g.document = dom.window.document;
g.window = dom.window;
g.HTMLElement = dom.window.HTMLElement;

const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
const { matchPageSize } = await import("../src/types");

let checks = 0;
let fail = 0;
const ok = (cond: boolean, name: string) => {
  checks++;
  console.log((cond ? "PASS " : "FAIL ") + name);
  if (!cond) fail++;
};

// Build document with custom B5 size (17.6cm x 25.0cm -> twips: 9978 x 14173),
// section breaks (continuous, evenPage, oddPage), titlePg, and evenAndOddHeaders.
const cmToTw = (cm: number) => Math.round((cm / 2.54) * 1440);
const root = document.createElement("div");
root.innerHTML =
  '<p>Раздел 1</p>' +
  '<div class="secbrk" data-break="continuous"></div>' +
  '<p>Раздел 2 (continuous)</p>' +
  '<div class="secbrk" data-break="oddPage"></div>' +
  '<p>Раздел 3 (oddPage)</p>' +
  '<div class="secbrk" data-break="evenPage"></div>' +
  '<p>Раздел 4 (evenPage)</p>';

const wRes = await writeDocxNative(root, {
  orientation: "portrait",
  pageTwips: [cmToTw(17.6), cmToTw(25.0)],
  margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
  header: "<p>Default Header</p>",
  footer: "<p>Default Footer</p>",
  headerFirst: "<p>First Header</p>",
  footerFirst: "<p>First Footer</p>",
  headerEven: "<p>Even Header</p>",
  footerEven: "<p>Even Footer</p>",
  titlePg: true,
  evenAndOddHeaders: true,
});

const zip = await JSZip.loadAsync(wRes.data);
const docXml = await zip.file("word/document.xml")!.async("string");
const settingsXml = await zip.file("word/settings.xml")!.async("string");

ok(/<w:pgSz w:w="9978" w:h="14173"\/>/.test(docXml), "writes custom w:pgSz (B5 17.6x25.0cm)");
ok(/<w:type w:val="continuous"\/>/.test(docXml), "serializes continuous section break");
ok(/<w:type w:val="oddPage"\/>/.test(docXml), "serializes oddPage section break");
ok(/<w:type w:val="evenPage"\/>/.test(docXml), "serializes evenPage section break");
ok(/<w:evenAndOddHeaders\/>/.test(settingsXml), "writes w:evenAndOddHeaders in settings.xml");
ok(/<w:titlePg/.test(docXml), "writes w:titlePg in sectPr");
ok(docXml.indexOf("<w:titlePg") < docXml.indexOf("<w:docGrid"), "w:titlePg appears before w:docGrid (ECMA-376 CT_SectPr order)");
ok(!!zip.file("word/header1.xml") && !!zip.file("word/header2.xml") && !!zip.file("word/header3.xml"), "writes 3 separate header parts (default/first/even)");
ok(!!zip.file("word/footer1.xml") && !!zip.file("word/footer2.xml") && !!zip.file("word/footer3.xml"), "writes 3 separate footer parts (default/first/even)");

const rd = await readDocxNative(wRes.data);
const matched = matchPageSize(rd.page?.w ?? 0, rd.page?.h ?? 0, rd.page?.landscape);
ok(!!matched.customCm && Math.abs(matched.customCm[0] - 17.6) < 0.05 && Math.abs(matched.customCm[1] - 25.0) < 0.05, `reads back custom B5 dimensions (${rd.page?.w?.toFixed(2)}x${rd.page?.h?.toFixed(2)}cm)`);
ok(rd.page?.titlePg === true, "reads back titlePg=true");
ok(rd.page?.evenOddHeaders === true, "reads back evenOddHeaders=true");
ok(rd.header.includes("Default Header") && rd.footer.includes("Default Footer"), "reads back default header/footer");
ok((rd.headerFirst ?? "").includes("First Header") && (rd.footerFirst ?? "").includes("First Footer"), "reads back first-page header/footer");
ok((rd.headerEven ?? "").includes("Even Header") && (rd.footerEven ?? "").includes("Even Footer"), "reads back even-page header/footer");
ok((rd.sectionsCount ?? 0) === 4, `reads back 4 sections (got ${rd.sectionsCount})`);
ok(/data-break="continuous"/.test(rd.html) && /data-break="oddPage"/.test(rd.html) && /data-break="evenPage"/.test(rd.html), "round-trips .secbrk data-break kinds");

// Validate every written XML part against ECMA-376 transitional schemas
const schemaDir = path.resolve(import.meta.dirname ?? ".", "..", "schemas", "ooxml");
const load = (f: string) =>
  fs.readFileSync(path.join(schemaDir, f), "utf8")
    .replace(/schemaLocation="http:\/\/www\.w3\.org\/[^"]*xml\.xsd"/g, 'schemaLocation="xml.xsd"')
    .replace(/<xsd:import namespace="http:\/\/www\.w3\.org\/XML\/1998\/namespace"\s*\/>/g, '<xsd:import namespace="http://www.w3.org/XML/1998/namespace" schemaLocation="xml.xsd"/>');
const files = fs.readdirSync(schemaDir).filter((f) => f.endsWith(".xsd"));
const preload = files.filter((f) => f !== "wml.xsd").map((f) => ({ fileName: f, contents: load(f) }));
const schema = [load("wml.xsd")];

const xmlParts: { fileName: string; contents: string }[] = [];
for (const part of ["document", "settings", "header1", "header2", "header3", "footer1", "footer2", "footer3"]) {
  const f = zip.file(`word/${part}.xml`);
  if (f) xmlParts.push({ fileName: `${part}.xml`, contents: await f.async("string") });
}
const vr = await validateXML({ xml: xmlParts, schema, preload, initialMemoryPages: 2048, maxMemoryPages: 8192 });
const realErrs = (vr.errors as any[]).map((e) => e.rawMessage ?? e.message ?? String(e)).filter((m) => !/Schemas parser warning|Skipping import|fails to validate$|validates$/.test(m));
ok(realErrs.length === 0, realErrs.length ? "ECMA-376 XSD validation failed: " + realErrs.slice(0, 4).join(" | ") : "all AW-004 OOXML parts pass ECMA-376 XSD validation");

assert.equal(fail, 0, `${fail} failed`);
console.log(`\nAW-004 DOCX test: ${checks} checks, 0 failures`);
