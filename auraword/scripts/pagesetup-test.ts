// DOCX-005: page setup (columns, page colour, page border, line numbers) and bookmarks survive Save → Open.  npx tsx scripts/pagesetup-test.ts
import { JSDOM } from "jsdom";
import JSZip from "jszip";
const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser; g.XMLSerializer = dom.window.XMLSerializer; g.document = dom.window.document; g.window = dom.window; g.HTMLElement = dom.window.HTMLElement;
const { writeDocxNative, bmName } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
const { sanitizeInternal } = await import("../src/sanitize");
let fail = 0, checks = 0;
const ok = (c: boolean, m: string) => { checks++; console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };
const O = { orientation: "portrait" as const, margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 } };
const x = async (d: Uint8Array, n: string) => (await (await JSZip.loadAsync(d)).file(n)!.async("string"));

const w = document.createElement("div");
w.innerHTML = '<p>Текст <a data-bm="Введение" id="bm-Введение"></a>после</p><p><a href="#bm-Введение">к введению</a></p>';
const r = await writeDocxNative(w, { ...O, columns: 2, bgColor: "#ffeecc", borders: true, lineNumbers: true });
const doc = await x(r.data, "word/document.xml"), st = await x(r.data, "word/settings.xml");
ok(/<w:cols w:num="2" w:space="567"\/>/.test(doc), "w:cols num=2");
ok(/<w:background w:color="FFEECC"\/><w:body>/.test(doc), "w:background before w:body");
ok(/<w:displayBackgroundShape\/>/.test(st), "settings: displayBackgroundShape (otherwise Word does not paint the colour)");
ok(/<w:pgBorders w:offsetFrom="page"><w:top[^>]*\/><w:left[^>]*\/><w:bottom[^>]*\/><w:right[^>]*\/><\/w:pgBorders>/.test(doc), "w:pgBorders (4 sides)");
ok(/<w:lnNumType w:countBy="1" w:restart="continuous"\/>/.test(doc), "w:lnNumType");
ok(doc.indexOf("<w:pgMar") < doc.indexOf("<w:pgBorders") && doc.indexOf("<w:pgBorders") < doc.indexOf("<w:lnNumType") && doc.indexOf("<w:lnNumType") < doc.indexOf("<w:cols"), "sectPr child order follows the schema (pgMar, pgBorders, lnNumType, cols)");
ok(/<w:bookmarkStart w:id="1" w:name="Введение"\/><w:bookmarkEnd w:id="1"\/>/.test(doc), "bookmark → w:bookmarkStart/End");
ok(/<w:hyperlink w:anchor="Введение"/.test(doc), "internal link points at the bookmark NAME (not the HTML id)");
const bad = await readDocxNative(r.data);
ok(bad.page?.columns === 2 && bad.page?.color === "#ffeecc" && bad.page?.borders === true && bad.page?.lineNumbers === true, "read back: columns / colour / border / line numbers = " + JSON.stringify(bad.page));
ok(/<a data-bm="Введение" id="bm-Введение"><\/a>/.test(bad.html) && /href="#bm-Введение"/.test(bad.html), "read back: bookmark + link: " + bad.html);
ok(/id="bm-Введение"/.test(sanitizeInternal(bad.html)), "sanitizer keeps a Cyrillic bookmark id (links keep working)");
const again = await writeDocxNative(Object.assign(document.createElement("div"), { innerHTML: bad.html }), { ...O, columns: bad.page!.columns, bgColor: bad.page!.color, borders: bad.page!.borders, lineNumbers: bad.page!.lineNumbers });
ok(/w:name="Введение"/.test(await x(again.data, "word/document.xml")) && /w:anchor="Введение"/.test(await x(again.data, "word/document.xml")), "second generation keeps bookmark and link");
/* defaults must not add noise */
const plain = await writeDocxNative(Object.assign(document.createElement("div"), { innerHTML: "<p>x</p>" }), { ...O, columns: 1, bgColor: "#ffffff", borders: false, lineNumbers: false });
const pd = await x(plain.data, "word/document.xml");
ok(!/w:background|pgBorders|lnNumType|w:num=/.test(pd) && !/displayBackgroundShape/.test(await x(plain.data, "word/settings.xml")), "default page: nothing extra is written");
ok(bmName("1abc") === "_1abc" && bmName("a b-c") === "a_b_c" && bmName("x".repeat(60)).length === 40 && bmName("Глава 1") === "Глава_1", "bmName rules");
/* Word-authored: hidden bookmarks (_Toc…) stay hidden in the menu, _GoBack is dropped */
const z = await JSZip.loadAsync(r.data);
let d2 = await z.file("word/document.xml")!.async("string");
d2 = d2.replace("<w:p>", '<w:p><w:bookmarkStart w:id="90" w:name="_Toc123"/><w:bookmarkEnd w:id="90"/><w:bookmarkStart w:id="91" w:name="_GoBack"/><w:bookmarkEnd w:id="91"/>');
z.file("word/document.xml", d2);
const wd = await readDocxNative(await z.generateAsync({ type: "uint8array" }));
ok(/data-bm="_Toc123"[^>]*data-bm-hidden="1"/.test(wd.html) && !/_GoBack/.test(wd.html), "hidden bookmarks flagged, _GoBack dropped");
console.log(fail ? `\n${fail} FAILED of ${checks}` : `\nALL PASSED (${checks} checks)`);
process.exit(fail ? 1 : 0);
