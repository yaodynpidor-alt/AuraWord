import { chromium } from 'playwright';
import path from 'path';
const url = 'file://' + path.resolve('dist/index.html') + '?e2e=1';
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true }); const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()); });
page.on('dialog', (d) => d.dismiss());
await page.goto(url); await page.waitForSelector('#editor');
const res = {}; const ok = (k, v) => { res[k] = v; console.log((v ? 'PASS ' : 'FAIL ') + k); };
await page.screenshot({ path: 'artifacts/ui/01-home-light.png' });
await page.click('#editor'); await page.keyboard.type('Привет, мир! Hello world.');
ok('typing ru/en', (await page.textContent('#editor .sec p')).includes('Привет, мир! Hello world.'));
await page.keyboard.press('Control+a'); await page.keyboard.press('Control+b');
ok('bold via Ctrl+B', await page.evaluate(() => [...document.querySelectorAll('#editor .sec p span, #editor .sec p b')].some((e) => parseInt(getComputedStyle(e).fontWeight) >= 600)));
ok('bold active state', await page.evaluate(() => window.__aw.getState().fmt.b === 1));
await page.keyboard.press('Control+z');
ok('undo bold', await page.evaluate(() => ![...document.querySelectorAll('#editor .sec p span, #editor .sec p b')].some((e) => parseInt(getComputedStyle(e).fontWeight) >= 600)));
await page.keyboard.press('Control+y');
ok('redo bold', await page.evaluate(() => [...document.querySelectorAll('#editor .sec p span, #editor .sec p b')].some((e) => parseInt(getComputedStyle(e).fontWeight) >= 600)));
// long document => pagination
await page.evaluate(() => { const E = window.__aw.E; E.tx(() => { const sec = document.querySelector('#editor .sec'); let h = ''; for (let i = 0; i < 90; i++) h += `<p data-style="Normal">Абзац ${i + 1}. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.</p>`; sec.insertAdjacentHTML('beforeend', h); }); });
await page.waitForTimeout(800);
const pages = await page.evaluate(() => window.__aw.getState().stats.pages); console.log('pages', pages); ok('pagination >1 page', pages > 3);
const geom = await page.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].map((e) => e.getBoundingClientRect()); const ps = [...document.querySelectorAll('#editor .sec > p')].map((p) => p.getBoundingClientRect()); const sh = s[0]; let bad = 0; ps.forEach((p) => { const k = s.findIndex((r) => p.top >= r.top - 1 && p.top < r.bottom); if (k < 0) bad++; else if (p.bottom > s[k].bottom - 96 + 2) bad++; }); return { sheets: s.length, w: sh.width, h: sh.height, bad, gap: s[1].top - s[0].bottom }; });
console.log(JSON.stringify(geom)); ok('A4 page 794x1123', Math.round(geom.w) === 794 && Math.round(geom.h) === 1123); ok('no block crosses page bottom margin', geom.bad === 0); ok('page gap 20', Math.round(geom.gap) === 20);
await page.screenshot({ path: 'artifacts/ui/02-multipage.png' });
// tabs
for (const t of ['Insert', 'Draw', 'Design', 'Layout', 'References', 'Mailings', 'Review', 'View', 'Help']) { await page.click(`.rtab:text-is("${t}")`); await page.screenshot({ path: `artifacts/ui/tab-${t.toLowerCase()}.png`, clip: { x: 0, y: 0, width: 1920, height: 200 } }); }
await page.click('.rtab:text-is("Home")');
// table
await page.evaluate(() => window.__aw.runCommand('insertTable', { r: 3, c: 3 })); await page.waitForTimeout(200);
ok('table inserted', await page.evaluate(() => !!document.querySelector('#editor table.tbl td')));
await page.waitForTimeout(300); ok('table context tab appears', await page.evaluate(() => [...document.querySelectorAll('.rtab.ctx')].some((e) => e.textContent.includes('Table Layout'))));
await page.screenshot({ path: 'artifacts/ui/03-table-context.png' });
await page.evaluate(() => window.__aw.runCommand('tblRowBelow')); ok('insert row', await page.evaluate(() => document.querySelectorAll('#editor table.tbl tr:not(.pgbreak)').length === 4));
// find
await page.evaluate(() => { window.__aw.setState({ find: { ...window.__aw.getState().find, q: 'Абзац 5' } }); });
// docx round trip through real save pipeline
const bytes = await page.evaluate(async () => { const u = await window.__aw.D.buildDocx(); return Array.from(u); });
ok('docx built', bytes.length > 2000 && bytes[0] === 0x50 && bytes[1] === 0x4b);
import('fs').then((fs) => fs.writeFileSync('artifacts/roundtrip.docx', Buffer.from(bytes)));
// open file via UI input path: use D.openBlob
await page.evaluate(async (arr) => { const f = new File([new Uint8Array(arr)], 'roundtrip.docx'); await window.__aw.D.openBlob(f); }, bytes); await page.waitForTimeout(700);
const after = await page.evaluate(() => ({ name: window.__aw.getState().doc.name, paras: document.querySelectorAll('#editor .sec p').length, tbl: document.querySelectorAll('#editor table.tbl').length, bold: !!document.querySelector('#editor span[style*="700"]'), pages: window.__aw.getState().stats.pages }));
console.log(JSON.stringify(after)); ok('reopen docx preserves text/table/bold', after.name === 'roundtrip.docx' && after.paras > 90 && after.tbl === 1 && after.bold);
// dark theme
await page.evaluate(() => window.__aw.runCommand('toggleTheme')); await page.waitForTimeout(200); await page.screenshot({ path: 'artifacts/ui/04-dark.png' });
await page.evaluate(() => window.__aw.runCommand('toggleTheme'));
// backstage
await page.click('.rtab.file'); await page.waitForTimeout(300); await page.screenshot({ path: 'artifacts/ui/05-backstage.png' }); await page.keyboard.press('Escape');
// dialogs
for (const d of ['fontDialog', 'paraDialog', 'pageDialog']) { await page.evaluate((c) => window.__aw.runCommand(c), d); await page.waitForTimeout(200); await page.screenshot({ path: `artifacts/ui/dlg-${d}.png` }); await page.keyboard.press('Escape'); }
// narrow widths
for (const w of [1366, 1024]) { await page.setViewportSize({ width: w, height: 768 }); await page.waitForTimeout(300); await page.screenshot({ path: `artifacts/ui/width-${w}.png` }); }
console.log('ERRORS', JSON.stringify(errors.slice(0, 10)));
console.log(JSON.stringify(res)); await b.close();
