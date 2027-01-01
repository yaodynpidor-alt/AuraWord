// Real footnotes / endnotes: AuraWord model → footnotes.xml / endnotes.xml → AuraWord model.   npx tsx scripts/notes-test.ts
import { JSDOM } from "jsdom";
import JSZip from "jszip";
const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser; g.XMLSerializer = dom.window.XMLSerializer; g.document = dom.window.document; g.window = dom.window; g.HTMLElement = dom.window.HTMLElement;
const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
let fail = 0;
const ok = (c: boolean, m: string, info = "") => { console.log((c ? "PASS " : "FAIL ") + m + (c ? "" : "  " + info)); if (!c) fail++; };
const root = document.createElement("div");
root.innerHTML = `<p>Первый<sup class="fnref" data-n="1">1</sup> и второй<sup class="fnref" data-n="2">2</sup> абзац, концевая<sup class="enref" data-n="1">i</sup>.</p><p>Конец</p>
<div class="fn-area"><hr><p class="note-item"><sup>1</sup> Текст <b>первой</b> сноски &amp; символ</p><p class="note-item"><sup>2</sup> Вторая</p></div>
<div class="en-area"><p class="note-head">Концевые сноски</p><p class="note-item"><sup>i</sup> Концевая заметка</p></div>`;
const r = await writeDocxNative(root, { orientation: "portrait", margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 }, title: "t" });
const z = await JSZip.loadAsync(r.data);
const fn = await z.file("word/footnotes.xml")?.async("string"), en = await z.file("word/endnotes.xml")?.async("string");
const doc = await z.file("word/document.xml")!.async("string"), ct = await z.file("[Content_Types].xml")!.async("string"), rels = await z.file("word/_rels/document.xml.rels")!.async("string"), st = await z.file("word/settings.xml")!.async("string");
ok(!!fn && !!en, "footnotes.xml and endnotes.xml are real package parts");
ok((doc.match(/<w:footnoteReference w:id="\d+"\/>/g) || []).length === 2 && (doc.match(/<w:endnoteReference w:id="1"\/>/g) || []).length === 1, "document.xml contains w:footnoteReference / w:endnoteReference");
ok(/w:type="separator" w:id="-1"/.test(fn!) && /w:type="continuationSeparator" w:id="0"/.test(fn!), "separator notes present (required by Word)");
ok(/<w:footnote w:id="1">.*<w:footnoteRef\/>.*первой.*<\/w:footnote>/s.test(fn!) && /&amp; символ/.test(fn!), "footnote text + w:footnoteRef");
ok(/<w:b\/>/.test(fn!), "formatting inside a footnote is kept");
ok(!/Концевые сноски/.test(doc) && !/Вторая/.test(doc), "note areas are not duplicated into the body");
ok(/footnotes\+xml/.test(ct) && /endnotes\+xml/.test(ct) && /relationships\/footnotes"/.test(rels) && /relationships\/endnotes"/.test(rels), "content types + relationships registered");
ok(/<w:footnotePr><w:footnote w:id="-1"\/><w:footnote w:id="0"\/><\/w:footnotePr>/.test(st) && /<w:endnotePr>/.test(st), "settings.xml references separator notes");
ok(r.stats.notes === 3, "3 notes counted", String(r.stats.notes));
const back = await readDocxNative(r.data.buffer.slice(r.data.byteOffset, r.data.byteOffset + r.data.byteLength) as ArrayBuffer, {});
const d = new DOMParser().parseFromString("<body>" + back.html + "</body>", "text/html");
ok(d.querySelectorAll("sup.fnref").length === 2 && d.querySelectorAll("sup.enref").length === 1, "references read back", back.html);
const items = Array.from(d.querySelectorAll(".fn-area p.note-item")).map((x) => x.textContent!.trim());
ok(items.length === 2 && /первой сноски & символ/.test(items[0]) && /Вторая/.test(items[1]), "footnote texts read back in order", JSON.stringify(items));
ok(/Концевая заметка/.test(d.querySelector(".en-area p.note-item")?.textContent ?? ""), "endnote text read back");
ok(!!d.querySelector(".fn-area p.note-item b, .fn-area p.note-item strong"), "bold inside note read back");
// second generation is stable
const r2 = await writeDocxNative(d.body as unknown as HTMLElement, { orientation: "portrait", margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 }, title: "t" });
const z2 = await JSZip.loadAsync(r2.data);
ok((await z2.file("word/footnotes.xml")!.async("string")).match(/<w:footnote w:id=/g)!.length === 2, "re-export keeps 2 footnotes (round-trip stable)");
// Word-authored: reference to a missing note id must not crash and is reported as unsupported
console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED");
process.exit(fail ? 1 : 0);
