// Manual E2E scenario (Playwright, run against `next start -p 3100`). Not part of the production build.
import { chromium } from '/tmp/pw/node_modules/playwright/index.mjs';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true })).newPage();
const errs=[]; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
await p.goto('http://localhost:3100/'); await p.waitForSelector('.aw-editor'); await p.evaluate(()=>localStorage.clear());
await p.reload(); await p.waitForSelector('.aw-editor'); await p.waitForTimeout(800);
const H = () => p.evaluate(()=>document.querySelector('.aw-editor').innerHTML.replace(/<div class="aw-pagegap".*?<\/div>/g,''));
const step = async (name, fn) => { try { await fn(); } catch (e) { console.log('STEP FAIL', name, String(e.message).split('\n').slice(0,4).join(' | ')); } };
await p.click('.aw-editor');
await step('style', async()=>{ await p.click('button[aria-label="Стиль Заголовок 1"]'); await p.keyboard.type('Заголовок раздела'); await p.keyboard.press('Enter'); console.log('H1:', (await H()).slice(0,120)); });
await step('size', async()=>{
  await p.keyboard.type('Обычный текст для проверки.'); await p.keyboard.press('Shift+Home');
  const size = p.locator('input[aria-label="Размер шрифта"]'); await size.click(); await size.fill('20'); await size.press('Enter'); await p.waitForTimeout(300);
  console.log('size:', (await H()).slice(-140)); });
await step('list', async()=>{
  await p.click('.aw-editor'); await p.keyboard.press('Control+End'); await p.keyboard.press('Enter'); await p.click('button[aria-label="Маркеры"]'); await p.keyboard.type('один'); await p.keyboard.press('Enter'); await p.keyboard.type('два'); await p.keyboard.press('Tab'); await p.keyboard.type('вложенный');
  await p.waitForTimeout(500); console.log('list:', (await H()).slice(-170)); });
await step('table', async()=>{
  await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
  await p.click('text=Вставка'); await p.click('button[aria-label="Таблица"]'); await p.click('button[aria-label="2 строк, 3 столбцов"]'); await p.waitForTimeout(400);
  await p.keyboard.type('A1'); await p.keyboard.press('Tab'); await p.keyboard.type('B1'); await p.waitForTimeout(500);
  console.log('tabs:', await p.$$eval('.aw-tab', t=>t.map(x=>x.textContent).join('|')));
  await p.click('text=Макет таблицы'); await p.click('button[aria-label="Объединить ячейки"]'); await p.waitForTimeout(300);
  console.log('merged colspan:', (await H()).includes('colspan="2"'));
  await p.screenshot({ path: '/app/artifacts/ui/table.png' }); });
await step('comment', async()=>{
  await p.click('.aw-editor h1'); await p.keyboard.press('Home'); await p.keyboard.press('Shift+End');
  await p.click('text=Рецензирование'); await p.click('button[aria-label="Создать примечание"]'); await p.waitForTimeout(300);
  await p.fill('textarea[aria-label="Текст примечания"]','Проверьте заголовок'); await p.click('.aw-pbtn.primary'); await p.waitForTimeout(500);
  console.log('comment span:', (await H()).includes('aw-comment'));
  await p.screenshot({ path: '/app/artifacts/ui/comments.png' }); });
await step('save', async()=>{
  await p.keyboard.press('Control+s'); await p.waitForTimeout(300); await p.fill('#sa-name','Roundtrip'); await p.click('.aw-pbtn.primary'); await p.waitForTimeout(1200);
  console.log('status:', await p.textContent('.aw-title .status')); });
await step('reload', async()=>{
  await p.reload(); await p.waitForSelector('.aw-editor'); await p.waitForTimeout(1500);
  console.log('reloaded has heading:', (await H()).includes('Заголовок раздела'), 'comment spans:', await p.evaluate(()=>document.querySelectorAll('span.aw-comment').length)); });
await step('docx', async()=>{
  await p.click('.aw-tab.file'); await p.click('.aw-bs-nav >> text=Экспорт');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('text=Документ Word')]); await dl.saveAs('/tmp/pw/rt.docx');
  await p.screenshot({ path: '/app/artifacts/ui/backstage.png' }); await p.keyboard.press('Escape'); });
await step('options', async()=>{
  await p.click('.aw-tab.file'); await p.click('.aw-bs-nav >> text=Параметры'); await p.waitForTimeout(300);
  await p.screenshot({ path: '/app/artifacts/ui/options.png' });
  await p.selectOption('.aw-dialog select >> nth=0','dark'); await p.click('.aw-pbtn.primary'); await p.waitForTimeout(300);
  await p.click('.aw-bs-nav >> text=Назад'); await p.waitForTimeout(200);
  await p.screenshot({ path: '/app/artifacts/ui/dark.png' });
  await p.reload(); await p.waitForTimeout(800);
  console.log('dark persisted:', await p.evaluate(()=>document.documentElement.classList.contains('dark'))); });
console.log('errors', JSON.stringify(errs));
await b.close();
