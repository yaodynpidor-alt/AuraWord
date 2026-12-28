// DOCX-002: comments are real WordprocessingML comments (comments.xml + ranges + threads via commentsExtended).  npx tsx scripts/comments-test.ts
import { JSDOM } from "jsdom";
import JSZip from "jszip";
const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser; g.XMLSerializer = dom.window.XMLSerializer; g.document = dom.window.document; g.window = dom.window; g.HTMLElement = dom.window.HTMLElement;
const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
let fail = 0, checks = 0;
const ok = (c: boolean, m: string) => { checks++; console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };
const O = { orientation: "portrait" as const, margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 } };

const comments = [
  { id: "c1", text: "Проверьте цифру\nвторая строка", quote: "важное слово", author: "Анна Иванова", time: "", iso: "2026-03-01T10:15:00Z", resolved: false, replies: [{ text: "Исправлено", time: "", author: "Пётр", iso: "2026-03-01T11:00:00Z" }] },
  { id: "c2", text: "Сделано <b> & \"quotes\"", quote: "второй", author: "Anna", time: "", iso: "2026-03-02T09:00:00Z", resolved: true, replies: [] },
  { id: "c3", text: "осиротевший (в тексте нет якоря)", quote: "", author: "X", time: "", replies: [] },
];
const w = document.createElement("div");
w.innerHTML = '<p>Начало <span class="cm" data-cid="c1">важное <b>слово</b></span> конец.</p><p><span class="cm" data-cid="c2">второй</span> абзац</p>';
const out = await writeDocxNative(w, { ...O, comments });
const z = await JSZip.loadAsync(out.data);
const cx = await z.file("word/comments.xml")?.async("string");
const ex = await z.file("word/commentsExtended.xml")?.async("string");
const dx = (await z.file("word/document.xml")!.async("string"));
ok(!!cx, "word/comments.xml is written");
ok(!!ex, "word/commentsExtended.xml is written");
ok((cx!.match(/<w:comment /g) ?? []).length === 3, "3 w:comment entries (2 comments + 1 reply); the orphan without an anchor is NOT written");
ok(/w:author="Анна Иванова"[^>]*w:date="2026-03-01T10:15:00Z" w:initials="АИ"/.test(cx!), "author / ISO date / initials");
ok(/w:author="Пётр"/.test(cx!), "reply keeps its own author");
ok(/Сделано &lt;b&gt; &amp; &quot;quotes&quot;/.test(cx!), "text is XML-escaped");
ok(/Проверьте цифру<\/w:t><\/w:r><\/w:p><w:p [^>]*><w:r><w:t[^>]*>вторая строка/.test(cx!) || /<w:p>.*Проверьте цифру.*<\/w:p><w:p w14:paraId/.test(cx!), "multi-line comment text → several paragraphs");
ok(/<w:commentRangeStart w:id="0"\/><w:commentRangeStart w:id="1"\/>/.test(dx), "range start for comment AND its reply at the same place");
ok(/<w:commentRangeEnd w:id="0"\/><w:commentRangeEnd w:id="1"\/><w:r><w:commentReference w:id="0"\/><\/w:r><w:r><w:commentReference w:id="1"\/><\/w:r>/.test(dx), "range end + commentReference runs");
ok(/<w:commentRangeStart w:id="2"\/>.*второй.*<w:commentRangeEnd w:id="2"\/>/.test(dx), "second comment range");
ok(/w15:paraIdParent="10000000"/.test(ex!), "reply is threaded to its parent (paraIdParent)");
ok(/w15:done="1"/.test(ex!) && /w15:done="0"/.test(ex!), "resolved state (w15:done)");
ok(out.stats.comments === 2, "stats.comments = 2");
const ct = await z.file("[Content_Types].xml")!.async("string"), rl = await z.file("word/_rels/document.xml.rels")!.async("string");
ok(/comments\+xml/.test(ct) && /commentsExtended\+xml/.test(ct), "content types registered");
ok(/relationships\/comments" Target="comments.xml"/.test(rl) && /2011\/relationships\/commentsExtended/.test(rl), "document relationships registered");
for (const [n, x] of [["comments.xml", cx!], ["commentsExtended.xml", ex!], ["document.xml", dx]] as const) {
  const d = new DOMParser().parseFromString(x, "application/xml");
  ok(!d.getElementsByTagName("parsererror").length, n + " is well-formed XML");
}

/* ---- read back ---- */
const back = await readDocxNative(out.data);
ok(back.comments?.length === 2, "import: 2 top-level comments (reply is attached to its parent), got " + back.comments?.length);
const c1 = back.comments?.find((c) => c.text.startsWith("Проверьте"));
ok(!!c1 && c1.author === "Анна Иванова" && c1.iso === "2026-03-01T10:15:00Z", "import: author + date");
ok(c1?.replies.length === 1 && c1.replies[0].text === "Исправлено" && c1.replies[0].author === "Пётр", "import: reply thread restored");
ok(c1?.text === "Проверьте цифру\nвторая строка", "import: multi-paragraph text");
ok(c1?.quote === "важное слово", "import: quoted (anchored) text = " + JSON.stringify(c1?.quote));
ok(back.comments?.find((c) => c.text.startsWith("Сделано"))?.resolved === true, "import: resolved flag");
ok(new RegExp(`<span class="cm" data-cid="${c1!.id}">важное <strong>слово</strong></span>`).test(back.html) || new RegExp(`<span class="cm" data-cid="${c1!.id}">важное <b>слово</b></span>`).test(back.html), "import: anchor span wraps the formatted range: " + back.html.slice(0, 200));
ok(back.stats.unsupported === 0, "import: commentReference no longer counted as unsupported");
/* ---- second generation is stable ---- */
const w2 = document.createElement("div"); w2.innerHTML = back.html;
const out2 = await writeDocxNative(w2, { ...O, comments: back.comments });
const back2 = await readDocxNative(out2.data);
ok(back2.comments?.length === 2 && back2.comments.find((c) => c.text.startsWith("Проверьте"))?.replies.length === 1, "re-export → re-import is stable");

/* ---- Word-authored style: no commentsExtended (Word 2007): all comments are top-level ---- */
const legacy = await JSZip.loadAsync(out.data);
legacy.remove("word/commentsExtended.xml");
let c = await legacy.file("[Content_Types].xml")!.async("string"); c = c.replace(/<Override PartName="\/word\/commentsExtended.xml"[^>]*\/>/, ""); legacy.file("[Content_Types].xml", c);
let r = await legacy.file("word/_rels/document.xml.rels")!.async("string"); r = r.replace(/<Relationship [^>]*commentsExtended[^>]*\/>/, ""); legacy.file("word/_rels/document.xml.rels", r);
const l = await readDocxNative(await legacy.generateAsync({ type: "uint8array" }));
ok(l.comments?.length === 3, "no commentsExtended: every comment is shown as its own top-level comment (3), got " + l.comments?.length);
/* ---- no comments → no parts ---- */
const w3 = document.createElement("div"); w3.innerHTML = "<p>без примечаний</p>";
const z3 = await JSZip.loadAsync((await writeDocxNative(w3, O)).data);
ok(!z3.file("word/comments.xml") && !z3.file("word/commentsExtended.xml"), "documents without comments get no comments parts");
console.log(fail ? `\n${fail} FAILED of ${checks}` : `\nALL PASSED (${checks} checks)`);
process.exit(fail ? 1 : 0);
