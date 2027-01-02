// Regression test: preserve word/stylesWithEffects.xml, word/comments*.xml, relationships, and content types across round-trips.
import { JSDOM } from "jsdom";
import JSZip from "jszip";

const dom = new JSDOM("<!doctype html><body></body>");
const g = globalThis as any;
g.DOMParser = dom.window.DOMParser;
g.XMLSerializer = dom.window.XMLSerializer;
g.document = dom.window.document;
g.window = dom.window;
g.HTMLElement = dom.window.HTMLElement;

const { writeDocxNative } = await import("../src/docxWrite");
const { readDocxNative } = await import("../src/docxRead");
const { resolveTarget } = await import("../src/opcKeep");

let fail = 0;
let checks = 0;
const ok = (c: boolean, m: string) => {
  checks++;
  console.log((c ? "PASS " : "FAIL ") + m);
  if (!c) fail++;
};

const RT_WML = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const RT_MS11 = "http://schemas.microsoft.com/office/2011/relationships";
const RT_MS16 = "http://schemas.microsoft.com/office/2016/09/relationships";
const RT_MS18 = "http://schemas.microsoft.com/office/2018/08/relationships";

const STYLES_WITH_EFFECTS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="EffectsTest"><w:name w:val="Effects Test"/></w:style></w:styles>';
const COMMENTS_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"><w:comment w:id="10" w:author="Ivan" w:date="2026-12-01T10:00:00Z" w:initials="I"><w:p w14:paraId="1A2B3C4D"><w:r><w:t>Unanchored or preserved comment</w:t></w:r></w:p></w:comment></w:comments>';
const COMMENTS_EXT_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w15:commentsEx xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"><w15:commentEx w15:paraId="1A2B3C4D" w15:done="0"/></w15:commentsEx>';
const COMMENTS_IDS_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w16cid:commentsIds xmlns:w16cid="http://schemas.microsoft.com/office/word/2016/wordml/cid"><w16cid:commentId w16cid:paraId="1A2B3C4D" w16cid:durableId="AAAABBBB"/></w16cid:commentsIds>';
const COMMENTS_EXTENSIBLE_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w16cex:commentsExtensible xmlns:w16cex="http://schemas.microsoft.com/office/word/2018/wordml/cex"><w16cex:commentExtensible w16cex:durableId="AAAABBBB" w16cex:dateUtc="2026-12-01T10:00:00Z"/></w16cex:commentsExtensible>';
const COMMENTS_LINK_TARGET = '<customCommentNote xmlns="urn:test">linked-data</customCommentNote>';

const checkPackageIntegrity = async (zip: JSZip, label: string) => {
  let dangling = 0;
  for (const [relsPath, base] of [
    ["_rels/.rels", ""],
    ["word/_rels/document.xml.rels", "word/"],
  ] as const) {
    const f = zip.file(relsPath);
    if (!f) continue;
    const x = await f.async("string");
    for (const m of x.matchAll(/<Relationship\b[^>]*>/g)) {
      if (/TargetMode="External"/i.test(m[0])) continue;
      const t = /Target="([^"]*)"/.exec(m[0])?.[1] ?? "";
      if (!zip.file(resolveTarget(base, t))) {
        dangling++;
        console.log("  dangling:", relsPath, "->", t);
      }
    }
  }
  ok(dangling === 0, `${label}: zero dangling relationships`);
  const ct = await zip.file("[Content_Types].xml")!.async("string");
  const partNames = [...ct.matchAll(/PartName="([^"]+)"/g)].map((m) => m[1]);
  ok(new Set(partNames).size === partNames.length, `${label}: zero duplicate Content_Types overrides`);
};

const makeSource = async (commentsTarget = "comments.xml", relsTarget = "word/_rels/comments.xml.rels") => {
  const w = document.createElement("div");
  w.innerHTML = "<p>Исходный документ с примечанием и стилями эффектов</p>";
  const base = (
    await writeDocxNative(w, {
      orientation: "portrait",
      margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
    })
  ).data;
  const z = await JSZip.loadAsync(base);
  z.file("word/stylesWithEffects.xml", STYLES_WITH_EFFECTS);
  z.file(`word/${commentsTarget}`, COMMENTS_XML);
  z.file("word/commentsExtended.xml", COMMENTS_EXT_XML);
  z.file("word/commentsIds.xml", COMMENTS_IDS_XML);
  z.file("word/commentsExtensible.xml", COMMENTS_EXTENSIBLE_XML);
  z.file("word/commentExtra.xml", COMMENTS_LINK_TARGET);
  z.file(
    relsTarget,
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdC1" Type="${RT_WML}/customXml" Target="commentExtra.xml"/></Relationships>`,
  );
  let ct = await z.file("[Content_Types].xml")!.async("string");
  ct = ct.replace(
    "</Types>",
    `<Override PartName="/word/stylesWithEffects.xml" ContentType="application/vnd.ms-word.stylesWithEffects+xml"/>` +
      `<Override PartName="/word/${commentsTarget}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>` +
      `<Override PartName="/word/commentsExtended.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml"/>` +
      `<Override PartName="/word/commentsIds.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsIds+xml"/>` +
      `<Override PartName="/word/commentsExtensible.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtensible+xml"/>` +
      `</Types>`,
  );
  z.file("[Content_Types].xml", ct);
  let dr = await z.file("word/_rels/document.xml.rels")!.async("string");
  dr = dr.replace(
    "</Relationships>",
    `<Relationship Id="rIdSWE" Type="http://schemas.microsoft.com/office/2007/relationships/stylesWithEffects" Target="stylesWithEffects.xml"/>` +
      `<Relationship Id="rIdCM" Type="${RT_WML}/comments" Target="${commentsTarget}"/>` +
      `<Relationship Id="rIdCME" Type="${RT_MS11}/commentsExtended" Target="commentsExtended.xml"/>` +
      `<Relationship Id="rIdCMI" Type="${RT_MS16}/commentsIds" Target="commentsIds.xml"/>` +
      `<Relationship Id="rIdCMX" Type="${RT_MS18}/commentsExtensible" Target="commentsExtensible.xml"/>` +
      `</Relationships>`,
  );
  z.file("word/_rels/document.xml.rels", dr);
  return z.generateAsync({ type: "uint8array" });
};

// 1. Open -> edit body -> save WITHOUT regenerating comments (unanchored / untouched source comments preserved verbatim)
{
  const srcBytes = await makeSource();
  const r1 = await readDocxNative(srcBytes);
  const keptPaths = r1.kept!.parts.map((p) => p.path);
  for (const req of [
    "word/stylesWithEffects.xml",
    "word/comments.xml",
    "word/commentsExtended.xml",
    "word/commentsIds.xml",
    "word/commentsExtensible.xml",
    "word/_rels/comments.xml.rels",
    "word/commentExtra.xml",
  ]) {
    ok(keptPaths.includes(req), `open keeps ${req}`);
  }
  ok(!r1.kept!.lost.some((l) => /stylesWithEffects|comments/i.test(l)), "lost list does not report stylesWithEffects or comments*");
  ok((r1.comments?.length ?? 0) === 1 && r1.comments![0].text.includes("Unanchored"), "reader parsed comment from word/comments.xml");

  const edited = document.createElement("div");
  edited.innerHTML = "<p>Отредактированный абзац (раунд 1)</p>";
  const out1 = await writeDocxNative(edited, {
    orientation: "portrait",
    margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
    kept: r1.kept,
    comments: [],
    clearSourceComments: false,
  });
  ok(out1.stats.ledgerLost === 0, `round 1 ledgerLost === 0 (got ${out1.stats.ledgerLost})`);
  const z1 = await JSZip.loadAsync(out1.data);
  ok((await z1.file("word/stylesWithEffects.xml")?.async("string")) === STYLES_WITH_EFFECTS, "round 1 stylesWithEffects.xml byte-identical");
  ok((await z1.file("word/comments.xml")?.async("string")) === COMMENTS_XML, "round 1 comments.xml byte-identical");
  ok((await z1.file("word/commentsExtended.xml")?.async("string")) === COMMENTS_EXT_XML, "round 1 commentsExtended.xml byte-identical");
  ok((await z1.file("word/commentsIds.xml")?.async("string")) === COMMENTS_IDS_XML, "round 1 commentsIds.xml byte-identical");
  ok((await z1.file("word/commentsExtensible.xml")?.async("string")) === COMMENTS_EXTENSIBLE_XML, "round 1 commentsExtensible.xml byte-identical");
  ok((await z1.file("word/commentExtra.xml")?.async("string")) === COMMENTS_LINK_TARGET, "round 1 transitive commentExtra.xml byte-identical");
  const ct1 = await z1.file("[Content_Types].xml")!.async("string");
  ok(ct1.includes("application/vnd.ms-word.stylesWithEffects+xml"), "round 1 Content_Types has stylesWithEffects override");
  ok(ct1.includes("commentsIds+xml") && ct1.includes("commentsExtensible+xml"), "round 1 Content_Types has commentsIds & commentsExtensible overrides");
  const dr1 = await z1.file("word/_rels/document.xml.rels")!.async("string");
  ok(/stylesWithEffects/.test(dr1) && /commentsExtended/.test(dr1) && /commentsIds/.test(dr1) && /commentsExtensible/.test(dr1), "round 1 document.xml.rels keeps all relationships");
  await checkPackageIntegrity(z1, "round 1");

  // Round 2 idempotency
  const r2 = await readDocxNative(out1.data);
  const edited2 = document.createElement("div");
  edited2.innerHTML = "<p>Отредактированный абзац (раунд 2)</p>";
  const out2 = await writeDocxNative(edited2, {
    orientation: "portrait",
    margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
    kept: r2.kept,
    comments: [],
    clearSourceComments: false,
  });
  ok(out2.stats.ledgerLost === 0, `round 2 ledgerLost === 0 (got ${out2.stats.ledgerLost})`);
  const z2 = await JSZip.loadAsync(out2.data);
  ok((await z2.file("word/stylesWithEffects.xml")?.async("string")) === STYLES_WITH_EFFECTS, "round 2 stylesWithEffects.xml still byte-identical");
  ok((await z2.file("word/comments.xml")?.async("string")) === COMMENTS_XML, "round 2 comments.xml still byte-identical");
  ok((await z2.file("word/commentsIds.xml")?.async("string")) === COMMENTS_IDS_XML, "round 2 commentsIds.xml still byte-identical");
  ok((await z2.file("word/commentsExtensible.xml")?.async("string")) === COMMENTS_EXTENSIBLE_XML, "round 2 commentsExtensible.xml still byte-identical");
  await checkPackageIntegrity(z2, "round 2");
}

// 2. Non-default comment part name resolved via document.xml.rels (word/comments2.xml)
{
  const srcBytes = await makeSource("comments2.xml", "word/_rels/comments2.xml.rels");
  const r = await readDocxNative(srcBytes);
  ok((r.comments?.length ?? 0) === 1 && r.comments![0].author === "Ivan", "reader resolves non-default comments2.xml via document.xml.rels");
  const w = document.createElement("div");
  w.innerHTML = "<p>Сохраняем comments2.xml</p>";
  const out = await writeDocxNative(w, {
    orientation: "portrait",
    margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
    kept: r.kept,
  });
  const z = await JSZip.loadAsync(out.data);
  ok((await z.file("word/comments2.xml")?.async("string")) === COMMENTS_XML, "comments2.xml preserved verbatim");
  await checkPackageIntegrity(z, "comments2");
}

// 3. Regenerating comments.xml with an edited comment keeps stylesWithEffects/commentsIds/commentsExtensible and drops stale comments.xml.rels
{
  const srcBytes = await makeSource();
  const r = await readDocxNative(srcBytes);
  const w = document.createElement("div");
  w.innerHTML = '<p>Текст <span class="cm" data-cid="c1">фрагмент</span></p>';
  const out = await writeDocxNative(w, {
    orientation: "portrait",
    margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
    kept: r.kept,
    comments: [{ id: "c1", text: "Новое примечание", author: "Anna", initials: "A", quote: "фрагмент", time: "now", iso: "2026-12-02T12:00:00Z", replies: [] }],
  });
  const z = await JSZip.loadAsync(out.data);
  const cm = await z.file("word/comments.xml")!.async("string");
  ok(cm.includes("Новое примечание"), "regenerated comments.xml contains edited comment");
  ok((await z.file("word/stylesWithEffects.xml")?.async("string")) === STYLES_WITH_EFFECTS, "stylesWithEffects.xml kept when comments regenerated");
  ok((await z.file("word/commentsIds.xml")?.async("string")) === COMMENTS_IDS_XML, "commentsIds.xml kept when comments regenerated");
  ok((await z.file("word/commentsExtensible.xml")?.async("string")) === COMMENTS_EXTENSIBLE_XML, "commentsExtensible.xml kept when comments regenerated");
  ok(!z.file("word/_rels/comments.xml.rels"), "stale comments.xml.rels NOT carried over regenerated comments.xml");
  await checkPackageIntegrity(z, "regenerated comments");
}

// 4. Explicit deletion of all comments removes comments*.xml cleanly while keeping stylesWithEffects.xml
{
  const srcBytes = await makeSource();
  const r = await readDocxNative(srcBytes);
  const w = document.createElement("div");
  w.innerHTML = "<p>Все примечания удалены пользователем</p>";
  const out = await writeDocxNative(w, {
    orientation: "portrait",
    margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
    kept: r.kept,
    comments: [],
    clearSourceComments: true,
  });
  ok(out.stats.ledgerLost === 0, `clearSourceComments ledgerLost === 0 (got ${out.stats.ledgerLost})`);
  const z = await JSZip.loadAsync(out.data);
  ok(!z.file("word/comments.xml") && !z.file("word/commentsExtended.xml") && !z.file("word/commentsIds.xml") && !z.file("word/commentsExtensible.xml"), "clearSourceComments removes all comments*.xml parts");
  ok(!z.file("word/_rels/comments.xml.rels"), "clearSourceComments removes comments.xml.rels");
  ok((await z.file("word/stylesWithEffects.xml")?.async("string")) === STYLES_WITH_EFFECTS, "clearSourceComments keeps stylesWithEffects.xml intact");
  await checkPackageIntegrity(z, "clearSourceComments");
}

console.log(fail ? `\n${fail} FAILED of ${checks}` : `\nALL PASSED (${checks} checks)`);
process.exit(fail ? 1 : 0);
