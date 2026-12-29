// Captures REAL headless Chromium screenshots for all 78 AuraWord SmartArt layouts.
// Produces:
//   docs/smartart/captures/<id>.png          — individual 4-panel diagnostic card (default, long-RU max, DE compound, narrow/wide)
//   docs/smartart/captures/<id>__default.png — clean 576x360 AuraWord render (default scenario)
//   docs/smartart/contact-sheet.html         — full visual contact sheet with honest Word Desktop status
//   docs/smartart/chromium-metrics.json      — real browser Canvas text metrics (NOT Node fallback) for every layout & scenario
//
// IMPORTANT: Microsoft Word Desktop is NOT installed in this Linux environment.
// No fake Word reference screenshots are ever generated or claimed.
// Usage: npx tsx scripts/smartart-capture.ts [--only id1,id2] [--no-sheets]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { LAYOUTS, layoutCapabilities } from "../src/smartart/layouts";
import { defaultModel, mkNode, type SANode } from "../src/smartart/model";
import { resolve, toSVG } from "../src/smartart/render";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "docs/smartart/captures");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const MEDIUM_RU = "Этап согласования проекта";
const LONG_RU = "Длинный текст элемента для проверки переноса слов и размера шрифта";
const LONG_DE = "Projektplanungsbesprechung und Qualitätskontrolle";

const mkSample = (l: typeof LAYOUTS[number]): SANode[] =>
  l.sample.map((s, i) =>
    mkNode(
      l.id === "orgNameTitle" ? `Руководитель ${i + 1}\nОтдел развития` : `Элемент ${i + 1}`,
      (s.c ?? []).map((_, j) => mkNode(`Подпункт ${j + 1}`))
    )
  );
const mkN = (n: number, text: (i: number) => string, kids = 0): SANode[] =>
  Array.from({ length: n }, (_, i) =>
    mkNode(
      text(i),
      Array.from({ length: kids }, (_, j) => mkNode(`Подпункт ${j + 1}`))
    )
  );

function escHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function findChrome(): string | undefined {
  const candidates = [
    process.env.CHROMIUM_PATH,
    "/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell",
    "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell",
  ].filter(Boolean) as string[];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return undefined;
}

const onlyArg = process.argv.find((a) => a.startsWith("--only="))?.slice(7) ??
  (process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : undefined);
const ONLY = onlyArg ? new Set(onlyArg.split(",").map((s) => s.trim()).filter(Boolean)) : null;
const NO_SHEETS = process.argv.includes("--no-sheets");

interface PanelData {
  key: string;
  label: string;
  w: number;
  h: number;
  svg: string;
  minFont: number;
  overflow: number;
  oob: number;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const executablePath = findChrome();
  const browser = await chromium.launch({ headless: true, executablePath });
  const page = await browser.newPage({ viewport: { width: 1260, height: 960 }, deviceScaleFactor: 1 });

  const targets = ONLY ? LAYOUTS.filter((l) => ONLY.has(l.id)) : LAYOUTS;
  const metrics: Record<string, {
    id: string;
    name: string;
    cat: string;
    origin: string;
    wordId: string | null;
    panels: { key: string; label: string; w: number; h: number; minFont: number; overflow: number; oob: number }[];
    screenshotDefault: string;
    screenshotSheet: string | null;
  }> = {};

  for (const l of targets) {
    const caps = layoutCapabilities(l);
    const MAXN = Math.min(l.max, 12);
    const mid = Math.max(l.min, Math.min(MAXN, Math.round((l.min + MAXN) / 2)));

    const specs: { key: string; label: string; w: number; h: number; nodes: SANode[] }[] = [
      { key: "default", label: `По умолчанию (${l.sample.length} эл., 576×360)`, w: 576, h: 360, nodes: mkSample(l) },
      { key: "long", label: `Макс. + длинный RU (${MAXN} эл., 576×360)`, w: 576, h: 360, nodes: mkN(MAXN, () => LONG_RU) },
      { key: "de", label: `Длинный DE (${mid} эл., 576×360)`, w: 576, h: 360, nodes: mkN(mid, () => LONG_DE) },
      { key: "narrow", label: `Узкая область (${mid} эл., 360×360)`, w: 360, h: 360, nodes: mkN(mid, () => MEDIUM_RU, l.depth > 1 && l.cat === "hierarchy" ? 1 : 0) },
      { key: "wide", label: `Широкая область (${MAXN} эл., 780×260)`, w: 780, h: 260, nodes: mkN(MAXN, (i) => `Этап ${i + 1}`) },
    ];

    const panels: PanelData[] = specs.map((sp) => {
      const m = { ...defaultModel(l.id, sp.nodes), w: sp.w, h: sp.h };
      const r = resolve(m);
      const svg = toSVG(r, `${l.id}_${sp.key}`, { selectable: false });
      let minFont = 99;
      let overflow = 0;
      let oob = 0;
      for (const it of r.items) {
        if (it.text && !it.text.placeholder) {
          minFont = Math.min(minFont, it.text.size);
          if (it.text.lines.length * it.text.lh > it.text.box[3] + 1) overflow++;
        }
        if (it.s.kind !== "line" && it.s.kind !== "path" && it.s.kind !== "poly" && it.s.role !== "line" && !it.s.rot) {
          if (it.s.x < -2 || it.s.y < -2 || it.s.x + it.s.w > sp.w + 2 || it.s.y + it.s.h > sp.h + 2) oob++;
        }
      }
      return { key: sp.key, label: sp.label, w: sp.w, h: sp.h, svg, minFont: minFont === 99 ? 0 : Math.round(minFont * 10) / 10, overflow, oob };
    });

    // Clean default screenshot (576x360)
    const defPanel = panels[0];
    await page.setViewportSize({ width: 576, height: 360 });
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff;overflow:hidden;font-family:Aptos,Calibri,'Segoe UI',Arial,sans-serif}</style></head><body>${defPanel.svg}</body></html>`);
    const defPath = path.join(OUT_DIR, `${l.id}__default.png`);
    await page.screenshot({ path: defPath });

    // Multi-scenario sheet (default + long-RU + DE + narrow + wide)
    let sheetRel: string | null = null;
    if (!NO_SHEETS) {
      await page.setViewportSize({ width: 1220, height: 870 });
      const refNotice = caps.origin === "word-mapped"
        ? `<span class="badge word">word-mapped: ${escHtml(l.wordId ?? "")} · Word Desktop: NOT VERIFIED (нет Word в Linux)</span>`
        : `<span class="badge custom">custom-auraword · прямого аналога Word нет</span>`;
      const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
        *{box-sizing:border-box}
        body{margin:0;padding:16px;background:#f4f5f7;color:#1f2328;font-family:'Segoe UI',Arial,sans-serif;font-size:12px}
        .hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid #d0d7de}
        .title{font-size:15px;font-weight:700}
        .meta{color:#57606a;font-size:11px;margin-top:2px}
        .badge{padding:3px 8px;border-radius:4px;font-size:11px;font-weight:600}
        .badge.word{background:#fff8c5;border:1px solid #d4a72c;color:#6c4e00}
        .badge.custom{background:#ddf4ff;border:1px solid #54aeff;color:#0550ae}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .card{background:#fff;border:1px solid #d0d7de;border-radius:6px;padding:8px}
        .card.wide{grid-column:1 / -1}
        .cap{display:flex;justify-content:space-between;font-size:11px;color:#24292f;margin-bottom:6px;font-weight:600}
        .stat{font-weight:400;color:#57606a}
        .stat.warn{color:#cf222e;font-weight:700}
        .stage{display:flex;align-items:center;justify-content:center;background:#fff;border:1px dashed #d8dee4;min-height:220px;overflow:visible}
        .stage svg{display:block;max-width:100%;height:auto}
        .card.wide .stage{min-height:180px}
      </style></head><body>
        <div class="hdr">
          <div>
            <div class="title">${escHtml(l.name)} <code>(${escHtml(l.id)})</code></div>
            <div class="meta">Категория: ${escHtml(l.cat)} · Элементов: ${l.min}–${l.max} · Уровней: ${l.depth} · Скриншот AuraWord (Chromium), не эталон Word</div>
          </div>
          ${refNotice}
        </div>
        <div class="grid">
          ${panels.map((p) => {
            const warn = p.minFont < 9 || p.overflow > 0 || p.oob > 0;
            return `<div class="card${p.key === "wide" ? " wide" : ""}">
              <div class="cap">
                <span>${escHtml(p.label)}</span>
                <span class="stat${warn ? " warn" : ""}">minFont: ${p.minFont}px · overflow: ${p.overflow} · oob: ${p.oob}</span>
              </div>
              <div class="stage">${p.svg}</div>
            </div>`;
          }).join("")}
        </div>
      </body></html>`;
      await page.setContent(html);
      const sheetPath = path.join(OUT_DIR, `${l.id}.png`);
      await page.screenshot({ path: sheetPath, fullPage: true });
      sheetRel = `captures/${l.id}.png`;
    }

    metrics[l.id] = {
      id: l.id,
      name: l.name,
      cat: l.cat,
      origin: caps.origin,
      wordId: l.wordId ?? null,
      panels: panels.map(({ svg: _svg, ...rest }) => rest),
      screenshotDefault: `captures/${l.id}__default.png`,
      screenshotSheet: sheetRel,
    };
  }

  await browser.close();

  if (!ONLY) {
    fs.writeFileSync(path.join(ROOT, "docs/smartart/chromium-metrics.json"), JSON.stringify({ generatedAt: new Date().toISOString(), total: targets.length, layouts: metrics }, null, 2) + "\n");
    const cardsHtml = LAYOUTS.map((l) => {
      const m = metrics[l.id];
      const worst = Math.min(...m.panels.map((p) => p.minFont));
      const over = m.panels.reduce((a, p) => a + p.overflow, 0);
      const oob = m.panels.reduce((a, p) => a + p.oob, 0);
      const cls = oob > 0 ? "bad" : over > 0 || worst < 9 ? "warn" : "ok";
      return `<a class="tile ${cls}" href="${m.screenshotSheet ?? m.screenshotDefault}" target="_blank">
        <img src="${m.screenshotDefault}" loading="lazy" alt="${escHtml(l.name)}" />
        <div class="t-name">${escHtml(l.name)}</div>
        <div class="t-sub"><code>${escHtml(l.id)}</code> · ${escHtml(l.cat)} · ${m.origin === "word-mapped" ? "Word:" + escHtml(m.wordId ?? "") : "Custom"}</div>
        <div class="t-st">min ${worst}px · ovf ${over} · oob ${oob} · Word: NOT VERIFIED</div>
      </a>`;
    }).join("\n");
    fs.writeFileSync(
      path.join(ROOT, "docs/smartart/contact-sheet.html"),
      `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>AuraWord SmartArt — Контактная таблица (78 макетов)</title><style>
        body{margin:0;padding:20px;background:#f4f5f7;color:#1f2328;font-family:'Segoe UI',Arial,sans-serif}
        h1{margin:0 0 6px;font-size:20px}
        .note{margin:0 0 16px;padding:10px 14px;background:#fff8c5;border:1px solid #d4a72c;border-radius:6px;font-size:12px}
        .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}
        .tile{display:block;text-decoration:none;color:inherit;background:#fff;border:2px solid #d0d7de;border-radius:6px;padding:8px}
        .tile.ok{border-color:#2da44e}
        .tile.warn{border-color:#d4a72c}
        .tile.bad{border-color:#cf222e}
        .tile img{width:100%;height:auto;border:1px solid #eee;display:block;background:#fff}
        .t-name{font-weight:600;font-size:12px;margin-top:6px}
        .t-sub,.t-st{font-size:10.5px;color:#57606a;margin-top:2px}
      </style></head><body>
        <h1>AuraWord SmartArt — Контактная таблица (78 макетов)</h1>
        <div class="note"><strong>Честный статус:</strong> все изображения ниже сняты в headless Chromium с движка AuraWord. Microsoft Word Desktop, LibreOffice, ONLYOFFICE и Google Docs в этой среде отсутствуют — реальная сверка с Word Desktop НЕ выполнена (<code>UNVERIFIED_IN_WORD</code>). Нажмите на карточку, чтобы открыть 5-панельный лист (default / long RU / DE / narrow / wide).</div>
        <div class="grid">${cardsHtml}</div>
      </body></html>\n`
    );
  }
  console.log(`Captured ${targets.length} layouts -> ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
