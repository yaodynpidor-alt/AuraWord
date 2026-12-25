import { chromium } from 'playwright';
import path from 'path';
const url = 'file://' + path.resolve('dist/index.html') + '?e2e=1';
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => d.dismiss());
await page.goto(url); await page.waitForSelector('#editor');
let fail = 0; const ok = (k, v) => { if (!v) fail++; console.log((v ? 'PASS ' : 'FAIL ') + k); };
const run = (c, a) => page.evaluate(([c, a]) => window.__aw.runCommand(c, a), [c, a]);
const H = () => page.evaluate(() => window.__aw.E.cleanHtml());
await page.click('#editor');
// headings + TOC
await page.evaluate(() => window.__aw.E.tx(() => { document.querySelector('#editor .sec').innerHTML = '<p data-style="Heading1">Введение</p><p data-style="Normal">Текст</p><p class="pbp" data-style="Normal"><span class="pbk" contenteditable="false"></span></p><p data-style="Heading1">Глава 2</p><p data-style="Heading2">Раздел 2.1</p><p data-style="Normal">Конец</p>'; }));
await page.waitForTimeout(400); await run('toc', 3); await page.waitForTimeout(800);
let h = await H(); ok('TOC created with 3 entries', (h.match(/data-style="TOC\d"/g) || []).length === 3);
ok('TOC page numbers (Глава 2 on page 2)', /Глава 2<\/a><span class="tl"><\/span><span class="pn">2<\/span>/.test(await H()));
ok('page break creates page 2', await page.evaluate(() => window.__aw.getState().stats.pages >= 2));
// footnote
await page.evaluate(() => { const p = [...document.querySelectorAll('#editor p')].find((x) => x.textContent === 'Текст'); const r = document.createRange(); r.setStart(p.firstChild, 5); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); });
await run('insertFootnote'); await page.waitForTimeout(300); h = await H(); ok('footnote ref + note source', h.includes('class="fnref"') && h.includes('class="note-src"'));
// comment
await page.evaluate(() => { const p = [...document.querySelectorAll('#editor p')].find((x) => x.textContent.startsWith('Конец')); const r = document.createRange(); r.selectNodeContents(p); getSelection().removeAllRanges(); getSelection().addRange(r); window.__aw.ed.lastRange = r.cloneRange(); });
await page.evaluate(() => import('data:text/javascript,export default 1')); 
await page.evaluate(() => { window.__aw.E.focusEditor(); });
await page.click('.pillbtn:has-text("Comments")'); await page.fill('#new-comment-text', 'Проверить'); await page.click('button:has-text("Добавить")'); await page.waitForTimeout(300);
ok('comment anchored', (await H()).includes('class="cmt"') && await page.evaluate(() => window.__aw.getState().comments.length === 1));
// track changes: insert + delete
await page.evaluate(() => { const p = document.querySelector('#editor p[data-style="Normal"]'); const r = document.createRange(); r.setStart(p.firstChild, 2); r.setEnd(p.firstChild, 2); getSelection().removeAllRanges(); getSelection().addRange(r); });
await run('toggleTrack'); await page.keyboard.type('XYZ'); await page.keyboard.press('Backspace'); await page.keyboard.press('Home'); await page.keyboard.press('Delete'); await page.waitForTimeout(200);
h = await H(); ok('track: insertion recorded', /<ins class="rev"/.test(h)); ok('track: deletion recorded', /<del class="rev"/.test(h));
await run('rejectAll'); await page.waitForTimeout(200); h = await H(); ok('reject all restores original', !/class="rev"/.test(h) && h.includes('>Текст<'));
await run('toggleTrack');
// section break + landscape
await page.evaluate(() => { const p = [...document.querySelectorAll('#editor p')].find((x) => x.textContent.startsWith('Конец')); const r = document.createRange(); r.setStart(p.firstChild, 0); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); window.__aw.ed.lastRange = r.cloneRange(); });
await run('sectionBreak'); await run('orientation', 'landscape'); await page.waitForTimeout(500);
const secs = await page.evaluate(() => [...document.querySelectorAll('#editor .sec')].map((s) => [s.dataset.pw, s.dataset.ph, s.dataset.orient]));
ok('2 sections, 2nd landscape', secs.length === 2 && secs[1][2] === 'landscape' && +secs[1][0] > +secs[1][1]); console.log(JSON.stringify(secs));
// header with page number
await run('pageNumber', { pos: 'bottom', align: 'center' }); await page.waitForTimeout(500);
ok('page number rendered in footer', await page.evaluate(() => [...document.querySelectorAll('.sheet .hf.footer')].some((f) => /\d/.test(f.textContent))));
// find/replace
await page.evaluate(() => window.__aw.setState({ find: { ...window.__aw.getState().find, q: 'Глава', rep: 'Часть' } }));
const n = await page.evaluate(async () => { const m = await import('data:text/javascript,export default 1'); void m; return 0; }); void n;
await run('replace'); await page.waitForTimeout(200); await page.click('button:has-text("Replace All")'); await page.waitForTimeout(300);
ok('replace all', (await H()).includes('Часть 2') && !(await H()).includes('Глава 2<'));
await page.keyboard.press('Escape');
// image
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
await page.evaluate((p) => window.__aw.E.ed.root.focus() || import('data:text/javascript,0'), png).catch(() => {});
await page.evaluate((p) => { const O = window.__aw; const f = new File([Uint8Array.from(atob(p), (c) => c.charCodeAt(0))], 'a.png', { type: 'image/png' }); return new Promise((r) => { const fr = new FileReader(); fr.onload = () => { O.__ops?.(); r(fr.result); }; fr.readAsDataURL(f); }); }, png);
// chart + equation
await run('chart', 'pie'); await page.waitForTimeout(300); ok('chart object with data', (await H()).includes('data-obj="chart"') && (await H()).includes('data-series'));
await run('equation'); await page.waitForTimeout(200); await page.click('.dialog .btn.primary'); await page.waitForTimeout(300); ok('equation inserted (structured)', (await H()).includes('data-obj="eq"'));
// docx re-read keeps all of the above
const bytes = await page.evaluate(async () => Array.from(await window.__aw.D.buildDocx()));
await page.evaluate(async (a) => { await window.__aw.D.openBlob(new File([new Uint8Array(a)], 'full.docx')); }, bytes); await page.waitForTimeout(800);
h = await H();
ok('reopen: sections/landscape', (h.match(/class="sec"/g) || []).length === 2 && h.includes('data-orient="landscape"'));
ok('reopen: footnote', h.includes('class="fnref"') && h.includes('class="note-src"')); ok('reopen: comment', h.includes('class="cmt"')); ok('reopen: TOC field block', h.includes('class="bfield"')); ok('reopen: chart restored', h.includes('data-obj="chart"')); ok('reopen: equation', h.includes('data-obj="eq"')); ok('reopen: footer', h.includes('hf-src'));
console.log('ERRORS', JSON.stringify(errors.slice(0, 5))); console.log('FAILS', fail); await page.screenshot({ path: 'artifacts/ui/06-feature-doc.png' }); await b.close();
