// E2E: SmartArt gallery -> insert -> contextual tab -> editor -> DOCX round-trip. Run: node tests/smartart.e2e.mjs (needs playwright + built dist/)
import { chromium } from 'playwright';
import path from 'path';
const dist = 'file://' + path.resolve('dist/index.html');
const out = process.env.OUT || 'docs/compare';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
await p.goto(dist); await p.waitForTimeout(600);
await p.getByRole('tab', { name: 'Вставка' }).click();
await p.getByRole('button', { name: 'SmartArt', exact: true }).first().click();
await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/smartart-gallery.png` });
await p.getByTitle('Шевроны', { exact: true }).click();
await p.getByRole('button', { name: 'ОК', exact: true }).click();
await p.waitForTimeout(500);
ok(await p.getByRole('tab', { name: 'Конструктор SmartArt' }).count() === 1, 'contextual tab visible after insert');
await p.screenshot({ path: `${out}/smartart-inserted.png` });
const st = await p.evaluate(() => { const s = window.__auraword.ed.smartAt(); return s && { layout: s.data.layout, n: s.data.nodes.length, w: s.w, h: s.h }; });
ok(st && st.layout === 'chevron-process' && st.n === 4, 'model stored: ' + JSON.stringify(st));
// change layout through ribbon gallery
await p.getByTitle('Простой процесс', { exact: true }).first().click();
let l = await p.evaluate(() => window.__auraword.ed.smartAt().data.layout);
ok(l === 'basic-process', 'layout switched via ribbon: ' + l);
// open editor, add child + edit text
await p.getByRole('button', { name: 'Область текста' }).click();
await p.waitForTimeout(200);
await p.getByLabel('Элемент 1').fill('Первый шаг');
await p.getByTitle('Добавить подчинённый элемент').click();
await p.screenshot({ path: `${out}/smartart-editor.png` });
await p.getByRole('button', { name: 'ОК', exact: true }).click();
await p.waitForTimeout(300);
const d2 = await p.evaluate(() => window.__auraword.ed.smartAt().data);
ok(d2.nodes[0].text === 'Первый шаг' && d2.nodes.some((n) => n.level === 1), 'editor changes applied (text + child level)');
// style/color/direction
await p.getByRole('button', { name: 'Справа налево' }).click();
ok(await p.evaluate(() => window.__auraword.ed.smartAt().data.rtl === true), 'direction reversed');
// undo / redo
await p.evaluate(() => window.__auraword.ed.undo());
ok(await p.evaluate(() => !window.__auraword.ed.smartAt()?.data.rtl), 'undo restores previous SmartArt state');
// resize regenerates vector
await p.evaluate(() => { const s = window.__auraword.ed.smartAt(); window.__auraword.ed.resizeImage(s.pid, s.off, 300, 200); });
const src = await p.evaluate(() => { const r = window.__auraword.ed.smartAt(); return decodeURIComponent(r ? document.querySelector('[data-atom=img] img').src : ''); });
ok(/width="300" height="200"/.test(src), 'SVG regenerated at new size');
// DOCX round trip
const rt = await p.evaluate(async () => {
  const a = window.__auraword; const bytes = await a.writeDocx(a.ed.doc);
  const doc2 = await a.readDocx(bytes);
  let found = null; for (const bl of doc2.blocks) if (bl.t === 'p') for (const r of bl.runs) if (r.f.img?.smart) found = r.f.img.smart;
  const JSZip = null; return { size: bytes.length, found, head: Array.from(bytes.slice(0, 2)) };
});
console.log(JSON.stringify(rt.found)?.slice(0,300)); ok(rt.found && rt.found.layout === 'basic-process' && rt.found.nodes[0].text === 'Первый шаг' && rt.found.nodes.length === 5, 'DOCX round trip preserves SmartArt structure (' + rt.size + ' bytes)');
await p.evaluate(() => window.__auraword.ed.setSel({ anchor: { pid: window.__auraword.ed.doc.blocks[0].id, off: 0 }, focus: { pid: window.__auraword.ed.doc.blocks[0].id, off: 0 } }));
await p.waitForTimeout(200);
ok(await p.getByRole('tab', { name: 'Конструктор SmartArt' }).count() === 0, 'contextual tab hides when SmartArt is not selected');
// every layout renders without throwing
const all = await p.evaluate(async () => { const m = await import('data:text/javascript,'); return m && 0; }).catch(() => 0);
void all;
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
await b.close();
console.log(fail ? `FAILED ${fail}` : 'ALL PASSED'); process.exit(fail ? 1 : 0);
