import { escapeHtmlText } from "./mailmerge";

/**
 * Inline charts and SmartArt-style diagrams.
 * Charts are rendered to a deterministic inline SVG stored in the
 * document HTML (with the source data in a data attribute so DOCX
 * export can emit the underlying data table). Diagrams are styled
 * HTML blocks whose texts stay editable in the editor.
 */

export type ChartType = "bar" | "line" | "pie";
export type ChartData = { labels: string[]; values: number[] };

export function parseChartData(text: string): ChartData {
  const labels: string[] = [];
  const values: number[] = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const m = t.match(/^(.+?)\s*(?:[:;,\t]|—|-)\s*(-?\d+(?:[.,]\d+)?)\s*$/);
    if (m) {
      labels.push(m[1].trim());
      values.push(parseFloat(m[2].replace(",", ".")));
    } else if (/^-?\d+(?:[.,]\d+)?$/.test(t)) {
      labels.push(`Знач. ${values.length + 1}`);
      values.push(parseFloat(t.replace(",", ".")));
    }
  }
  return { labels, values };
}

const COLORS = ["#4472c4", "#ed7d31", "#a5a5a5", "#ffc000", "#5b9bd5", "#70ad47", "#264478", "#9e480e"];

export function buildChartSvg(data: ChartData, type: ChartType): string {
  const { labels, values } = data;
  if (!labels.length) return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="60"><text x="10" y="35" font-size="13" fill="#888">Нет данных диаграммы</text></svg>`;
  const W = 520, H = 300, padL = 44, padB = 34, padT = 18, padR = 14;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const max = Math.max(...values, 1) * 1.15;
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const y = padT + plotH - plotH * f;
    return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#e3e6ea"/><text x="${padL - 6}" y="${(y + 4).toFixed(1)}" font-size="10" fill="#888" text-anchor="end">${(max * f).toFixed(max < 10 ? 1 : 0)}</text>`;
  }).join("");
  if (type === "pie") {
    const total = values.reduce((a, b) => a + Math.max(0, b), 0) || 1;
    const cx = W / 2 - 90, cy = H / 2, r = 105;
    let a0 = -Math.PI / 2;
    const slices = values.map((v, i) => {
      const frac = Math.max(0, v) / total;
      const a1 = a0 + frac * Math.PI * 2;
      const large = frac > 0.5 ? 1 : 0;
      const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
      const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      const d = frac >= 0.999 ? `M ${cx} ${cy} m ${-r} 0 a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0` : `M ${cx} ${cy} L ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;
      a0 = a1;
      return `<path d="${d}" fill="${COLORS[i % COLORS.length]}" stroke="#fff" stroke-width="2"/>`;
    }).join("");
    const legend = labels.map((l, i) =>
      `<rect x="${W - 150}" y="${42 + i * 20}" width="12" height="12" fill="${COLORS[i % COLORS.length]}"/><text x="${W - 132}" y="${53 + i * 20}" font-size="11" fill="#333">${escapeHtmlText(l)}: ${values[i]}</text>`,
    ).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Круговая диаграмма">${slices}${legend}</svg>`;
  }
  const slot = plotW / Math.max(1, labels.length);
  let body = "";
  if (type === "bar") {
    body = labels.map((_l, i) => {
      const bh = (Math.abs(values[i]) / max) * plotH;
      const x = padL + i * slot + slot * 0.18;
      const y = padT + plotH - bh;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(slot * 0.64).toFixed(1)}" height="${bh.toFixed(1)}" fill="${COLORS[i % COLORS.length]}"/><text x="${(x + slot * 0.32).toFixed(1)}" y="${(y - 5).toFixed(1)}" font-size="11" fill="#333" text-anchor="middle">${values[i]}</text>`;
    }).join("");
  } else {
    const pts = labels.map((_l, i) => {
      const x = padL + slot * (i + 0.5);
      const y = padT + plotH - (values[i] / max) * plotH;
      return { x, y };
    });
    body = `<polyline fill="none" stroke="#4472c4" stroke-width="2.5" points="${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}"/>` +
      pts.map((p, i) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#4472c4"/><text x="${p.x.toFixed(1)}" y="${(p.y - 8).toFixed(1)}" font-size="11" fill="#333" text-anchor="middle">${values[i]}</text>`).join("");
  }
  const axisLabels = labels.map((l, i) =>
    `<text x="${(padL + slot * (i + 0.5)).toFixed(1)}" y="${H - 12}" font-size="11" fill="#555" text-anchor="middle">${escapeHtmlText(l.length > 14 ? l.slice(0, 13) + "…" : l)}</text>`,
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Диаграмма">${grid}${body}${axisLabels}</svg>`;
}

export function buildChartHtml(data: ChartData, type: ChartType, caption = "Диаграмма"): string {
  const encoded = encodeURIComponent(JSON.stringify({ t: type, ...data }));
  const svg = buildChartSvg(data, type);
  return `<div class="aw-chart" contenteditable="false" data-chart="${encoded}" style="text-align:center;margin:8px 0">${svg}<div class="aw-chart-caption" style="font-size:9pt;font-style:italic;color:#44546a">${escapeHtmlText(caption)}</div></div><p><br></p>`;
}

export type DiagramKind = "process" | "org" | "cycle";

export function buildDiagramHtml(kind: DiagramKind, items: string[]): string {
  const list = items.map((s) => s.trim()).filter(Boolean);
  const safe = list.length ? list : ["Этап 1", "Этап 2", "Этап 3"];
  const box = (text: string, bg: string) =>
    `<div style="border:2px solid #2f5496;background:${bg};border-radius:4px;padding:10px 14px;text-align:center;min-width:110px">${escapeHtmlText(text)}</div>`;
  let inner = "";
  if (kind === "process") {
    inner = `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:center">${safe.map((t, i) => (i ? `<div style="font-size:18px;color:#2f5496">→</div>` : "") + box(t, "#dae3f3")).join("")}</div>`;
  } else if (kind === "org") {
    const [head, ...rest] = safe;
    const headBox = `<div style="border:2px solid #2f5496;background:#2f5496;color:#fff;border-radius:4px;padding:10px 14px;text-align:center;min-width:110px">${escapeHtmlText(head)}</div>`;
    inner = `<div style="display:flex;flex-direction:column;align-items:center;gap:0"><div>${headBox}</div><div style="width:2px;height:16px;background:#2f5496"></div><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">${rest.map((t) => box(t, "#dae3f3")).join("")}</div></div>`;
  } else {
    inner = `<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">${safe.map((t) => box(t + " ↻", "#fbe5d6")).join("")}</div>`;
  }
  return `<div class="aw-diagram" data-kind="${kind}" style="margin:8px 0">${inner}</div><p><br></p>`;
}
