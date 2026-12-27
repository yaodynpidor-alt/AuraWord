// Character / paragraph formatting round-trip (Font + Paragraph dialog properties).  npx tsx scripts/docx-format-test.ts
import { JSDOM } from "jsdom";
import JSZip from "jszip";
const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser; g.XMLSerializer = dom.window.XMLSerializer; g.document = dom.window.document; g.window = dom.window; g.HTMLElement = dom.window.HTMLElement;
const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
let fail = 0, checks = 0;
const ok = (c: boolean, m: string) => { checks++; if (!c) { fail++; console.log("FAIL", m); } };
const html = `
<p id="a"><span data-ul="double" data-ulc="#ff0000" style="text-decoration-line:underline;text-decoration-style:double;text-decoration-color:#ff0000">двойное красное</span></p>
<p id="b"><span data-ul="wave" style="text-decoration-line:underline;text-decoration-style:wavy">волна</span> <span data-ul="dotted">точки</span> <span data-ul="thick">толстое</span></p>
<p id="c"><span data-dstrike="1" style="text-decoration-line:line-through;text-decoration-style:double">двойное зачёркивание</span></p>
<p id="d"><span style="vertical-align:3pt">выше</span> <span style="vertical-align:-2pt">ниже</span> <span style="letter-spacing:2pt">разрежено</span> <span style="text-transform:uppercase">прописные</span> <span style="font-variant:small-caps">капитель</span></p>
<p id="e"><span data-vanish="1">скрытый</span> <span data-fx="shadow">тень</span> <span data-fx="outline">контур</span> <span data-fx="emboss">рельеф</span> <span data-fx="imprint">гравировка</span></p>
<p id="f" data-lh-rule="atLeast" style="line-height:18pt;break-before:page;break-after:avoid;break-inside:avoid;text-indent:-28px;margin-left:56px" data-widow="0">абзац: минимум 18пт</p>
<p id="g" style="line-height:20pt">точно 20пт</p>`;
const root = dom.window.document.createElement("div"); root.innerHTML = html;
const { data } = await writeDocxNative(root as any, { orientation: "portrait", margins: { top: 1134, right: 850, bottom: 1134, left: 1701 } });
const zip = await JSZip.loadAsync(data);
const x = await zip.file("word/document.xml")!.async("string");
ok(x.includes('<w:u w:val="double" w:color="FF0000"/>'), "underline style + colour written");
ok(x.includes('<w:u w:val="wave"/>') && x.includes('<w:u w:val="dotted"/>') && x.includes('<w:u w:val="thick"/>'), "wave / dotted / thick underline written");
ok(x.includes("<w:dstrike/>") && !/<w:dstrike\/><w:strike\/>|<w:strike\/><w:dstrike\/>/.test(x), "double strike written (without duplicate w:strike)");
ok(x.includes('<w:position w:val="6"/>') && x.includes('<w:position w:val="-4"/>'), "baseline position +3pt/-2pt written in half-points");
ok(x.includes('<w:spacing w:val="40"/>') && x.includes("<w:caps/>") && x.includes("<w:smallCaps/>"), "character spacing / caps / small caps written");
ok(x.includes("<w:vanish/>") && x.includes("<w:shadow/>") && x.includes("<w:outline/>") && x.includes("<w:emboss/>") && x.includes("<w:imprint/>"), "hidden + 4 text effects written");
ok(x.includes('w:lineRule="atLeast"') && x.includes('w:lineRule="exact"'), "line spacing rules atLeast / exact written");
ok(x.includes("<w:pageBreakBefore/>") && x.includes("<w:keepNext/>") && x.includes("<w:keepLines/>") && x.includes('<w:widowControl w:val="0"/>'), "pagination properties written");
const back = await readDocxNative(data);
const d = new dom.window.DOMParser().parseFromString("<body>" + back.html + "</body>", "text/html");
const q = (t: string) => Array.from(d.querySelectorAll("span")).find((e) => e.textContent === t) as HTMLElement | undefined;
ok(q("двойное красное")?.getAttribute("data-ul") === "double" && q("двойное красное")?.getAttribute("data-ulc") === "#ff0000", "double red underline restored");
ok(q("волна")?.getAttribute("data-ul") === "wave" && q("точки")?.getAttribute("data-ul") === "dotted" && q("толстое")?.getAttribute("data-ul") === "thick", "underline styles restored");
ok(q("двойное зачёркивание")?.getAttribute("data-dstrike") === "1", "double strike restored");
ok(/vertical-align:3pt/.test(q("выше")?.getAttribute("style") ?? "") && /vertical-align:-2pt/.test(q("ниже")?.getAttribute("style") ?? ""), "baseline shift restored");
ok(q("скрытый")?.getAttribute("data-vanish") === "1", "hidden text restored as data-vanish (still visible/editable)");
ok(["shadow", "outline", "emboss", "imprint"].every((f, i) => q(["тень", "контур", "рельеф", "гравировка"][i])?.getAttribute("data-fx") === f), "text effects restored");
const pf = Array.from(d.querySelectorAll("p")).find((p) => p.textContent?.startsWith("абзац")) as HTMLElement;
ok(pf?.getAttribute("data-lh-rule") === "atLeast" && pf.getAttribute("data-widow") === "0", "atLeast rule + widow control restored");
ok(/break-before:\s*page/.test(pf?.getAttribute("style") ?? "") && /break-inside:\s*avoid/.test(pf?.getAttribute("style") ?? "") && /break-after:\s*avoid/.test(pf?.getAttribute("style") ?? ""), "pagination CSS restored");
const pg = Array.from(d.querySelectorAll("p")).find((p) => p.textContent === "точно 20пт") as HTMLElement;
ok(!pg?.getAttribute("data-lh-rule"), "exact line spacing keeps no atLeast flag");
// second write → read must be stable
const root2 = dom.window.document.createElement("div"); root2.innerHTML = back.html;
const again = await writeDocxNative(root2 as any, { orientation: "portrait", margins: { top: 1134, right: 850, bottom: 1134, left: 1701 } });
const x2 = await (await JSZip.loadAsync(again.data)).file("word/document.xml")!.async("string");
ok(x2.includes('<w:u w:val="double" w:color="FF0000"/>') && x2.includes("<w:dstrike/>") && x2.includes("<w:vanish/>") && x2.includes('w:lineRule="atLeast"') && x2.includes('<w:position w:val="6"/>'), "second export keeps all formatting (stable round-trip)");
{ const fs = await import("node:fs"); fs.mkdirSync("docs/qa-2026", { recursive: true }); fs.writeFileSync("docs/qa-2026/format-sample.docx", data); }
console.log(`DOCX formatting test: ${checks} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
