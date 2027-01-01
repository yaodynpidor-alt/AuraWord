/* Native ECMA-376 DrawingML Chart XML serializer & parser + safe SVG renderer.
 * Uses inline <c:strLit> and <c:numLit> so exported DOCX charts contain zero
 * broken external .xlsx relationships and open natively in Microsoft Word,
 * LibreOffice/Collabora, WPS Office, ONLYOFFICE, and Syncfusion. */

export type ChartKind = "column" | "bar" | "line" | "area" | "pie" | "doughnut" | "scatter";

export interface ChartSeries {
  name: string;
  values: number[];
  color: string;
}

export interface ChartData {
  kind: ChartKind;
  title: string;
  categories: string[];
  series: ChartSeries[];
  showLegend: boolean;
  showLabels: boolean;
  showGrid: boolean;
}

export const CHART_PALETTE = ["#1f5fbf", "#e67e22", "#2e9c5a", "#c4314b", "#7c3aed", "#0d9488"];
export const CT_CHART = "application/vnd.openxmlformats-officedocument.drawingml.chart+xml";
export const REL_CHART = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart";
export const NS_C = "http://schemas.openxmlformats.org/drawingml/2006/chart";
const NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main";

const esc = (s: string) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function safeColor(raw: string | undefined, fallback: string): string {
  const s = (raw || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  }
  return fallback;
}

function hex6(raw: string | undefined, fallback = "1F5FBF"): string {
  const c = safeColor(raw, "#" + fallback);
  return c.slice(1).toUpperCase();
}

export function normalizeChartData(raw: unknown): ChartData | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Partial<ChartData>;
  const kinds: ChartKind[] = ["column", "bar", "line", "area", "pie", "doughnut", "scatter"];
  const kind: ChartKind = kinds.includes(o.kind as ChartKind) ? (o.kind as ChartKind) : "column";
  const categories = Array.isArray(o.categories)
    ? o.categories.map((c) => String(c ?? ""))
    : [];
  const series = Array.isArray(o.series)
    ? o.series
        .filter((s) => s && typeof s === "object")
        .map((s, si) => ({
          name: String(s.name ?? `Серия ${si + 1}`),
          values: Array.isArray(s.values)
            ? s.values.map((v) => {
                const n = Number(v);
                return Number.isFinite(n) ? n : 0;
              })
            : [],
          color: safeColor(s.color, CHART_PALETTE[si % CHART_PALETTE.length]),
        }))
    : [];
  if (!series.length) return null;
  const catLen = categories.length || Math.max(1, ...series.map((s) => s.values.length));
  const normCats = categories.length
    ? categories
    : Array.from({ length: catLen }, (_, i) => String(i + 1));
  return {
    kind,
    title: typeof o.title === "string" ? o.title : "",
    categories: normCats,
    series: series.map((s) => ({
      ...s,
      values: normCats.map((_, i) => (Number.isFinite(s.values[i]) ? s.values[i] : 0)),
    })),
    showLegend: o.showLegend !== false,
    showLabels: !!o.showLabels,
    showGrid: o.showGrid !== false,
  };
}

/* ==================== Safe SVG Renderer (Browser & Node) ==================== */
export function renderChartSvg(input: ChartData, W = 540, H = 300): string {
  const d = normalizeChartData(input) ?? {
    kind: "column" as ChartKind,
    title: "",
    categories: ["1"],
    series: [{ name: "1", values: [0], color: CHART_PALETTE[0] }],
    showLegend: false,
    showLabels: false,
    showGrid: true,
  };
  const isBar = d.kind === "bar";
  const maxCatLen = d.categories.reduce((m, c) => Math.max(m, (c || "").length), 0);
  const padL = isBar ? Math.min(130, Math.max(56, Math.round(maxCatLen * 6.5 + 14))) : 48;
  const padR = isBar && d.showLabels ? 36 : 20;
  const padT = d.title ? 36 : 18;
  const legItems =
    d.kind === "pie" || d.kind === "doughnut"
      ? d.categories.map((cat, i) => ({ name: cat, color: CHART_PALETTE[i % CHART_PALETTE.length] }))
      : d.series.map((s, i) => ({ name: s.name, color: safeColor(s.color, CHART_PALETTE[i % CHART_PALETTE.length]) }));

  const legRows: { x: number; row: number; name: string; color: string }[] = [];
  if (d.showLegend) {
    let lx = padL, row = 0;
    legItems.forEach((it) => {
      const iw = 24 + Math.max(40, (it.name || "").length * 6.2);
      if (lx > padL && lx + iw > W - 12) { lx = padL; row++; }
      legRows.push({ x: lx, row, name: it.name, color: it.color });
      lx += iw;
    });
  }
  const legRowCount = legRows.length ? legRows[legRows.length - 1].row + 1 : 0;
  const legH = d.showLegend ? legRowCount * 16 + 10 : 0;
  const padB = (isBar ? 28 : 34) + legH;
  const plotW = Math.max(80, W - padL - padR);
  const plotH = Math.max(80, H - padT - padB);
  const allVals = d.series.flatMap((s) => s.values.filter((v) => Number.isFinite(v)));
  const rawMax = Math.max(0, ...allVals);
  const rawMin = Math.min(0, ...allVals);
  const span = Math.max(1, (rawMax - rawMin) * 1.1 || 1);
  const maxV = rawMax === 0 && rawMin < 0 ? 0 : rawMin + span;
  const minV = rawMin < 0 ? rawMin * 1.1 : 0;
  const vRange = Math.max(1e-6, maxV - minV);

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="background:#fff;border:1px solid #d9dee5;border-radius:4px;max-width:100%">`,
  ];
  if (d.title) {
    parts.push(`<text x="${W / 2}" y="22" text-anchor="middle" font-family="Calibri,Arial,sans-serif" font-size="14" font-weight="700" fill="#222">${esc(d.title)}</text>`);
  }

  if (d.kind === "pie" || d.kind === "doughnut") {
    const vals = (d.series[0]?.values ?? []).map((v) => (Number.isFinite(v) ? Math.max(0, v) : 0));
    const total = vals.reduce((a, b) => a + b, 0);
    const cx = W / 2, cy = padT + plotH / 2, r = Math.min(plotW, plotH) / 2 - 8;
    if (total <= 0) {
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#e5e7eb" stroke="#cbd5e1" stroke-width="1"/>`);
    } else {
      let ang = -Math.PI / 2;
      vals.forEach((posV, i) => {
        if (posV <= 0) return;
        const slice = (posV / total) * Math.PI * 2;
        const col = CHART_PALETTE[i % CHART_PALETTE.length];
        if (slice >= Math.PI * 2 - 1e-4) {
          parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}" stroke="#fff" stroke-width="1.5"/>`);
          if (d.showLabels) {
            parts.push(`<text x="${cx}" y="${d.kind === "doughnut" ? (cy - r * 0.72).toFixed(1) : (cy + 4).toFixed(1)}" text-anchor="middle" font-size="11" fill="#fff" font-weight="700">100%</text>`);
          }
        } else {
          const x1 = cx + r * Math.cos(ang), y1 = cy + r * Math.sin(ang);
          const x2 = cx + r * Math.cos(ang + slice), y2 = cy + r * Math.sin(ang + slice);
          const large = slice > Math.PI ? 1 : 0;
          parts.push(`<path d="M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${large},1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${col}" stroke="#fff" stroke-width="1.5"/>`);
          if (d.showLabels && slice > 0.25) {
            const ma = ang + slice / 2;
            parts.push(`<text x="${(cx + r * 0.62 * Math.cos(ma)).toFixed(1)}" y="${(cy + r * 0.62 * Math.sin(ma)).toFixed(1)}" text-anchor="middle" font-size="10" fill="#fff" font-weight="700">${Math.round((posV / total) * 100)}%</text>`);
          }
        }
        ang += slice;
      });
    }
    if (d.kind === "doughnut") {
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${(r * 0.52).toFixed(1)}" fill="#fff"/>`);
    }
  } else {
    const valToY = (v: number) => padT + plotH - (((Number.isFinite(v) ? v : 0) - minV) / vRange) * plotH;
    const valToX = (v: number) => padL + (((Number.isFinite(v) ? v : 0) - minV) / vRange) * plotW;
    const zeroY = valToY(0);
    const zeroX = valToX(0);
    for (let g = 0; g <= 4; g++) {
      const gvRaw = minV + (vRange * g) / 4;
      const gv = Math.abs(gvRaw) < 1e-6 ? 0 : Math.round(gvRaw * 10) / 10;
      if (isBar) {
        const gx = valToX(gvRaw);
        if (d.showGrid) parts.push(`<line x1="${gx.toFixed(1)}" y1="${padT}" x2="${gx.toFixed(1)}" y2="${padT + plotH}" stroke="${gv === 0 ? "#94a3b8" : "#e5e8ec"}" stroke-width="1"/>`);
        parts.push(`<text x="${gx.toFixed(1)}" y="${padT + plotH + 14}" text-anchor="middle" font-size="10" fill="#666">${gv}</text>`);
      } else {
        const gy = valToY(gvRaw);
        if (d.showGrid) parts.push(`<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${padL + plotW}" y2="${gy.toFixed(1)}" stroke="${gv === 0 ? "#94a3b8" : "#e5e8ec"}" stroke-width="1"/>`);
        parts.push(`<text x="${padL - 6}" y="${(gy + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="#666">${gv}</text>`);
      }
    }
    const nCat = Math.max(1, d.categories.length);
    const nSer = Math.max(1, d.series.length);

    if (d.kind === "column") {
      const grpW = plotW / nCat;
      const barW = Math.max(6, (grpW * 0.72) / nSer);
      d.series.forEach((s, si) => {
        const col = safeColor(s.color, CHART_PALETTE[si % CHART_PALETTE.length]);
        s.values.forEach((rawV, ci) => {
          const v = Number.isFinite(rawV) ? rawV : 0;
          const x = padL + ci * grpW + grpW * 0.14 + si * barW;
          const vy = valToY(v);
          const y = Math.min(vy, zeroY);
          const h = Math.abs(vy - zeroY);
          parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(1, barW - 1).toFixed(1)}" height="${h.toFixed(1)}" fill="${col}"/>`);
          if (d.showLabels) parts.push(`<text x="${(x + barW / 2).toFixed(1)}" y="${(v >= 0 ? y - 3 : y + h + 10).toFixed(1)}" text-anchor="middle" font-size="9" fill="#333">${v}</text>`);
        });
      });
    } else if (isBar) {
      const grpH = plotH / nCat;
      const barH = Math.max(5, (grpH * 0.72) / nSer);
      d.series.forEach((s, si) => {
        const col = safeColor(s.color, CHART_PALETTE[si % CHART_PALETTE.length]);
        s.values.forEach((rawV, ci) => {
          const v = Number.isFinite(rawV) ? rawV : 0;
          const y = padT + ci * grpH + grpH * 0.14 + si * barH;
          const vx = valToX(v);
          const x = Math.min(vx, zeroX);
          const w = Math.abs(vx - zeroX);
          parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1, barH - 1).toFixed(1)}" fill="${col}"/>`);
          if (d.showLabels) parts.push(`<text x="${(v >= 0 ? x + w + 4 : x - 4).toFixed(1)}" y="${(y + barH / 2 + 3).toFixed(1)}" text-anchor="${v >= 0 ? "start" : "end"}" font-size="9" fill="#333">${v}</text>`);
        });
      });
      d.categories.forEach((cat, ci) => {
        const cy = padT + (ci + 0.5) * grpH;
        parts.push(`<text x="${padL - 8}" y="${(cy + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="#444">${esc(cat)}</text>`);
      });
    } else {
      d.series.forEach((s, si) => {
        const col = safeColor(s.color, CHART_PALETTE[si % CHART_PALETTE.length]);
        const vals = s.values.map((v) => (Number.isFinite(v) ? v : 0));
        const pts = vals.map((v, ci) => [padL + ((ci + 0.5) / nCat) * plotW, valToY(v)]);
        if (d.kind === "area" && pts.length) {
          const poly = `${padL + (0.5 / nCat) * plotW},${zeroY.toFixed(1)} ${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")} ${pts[pts.length - 1][0].toFixed(1)},${zeroY.toFixed(1)}`;
          parts.push(`<polygon points="${poly}" fill="${col}" fill-opacity="0.22"/>`);
        }
        if (d.kind !== "scatter" && pts.length) {
          parts.push(`<polyline points="${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" fill="none" stroke="${col}" stroke-width="2.2"/>`);
        }
        pts.forEach(([x, y], ci) => {
          parts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${col}"/>`);
          if (d.showLabels) parts.push(`<text x="${x.toFixed(1)}" y="${(vals[ci] >= 0 ? y - 6 : y + 12).toFixed(1)}" text-anchor="middle" font-size="9" fill="#333">${vals[ci]}</text>`);
        });
      });
    }
    if (!isBar) {
      d.categories.forEach((cat, ci) => {
        const cx = padL + ((ci + 0.5) / nCat) * plotW;
        parts.push(`<text x="${cx.toFixed(1)}" y="${padT + plotH + 14}" text-anchor="middle" font-size="10" fill="#444">${esc(cat)}</text>`);
      });
    }
  }

  if (d.showLegend && legRows.length) {
    const legTop = H - legH + 2;
    legRows.forEach((it) => {
      const ly = legTop + it.row * 16;
      parts.push(`<rect x="${it.x}" y="${ly}" width="10" height="10" fill="${it.color}"/><text x="${it.x + 14}" y="${ly + 9}" font-size="10" fill="#333">${esc(it.name)}</text>`);
    });
  }
  parts.push("</svg>");
  return parts.join("");
}

/* ==================== ChartData → ECMA-376 DrawingML Chart XML ==================== */
function strLit(vals: string[]): string {
  const pts = vals.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v)}</c:v></c:pt>`).join("");
  return `<c:strLit><c:ptCount val="${vals.length}"/>${pts}</c:strLit>`;
}

function numLit(vals: number[]): string {
  const pts = vals
    .map((v, i) => `<c:pt idx="${i}"><c:v>${Number.isFinite(v) ? v : 0}</c:v></c:pt>`)
    .join("");
  return `<c:numLit><c:formatCode>General</c:formatCode><c:ptCount val="${vals.length}"/>${pts}</c:numLit>`;
}

function dlblsXml(showVal: boolean, isPie: boolean): string {
  return (
    `<c:dLbls>` +
    `<c:showLegendKey val="0"/>` +
    `<c:showVal val="${showVal && !isPie ? "1" : "0"}"/>` +
    `<c:showCatName val="0"/>` +
    `<c:showSerName val="0"/>` +
    `<c:showPercent val="${showVal && isPie ? "1" : "0"}"/>` +
    `<c:showBubbleSize val="0"/>` +
    `</c:dLbls>`
  );
}

function catAxXml(id: number, crossId: number, pos: "b" | "l"): string {
  return (
    `<c:catAx>` +
    `<c:axId val="${id}"/>` +
    `<c:scaling><c:orientation val="minMax"/></c:scaling>` +
    `<c:delete val="0"/>` +
    `<c:axPos val="${pos}"/>` +
    `<c:majorTickMark val="out"/>` +
    `<c:minorTickMark val="none"/>` +
    `<c:tickLblPos val="nextTo"/>` +
    `<c:crossAx val="${crossId}"/>` +
    `<c:crosses val="autoZero"/>` +
    `<c:auto val="1"/>` +
    `<c:lblAlgn val="ctr"/>` +
    `<c:lblOffset val="100"/>` +
    `</c:catAx>`
  );
}

function valAxXml(id: number, crossId: number, pos: "b" | "l", showGrid: boolean): string {
  return (
    `<c:valAx>` +
    `<c:axId val="${id}"/>` +
    `<c:scaling><c:orientation val="minMax"/></c:scaling>` +
    `<c:delete val="0"/>` +
    `<c:axPos val="${pos}"/>` +
    (showGrid ? `<c:majorGridlines/>` : "") +
    `<c:numFmt formatCode="General" sourceLinked="0"/>` +
    `<c:majorTickMark val="out"/>` +
    `<c:minorTickMark val="none"/>` +
    `<c:tickLblPos val="nextTo"/>` +
    `<c:crossAx val="${crossId}"/>` +
    `<c:crosses val="autoZero"/>` +
    `<c:crossBetween val="between"/>` +
    `</c:valAx>`
  );
}

export function buildChartXml(input: ChartData, docLang = "ru-RU"): string {
  const d = normalizeChartData(input);
  if (!d) throw new Error("Некорректные данные диаграммы");
  const lang = (docLang || "ru-RU").replace(/[^A-Za-z0-9-]/g, "") || "ru-RU";
  const AX_CAT = 1001;
  const AX_VAL = 1002;
  const titleXml = d.title
    ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1400" b="1"/></a:pPr><a:r><a:rPr lang="${esc(lang)}" sz="1400" b="1"/><a:t>${esc(d.title)}</a:t></a:r></a:p></c:rich></c:tx><c:layout/><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`
    : `<c:autoTitleDeleted val="1"/>`;
  const legendXml = d.showLegend
    ? `<c:legend><c:legendPos val="b"/><c:layout/><c:overlay val="0"/></c:legend>`
    : "";

  let plotInner = "";
  if (d.kind === "column" || d.kind === "bar") {
    const dir = d.kind === "bar" ? "bar" : "col";
    const sers = d.series
      .map(
        (s, si) =>
          `<c:ser>` +
          `<c:idx val="${si}"/><c:order val="${si}"/>` +
          `<c:tx><c:v>${esc(s.name)}</c:v></c:tx>` +
          `<c:spPr><a:solidFill><a:srgbClr val="${hex6(s.color, CHART_PALETTE[si % CHART_PALETTE.length].slice(1))}"/></a:solidFill></c:spPr>` +
          `<c:invertIfNegative val="0"/>` +
          dlblsXml(d.showLabels, false) +
          `<c:cat>${strLit(d.categories)}</c:cat>` +
          `<c:val>${numLit(s.values)}</c:val>` +
          `</c:ser>`,
      )
      .join("");
    const axPosCat = d.kind === "bar" ? "l" : "b";
    const axPosVal = d.kind === "bar" ? "b" : "l";
    plotInner =
      `<c:barChart><c:barDir val="${dir}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${sers}<c:gapWidth val="150"/><c:overlap val="0"/><c:axId val="${AX_CAT}"/><c:axId val="${AX_VAL}"/></c:barChart>` +
      catAxXml(AX_CAT, AX_VAL, axPosCat) +
      valAxXml(AX_VAL, AX_CAT, axPosVal, d.showGrid);
  } else if (d.kind === "line") {
    const sers = d.series
      .map((s, si) => {
        const hx = hex6(s.color, CHART_PALETTE[si % CHART_PALETTE.length].slice(1));
        return (
          `<c:ser>` +
          `<c:idx val="${si}"/><c:order val="${si}"/>` +
          `<c:tx><c:v>${esc(s.name)}</c:v></c:tx>` +
          `<c:spPr><a:ln w="28575"><a:solidFill><a:srgbClr val="${hx}"/></a:solidFill></a:ln></c:spPr>` +
          `<c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr><a:solidFill><a:srgbClr val="${hx}"/></a:solidFill></c:spPr></c:marker>` +
          dlblsXml(d.showLabels, false) +
          `<c:cat>${strLit(d.categories)}</c:cat>` +
          `<c:val>${numLit(s.values)}</c:val>` +
          `<c:smooth val="0"/>` +
          `</c:ser>`
        );
      })
      .join("");
    plotInner =
      `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${sers}<c:marker val="1"/><c:smooth val="0"/><c:axId val="${AX_CAT}"/><c:axId val="${AX_VAL}"/></c:lineChart>` +
      catAxXml(AX_CAT, AX_VAL, "b") +
      valAxXml(AX_VAL, AX_CAT, "l", d.showGrid);
  } else if (d.kind === "area") {
    const sers = d.series
      .map((s, si) => {
        const hx = hex6(s.color, CHART_PALETTE[si % CHART_PALETTE.length].slice(1));
        return (
          `<c:ser>` +
          `<c:idx val="${si}"/><c:order val="${si}"/>` +
          `<c:tx><c:v>${esc(s.name)}</c:v></c:tx>` +
          `<c:spPr><a:solidFill><a:srgbClr val="${hx}"><a:alpha val="65000"/></a:srgbClr></a:solidFill><a:ln w="19050"><a:solidFill><a:srgbClr val="${hx}"/></a:solidFill></a:ln></c:spPr>` +
          dlblsXml(d.showLabels, false) +
          `<c:cat>${strLit(d.categories)}</c:cat>` +
          `<c:val>${numLit(s.values)}</c:val>` +
          `</c:ser>`
        );
      })
      .join("");
    plotInner =
      `<c:areaChart><c:grouping val="standard"/><c:varyColors val="0"/>${sers}<c:axId val="${AX_CAT}"/><c:axId val="${AX_VAL}"/></c:areaChart>` +
      catAxXml(AX_CAT, AX_VAL, "b") +
      valAxXml(AX_VAL, AX_CAT, "l", d.showGrid);
  } else if (d.kind === "pie" || d.kind === "doughnut") {
    const s0 = d.series[0];
    const pts = d.categories
      .map(
        (_, i) =>
          `<c:dPt><c:idx val="${i}"/><c:spPr><a:solidFill><a:srgbClr val="${CHART_PALETTE[i % CHART_PALETTE.length].slice(1).toUpperCase()}"/></a:solidFill></c:spPr></c:dPt>`,
      )
      .join("");
    const ser =
      `<c:ser>` +
      `<c:idx val="0"/><c:order val="0"/>` +
      `<c:tx><c:v>${esc(s0.name)}</c:v></c:tx>` +
      pts +
      dlblsXml(d.showLabels, true) +
      `<c:cat>${strLit(d.categories)}</c:cat>` +
      `<c:val>${numLit(s0.values.map((v) => Math.max(0, v)))}</c:val>` +
      `</c:ser>`;
    plotInner =
      d.kind === "pie"
        ? `<c:pieChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/></c:pieChart>`
        : `<c:doughnutChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/><c:holeSize val="52"/></c:doughnutChart>`;
  } else {
    // scatter
    const xs = d.categories.map((_, i) => i + 1);
    const sers = d.series
      .map((s, si) => {
        const hx = hex6(s.color, CHART_PALETTE[si % CHART_PALETTE.length].slice(1));
        return (
          `<c:ser>` +
          `<c:idx val="${si}"/><c:order val="${si}"/>` +
          `<c:tx><c:v>${esc(s.name)}</c:v></c:tx>` +
          `<c:spPr><a:ln><a:noFill/></a:ln></c:spPr>` +
          `<c:marker><c:symbol val="circle"/><c:size val="7"/><c:spPr><a:solidFill><a:srgbClr val="${hx}"/></a:solidFill></c:spPr></c:marker>` +
          dlblsXml(d.showLabels, false) +
          `<c:xVal>${numLit(xs)}</c:xVal>` +
          `<c:yVal>${numLit(s.values)}</c:yVal>` +
          `<c:smooth val="0"/>` +
          `</c:ser>`
        );
      })
      .join("");
    plotInner =
      `<c:scatterChart><c:scatterStyle val="marker"/><c:varyColors val="0"/>${sers}<c:axId val="${AX_CAT}"/><c:axId val="${AX_VAL}"/></c:scatterChart>` +
      valAxXml(AX_CAT, AX_VAL, "b", false) +
      valAxXml(AX_VAL, AX_CAT, "l", d.showGrid);
  }

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<c:chartSpace xmlns:c="${NS_C}" xmlns:a="${NS_A}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<c:date1904 val="0"/>` +
    `<c:lang val="${esc(lang)}"/>` +
    `<c:roundedCorners val="0"/>` +
    `<c:chart>` +
    titleXml +
    `<c:plotArea><c:layout/>${plotInner}</c:plotArea>` +
    legendXml +
    `<c:plotVisOnly val="1"/>` +
    `<c:dispBlanksAs val="gap"/>` +
    `<c:showDLblsOverMax val="0"/>` +
    `</c:chart>` +
    `</c:chartSpace>`
  );
}

/* ==================== ECMA-376 DrawingML Chart XML → ChartData ==================== */
function firstByLocal(parent: Element | Document | null | undefined, name: string): Element | null {
  if (!parent) return null;
  for (const ch of Array.from(parent.children)) {
    if (ch.localName === name) return ch;
  }
  return null;
}

function allByLocal(parent: Element | null | undefined, name: string): Element[] {
  if (!parent) return [];
  return Array.from(parent.children).filter((ch) => ch.localName === name);
}

function valAttr(el: Element | null | undefined): string | null {
  if (!el) return null;
  return el.getAttribute("val");
}

function readPointsFromLitOrCache(container: Element | null): string[] {
  if (!container) return [];
  const data =
    firstByLocal(container, "strLit") ??
    firstByLocal(firstByLocal(container, "strRef"), "strCache") ??
    firstByLocal(container, "numLit") ??
    firstByLocal(firstByLocal(container, "numRef"), "numCache");
  if (!data) return [];
  const pts = allByLocal(data, "pt");
  if (!pts.length) return [];
  const indexed: { idx: number; v: string }[] = [];
  pts.forEach((pt, pos) => {
    const idxRaw = pt.getAttribute("idx");
    const idx = idxRaw !== null && Number.isFinite(+idxRaw) ? +idxRaw : pos;
    const v = firstByLocal(pt, "v")?.textContent ?? "";
    indexed.push({ idx, v });
  });
  indexed.sort((a, b) => a.idx - b.idx);
  const maxIdx = Math.max(indexed.length - 1, ...indexed.map((p) => p.idx));
  const out = Array.from({ length: maxIdx + 1 }, () => "");
  for (const p of indexed) out[p.idx] = p.v;
  return out;
}

function readSeriesColor(ser: Element, si: number): string {
  const spPr = firstByLocal(ser, "spPr");
  if (spPr) {
    const solid = firstByLocal(spPr, "solidFill") ?? firstByLocal(firstByLocal(spPr, "ln"), "solidFill");
    const rgb = firstByLocal(solid, "srgbClr");
    const rv = rgb?.getAttribute("val");
    if (rv && /^[0-9a-f]{6}$/i.test(rv)) return "#" + rv.toUpperCase();
  }
  const markerSp = firstByLocal(firstByLocal(ser, "marker"), "spPr");
  const mRgb = firstByLocal(firstByLocal(markerSp, "solidFill"), "srgbClr")?.getAttribute("val");
  if (mRgb && /^[0-9a-f]{6}$/i.test(mRgb)) return "#" + mRgb.toUpperCase();
  return CHART_PALETTE[si % CHART_PALETTE.length];
}

function readSeriesTitle(ser: Element, si: number): string {
  const tx = firstByLocal(ser, "tx");
  if (!tx) return `Серия ${si + 1}`;
  const direct = firstByLocal(tx, "v")?.textContent?.trim();
  if (direct) return direct;
  const cached = readPointsFromLitOrCache(tx)[0]?.trim();
  return cached || `Серия ${si + 1}`;
}

function readChartTitle(chartEl: Element): string {
  const titleEl = firstByLocal(chartEl, "title");
  if (!titleEl) return "";
  const texts: string[] = [];
  for (const node of Array.from(titleEl.getElementsByTagName("*"))) {
    if (node.localName === "t" || node.localName === "v") {
      if (node.textContent) texts.push(node.textContent);
    }
  }
  return texts.join("").trim();
}

/** Parses supported single-plot DrawingML charts into editable ChartData.
 * Returns null for unsupported chart types (combo, 3D, radar, stock, surface, bubble)
 * so the caller can preserve them via opaque OPC passthrough. */
export function parseChartXml(xml: string): ChartData | null {
  if (typeof DOMParser === "undefined") return null;
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) return null;
  const chartSpace = doc.documentElement;
  const chartEl = firstByLocal(chartSpace, "chart");
  const plotArea = firstByLocal(chartEl, "plotArea");
  if (!chartEl || !plotArea) return null;

  const supportedNames = new Set([
    "barChart",
    "lineChart",
    "areaChart",
    "pieChart",
    "doughnutChart",
    "scatterChart",
  ]);
  const plotCharts = Array.from(plotArea.children).filter((ch) => /Chart$/.test(ch.localName));
  if (plotCharts.length !== 1 || !supportedNames.has(plotCharts[0].localName)) return null;

  const cEl = plotCharts[0];
  let kind: ChartKind = "column";
  if (cEl.localName === "barChart") {
    const dir = valAttr(firstByLocal(cEl, "barDir")) || "col";
    kind = dir === "bar" ? "bar" : "column";
  } else if (cEl.localName === "lineChart") kind = "line";
  else if (cEl.localName === "areaChart") kind = "area";
  else if (cEl.localName === "pieChart") kind = "pie";
  else if (cEl.localName === "doughnutChart") kind = "doughnut";
  else if (cEl.localName === "scatterChart") kind = "scatter";

  const serEls = allByLocal(cEl, "ser");
  if (!serEls.length) return null;

  let categories: string[] = [];
  const series: ChartSeries[] = [];
  let showLabels = false;

  for (let si = 0; si < serEls.length; si++) {
    const ser = serEls[si];
    const dl = firstByLocal(ser, "dLbls") ?? firstByLocal(cEl, "dLbls");
    if (dl) {
      const sv = valAttr(firstByLocal(dl, "showVal"));
      const sp = valAttr(firstByLocal(dl, "showPercent"));
      if (sv === "1" || sv === "true" || sp === "1" || sp === "true") showLabels = true;
    }
    const catEl = kind === "scatter" ? firstByLocal(ser, "xVal") : firstByLocal(ser, "cat");
    const valEl = kind === "scatter" ? firstByLocal(ser, "yVal") : firstByLocal(ser, "val");
    if (!categories.length && catEl) {
      categories = readPointsFromLitOrCache(catEl);
    }
    const rawVals = readPointsFromLitOrCache(valEl);
    if (!rawVals.length) return null;
    series.push({
      name: readSeriesTitle(ser, si),
      values: rawVals.map((v) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
      }),
      color: readSeriesColor(ser, si),
    });
  }

  const maxLen = Math.max(categories.length, ...series.map((s) => s.values.length), 1);
  if (!categories.length) {
    categories = Array.from({ length: maxLen }, (_, i) => String(i + 1));
  }
  const hasGrid = Array.from(plotArea.getElementsByTagName("*")).some(
    (el) => el.localName === "majorGridlines",
  );
  return normalizeChartData({
    kind,
    title: readChartTitle(chartEl),
    categories,
    series,
    showLegend: !!firstByLocal(chartEl, "legend"),
    showLabels,
    showGrid: kind === "pie" || kind === "doughnut" ? false : hasGrid,
  });
}
