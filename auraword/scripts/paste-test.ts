/* Automated tests for Word-compatible paste formatting (src/paste.ts). */
import { JSDOM } from "jsdom";
import assert from "node:assert/strict";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://auraword.local" });
(globalThis as Record<string, unknown>).window = dom.window;
(globalThis as Record<string, unknown>).document = dom.window.document;
(globalThis as Record<string, unknown>).DOMParser = dom.window.DOMParser;
(globalThis as Record<string, unknown>).localStorage = dom.window.localStorage;

import { DEFAULT_PASTE_PREFS, loadPastePrefs, savePastePrefs, transformPasteHtml } from "../src/paste";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed++;
  console.log("PASS", name);
}

const sample = `
  <h2 style="font-family:Comic Sans MS;color:#ff0000;font-size:28px;text-align:center">Заголовок</h2>
  <p style="font-family:Arial;color:#333;background:#ffff00">
    Обычный <span style="font-weight:700;color:#0000ff;font-size:19px">жирный</span>,
    <span style="font-style:italic;background:#00ff00">курсив</span>,
    <span style="text-decoration:underline;font-family:Times">подчёркнутый</span>,
    <span style="text-decoration:line-through">зачёркнутый</span>,
    <a href="https://example.com" style="color:purple">ссылка</a>
  </p>
  <ul style="margin-left:40px;color:red"><li>Пункт 1</li><li>Пункт 2</li></ul>
  <table style="border-collapse:collapse;font-family:Verdana;color:green;width:100%">
    <tr><td colspan="2" style="border:1px solid #000;background:#eee;vertical-align:middle">Ячейка</td></tr>
  </table>
  <p><img src="data:image/png;base64,AAAA" alt="pic" style="width:120px;height:60px;float:right;border:3px solid red"></p>
`;

check("keep mode preserves source HTML verbatim", () => {
  assert.equal(transformPasteHtml(sample, "keep"), sample);
});

check("merge mode promotes CSS bold/italic/underline/strike to semantic tags", () => {
  const out = transformPasteHtml(sample, "merge");
  assert.match(out, /<strong>жирный<\/strong>/);
  assert.match(out, /<em>курсив<\/em>/);
  assert.match(out, /<u>подчёркнутый<\/u>/);
  assert.match(out, /<s>зачёркнутый<\/s>/);
});

check("merge mode strips foreign font-family, font-size, color, background", () => {
  const out = transformPasteHtml(sample, "merge");
  assert.doesNotMatch(out, /Comic Sans|Arial|Verdana|Times|font-size|color:#|background:/i);
});

check("merge mode preserves heading, text-align, link, list, table geometry, colspan, image float", () => {
  const out = transformPasteHtml(sample, "merge");
  assert.match(out, /<h2 style="text-align:center">Заголовок<\/h2>/);
  assert.match(out, /<a href="https:\/\/example\.com">ссылка<\/a>/);
  assert.match(out, /<ul><li>Пункт 1<\/li><li>Пункт 2<\/li><\/ul>/);
  assert.match(out, /colspan="2"/);
  assert.match(out, /vertical-align:middle/);
  assert.match(out, /border:1px solid #000/);
  assert.match(out, /width:120px;height:60px;float:right/);
});

check("merge mode respects keepBulletsAndNumbers=false", () => {
  const out = transformPasteHtml(sample, "merge", { keepBulletsAndNumbers: false });
  assert.doesNotMatch(out, /<ul|<li/);
  assert.match(out, /<p>Пункт 1<\/p><p>Пункт 2<\/p>/);
});

check("dest mode strips all inline styles and classes while preserving structure and image dimensions", () => {
  const withCls = `<p class="MsoNormal" style="color:red"><font face="Calibri">Привет</font></p><img src="x" style="width:80px;height:40px;float:left">`;
  const out = transformPasteHtml(withCls, "dest");
  assert.equal(out, `<p>Привет</p><img src="x" style="width:80px;height:40px">`);
});

check("paste preferences persist via localStorage with safe validation", () => {
  savePastePrefs({ withinDoc: "merge", fromOtherApps: "dest", keepBulletsAndNumbers: false, showPasteOptionsButton: true });
  assert.deepEqual(loadPastePrefs(), { withinDoc: "merge", fromOtherApps: "dest", keepBulletsAndNumbers: false, showPasteOptionsButton: true });
  dom.window.localStorage.setItem("auraword.pastePrefs.v1", "{bad-json");
  assert.deepEqual(loadPastePrefs(), DEFAULT_PASTE_PREFS);
});

console.log(`ALL PASSED (${passed} checks)`);
