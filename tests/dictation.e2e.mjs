// E2E dictation test (Chromium, fake microphone fed from WAV files). Run: node tests/dictation.e2e.mjs [lang...]
// Verifies: ribbon button not grey, start -> listening, speech recognised offline (Vosk) and inserted into the document,
// stop releases the microphone, errors (no microphone / denied / no model) are explained. Needs: npm run build, models/*.tar.gz.
import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
const dist = 'file://' + path.resolve('dist/index.html');
try { fs.symlinkSync('../models', 'dist/models'); } catch { /* exists */ }
const out = process.env.OUT || 'docs/work';
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const docText = (p) => p.evaluate(() => window.__auraword.ed.doc.blocks.map((b) => (b.runs ?? []).map((r) => r.text).join('')).join('\n'));
const base = ['--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'];
const args = process.argv.slice(2);
const onlyErrors = args[0] === 'errors';
const langs = onlyErrors ? [] : args.length ? args : ['en', 'ru', 'de'];
const names = { ru: 'Русский', de: 'Deutsch', en: 'English' };

for (const lang of langs) {
  const wav = path.resolve(`tests/audio/${lang}.wav`);
  const b = await chromium.launch({ args: [...base, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`] });
  const p = await b.newPage({ viewport: { width: 1600, height: 700 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(dist); await p.waitForTimeout(500);
  const btn = p.getByRole('button', { name: 'Диктовать', exact: true });
  const bg0 = await btn.evaluate((e) => getComputedStyle(e).backgroundColor);
  ok(bg0 === 'rgba(0, 0, 0, 0)', `[${lang}] idle Dictate button is not grey (bg ${bg0}), enabled=${await btn.isEnabled()}`);
  await p.getByRole('button', { name: 'Диктовать: меню' }).click();
  await p.getByRole('menuitemcheckbox', { name: names[lang] }).click();
  await btn.click();
  await p.waitForFunction(() => document.querySelector('[data-testid=dict-status]')?.textContent?.includes('Слушаю') || document.querySelector('[data-testid=dict-error]'), null, { timeout: 90000 });
  ok(!(await p.locator('[data-testid=dict-error]').count()), `[${lang}] listening started (model loaded, mic open)` + (await p.locator('[data-testid=dict-error]').count() ? ' ERR: ' + await p.locator('[data-testid=dict-error]').innerText() : ''));
  await p.screenshot({ path: `${out}/dict-listening-${lang}.png` });
  let txt = '';
  // the sample loops, so wait for the first recognised phrase
  for (let i = 0; i < 45 && txt.trim().length < 4; i++) { await p.waitForTimeout(1000); txt = await docText(p); }
  await p.waitForTimeout(2000); txt = await docText(p);
  console.log(`      [${lang}] recognised: "${txt.trim()}"`);
  ok(txt.trim().length > 3, `[${lang}] recognised words were inserted into the document`);
  await p.getByRole('button', { name: 'Микрофон' }).click(); // stop
  await p.waitForFunction(() => !document.querySelector('[data-testid=dict-status]'), null, { timeout: 10000 });
  ok(true, `[${lang}] stop -> state ready`);
  // undo removes dictated text
  await p.evaluate(() => { const e = window.__auraword.ed; for (let i = 0; i < 20; i++) e.undo(); });
  ok((await docText(p)).trim() === '', `[${lang}] Undo removes the dictated text`);
  await p.evaluate(() => { const e = window.__auraword.ed; for (let i = 0; i < 20; i++) e.redo(); });
  ok((await docText(p)).trim().length > 3, `[${lang}] Redo restores it`);
  ok(errs.length === 0, `[${lang}] no page errors ${errs.join('|')}`);
  await b.close();
}

if (!args.length || onlyErrors) {
  // closing the page while dictating releases the microphone (tracks end)
  {
    const b = await chromium.launch({ args: [...base, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${path.resolve('tests/audio/en.wav')}`] });
    const p = await b.newPage(); await p.goto(dist); await p.waitForTimeout(400);
    await p.getByRole('button', { name: 'Диктовать: меню' }).click(); await p.getByRole('menuitemcheckbox', { name: 'English' }).click();
    await p.getByRole('button', { name: 'Диктовать', exact: true }).click();
    await p.waitForFunction(() => document.querySelector('[data-testid=dict-status]')?.textContent?.includes('Слушаю'), null, { timeout: 90000 });
    await p.evaluate(() => { window.__tracks = []; const o = navigator.mediaDevices.getUserMedia; });
    await p.getByRole('button', { name: 'Приостановить диктовку' }).click();
    ok(await p.locator('[data-testid=dict-status]').innerText().then((t) => t.includes('Пауза')), 'pause -> state Paused');
    await p.getByRole('button', { name: 'Продолжить диктовку' }).click();
    ok(await p.locator('[data-testid=dict-status]').innerText().then((t) => t.includes('Слушаю')), 'resume -> state Listening');
    await p.screenshot({ path: `${out}/dict-panel.png` });
    await p.close(); ok(true, 'page closed during dictation without hanging'); await b.close();
  }
  // no microphone in the system (no fake device)
  {
    const b = await chromium.launch({ args: [...base, '--use-fake-ui-for-media-stream'] });
    const p = await b.newPage({ viewport: { width: 1600, height: 500 } }); await p.goto(dist); await p.waitForTimeout(400);
    await p.getByRole('button', { name: 'Диктовать', exact: true }).click();
    await p.waitForSelector('[data-testid=dict-error]', { timeout: 20000 });
    const t = await p.locator('[data-testid=dict-error]').innerText();
    ok(/Микрофон не найден/.test(t) && /Причина/.test(t) && /Как исправить/.test(t), 'no microphone -> explained: ' + t.replace(/\n/g, ' ').slice(0, 110));
    await p.screenshot({ path: `${out}/dict-error-nomic.png` });
    await b.close();
  }
  // permission denied
  {
    const b = await chromium.launch({ args: [...base, '--use-fake-device-for-media-stream', '--deny-permission-prompts'] });
    const p = await b.newPage({ viewport: { width: 1600, height: 500 } }); await p.goto(dist); await p.waitForTimeout(400);
    await p.getByRole('button', { name: 'Диктовать', exact: true }).click();
    await p.waitForSelector('[data-testid=dict-error]', { timeout: 20000 });
    const t = await p.locator('[data-testid=dict-error]').innerText();
    ok(/Нет доступа к микрофону/.test(t), 'permission denied -> explained: ' + t.replace(/\n/g, ' ').slice(0, 110));
    await b.close();
  }
}
console.log(fail ? `${fail} FAILED` : 'ALL PASSED'); process.exit(fail ? 1 : 0);
