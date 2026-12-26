// Button audit: clicks every enabled ribbon/header/status button on every tab and records whether it produced an observable effect
// (DOM change, dialog, popup, document change). Output: docs/work/buttons-report.json + console summary. No page errors allowed.
import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 900 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
p.on('dialog', (d) => d.dismiss());
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForTimeout(500);
const tabs = ['Главная', 'Вставка', 'Макет', 'Ссылки', 'Рецензирование', 'Вид', 'Справка'];
const report = [];
const sig = () => p.evaluate(() => { const e = window.__auraword.ed; return JSON.stringify([e.version, document.body.innerText.length, document.querySelectorAll('.menu,.dlg,[role=dialog]').length, document.querySelectorAll('[aria-pressed=true]').length, document.getElementById('root').innerHTML.length, document.querySelector('textarea[aria-label="Текст документа"]')?.value?.length]); });
const reset = async () => { for (let i = 0; i < 3; i++) { await p.keyboard.press('Escape'); } await p.mouse.click(1750, 700); await p.waitForTimeout(60); };
let total = 0, noeffect = 0, disabled = 0;
// put some text in the document + selection so that formatting buttons are enabled
await p.evaluate(() => { const e = window.__auraword.ed; e.type('Пример текста для проверки кнопок'); e.selectAll(); });
for (const t of tabs) {
  await p.getByRole('tab', { name: t, exact: true }).click(); await p.waitForTimeout(200);
  const n = await p.locator('#root .rb-group button, #root .rb-split button').count();
  for (let i = 0; i < n; i++) {
    const btn = p.locator('#root .rb-group button, #root .rb-split button').nth(i);
    const info = await btn.evaluate((e) => ({ label: e.getAttribute('aria-label') || e.title || e.textContent.trim(), disabled: e.disabled, vis: !!(e.offsetWidth || e.offsetHeight) })).catch(() => null);
    if (!info || !info.vis) continue;
    if (info.disabled) { disabled++; report.push({ tab: t, label: info.label, status: 'disabled' }); continue; }
    total++;
    await reset();
    const before = await sig();
    try { await btn.click({ timeout: 2000 }); } catch { report.push({ tab: t, label: info.label, status: 'unclickable' }); continue; }
    await p.waitForTimeout(80);
    const after = await sig();
    const eff = before !== after;
    if (!eff) noeffect++;
    report.push({ tab: t, label: info.label, status: eff ? 'effect' : 'NO-EFFECT' });
    await reset();
    // restore document text/selection if a button changed it
    await p.evaluate(() => { const e = window.__auraword.ed; if (!e.doc.blocks.some((b) => (b.runs ?? []).some((r) => r.text))) { e.type('Пример текста для проверки кнопок'); } e.selectAll(); });
    if (await p.locator('.dlg-bg').count()) await p.keyboard.press('Escape');
    await p.getByRole('tab', { name: t, exact: true }).click().catch(() => undefined);
  }
}
fs.mkdirSync('docs/work', { recursive: true });
fs.writeFileSync('docs/work/buttons-report.json', JSON.stringify(report, null, 1));
console.log(`clicked ${total} enabled buttons, ${disabled} disabled, ${noeffect} with no observable effect; page errors: ${errs.length}`);
console.log(report.filter((r) => r.status === 'NO-EFFECT' || r.status === 'unclickable').map((r) => `${r.tab}: ${r.label} [${r.status}]`).join('\n'));
if (errs.length) console.log(errs.join('\n'));
await b.close(); process.exit(errs.length ? 1 : 0);
