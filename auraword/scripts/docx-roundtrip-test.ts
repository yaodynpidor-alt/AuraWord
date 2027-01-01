// AuraWord → DOCX (native WordprocessingML) → AuraWord round-trip test, run in Node with jsdom.  npx tsx scripts/docx-roundtrip-test.ts
import { JSDOM } from "jsdom";
import JSZip from "jszip";
const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser; g.XMLSerializer = dom.window.XMLSerializer; g.document = dom.window.document; g.window = dom.window; g.HTMLElement = dom.window.HTMLElement;
const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
const { smartArtPart } = await import("../src/docx");
const { saHTML } = await import("../src/smartart/dom");
const { defaultModel, mkNode } = await import("../src/smartart/model");
let fail = 0, checks = 0;
const ok = (c: boolean, m: string) => { checks++; if (!c) { fail++; console.log("FAIL", m); } };
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAYAAAC56t6BAAAAEUlEQVR4nGP8z8Dwn4EIAAA6SAQBhZoFJgAAAABJRU5ErkJggg==";

const sa = defaultModel("process1", [mkNode("Шаг 1"), mkNode("Шаг 2", [mkNode("подпункт")])], "accent2_2", "moderate");
sa.nodes[0].fill = "#ff0000"; sa.nodes[0].alpha = 0.5; sa.nodes[1].tx = { bold: true, strike: true };
const html = `
<h1>Заголовок <em>один</em></h1>
<p style="text-align:justify;margin-left:40px;text-indent:-20px;line-height:1.5;margin-bottom:12pt">Обычный <strong>жирный</strong> <em>курсив</em> <u>подчёркнутый</u> <s>зачёркнутый</s> x<sup>2</sup> H<sub>2</sub>O <span style="color:#ff0000;background-color:#ffff00;font-family:Georgia;font-size:18pt;letter-spacing:2px">цветной &amp; "особый" &lt;тег&gt;</span></p>
<p style="text-align:center;direction:rtl">Центр RTL</p>
<p><a href="https://example.com/a?b=1&c=2">ссылка</a> и <a href="#anchor1">якорь</a></p>
<ul><li>Один<ul><li>Вложенный</li></ul></li><li>Два</li></ul>
<ol><li>Первый</li><li>Второй<ol style="list-style-type:lower-alpha"><li>a-пункт</li></ol></li></ol>
<ol start="5"><li>Пять</li></ol>
<table class="wt"><tbody><tr><th style="width:100px">A</th><td colspan="2" style="background-color:#ccffcc">B (span 2)</td></tr><tr><td rowspan="2">C (rowspan)</td><td>D</td><td>E</td></tr><tr><td>F</td><td style="vertical-align:middle">G</td></tr></tbody></table>
<p><img src="${PNG}" alt="тест" style="width:40px;height:60px"></p>
<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div>
<p>после разрыва <ins class="tc">вставка</ins><del class="tc">удалено</del></p>
<p><br></p>
<hr>
<p>Конец &nbsp;с&nbsp;неразрывным</p>
${saHTML(sa)}
<p style="margin:0">последний</p>`;
const root = dom.window.document.createElement("div"); root.innerHTML = html;
const { data, stats } = await writeDocxNative(root as any, { orientation: "landscape", margins: { top: 1134, right: 850, bottom: 1134, left: 1701 }, header: "Верхний колонтитул", footer: "Нижний колонтитул", title: "T" }, { smartArt: (el, pkg) => smartArtPart(el as any, pkg, 1) });
const zip = await JSZip.loadAsync(data);
const names = Object.keys(zip.files);
ok(["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml", "word/numbering.xml", "word/settings.xml", "word/media/image1.png", "word/header1.xml", "word/footer1.xml", "word/diagrams/data1.xml", "word/diagrams/drawing1.xml"].every((n) => names.includes(n)), "package parts present: " + names.join(","));
ok(!names.some((n) => n.includes("afchunk")), "no altChunk / mht parts: real WordprocessingML");
// every XML part must be well-formed
for (const n of names.filter((x) => /\.(xml|rels)$/.test(x))) { const d = new dom.window.DOMParser().parseFromString(await zip.file(n)!.async("string"), "application/xml"); ok(!d.getElementsByTagName("parsererror").length, `well-formed ${n}`); }
const doc = await zip.file("word/document.xml")!.async("string");
ok(/<w:pStyle w:val="Heading1"\/>/.test(doc), "h1 → pStyle Heading1");
ok(/<w:jc w:val="both"\/>/.test(doc) && /<w:ind w:left="600" w:hanging="300"\/>/.test(doc), "justify + left 40px=600tw + hanging 20px=300tw");
ok(/<w:spacing w:after="240" w:line="360" w:lineRule="auto"\/>/.test(doc), "spacing after 12pt, line 1.5");
ok(/<w:bidi\/>/.test(doc), "rtl → w:bidi");
ok(/<w:color w:val="FF0000"\/>/.test(doc) && /<w:highlight w:val="yellow"\/>/.test(doc) && /w:ascii="Georgia"/.test(doc) && /<w:sz w:val="36"\/>/.test(doc) && /<w:spacing w:val="30"\/>/.test(doc), "run colour / highlight / font / 18pt / letter-spacing 2px=30tw");
ok(/<w:vertAlign w:val="superscript"\/>/.test(doc) && /<w:vertAlign w:val="subscript"\/>/.test(doc) && /<w:strike\/>/.test(doc) && /<w:u w:val="single"\/>/.test(doc), "sup/sub/strike/underline");
ok(/<w:hyperlink r:id=/.test(doc) && /<w:hyperlink w:anchor="anchor1"/.test(doc), "external + internal hyperlinks");
const rels = await zip.file("word/_rels/document.xml.rels")!.async("string");
ok(rels.includes('Target="https://example.com/a?b=1&amp;c=2" TargetMode="External"'), "hyperlink relationship is external and escaped");
const numb = await zip.file("word/numbering.xml")!.async("string");
ok(/<w:numFmt w:val="bullet"\/>/.test(numb) && /<w:numFmt w:val="decimal"\/>/.test(numb) && /<w:startOverride w:val="5"\/>/.test(numb), "numbering.xml: bullet + decimal + startOverride 5");
ok(/<w:ilvl w:val="1"\/><w:numId w:val="1"\/>/.test(doc), "nested list item uses ilvl 1 of the same numId");
ok(/<w:gridSpan w:val="2"\/>/.test(doc) && /<w:vMerge w:val="restart"\/>/.test(doc) && /<w:vMerge\/>/.test(doc), "table gridSpan + vMerge restart/continue");
ok(/<w:drawing><wp:inline/.test(doc) && /<a:blip r:embed=/.test(doc), "image as DrawingML inline picture");
ok(/<w:br w:type="page"\/>/.test(doc), "page break");
ok(/<w:ins w:id=/.test(doc) && /<w:del w:id=/.test(doc) && /<w:delText/.test(doc), "tracked insert/delete");
ok(/<dgm:relIds/.test(doc), "SmartArt kept as DrawingML diagram reference");
ok(/w:orient="landscape"/.test(doc) && /w:left="1701"/.test(doc) && /<w:headerReference/.test(doc), "sectPr: landscape, margins, header reference");
console.log("writer stats", JSON.stringify(stats));

// ---------------- read back ----------------
const { loadSAFrag } = await import("../src/docx");
const back = await readDocxNative(data, { smartArt: async (frag, read, readPartRel, customModelB64) => { const m = await loadSAFrag(frag, read, readPartRel, customModelB64); return m ? saHTML(m) : null; } });
const rb = back.html;
ok(/<h1>Заголовок <em>один<\/em><\/h1>/.test(rb), "heading + inline italic restored: " + rb.slice(0, 120));
ok(/text-align:justify/.test(rb) && /margin-left:40px/.test(rb) && /text-indent:-20px/.test(rb) && /line-height:1.5/.test(rb), "paragraph formatting restored");
ok(/<strong>жирный<\/strong>/.test(rb) && /<u>подчёркнутый<\/u>/.test(rb) && /<s>зачёркнутый<\/s>/.test(rb) && /<sup>2<\/sup>/.test(rb) && /<sub>2<\/sub>/.test(rb), "character formatting restored");
ok(/color:#ff0000/.test(rb) && /background-color:#ffff00/.test(rb) && /font-family:'Georgia'/.test(rb) && /font-size:18pt/.test(rb) && /letter-spacing:2px/.test(rb), "run css restored");
ok(rb.includes("цветной &amp; \"особый\" &lt;тег&gt;"), "special characters survive escaping");
ok(/direction:rtl/.test(rb), "RTL restored");
ok(/<a href="https:\/\/example.com\/a\?b=1&amp;c=2">ссылка<\/a>/.test(rb) && /<a href="#anchor1">/.test(rb), "hyperlinks restored");
const d2 = new dom.window.DOMParser().parseFromString("<body>" + rb + "</body>", "text/html");
const uls = d2.querySelectorAll("ul"), ols = d2.querySelectorAll("ol");
ok(uls.length >= 1 && uls[0].querySelector("li > ul > li")?.textContent === "Вложенный", "nested bullet list structure restored");
ok(ols.length === 4 || ols.length === 3, "ordered lists restored (" + ols.length + ")");
ok(!!d2.querySelector('ol[style*="lower-alpha"] li') , "lower-alpha nested numbering restored");
ok(!!d2.querySelector('ol[start="5"]'), "start=5 restored");
const tb = d2.querySelector("table")!;
ok(!!tb && tb.querySelector("td[colspan='2']")?.getAttribute("style")?.includes("#ccffcc") === true, "table colspan + cell shading restored");
ok(tb.querySelector("td[rowspan='2']")?.textContent === "C (rowspan)", "table rowspan restored");
ok(tb.querySelectorAll("tr").length === 3 && tb.rows[1].cells.length === 3 - 0 - 0 || tb.rows[1].cells.length === 3, "row 2 cell structure");
const img = d2.querySelector("img");
ok(!!img && img.getAttribute("src")?.startsWith("data:image/png;base64,") === true && img.getAttribute("style")?.includes("width:40px") === true && img.getAttribute("alt") === "тест", "image restored with size + alt");
ok(!!d2.querySelector("div.pgbrk"), "page break restored");
{ const m = d2.querySelector(".smartart"); const j = m && JSON.parse(m.getAttribute("data-sa")!); ok(!!j && j.layout === "process1" && j.colors === "accent2_2" && j.style === "moderate" && j.nodes[0].text === "Шаг 1" && j.nodes[1].children[0].text === "подпункт" && j.nodes[0].fill === "#ff0000", "SmartArt round-trips through the native package (layout/colours/style/hierarchy/format)"); }
ok(!!d2.querySelector("ins.tc") && !!d2.querySelector("del.tc"), "tracked changes restored");
ok(back.page?.landscape === true && Math.abs((back.page?.margins?.l ?? 0) - 3) < 0.01, "page orientation + left margin 3cm restored");
// contract change: header/footer are now editor HTML (so that fields survive) — the text must still be identical
ok(back.header === "<p>Верхний колонтитул</p>" && back.footer === "<p>Нижний колонтитул</p>", "header/footer text restored (as HTML paragraphs)");
console.log(rb.match(/<table.*<\/table>/s)?.[0]); console.log(rb.match(/<ul>.*?<\/ol>/s)?.[0]); console.log("reader stats", JSON.stringify(back.stats));
console.log(`DOCX native round-trip: ${checks} checks, ${fail} failures`);
fs_dump: { const fs = await import("node:fs"); fs.mkdirSync("docs/qa-2026", { recursive: true }); fs.writeFileSync("docs/qa-2026/roundtrip-sample.docx", data); }
process.exit(fail ? 1 : 0);
