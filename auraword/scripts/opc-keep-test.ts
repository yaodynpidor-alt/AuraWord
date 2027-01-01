// DOCX-001: parts AuraWord does not model must survive Open → Save, and everything that cannot survive must be REPORTED.  npx tsx scripts/opc-keep-test.ts
import { JSDOM } from "jsdom";
import JSZip from "jszip";
const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser; g.XMLSerializer = dom.window.XMLSerializer; g.document = dom.window.document; g.window = dom.window; g.HTMLElement = dom.window.HTMLElement;
const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
const { resolveTarget, describeLost } = await import("../src/opcKeep");
let fail = 0, checks = 0;
const ok = (c: boolean, m: string) => { checks++; console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };

ok(resolveTarget("word/", "../customXml/item1.xml") === "customXml/item1.xml", "resolveTarget ../");
ok(resolveTarget("word/", "theme/theme1.xml") === "word/theme/theme1.xml", "resolveTarget relative");
ok(resolveTarget("", "docProps/custom.xml") === "docProps/custom.xml", "resolveTarget root");
ok(resolveTarget("customXml/", "itemProps1.xml") === "customXml/itemProps1.xml", "resolveTarget sibling");

const mk = async () => {
  const w = document.createElement("div"); w.innerHTML = "<p>Привет, мир</p>";
  return (await writeDocxNative(w, { orientation: "portrait", margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 } })).data;
};
/* 1. take a package AuraWord wrote and graft Word-style extra parts onto it (a stand-in for a Word-authored file; NOT a real Word file) */
const src = await JSZip.loadAsync(await mk());
const RT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const THEME = '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme"><a:themeElements/></a:theme>';
const CUSTOMPROPS = '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties"><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="2" name="ProjectId"><vt:lpwstr xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">P-42</vt:lpwstr></property></Properties>';
const ITEM = '<root xmlns="urn:test"><v>bibliography-source</v></root>';
const PROPS = '<ds:datastoreItem xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml" ds:itemID="{11111111-2222-3333-4444-555555555555}"/>';
src.file("word/theme/theme1.xml", THEME);
src.file("docProps/custom.xml", CUSTOMPROPS);
src.file("customXml/item1.xml", ITEM);
src.file("customXml/itemProps1.xml", PROPS);
src.file("customXml/_rels/item1.xml.rels", `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RT}/customXmlProps" Target="itemProps1.xml"/></Relationships>`);
src.file("word/charts/chart1.xml", "<c:chartSpace xmlns:c='http://schemas.openxmlformats.org/drawingml/2006/chart'/>");
src.file("word/embeddings/oleObject1.bin", new Uint8Array([1, 2, 3]));
src.file("word/vbaProject.bin", new Uint8Array([9]));
let ct = await src.file("[Content_Types].xml")!.async("string");
ct = ct.replace("</Types>", '<Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/docProps/custom.xml" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/><Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/><Override PartName="/word/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>');
src.file("[Content_Types].xml", ct);
let dr = await src.file("word/_rels/document.xml.rels")!.async("string");
dr = dr.replace("</Relationships>", `<Relationship Id="rId901" Type="${RT}/theme" Target="theme/theme1.xml"/><Relationship Id="rId902" Type="${RT}/customXml" Target="../customXml/item1.xml"/></Relationships>`);
src.file("word/_rels/document.xml.rels", dr);
let rr = await src.file("_rels/.rels")!.async("string");
rr = rr.replace("</Relationships>", `<Relationship Id="rId77" Type="${RT}/custom-properties" Target="docProps/custom.xml"/></Relationships>`);
src.file("_rels/.rels", rr);
const input = await src.generateAsync({ type: "uint8array" });

/* 2. open */
const r = await readDocxNative(input);
ok(!!r.kept, "reader returns a preserved package");
const names = r.kept!.parts.map((p) => p.path).sort();
ok(["customXml/_rels/item1.xml.rels", "customXml/item1.xml", "customXml/itemProps1.xml", "docProps/custom.xml", "word/theme/theme1.xml"].every((n) => names.includes(n)), "preserved: theme, custom.xml, customXml item + props + its .rels (transitive) — " + names.join(", "));
ok(r.kept!.lost.some((l) => l.startsWith("word/charts/")), "chart reported as lost: " + r.kept!.lost.join(", "));
ok(r.kept!.lost.some((l) => l.startsWith("word/embeddings/")), "embedded object reported as lost");
ok(r.kept!.lost.some((l) => /vbaProject/.test(l)), "macro project reported as lost");
ok(!r.kept!.lost.some((l) => /theme|customXml|custom\.xml/.test(l)), "preserved parts are NOT reported as lost");
ok(/макрос/.test(describeLost(r.kept!.lost)) && /диаграмм/.test(describeLost(r.kept!.lost)), "user-facing summary names charts and macros: " + describeLost(r.kept!.lost));

/* 3. save again with the preserved package */
const w2 = document.createElement("div"); w2.innerHTML = "<p>Отредактированный текст</p>";
const out = await writeDocxNative(w2, { orientation: "portrait", margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 }, kept: r.kept });
ok(out.stats.keptParts === 4, "writer reports 4 preserved parts (theme, custom.xml, item1, itemProps1), got " + out.stats.keptParts);
const z = await JSZip.loadAsync(out.data);
ok((await z.file("word/theme/theme1.xml")?.async("string")) === THEME, "theme bytes identical");
ok((await z.file("docProps/custom.xml")?.async("string")) === CUSTOMPROPS, "custom properties bytes identical");
ok((await z.file("customXml/item1.xml")?.async("string")) === ITEM, "customXml item bytes identical");
ok((await z.file("customXml/itemProps1.xml")?.async("string")) === PROPS, "customXml props bytes identical");
ok(!!z.file("customXml/_rels/item1.xml.rels"), "customXml item relationships kept");
const ct2 = await z.file("[Content_Types].xml")!.async("string");
ok(/PartName="\/word\/theme\/theme1.xml" ContentType="application\/vnd.openxmlformats-officedocument.theme\+xml"/.test(ct2), "content type override: theme");
ok(/PartName="\/customXml\/itemProps1.xml" ContentType="application\/vnd.openxmlformats-officedocument.customXmlProperties\+xml"/.test(ct2), "content type override: customXml props");
ok(/PartName="\/docProps\/custom.xml"/.test(ct2), "content type override: custom.xml");
ok((ct2.match(/PartName="\/word\/theme\/theme1.xml"/g) ?? []).length === 1, "no duplicate content-type override");
const dr2 = await z.file("word/_rels/document.xml.rels")!.async("string");
ok(/Type="[^"]*\/theme" Target="theme\/theme1.xml"/.test(dr2), "document relationship → theme");
ok(/Type="[^"]*\/customXml" Target="\.\.\/customXml\/item1.xml"/.test(dr2), "document relationship → customXml (../ target)");
const root2 = await z.file("_rels/.rels")!.async("string");
ok(/Type="[^"]*\/custom-properties" Target="docProps\/custom.xml"/.test(root2), "root relationship → custom properties");
ok(!z.file("word/charts/chart1.xml") && !z.file("word/vbaProject.bin"), "lost parts are really absent (and were reported)");
/* every relationship target must exist (no dangling references = Word would call the file corrupt) */
let dangling = 0;
for (const [relsPath, base] of [["_rels/.rels", ""], ["word/_rels/document.xml.rels", "word/"]] as const) {
  const x = await z.file(relsPath)!.async("string");
  for (const m of x.matchAll(/<Relationship\b[^>]*>/g)) {
    if (/TargetMode="External"/.test(m[0])) continue;
    const t = /Target="([^"]*)"/.exec(m[0])![1];
    if (!z.file(resolveTarget(base, t))) { dangling++; console.log("dangling", relsPath, t); }
  }
}
ok(dangling === 0, "no dangling relationship targets");
const again = await readDocxNative(out.data);
ok(again.kept!.parts.some((p) => p.path === "customXml/item1.xml"), "second round: parts are still there (idempotent)");
ok(/Отредактированный текст/.test(again.html), "edited text round-trips");
/* a package WITHOUT preserved foreign parts only carries AuraWord's generated cross-platform fontTable.xml */
const plain = await readDocxNative(await mk());
const unexpectedKept = plain.kept!.parts.filter((p) => p.path !== "word/fontTable.xml");
ok(unexpectedKept.length === 0 && plain.kept!.lost.length === 0, "plain AuraWord package: nothing unexpected to keep, nothing lost");
console.log(fail ? `\n${fail} FAILED of ${checks}` : `\nALL PASSED (${checks} checks)`);
process.exit(fail ? 1 : 0);
