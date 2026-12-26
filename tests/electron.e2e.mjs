// Desktop-shell test: launches the REAL Electron shell (electron/main.cjs) with playwright's Electron driver.
// Linux build of Electron is used here (no Windows available) — it proves shell logic (frameless window, IPC window controls,
// loadFile, aura-model:// offline models, no http/localhost traffic, offline dictation, microphone release on close), not Windows packaging.
import { _electron as electron } from 'playwright';
import path from 'path';
const exe = process.env.ELECTRON_BIN || '/tmp/el/node_modules/electron/dist/electron';
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const wav = path.resolve('tests/audio/ru.wav');
const app = await electron.launch({ executablePath: exe, args: ['electron/main.cjs', '--no-sandbox', '--ozone-platform=headless', '--disable-gpu', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`], env: { ...process.env, NODE_OPTIONS: '' } });
const page = await app.firstWindow();
await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setSize(1600, 900); });
const reqs = []; page.on('request', (r) => reqs.push(r.url().slice(0, 60)));
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.waitForLoadState('domcontentloaded'); await page.waitForTimeout(1500);
ok(page.url().startsWith('file://'), 'UI is loaded from a file: ' + page.url().slice(0, 50));
ok(await page.evaluate(() => !!window.auraDesktop && document.documentElement.classList.contains('desktop')), 'preload bridge present, .desktop class set');
const st = await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return { frame: w.isResizable(), min: w.isMinimized(), max: w.isMaximized(), title: w.getTitle() }; });
ok(st.frame, 'window is resizable (thickFrame) title=' + st.title);
// custom caption buttons drive the OS window
await page.getByTitle('Развернуть').dispatchEvent('click'); await page.waitForTimeout(500);
ok(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMaximized()), 'maximize button maximises the native window');
await page.getByTitle('Восстановить').dispatchEvent('click'); await page.waitForTimeout(500);
ok(await app.evaluate(({ BrowserWindow }) => !BrowserWindow.getAllWindows()[0].isMaximized()), 'restore button restores it');
await page.getByTitle('Свернуть', { exact: true }).dispatchEvent('click'); await page.waitForTimeout(500);
ok(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized()), 'minimize button minimises the native window');
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].restore()); await page.waitForTimeout(300);
// offline model through aura-model:
const mr = await page.evaluate(async () => { const r = await fetch(window.auraDesktop.modelUrl('en')); return { s: r.status, n: (await r.arrayBuffer()).byteLength }; });
ok(mr.s === 200 && mr.n > 30e6, `aura-model://models/en.tar.gz served from disk (${(mr.n / 1e6).toFixed(0)} MB)`);
ok((await page.evaluate(async () => (await fetch('aura-model://models/evil.tar.gz')).status)) === 403, 'only ru/de/en model names are served (403 otherwise)');
const net = await page.evaluate(async () => { try { await fetch('http://127.0.0.1:9/'); return 'reachable'; } catch { return 'blocked'; } });
ok(net === 'blocked', 'http(s)/localhost requests are cancelled by the shell: ' + net);
// dictation inside Electron (offline Vosk), Russian
await page.getByRole('button', { name: 'Диктовать', exact: true }).dispatchEvent('click');
await page.waitForFunction(() => document.querySelector('[data-testid=dict-status]')?.textContent?.includes('Слушаю') || document.querySelector('[data-testid=dict-error]'), null, { timeout: 90000 });
const e1 = await page.locator('[data-testid=dict-error]').count();
ok(!e1, 'Electron: dictation listening' + (e1 ? ' ERR ' + await page.locator('[data-testid=dict-error]').innerText() : ''));
let txt = ''; for (let i = 0; i < 40 && txt.trim().length < 4; i++) { await page.waitForTimeout(1000); txt = await page.evaluate(() => window.__auraword.ed.doc.blocks.map((b) => (b.runs ?? []).map((r) => r.text).join('')).join('\n')); }
console.log('      recognised in Electron: "' + txt.trim().slice(0, 80) + '"');
ok(txt.trim().length > 3, 'Electron: recognised Russian speech inserted into the document');
const bad = reqs.filter((u) => /^(https?|wss?):/i.test(u) && !u.includes('127.0.0.1:9')); // 127.0.0.1:9 is the test's own probe, cancelled by the shell
ok(bad.length === 0, 'no http(s)/ws requests were made: ' + (bad.join(',') || 'none'));
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
// closing the window while dictating exits the process
const closed = new Promise((r) => app.process().once('exit', (c) => r(c)));
await page.evaluate(() => window.auraDesktop.close());
const code = await Promise.race([closed, new Promise((r) => setTimeout(() => r('timeout'), 15000))]);
ok(code !== 'timeout', 'close button during dictation: process exited (code ' + code + ')');
console.log(fail ? `${fail} FAILED` : 'ALL PASSED'); process.exit(fail ? 1 : 0);
