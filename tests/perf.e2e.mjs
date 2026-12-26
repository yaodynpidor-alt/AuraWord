// Real measurements in headless Chromium (Linux). Prints a JSON table. Not a Windows measurement.
import { chromium } from 'playwright'; import path from 'path';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const t0 = Date.now(); await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForSelector('.doc-page'); const startup = Date.now() - t0;
const r = await p.evaluate(async () => {
  const a = window.__auraword, ed = a.ed, out = {};
  const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // 1) big text document: 3000 paragraphs
  let t = performance.now();
  ed.pasteText(Array.from({ length: 1500 }, (_, i) => 'Абзац номер ' + i + ' — ' + 'слово '.repeat(40)).join('\n'));
  await raf(); out.paste1500ParasMs = Math.round(performance.now() - t);
  t = performance.now(); const L = a.computeLayout ? 1 : 0; void L; await raf(); out.idleFrameMs = Math.round(performance.now() - t);
  // 2) typing latency at end of big doc
  const lat = []; for (let i = 0; i < 30; i++) { const s = performance.now(); ed.type('x'); await raf(); lat.push(performance.now() - s); }
  lat.sort((x, y) => x - y); out.typeLatencyMedianMs = Math.round(lat[15]); out.typeLatencyMaxMs = Math.round(lat[29]);
  // 3) 30 SmartArt objects
  t = performance.now();
  const ids = a.smartart.LAYOUTS.map((l) => l.id);
  for (let i = 0; i < 30; i++) { const d = a.smartart.newSmartArt(ids[i % ids.length]); ed.insertImage({ src: a.smartart.smartDataUrl(d, 480, 300), w: 480, h: 300, smart: d }); }
  await raf(); out.insert30SmartArtMs = Math.round(performance.now() - t);
  t = performance.now(); const bytes = await a.writeDocx(ed.doc); out.writeDocxMs = Math.round(performance.now() - t); out.docxKB = Math.round(bytes.length / 1024);
  t = performance.now(); await a.readDocx(bytes); out.readDocxMs = Math.round(performance.now() - t);
  out.pages = document.querySelectorAll('.doc-page').length; out.heapMB = Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576);
  return out;
});
console.log(JSON.stringify({ startupToFirstPageMs: startup, ...r }, null, 1)); await b.close();
