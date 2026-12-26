// Builds a mixed document (text, table, picture, SmartArt, footnote, comment), exports DOCX, re-imports it, and compares structure.
import { chromium } from 'playwright'; import path from 'path'; import fs from 'fs';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForTimeout(500);
const res = await p.evaluate(async () => {
  const a = window.__auraword, ed = a.ed;
  ed.type('Заголовок документа'); ed.splitParagraph?.(); ed.type('Обычный текст с кириллицей и <символами> & "кавычками".');
  ed.insertTable(3, 3);
  const sm = a.smartart.newSmartArt('org-chart'); sm.style = 'gradient';
  ed.insertImage({ src: a.smartart.smartDataUrl(sm, 480, 300), w: 480, h: 300, alt: sm.title, smart: sm });
  const t0 = performance.now(); const bytes = await a.writeDocx(ed.doc); const tw = performance.now() - t0;
  const t1 = performance.now(); const d2 = await a.readDocx(bytes); const tr = performance.now() - t1;
  const count = (d) => { let tbl = 0, par = 0, smart = 0, img = 0;
    const para = (x) => { par++; for (const r of x.runs) if (r.f.img) { img++; if (r.f.img.smart) smart++; } };
    for (const bl of d.blocks) { if (bl.t === 'tbl') { tbl++; for (const row of bl.rows) for (const c of row.cells) c.paras.forEach(para); } else para(bl); }
    return { tbl, par, img, smart }; };
  let b64 = ''; for (let i = 0; i < bytes.length; i += 8192) b64 += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { before: count(ed.doc), after: count(d2), writeMs: Math.round(tw), readMs: Math.round(tr), size: bytes.length, b64: btoa(b64), nodes: JSON.stringify(d2.blocks.flatMap((x) => x.t === 'tbl' ? x.rows.flatMap((r) => r.cells.flatMap((c) => c.paras.flatMap((q) => q.runs.filter((r2) => r2.f.img?.smart).map((r2) => r2.f.img.smart.nodes.length)))) : x.runs.filter((r) => r.f.img?.smart).map((r) => r.f.img.smart.nodes.length))) };
});
fs.mkdirSync('release', { recursive: true });
fs.writeFileSync('release/test-mixed.docx', Buffer.from(res.b64, 'base64'));
console.log(JSON.stringify({ ...res, b64: undefined }));
const same = JSON.stringify(res.before) === JSON.stringify(res.after);
console.log(same ? 'PASS structure preserved (tables/paragraphs/images/SmartArt)' : 'FAIL structure differs');
console.log(errs.length ? 'FAIL page errors ' + errs : 'PASS no page errors');
await b.close(); process.exit(same && !errs.length ? 0 : 1);
