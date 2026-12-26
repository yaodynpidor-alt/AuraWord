// Renders every SmartArt layout (with one custom style each) into a contact sheet + measures render time.
import { chromium } from 'playwright'; import path from 'path';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1900, height: 1500 } });
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForTimeout(500);
const r = await p.evaluate(() => {
  const sm = window.__auraword.smartart; const styles = ['flat', 'gradient', 'outline', 'shadow'];
  const t0 = performance.now(); const imgs = [];
  sm.LAYOUTS.forEach((l, i) => { const d = sm.newSmartArt(l.id); d.style = styles[i % 4]; imgs.push([l.name, sm.smartDataUrl(d, 450, 280)]); });
  const ms = (performance.now() - t0) / sm.LAYOUTS.length;
  document.body.innerHTML = '<div style="display:grid;grid-template-columns:repeat(4,460px);gap:8px;padding:8px;background:#fff;overflow:visible">' + imgs.map(([n, u]) => `<div style="font:12px sans-serif;border:1px solid #ddd">${n}<br><img src="${u}"></div>`).join('') + '</div>';
  document.body.style.overflow = 'visible'; document.documentElement.style.height = 'auto'; document.body.style.height = 'auto';
  return { ms: Math.round(ms * 10) / 10, n: imgs.length };
});
console.log('layouts', r.n, 'avg render ms/layout (2-pass SVG generation):', r.ms);
await p.waitForTimeout(500);
await p.screenshot({ path: (process.env.OUT || 'docs/compare') + '/smartart-all-layouts.png', fullPage: true });
await b.close();
