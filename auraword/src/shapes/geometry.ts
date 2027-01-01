/* Shape library: DrawingML preset names (a:prstGeom/@prst) + editor-preview geometry.
 * The preview path only has to look like the preset; the exported DOCX carries the preset NAME, so Word/LibreOffice/ONLYOFFICE
 * draw their own exact geometry (default adjust values). */
export interface Seg { d: string; fill?: boolean; stroke?: boolean; light?: number; dark?: number; eo?: boolean; norm?: boolean }
export interface ShapeDef { prst: string; name: string; line?: boolean }
export interface ShapeCat { cat: string; items: ShapeDef[] }

const D = (prst: string, name: string, line = false): ShapeDef => ({ prst, name, line });
export const SHAPE_CATS: ShapeCat[] = [
  { cat: "Линии", items: [D("line", "Линия", true), D("straightConnector1", "Стрелка", true), D("bentConnector3", "Соединитель: уголок", true), D("curvedConnector3", "Соединитель: дуга", true)] },
  { cat: "Прямоугольники", items: [D("rect", "Прямоугольник"), D("roundRect", "Прямоугольник: скруглённые углы"), D("snip1Rect", "Прямоугольник: один вырезанный угол"), D("snip2SameRect", "Прямоугольник: два вырезанных угла"), D("round1Rect", "Прямоугольник: один скруглённый угол"), D("round2SameRect", "Прямоугольник: два скруглённых угла")] },
  { cat: "Основные фигуры", items: [D("ellipse", "Овал"), D("triangle", "Равнобедренный треугольник"), D("rtTriangle", "Прямоугольный треугольник"), D("parallelogram", "Параллелограмм"), D("trapezoid", "Трапеция"), D("diamond", "Ромб"), D("pentagon", "Правильный пятиугольник"), D("hexagon", "Шестиугольник"), D("heptagon", "Семиугольник"), D("octagon", "Восьмиугольник"), D("decagon", "Десятиугольник"), D("dodecagon", "Двенадцатиугольник"), D("pie", "Круговая диаграмма"), D("chord", "Хорда"), D("teardrop", "Капля"), D("frame", "Рамка"), D("halfFrame", "Половина рамки"), D("corner", "Уголок"), D("diagStripe", "Диагональная полоса"), D("plus", "Крест"), D("plaque", "Табличка"), D("can", "Цилиндр"), D("cube", "Куб"), D("bevel", "Багетная рамка"), D("donut", "Кольцо"), D("noSmoking", "Знак «Запрещено»"), D("blockArc", "Арка"), D("foldedCorner", "Загнутый угол"), D("smileyFace", "Улыбающееся лицо"), D("heart", "Сердце"), D("lightningBolt", "Молния"), D("sun", "Солнце"), D("moon", "Месяц"), D("cloud", "Облако"), D("arc", "Дуга", true), D("leftBracket", "Левая скобка", true), D("rightBracket", "Правая скобка", true), D("leftBrace", "Левая фигурная скобка", true), D("rightBrace", "Правая фигурная скобка", true), D("bracketPair", "Двойные скобки", true), D("bracePair", "Двойные фигурные скобки", true)] },
  { cat: "Фигурные стрелки", items: [D("rightArrow", "Стрелка вправо"), D("leftArrow", "Стрелка влево"), D("upArrow", "Стрелка вверх"), D("downArrow", "Стрелка вниз"), D("leftRightArrow", "Стрелка влево-вправо"), D("upDownArrow", "Стрелка вверх-вниз"), D("quadArrow", "Четырёхсторонняя стрелка"), D("bentArrow", "Изогнутая стрелка"), D("uturnArrow", "Стрелка с разворотом"), D("notchedRightArrow", "Стрелка вправо с вырезом"), D("stripedRightArrow", "Полосатая стрелка вправо"), D("homePlate", "Пятиугольник (стрелка)"), D("chevron", "Шеврон"), D("rightArrowCallout", "Выноска со стрелкой вправо")] },
  { cat: "Фигуры для уравнений", items: [D("mathPlus", "Плюс"), D("mathMinus", "Минус"), D("mathMultiply", "Умножение"), D("mathDivide", "Деление"), D("mathEqual", "Равно"), D("mathNotEqual", "Не равно")] },
  { cat: "Блок-схема", items: [D("flowChartProcess", "Процесс"), D("flowChartAlternateProcess", "Альтернативный процесс"), D("flowChartDecision", "Решение"), D("flowChartInputOutput", "Данные"), D("flowChartPredefinedProcess", "Предопределённый процесс"), D("flowChartInternalStorage", "Внутреннее хранилище"), D("flowChartDocument", "Документ"), D("flowChartTerminator", "Знак завершения"), D("flowChartPreparation", "Подготовка"), D("flowChartManualInput", "Ручной ввод"), D("flowChartManualOperation", "Ручное управление"), D("flowChartConnector", "Узел"), D("flowChartOffpageConnector", "Ссылка на другую страницу"), D("flowChartPunchedCard", "Карточка"), D("flowChartCollate", "Объединение"), D("flowChartSort", "Сортировка"), D("flowChartExtract", "Извлечение"), D("flowChartMerge", "Слияние"), D("flowChartDelay", "Задержка"), D("flowChartMagneticDisk", "Магнитный диск"), D("flowChartDisplay", "Отображение"), D("flowChartSummingJunction", "Суммирующий узел"), D("flowChartOr", "Или")] },
  { cat: "Звёзды и ленты", items: [D("star4", "Звезда: 4 точки"), D("star5", "Звезда: 5 точек"), D("star6", "Звезда: 6 точек"), D("star7", "Звезда: 7 точек"), D("star8", "Звезда: 8 точек"), D("star10", "Звезда: 10 точек"), D("star12", "Звезда: 12 точек"), D("star16", "Звезда: 16 точек"), D("star24", "Звезда: 24 точки"), D("star32", "Звезда: 32 точки"), D("irregularSeal1", "Взрыв 1"), D("irregularSeal2", "Взрыв 2"), D("ribbon2", "Лента: загнутая вверх"), D("ribbon", "Лента: загнутая вниз"), D("wave", "Волна"), D("doubleWave", "Двойная волна")] },
  { cat: "Выноски", items: [D("wedgeRectCallout", "Выноска: прямоугольник"), D("wedgeRoundRectCallout", "Выноска: скруглённый прямоугольник"), D("wedgeEllipseCallout", "Выноска: овал"), D("cloudCallout", "Выноска: облако"), D("borderCallout1", "Выноска: линия")] },
];
export const ALL_SHAPES = SHAPE_CATS.flatMap((c) => c.items);
export const shapeName = (prst: string) => ALL_SHAPES.find((s) => s.prst === prst)?.name ?? prst;
export const isLinePrst = (prst: string) => ["line", "straightConnector1", "bentConnector3", "curvedConnector3"].includes(prst);
export const isOpenPrst = (prst: string) => isLinePrst(prst) || ["arc", "leftBracket", "rightBracket", "leftBrace", "rightBrace", "bracketPair", "bracePair"].includes(prst);

const f = (n: number) => +n.toFixed(2);
const P = (pts: number[][], w: number, h: number) => "M" + pts.map(([x, y]) => `${f(x * w)},${f(y * h)}`).join("L") + "Z";
const poly = (pts: number[][]) => "M" + pts.map(([x, y]) => `${f(x)},${f(y)}`).join("L") + "Z";
const ngon = (n: number, w: number, h: number, rot = -Math.PI / 2) => poly(Array.from({ length: n }, (_, i) => [w / 2 + (w / 2) * Math.cos(rot + (2 * Math.PI * i) / n), h / 2 + (h / 2) * Math.sin(rot + (2 * Math.PI * i) / n)]));
const star = (n: number, inner: number, w: number, h: number) => poly(Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + (Math.PI * i) / n, r = i % 2 ? inner : 1; return [w / 2 + (w / 2) * r * Math.cos(a), h / 2 + (h / 2) * r * Math.sin(a)]; }));
const ell = (cx: number, cy: number, rx: number, ry: number) => `M${f(cx - rx)},${f(cy)}A${f(rx)},${f(ry)} 0 1 0 ${f(cx + rx)},${f(cy)}A${f(rx)},${f(ry)} 0 1 0 ${f(cx - rx)},${f(cy)}Z`;
const rr = (x: number, y: number, w: number, h: number, r: number) => `M${f(x + r)},${f(y)}H${f(x + w - r)}A${f(r)},${f(r)} 0 0 1 ${f(x + w)},${f(y + r)}V${f(y + h - r)}A${f(r)},${f(r)} 0 0 1 ${f(x + w - r)},${f(y + h)}H${f(x + r)}A${f(r)},${f(r)} 0 0 1 ${f(x)},${f(y + h - r)}V${f(y + r)}A${f(r)},${f(r)} 0 0 1 ${f(x + r)},${f(y)}Z`;
const rect = (x: number, y: number, w: number, h: number) => `M${f(x)},${f(y)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;
const S = (d: string, o: Partial<Seg> = {}): Seg => ({ d, ...o });

/** segments of the preview geometry in a w×h box (px) */
export function shapeSegs(prst: string, w: number, h: number): Seg[] {
  const m = Math.min(w, h), cx = w / 2, cy = h / 2;
  const hArrow = (dir: 1 | -1, both = false): number[][] => { // horizontal arrow outline
    const sh = h * 0.5, hl = Math.min(m * 0.5, both ? w / 2 : w), y1 = (h - sh) / 2, y2 = (h + sh) / 2;
    if (both) return [[0, cy], [hl, 0], [hl, y1], [w - hl, y1], [w - hl, 0], [w, cy], [w - hl, h], [w - hl, y2], [hl, y2], [hl, h]];
    const p = [[0, y1], [w - hl, y1], [w - hl, 0], [w, cy], [w - hl, h], [w - hl, y2], [0, y2]];
    return dir === 1 ? p : p.map(([x, y]) => [w - x, y]);
  };
  const vArrow = (dir: 1 | -1, both = false): number[][] => {
    const sh = w * 0.5, hl = Math.min(m * 0.5, both ? h / 2 : h), x1 = (w - sh) / 2, x2 = (w + sh) / 2;
    if (both) return [[cx, 0], [w, hl], [x2, hl], [x2, h - hl], [w, h - hl], [cx, h], [0, h - hl], [x1, h - hl], [x1, hl], [0, hl]];
    const p = [[x1, h], [x1, hl], [0, hl], [cx, 0], [w, hl], [x2, hl], [x2, h]];
    return dir === 1 ? p : p.map(([x, y]) => [x, h - y]);
  };
  switch (prst) {
    case "line": case "straightConnector1": return [S(`M0,0L${w},${h}`, { fill: false })];
    case "bentConnector3": return [S(`M0,0H${w / 2}V${h}H${w}`, { fill: false })];
    case "curvedConnector3": return [S(`M0,0C${w / 2},0 ${w / 2},${h} ${w},${h}`, { fill: false })];
    case "rect": case "flowChartProcess": return [S(rect(0, 0, w, h))];
    case "roundRect": return [S(rr(0, 0, w, h, m * 0.1667))];
    case "flowChartAlternateProcess": return [S(rr(0, 0, w, h, m * 0.1667))];
    case "snip1Rect": { const s = m * 0.1667; return [S(poly([[0, 0], [w - s, 0], [w, s], [w, h], [0, h]]))]; }
    case "snip2SameRect": { const s = m * 0.1667; return [S(poly([[s, 0], [w - s, 0], [w, s], [w, h], [0, h], [0, s]]))]; }
    case "round1Rect": { const r = m * 0.1667; return [S(`M0,0H${f(w - r)}A${f(r)},${f(r)} 0 0 1 ${w},${f(r)}V${h}H0Z`)]; }
    case "round2SameRect": { const r = m * 0.1667; return [S(`M${f(r)},0H${f(w - r)}A${f(r)},${f(r)} 0 0 1 ${w},${f(r)}V${h}H0V${f(r)}A${f(r)},${f(r)} 0 0 1 ${f(r)},0Z`)]; }
    case "ellipse": case "flowChartConnector": return [S(ell(cx, cy, cx, cy))];
    case "triangle": case "flowChartExtract": return [S(P([[0.5, 0], [1, 1], [0, 1]], w, h))];
    case "flowChartMerge": return [S(P([[0, 0], [1, 0], [0.5, 1]], w, h))];
    case "rtTriangle": return [S(P([[0, 0], [1, 1], [0, 1]], w, h))];
    case "parallelogram": { const o = Math.min(m * 0.25, w / 2); return [S(poly([[o, 0], [w, 0], [w - o, h], [0, h]]))]; }
    case "flowChartInputOutput": return [S(P([[0.2, 0], [1, 0], [0.8, 1], [0, 1]], w, h))];
    case "trapezoid": { const o = Math.min(m * 0.25, w / 2); return [S(poly([[o, 0], [w - o, 0], [w, h], [0, h]]))]; }
    case "flowChartManualOperation": return [S(P([[0, 0], [1, 0], [0.8, 1], [0.2, 1]], w, h))];
    case "diamond": case "flowChartDecision": return [S(P([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], w, h))];
    case "flowChartSort": return [S(P([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], w, h)), S(`M0,${cy}H${w}`, { fill: false })];
    case "pentagon": return [S(ngon(5, w, h))];
    case "hexagon": case "flowChartPreparation": { const o = w * 0.2; return [S(poly([[o, 0], [w - o, 0], [w, cy], [w - o, h], [o, h], [0, cy]]))]; }
    case "heptagon": return [S(ngon(7, w, h))];
    case "octagon": { const s = m * 0.2929; return [S(poly([[s, 0], [w - s, 0], [w, s], [w, h - s], [w - s, h], [s, h], [0, h - s], [0, s]]))]; }
    case "decagon": return [S(ngon(10, w, h))];
    case "dodecagon": return [S(ngon(12, w, h))];
    case "pie": return [S(`M${cx},${cy}L${w},${cy}A${cx},${cy} 0 1 1 ${cx},0Z`)];
    case "chord": { const a1 = Math.PI / 4, p1 = [cx + cx * Math.cos(a1), cy + cy * Math.sin(a1)]; return [S(`M${f(p1[0])},${f(p1[1])}A${cx},${cy} 0 1 1 ${cx},0Z`)]; }
    case "teardrop": return [S(`M${w},0L${w},${cy}A${cx},${cy} 0 1 1 ${cx},0Z`)];
    case "frame": { const t = m * 0.125; return [S(rect(0, 0, w, h) + rect(t, t, w - 2 * t, h - 2 * t), { eo: true })]; }
    case "halfFrame": { const t = m * 0.33; return [S(poly([[0, 0], [w, 0], [w * 0.68, t], [t, t], [t, h * 0.68], [0, h]]))]; }
    case "corner": { const t = m * 0.5; return [S(poly([[0, 0], [t, 0], [t, h - t], [w, h - t], [w, h], [0, h]]))]; }
    case "diagStripe": return [S(P([[0, 0.5], [0.5, 0], [1, 0], [0, 1]], w, h))];
    case "plus": { const c = m * 0.25; return [S(poly([[c, 0], [w - c, 0], [w - c, c], [w, c], [w, h - c], [w - c, h - c], [w - c, h], [c, h], [c, h - c], [0, h - c], [0, c], [c, c]]))]; }
    case "plaque": { const s = m * 0.1667; return [S(`M${s},0H${w - s}A${s},${s} 0 0 0 ${w},${s}V${h - s}A${s},${s} 0 0 0 ${w - s},${h}H${s}A${s},${s} 0 0 0 0,${h - s}V${s}A${s},${s} 0 0 0 ${s},0Z`)]; }
    case "can": case "flowChartMagneticDisk": { const ry = h * 0.125; return [S(`M0,${ry}A${cx},${ry} 0 0 1 ${w},${ry}V${h - ry}A${cx},${ry} 0 0 1 0,${h - ry}Z`), S(`M0,${ry}A${cx},${ry} 0 0 0 ${w},${ry}A${cx},${ry} 0 0 0 0,${ry}Z`, { light: 0.3 })]; }
    case "cube": { const d = m * 0.25; return [S(rect(0, d, w - d, h - d)), S(poly([[0, d], [d, 0], [w, 0], [w - d, d]]), { light: 0.35 }), S(poly([[w - d, d], [w, 0], [w, h - d], [w - d, h]]), { dark: 0.25 })]; }
    case "bevel": { const b = m * 0.125; return [S(rect(0, 0, w, h)), S(rect(b, b, w - 2 * b, h - 2 * b)), S(poly([[0, 0], [w, 0], [w - b, b], [b, b]]), { light: 0.4 }), S(poly([[0, 0], [b, b], [b, h - b], [0, h]]), { light: 0.15 }), S(poly([[0, h], [b, h - b], [w - b, h - b], [w, h]]), { dark: 0.3 }), S(poly([[w, 0], [w, h], [w - b, h - b], [w - b, b]]), { dark: 0.15 })]; }
    case "donut": { const t = m * 0.25; return [S(ell(cx, cy, cx, cy) + ell(cx, cy, Math.max(1, cx - t), Math.max(1, cy - t)), { eo: true })]; }
    case "noSmoking": {
      const t = m * 0.125, rx = cx - t, ry = cy - t, a = 0.25;
      const q = (th: number) => [cx + rx * Math.cos(th), cy + ry * Math.sin(th)];
      const pts = [q(Math.PI * 1.25 - a), q(Math.PI * 1.25 + a), q(Math.PI * 0.25 - a), q(Math.PI * 0.25 + a)];
      return [S(ell(cx, cy, cx, cy) + ell(cx, cy, rx, ry), { eo: true }), S(poly([pts[0], pts[1], pts[3], pts[2]]))];
    }
    case "blockArc": { const t = m * 0.25; return [S(`M0,${cy}A${cx},${cy} 0 0 1 ${w},${cy}L${w - t},${cy}A${cx - t},${cy - t} 0 0 0 ${t},${cy}Z`)]; }
    case "foldedCorner": { const s = m * 0.1667; return [S(poly([[0, 0], [w, 0], [w, h - s], [w - s, h], [0, h]])), S(poly([[w - s, h], [w - s, h - s], [w, h - s]]), { dark: 0.2 })]; }
    case "smileyFace": return [S(ell(cx, cy, cx, cy)), S(ell(w * 0.35, h * 0.36, w * 0.05, h * 0.07), { dark: 0.8 }), S(ell(w * 0.65, h * 0.36, w * 0.05, h * 0.07), { dark: 0.8 }), S(`M${w * 0.25},${h * 0.62}Q${cx},${h * 0.9} ${w * 0.75},${h * 0.62}`, { fill: false })];
    case "heart": return [S("M50,96C-20,50 15,2 50,30C85,2 120,50 50,96Z", { norm: true })];
    case "lightningBolt": return [S(poly([[38, 0], [8, 52], [38, 46], [22, 100], [86, 38], [52, 44], [70, 0]]), { norm: true })];
    case "sun": { const out: string[] = []; for (let k = 0; k < 8; k++) { const a = (Math.PI / 4) * k, b = 0.1; const p = (r: number, da: number) => [cx + cx * r * Math.cos(a + da), cy + cy * r * Math.sin(a + da)]; out.push(poly([p(0.62, -b), p(0.98, 0), p(0.62, b)])); } return [S(out.join("")), S(ell(cx, cy, cx * 0.52, cy * 0.52))]; }
    case "moon": return [S("M62,0C24,0 2,24 2,50C2,76 24,100 62,100C34,84 34,16 62,0Z", { norm: true })];
    case "cloud": case "cloudCallout": {
      const cl = S("M24,84C6,84 3,60 18,54C8,36 26,20 40,28C46,10 74,8 80,28C98,24 104,50 88,58C98,76 84,90 70,82C62,94 38,96 24,84Z", { norm: true });
      return prst === "cloud" ? [cl] : [cl, S(ell(w * 0.2, h * 1.02, w * 0.06, h * 0.06)), S(ell(w * 0.1, h * 1.16, w * 0.035, h * 0.035))];
    }
    case "arc": return [S(`M${cx},0A${cx},${cy} 0 0 1 ${w},${cy}`, { fill: false })];
    case "leftBracket": return [S(`M${w},0Q0,0 0,${f(Math.min(w, h / 6))}V${f(h - Math.min(w, h / 6))}Q0,${h} ${w},${h}`, { fill: false })];
    case "rightBracket": return [S(`M0,0Q${w},0 ${w},${f(Math.min(w, h / 6))}V${f(h - Math.min(w, h / 6))}Q${w},${h} 0,${h}`, { fill: false })];
    case "leftBrace": { const q = Math.min(h / 6, w / 2); return [S(`M${w},0Q${cx},0 ${cx},${q}V${cy - q}Q${cx},${cy} 0,${cy}Q${cx},${cy} ${cx},${cy + q}V${h - q}Q${cx},${h} ${w},${h}`, { fill: false })]; }
    case "rightBrace": { const q = Math.min(h / 6, w / 2); return [S(`M0,0Q${cx},0 ${cx},${q}V${cy - q}Q${cx},${cy} ${w},${cy}Q${cx},${cy} ${cx},${cy + q}V${h - q}Q${cx},${h} 0,${h}`, { fill: false })]; }
    case "bracketPair": { const s = Math.min(m * 0.1667, w / 4); return [S(`M${s},0Q0,0 0,${s}V${h - s}Q0,${h} ${s},${h}M${w - s},0Q${w},0 ${w},${s}V${h - s}Q${w},${h} ${w - s},${h}`, { fill: false })]; }
    case "bracePair": { const q = Math.min(h / 6, w / 8); const L = (x0: number, s: number) => `M${x0 + s * 2 * q},0Q${x0 + s * q},0 ${x0 + s * q},${q}V${cy - q}Q${x0 + s * q},${cy} ${x0},${cy}Q${x0 + s * q},${cy} ${x0 + s * q},${cy + q}V${h - q}Q${x0 + s * q},${h} ${x0 + s * 2 * q},${h}`; return [S(L(0, 1) + L(w, -1), { fill: false })]; }
    case "rightArrow": return [S(poly(hArrow(1)))];
    case "leftArrow": return [S(poly(hArrow(-1)))];
    case "leftRightArrow": return [S(poly(hArrow(1, true)))];
    case "upArrow": return [S(poly(vArrow(1)))];
    case "downArrow": return [S(poly(vArrow(-1)))];
    case "upDownArrow": return [S(poly(vArrow(1, true)))];
    case "quadArrow": { const s = m * 0.11, hw = m * 0.25, hl = m * 0.25; return [S(poly([[cx, 0], [cx + hw, hl], [cx + s, hl], [cx + s, cy - s], [w - hl, cy - s], [w - hl, cy - hw], [w, cy], [w - hl, cy + hw], [w - hl, cy + s], [cx + s, cy + s], [cx + s, h - hl], [cx + hw, h - hl], [cx, h], [cx - hw, h - hl], [cx - s, h - hl], [cx - s, cy + s], [hl, cy + s], [hl, cy + hw], [0, cy], [hl, cy - hw], [hl, cy - s], [cx - s, cy - s], [cx - s, hl], [cx - hw, hl]]))]; }
    case "bentArrow": return [S(P([[0, 1], [0, 0.3], [0.65, 0.3], [0.65, 0], [1, 0.375], [0.65, 0.75], [0.65, 0.45], [0.25, 0.45], [0.25, 1]], w, h))];
    case "uturnArrow": return [S(`M0,${h}V${h * 0.4}A${w * 0.3},${h * 0.4} 0 0 1 ${w * 0.6},${h * 0.4}V${h * 0.5}H${w * 0.8}L${w * 0.5},${h * 0.9}L${w * 0.2},${h * 0.5}H${w * 0.4}V${h * 0.4}A${w * 0.1},${h * 0.2} 0 0 0 ${w * 0.2},${h * 0.4}V${h}Z`)];
    case "notchedRightArrow": { const sh = h * 0.5, hl = Math.min(m * 0.5, w), y1 = (h - sh) / 2, y2 = (h + sh) / 2; return [S(poly([[0, y1], [w - hl, y1], [w - hl, 0], [w, cy], [w - hl, h], [w - hl, y2], [0, y2], [m * 0.25, cy]]))]; }
    case "stripedRightArrow": { const sh = h * 0.5, hl = Math.min(m * 0.5, w), y1 = (h - sh) / 2, x0 = w * 0.2; return [S(poly([[x0, y1], [w - hl, y1], [w - hl, 0], [w, cy], [w - hl, h], [w - hl, y1 + sh], [x0, y1 + sh]])), S(rect(0, y1, w * 0.04, sh) + rect(w * 0.08, y1, w * 0.08, sh))]; }
    case "homePlate": { const o = Math.min(m * 0.5, w); return [S(poly([[0, 0], [w - o, 0], [w, cy], [w - o, h], [0, h]]))]; }
    case "chevron": { const o = Math.min(m * 0.5, w / 2); return [S(poly([[0, 0], [w - o, 0], [w, cy], [w - o, h], [0, h], [o, cy]]))]; }
    case "rightArrowCallout": { const bw = w * 0.5; return [S(P([[0, 0], [bw / w, 0], [bw / w, 0.3], [0.78, 0.3], [0.78, 0.1], [1, 0.5], [0.78, 0.9], [0.78, 0.7], [bw / w, 0.7], [bw / w, 1], [0, 1]], w, h))]; }
    case "mathPlus": { const t = m * 0.2; return [S(poly([[cx - t / 2, h * 0.1], [cx + t / 2, h * 0.1], [cx + t / 2, cy - t / 2], [w * 0.9, cy - t / 2], [w * 0.9, cy + t / 2], [cx + t / 2, cy + t / 2], [cx + t / 2, h * 0.9], [cx - t / 2, h * 0.9], [cx - t / 2, cy + t / 2], [w * 0.1, cy + t / 2], [w * 0.1, cy - t / 2], [cx - t / 2, cy - t / 2]]))]; }
    case "mathMinus": return [S(rect(w * 0.1, cy - h * 0.12, w * 0.8, h * 0.24))];
    case "mathMultiply": { const t = Math.max(0.5, m * 0.12); const o = (a: number, b: number) => [cx + a, cy + b]; return [S(poly([o(-t * 1.4, -cy * 0.9 + t), o(0, -t), o(t * 1.4, -cy * 0.9 + t), o(cx * 0.9 - t, -t * 1.4), o(t, 0), o(cx * 0.9 - t, t * 1.4), o(t * 1.4, cy * 0.9 - t), o(0, t), o(-t * 1.4, cy * 0.9 - t), o(-cx * 0.9 + t, t * 1.4), o(-t, 0), o(-cx * 0.9 + t, -t * 1.4)]))]; }
    case "mathDivide": return [S(rect(w * 0.1, cy - h * 0.06, w * 0.8, h * 0.12) + ell(cx, h * 0.2, m * 0.1, m * 0.1) + ell(cx, h * 0.8, m * 0.1, m * 0.1))];
    case "mathEqual": return [S(rect(w * 0.1, h * 0.25, w * 0.8, h * 0.17) + rect(w * 0.1, h * 0.58, w * 0.8, h * 0.17))];
    case "mathNotEqual": return [S(rect(w * 0.1, h * 0.25, w * 0.8, h * 0.14) + rect(w * 0.1, h * 0.61, w * 0.8, h * 0.14) + poly([[w * 0.62, h * 0.05], [w * 0.74, h * 0.1], [w * 0.38, h * 0.95], [w * 0.26, h * 0.9]]))];
    case "flowChartPredefinedProcess": return [S(rect(0, 0, w, h)), S(`M${w * 0.125},0V${h}M${w * 0.875},0V${h}`, { fill: false })];
    case "flowChartInternalStorage": return [S(rect(0, 0, w, h)), S(`M${w * 0.125},0V${h}M0,${h * 0.125}H${w}`, { fill: false })];
    case "flowChartDocument": return [S(`M0,0H${w}V${h * 0.82}C${w * 0.8},${h * 0.98} ${w * 0.7},${h * 0.98} ${cx},${h * 0.88}C${w * 0.3},${h * 0.78} ${w * 0.2},${h * 0.78} 0,${h * 0.9}Z`)];
    case "flowChartTerminator": return [S(rr(0, 0, w, h, Math.min(h / 2, w / 2)))];
    case "flowChartManualInput": return [S(P([[0, 0.2], [1, 0], [1, 1], [0, 1]], w, h))];
    case "flowChartOffpageConnector": return [S(P([[0, 0], [1, 0], [1, 0.8], [0.5, 1], [0, 0.8]], w, h))];
    case "flowChartPunchedCard": return [S(P([[0.2, 0], [1, 0], [1, 1], [0, 1], [0, 0.2]], w, h))];
    case "flowChartCollate": return [S(P([[0, 0], [1, 0], [0.5, 0.5], [1, 1], [0, 1], [0.5, 0.5]], w, h))];
    case "flowChartDelay": return [S(`M0,0H${cx}A${cx},${cy} 0 0 1 ${cx},${h}H0Z`)];
    case "flowChartDisplay": return [S(`M0,${cy}L${w * 0.17},0H${w * 0.8}A${w * 0.2},${cy} 0 0 1 ${w * 0.8},${h}H${w * 0.17}Z`)];
    case "flowChartSummingJunction": { const k = 0.146; return [S(ell(cx, cy, cx, cy)), S(`M${w * k},${h * k}L${w * (1 - k)},${h * (1 - k)}M${w * (1 - k)},${h * k}L${w * k},${h * (1 - k)}`, { fill: false })]; }
    case "flowChartOr": return [S(ell(cx, cy, cx, cy)), S(`M${cx},0V${h}M0,${cy}H${w}`, { fill: false })];
    case "star4": return [S(star(4, 0.35, w, h))];
    case "star5": return [S(star(5, 0.382, w, h))];
    case "star6": return [S(star(6, 0.5, w, h))];
    case "star7": return [S(star(7, 0.54, w, h))];
    case "star8": return [S(star(8, 0.6, w, h))];
    case "star10": return [S(star(10, 0.65, w, h))];
    case "star12": return [S(star(12, 0.7, w, h))];
    case "star16": return [S(star(16, 0.78, w, h))];
    case "star24": return [S(star(24, 0.85, w, h))];
    case "star32": return [S(star(32, 0.9, w, h))];
    case "irregularSeal1": return [S(P([[0.5, 0.15], [0.62, 0], [0.66, 0.2], [0.85, 0.08], [0.8, 0.32], [1, 0.35], [0.86, 0.5], [0.98, 0.72], [0.78, 0.7], [0.76, 0.95], [0.6, 0.8], [0.5, 1], [0.4, 0.8], [0.24, 0.98], [0.24, 0.72], [0.02, 0.74], [0.14, 0.5], [0, 0.34], [0.2, 0.32], [0.16, 0.08], [0.36, 0.2], [0.4, 0]], w, h))];
    case "irregularSeal2": return [S(P([[0.5, 0.1], [0.58, 0], [0.64, 0.14], [0.82, 0.04], [0.78, 0.26], [0.98, 0.26], [0.86, 0.44], [1, 0.62], [0.8, 0.64], [0.82, 0.86], [0.62, 0.78], [0.5, 1], [0.38, 0.78], [0.18, 0.88], [0.2, 0.64], [0, 0.6], [0.14, 0.44], [0.02, 0.26], [0.22, 0.26], [0.18, 0.04], [0.36, 0.14], [0.42, 0]], w, h))];
    case "ribbon2": return [S(P([[0, 0.3], [0.15, 0.3], [0.15, 0.15], [0.85, 0.15], [0.85, 0.3], [1, 0.3], [0.9, 0.55], [1, 0.8], [0.85, 0.8], [0.85, 1], [0.15, 1], [0.15, 0.8], [0, 0.8], [0.1, 0.55]], w, h))];
    case "ribbon": return [S(P([[0, 0.2], [0.15, 0.2], [0.15, 0], [0.85, 0], [0.85, 0.2], [1, 0.2], [0.9, 0.45], [1, 0.7], [0.85, 0.7], [0.85, 0.85], [0.15, 0.85], [0.15, 0.7], [0, 0.7], [0.1, 0.45]], w, h))];
    case "wave": return [S(`M0,${h * 0.15}C${w * 0.25},${-h * 0.05} ${w * 0.25},${h * 0.3} ${cx},${h * 0.15}S${w * 0.75},${h * 0.0} ${w},${h * 0.15}V${h * 0.85}C${w * 0.75},${h * 1.05} ${w * 0.75},${h * 0.7} ${cx},${h * 0.85}S${w * 0.25},${h * 1.0} 0,${h * 0.85}Z`.replace(/-?\d+\.?\d*(?=[ ,V])/g, (x) => String(f(+x))))];
    case "doubleWave": return [S(`M0,${h * 0.15}C${w * 0.12},${-h * 0.03} ${w * 0.12},${h * 0.3} ${w * 0.25},${h * 0.15}S${w * 0.38},${-h * 0.02} ${cx},${h * 0.15}S${w * 0.62},${h * 0.3} ${w * 0.75},${h * 0.15}S${w * 0.88},${h * 0.0} ${w},${h * 0.15}V${h * 0.85}C${w * 0.88},${h * 1.03} ${w * 0.88},${h * 0.7} ${w * 0.75},${h * 0.85}S${w * 0.62},${h * 1.02} ${cx},${h * 0.85}S${w * 0.38},${h * 0.7} ${w * 0.25},${h * 0.85}S${w * 0.12},${h} 0,${h * 0.85}Z`)];
    case "wedgeRectCallout": return [S(poly([[0, 0], [w, 0], [w, h], [w * 0.42, h], [w * 0.29, h * 1.125], [w * 0.17, h], [0, h]]))];
    case "wedgeRoundRectCallout": { const r = m * 0.1667; return [S(`M${r},0H${w - r}A${r},${r} 0 0 1 ${w},${r}V${h - r}A${r},${r} 0 0 1 ${w - r},${h}H${w * 0.42}L${w * 0.29},${h * 1.125}L${w * 0.17},${h}H${r}A${r},${r} 0 0 1 0,${h - r}V${r}A${r},${r} 0 0 1 ${r},0Z`)]; }
    case "wedgeEllipseCallout": { const p = (deg: number) => [cx + cx * Math.cos((deg * Math.PI) / 180), cy + cy * Math.sin((deg * Math.PI) / 180)]; const a = p(140), b = p(108); return [S(`M${f(a[0])},${f(a[1])}A${cx},${cy} 0 1 1 ${f(b[0])},${f(b[1])}L${w * 0.2},${h * 1.12}Z`)]; }
    case "borderCallout1": return [S(rect(0, 0, w, h)), S(`M${-w * 0.083},${h * 0.1875}L${-w * 0.383},${h * 1.125}`, { fill: false })];
    default: return [S(rect(0, 0, w, h))];
  }
}

let uid = 0;
const uidPrefix = () => Math.random().toString(36).slice(2, 6);
const sessionTag = uidPrefix();
/** SVG markup of a shape (no 3D) */
export function shapeSVG(o: { prst: string; w: number; h: number; fill: string; line: string; lw: number; dash?: string; head?: string; tail?: string; opacity?: number; pts?: string }): string {
  const { prst, w, h } = o;
  const id = `ah${sessionTag}_${++uid}`;
  const dash = o.dash === "dash" ? `stroke-dasharray="${o.lw * 4} ${o.lw * 3}"` : o.dash === "dot" ? `stroke-dasharray="${o.lw} ${o.lw * 2}"` : "";
  const stroke = o.line === "none" ? "none" : o.line, lw = o.line === "none" ? 0 : o.lw;
  const arrow = (end: string, s: "start" | "end") => (end && end !== "none" ? ` marker-${s}="url(#${id}${s})"` : "");
  const marker = (end: string | undefined, s: "start" | "end") => end && end !== "none" ? `<marker id="${id}${s}" viewBox="0 0 10 10" refX="${end === "oval" ? 5 : 8}" refY="5" markerWidth="${Math.max(4, 2.2 + 1)}" markerHeight="${Math.max(4, 2.2 + 1)}" orient="auto-start-reverse" markerUnits="strokeWidth">${end === "oval" ? `<circle cx="5" cy="5" r="4" fill="${stroke}"/>` : end === "open" ? `<path d="M1,1L9,5L1,9" fill="none" stroke="${stroke}" stroke-width="1.5"/>` : end === "diamond" ? `<path d="M0,5L5,0L10,5L5,10Z" fill="${stroke}"/>` : `<path d="M0,0L10,5L0,10Z" fill="${stroke}"/>`}</marker>` : "";
  let segs: Seg[];
  if (prst === "custom" && o.pts) {
    const pts = o.pts.split(" ").map((p) => p.split(",").map(Number));
    segs = [{ d: "M" + pts.map((p) => `${p[0]},${p[1]}`).join("L"), fill: false }];
  } else segs = shapeSegs(prst, Math.max(1, w), Math.max(1, h));
  const open = isOpenPrst(prst) || prst === "custom";
  const body = segs.map((s) => {
    const fillOn = s.fill !== false && !open;
    const fill = fillOn ? (o.fill === "none" ? "none" : o.fill) : "none";
    const op = o.opacity !== undefined && o.opacity < 100 ? ` fill-opacity="${o.opacity / 100}"` : "";
    const path = `<path d="${s.d}" fill="${fill}"${op} ${s.eo ? 'fill-rule="evenodd"' : ""} stroke="${s.stroke === false ? "none" : stroke}" stroke-width="${lw}" stroke-linejoin="round" ${dash} ${s.norm ? 'vector-effect="non-scaling-stroke"' : ""}${isLinePrst(prst) || prst === "custom" ? arrow(o.head ?? "", "start") + arrow(o.tail ?? "", "end") : ""}/>`;
    const wrap = s.norm ? `<g transform="scale(${f(w / 100)} ${f(h / 100)})">${path}</g>` : path;
    const shade = fillOn && o.fill !== "none" ? (s.light ? `<path d="${s.d}" fill="rgba(255,255,255,${s.light})" stroke="none"${s.norm ? ` transform="scale(${f(w / 100)} ${f(h / 100)})"` : ""}/>` : s.dark ? `<path d="${s.d}" fill="rgba(0,0,0,${s.dark})" stroke="none"${s.norm ? ` transform="scale(${f(w / 100)} ${f(h / 100)})"` : ""}/>` : "") : "";
    return wrap + shade;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="overflow:visible;display:block"><defs>${marker(o.head, "start")}${marker(o.tail, "end")}</defs>${body}</svg>`;
}

/** Geometry-accurate smooth rounded bevel/sheen overlay for 3D shapes (editor preview & PDF export). */
export function shapeBevelSVG(o: { prst: string; w: number; h: number; bevel: number; mat?: string; light?: string; inner?: boolean }): string {
  const { prst, bevel, mat = "matte", light = "threePt", inner = false } = o;
  if (bevel <= 0 || isOpenPrst(prst) || prst === "custom") return "";
  const w = Math.max(1, o.w), h = Math.max(1, o.h);
  const segs = shapeSegs(prst, w, h).filter((s) => s.fill !== false);
  if (!segs.length) return "";
  const id = `bv${sessionTag}_${++uid}`;
  const clipPaths = segs.map((s) => `<path d="${s.d}"${s.eo ? ' clip-rule="evenodd"' : ""}${s.norm ? ` transform="scale(${f(w / 100)} ${f(h / 100)})"` : ""}/>`).join("");
  const glossy = mat === "plastic" || mat === "metal" || mat === "softmetal" || mat === "clear";
  const bright = light === "brightRoom" || light === "flood" || light === "balanced" || light === "soft";
  const darkSide = light === "harsh" || light === "contrasting" ? 0.28 : bright ? 0.14 : 0.2;
  const hiTop = glossy ? 0.68 : bright ? 0.56 : 0.48;
  const sw = Math.max(3, Math.min(12, +(bevel * 1.15).toFixed(1)));
  const rimStops = `<stop offset="0" stop-color="#ffffff" stop-opacity="${hiTop}"/><stop offset="0.34" stop-color="#ffffff" stop-opacity="${+(hiTop * 0.28).toFixed(2)}"/><stop offset="0.52" stop-color="#ffffff" stop-opacity="0"/><stop offset="0.74" stop-color="#000000" stop-opacity="${+(darkSide * 0.35).toFixed(2)}"/><stop offset="1" stop-color="#000000" stop-opacity="${darkSide}"/>`;
  const sheenStops = `<stop offset="0" stop-color="#ffffff" stop-opacity="${glossy ? 0.34 : 0.22}"/><stop offset="0.44" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>`;
  const strokes = segs.map((s) => {
    const p = `<path d="${s.d}" fill="none" stroke="url(#${id}r)" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"${s.norm ? ' vector-effect="non-scaling-stroke"' : ""}/>`;
    return s.norm ? `<g transform="scale(${f(w / 100)} ${f(h / 100)})">${p}</g>` : p;
  }).join("");
  const sheen = segs.map((s) => `<path d="${s.d}" fill="url(#${id}s)"${s.eo ? ' fill-rule="evenodd"' : ""}${s.norm ? ` transform="scale(${f(w / 100)} ${f(h / 100)})"` : ""}/>`).join("");
  const defs = `<defs><clipPath id="${id}c">${clipPaths}</clipPath><linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1">${rimStops}</linearGradient><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1">${sheenStops}</linearGradient></defs>`;
  const body = `<g clip-path="url(#${id}c)">${sheen}${strokes}</g>`;
  if (inner) return defs + body;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="overflow:visible;display:block;pointer-events:none">${defs}${body}</svg>`;
}
