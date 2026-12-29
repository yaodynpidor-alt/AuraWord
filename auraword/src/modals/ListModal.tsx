import { useEffect, useState } from "react";
import type { AppCtx } from "../types";
import { Icon } from "../icons";

export const BULLET_PRESETS = [
  { id: "disc", label: "Круг", char: "•" },
  { id: "circle", label: "Кольцо", char: "◦" },
  { id: "square", label: "Квадрат", char: "▪" },
  { id: "diamond", label: "Ромб", char: "◆" },
  { id: "arrow", label: "Стрелка", char: "➤" },
  { id: "check", label: "Галочка", char: "✓" },
  { id: "dash", label: "Тире", char: "–" },
  { id: "star", label: "Звезда", char: "★" },
];

export const NUMBER_FORMATS = [
  { id: "decimal", label: "1, 2, 3…", css: "decimal", sample: "1.  2.  3." },
  { id: "decimal-lead", label: "01, 02, 03…", css: "decimal-leading-zero", sample: "01.  02.  03." },
  { id: "upper-roman", label: "I, II, III…", css: "upper-roman", sample: "I.  II.  III." },
  { id: "lower-roman", label: "i, ii, iii…", css: "lower-roman", sample: "i.  ii.  iii." },
  { id: "upper-alpha", label: "A, B, C…", css: "upper-alpha", sample: "A.  B.  C." },
  { id: "lower-alpha", label: "a, b, c…", css: "lower-alpha", sample: "a.  b.  c." },
  { id: "ru-upper", label: "А, Б, В… (рус.)", css: "aw-ru-upper", sample: "А)  Б)  В)" },
  { id: "ru-lower", label: "а, б, в… (рус.)", css: "aw-ru-lower", sample: "а)  б)  в)" },
  { id: "ru-ordinal", label: "первый, второй…", css: "aw-ru-ordinal", sample: "первый, второй, третий" },
  { id: "ru-cardinal", label: "один, два, три…", css: "aw-ru-cardinal", sample: "один, два, три" },
];

interface MultiLevelItem {
  level: number;
  format: string;
  pattern: string;
  startAt: number;
  indentCm: number;
  linkHeading: number; // 0 = none, 1..9 = Heading 1..9
}

const DEFAULT_ML: MultiLevelItem[] = Array.from({ length: 9 }, (_, i) => ({
  level: i + 1,
  format: i % 3 === 0 ? "decimal" : i % 3 === 1 ? "lower-alpha" : "lower-roman",
  pattern: Array.from({ length: i + 1 }, (_, k) => `%${k + 1}`).join(".") + ".",
  startAt: 1,
  indentCm: +(0.63 * (i + 1)).toFixed(2),
  linkHeading: 0,
}));

export function ListModal({ ctx, initialTab = "bullets", onClose }: { ctx: AppCtx; initialTab?: "bullets" | "numbers" | "multi"; onClose: () => void }) {
  const { ed } = ctx;
  const [tab, setTab] = useState<"bullets" | "numbers" | "multi">(initialTab);

  // Bullet state
  const [bChar, setBChar] = useState("•");
  const [bColor, setBColor] = useState("#242424");
  const [bSize, setBSize] = useState("100");
  const [bIndent, setBIndent] = useState("1.25");
  const [bImg, setBImg] = useState("");

  // Numbering state
  const [nFmt, setNFmt] = useState("decimal");
  const [nPrefix, setNPrefix] = useState("");
  const [nSuffix, setNSuffix] = useState(".");
  const [nStart, setNStart] = useState("1");
  const [nMode, setNMode] = useState<"restart" | "continue">("restart");

  // Multilevel state
  const [ml, setMl] = useState<MultiLevelItem[]>(DEFAULT_ML);
  const [mlIdx, setMlIdx] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const onBulletImg = (file: File | null) => {
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => setBImg(String(fr.result || ""));
    fr.readAsDataURL(file);
  };

  const ensureList = (tag: "ul" | "ol"): HTMLUListElement | HTMLOListElement | null => {
    ed.exec(tag === "ul" ? "insertUnorderedList" : "insertOrderedList");
    const sel = window.getSelection();
    const a = sel?.anchorNode;
    const el = (a && (a.nodeType === 3 ? a.parentElement : (a as HTMLElement))) || null;
    return (el?.closest(tag) as HTMLUListElement | HTMLOListElement | null) || null;
  };

  const applyBullet = () => {
    ed.batch(() => {
      const sel = window.getSelection();
      const a = sel?.anchorNode;
      let ul = (a && (a.nodeType === 3 ? a.parentElement : (a as HTMLElement))?.closest("ul")) as HTMLUListElement | null;
      if (!ul) ul = ensureList("ul") as HTMLUListElement | null;
      if (!ul) return;
      ul.setAttribute("data-bullet-char", bChar);
      ul.setAttribute("data-bullet-color", bColor);
      ul.style.setProperty("--aw-bullet-char", `"${bChar.replace(/"/g, '\\"')}"`);
      ul.style.setProperty("--aw-bullet-color", bColor);
      ul.style.setProperty("--aw-bullet-size", `${Math.max(50, Math.min(250, +bSize || 100))}%`);
      ul.style.paddingLeft = `${Math.max(0.4, +bIndent || 1.25)}cm`;
      if (bImg) {
        ul.style.setProperty("--aw-bullet-img", `url("${bImg}")`);
        ul.classList.add("aw-custom-bullet", "aw-img-bullet");
      } else {
        ul.style.removeProperty("--aw-bullet-img");
        ul.classList.remove("aw-img-bullet");
        ul.classList.add("aw-custom-bullet");
      }
      ed.refresh();
      ed.bump();
    });
    onClose();
  };

  const applyNumbering = () => {
    ed.batch(() => {
      const sel = window.getSelection();
      const a = sel?.anchorNode;
      let ol = (a && (a.nodeType === 3 ? a.parentElement : (a as HTMLElement))?.closest("ol")) as HTMLOListElement | null;
      if (!ol) ol = ensureList("ol") as HTMLOListElement | null;
      if (!ol) return;
      const meta = NUMBER_FORMATS.find((f) => f.id === nFmt) || NUMBER_FORMATS[0];
      ol.setAttribute("data-num-fmt", meta.id);
      ol.setAttribute("data-num-prefix", nPrefix);
      ol.setAttribute("data-num-suffix", nSuffix);
      ol.style.setProperty("--aw-num-prefix", `"${nPrefix.replace(/"/g, '\\"')}"`);
      ol.style.setProperty("--aw-num-suffix", `"${nSuffix.replace(/"/g, '\\"')}"`);
      ol.style.setProperty("--aw-num-style", meta.css);
      ol.classList.add("aw-custom-num");
      const startVal = Math.max(0, Math.floor(+nStart || 1));
      if (nMode === "restart") {
        ol.start = startVal;
        ol.style.counterReset = `aw-ol ${startVal - 1}`;
      } else {
        // Continue from previous sibling ol if found
        let prev = ol.previousElementSibling;
        let count = 0;
        while (prev) {
          if (prev.tagName === "OL") {
            count = (prev as HTMLOListElement).start + prev.querySelectorAll(":scope > li").length;
            break;
          }
          prev = prev.previousElementSibling;
        }
        const nextStart = count > 0 ? count : startVal;
        ol.start = nextStart;
        ol.style.counterReset = `aw-ol ${nextStart - 1}`;
      }
      ed.refresh();
      ed.bump();
    });
    onClose();
  };

  const applyMultilevel = () => {
    ed.batch(() => {
      const root = ed.ref.current;
      if (!root) return;
      const sel = window.getSelection();
      const a = sel?.anchorNode;
      let ol = (a && (a.nodeType === 3 ? a.parentElement : (a as HTMLElement))?.closest("ol,ul")) as HTMLElement | null;
      if (!ol) ol = ensureList("ol");
      if (ol) {
        ol.classList.add("aw-ml-list");
        ol.setAttribute("data-ml-list", JSON.stringify(ml));
      }
      // If any levels are linked to headings, tag matching heading blocks in the document
      for (const item of ml) {
        if (item.linkHeading >= 1 && item.linkHeading <= 9) {
          const selH = item.linkHeading <= 6 ? `h${item.linkHeading}, [data-style="h${item.linkHeading}"]` : `[data-style="h${item.linkHeading}"]`;
          root.querySelectorAll<HTMLElement>(selH).forEach((el) => {
            el.setAttribute("data-ml-level", String(item.level));
            el.setAttribute("data-ml-fmt", item.format);
          });
        }
      }
      ed.refresh();
      ed.bump();
    });
    ctx.toast("Многоуровневый список применён");
    onClose();
  };

  const activeMl = ml[mlIdx];
  const updateMl = (patch: Partial<MultiLevelItem>) => {
    setMl((prev) => prev.map((item, i) => (i === mlIdx ? { ...item, ...patch } : item)));
  };

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal aw-rich-modal" style={{ width: 600 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>Списки и нумерация</span>
          <button className="x" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={16} /></button>
        </div>

        <div className="aw-mtabs">
          <button className={tab === "bullets" ? "is-active" : ""} onClick={() => setTab("bullets")}>Маркеры</button>
          <button className={tab === "numbers" ? "is-active" : ""} onClick={() => setTab("numbers")}>Нумерация</button>
          <button className={tab === "multi" ? "is-active" : ""} onClick={() => setTab("multi")}>Многоуровневый</button>
        </div>

        <div className="modal-body" style={{ gap: 10 }}>
          {tab === "bullets" && (
            <>
              <div className="aw-fieldset">
                <div className="aw-fieldset-title">Библиотека маркеров</div>
                <div className="grid grid-cols-8 gap-1.5">
                  {BULLET_PRESETS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      className={"aw-sym-cell text-[20px] h-10" + (bChar === b.char && !bImg ? " is-sel" : "")}
                      title={b.label}
                      onClick={() => { setBChar(b.char); setBImg(""); }}
                    >
                      {b.char}
                    </button>
                  ))}
                </div>
              </div>
              <div className="aw-fieldset grid grid-cols-12 gap-2.5 items-center text-[12px]">
                <div className="aw-fieldset-title">Определить новый маркер</div>
                <label className="col-span-3 aw-lbl">Символ маркера:</label>
                <input className="col-span-3 aw-inp text-center text-[16px]" value={bChar} maxLength={4} onChange={(e) => { setBChar(e.target.value); setBImg(""); }} />
                <label className="col-span-3 aw-lbl">Цвет маркера:</label>
                <input type="color" className="col-span-3 w-full h-7 border border-[#c7c7c7] rounded" value={bColor} onChange={(e) => setBColor(e.target.value)} />
                <label className="col-span-3 aw-lbl">Размер (%):</label>
                <input type="number" className="col-span-3 aw-inp" min={50} max={250} step={10} value={bSize} onChange={(e) => setBSize(e.target.value)} />
                <label className="col-span-3 aw-lbl">Отступ (см):</label>
                <input type="number" className="col-span-3 aw-inp" min={0.4} max={5} step={0.1} value={bIndent} onChange={(e) => setBIndent(e.target.value)} />
                <div className="col-span-12 flex items-center gap-2 pt-1">
                  <label className="btn cursor-pointer">
                    Рисунок как маркер...
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => onBulletImg(e.target.files?.[0] || null)} />
                  </label>
                  {bImg && <><img src={bImg} alt="маркер" className="w-5 h-5 object-contain" /><button className="aw-link-btn" onClick={() => setBImg("")}>Убрать</button></>}
                </div>
              </div>
            </>
          )}

          {tab === "numbers" && (
            <>
              <div className="aw-fieldset">
                <div className="aw-fieldset-title">Формат номера</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {NUMBER_FORMATS.map((nf) => (
                    <button
                      key={nf.id}
                      type="button"
                      className={"aw-preset-btn text-left" + (nFmt === nf.id ? " is-active" : "")}
                      onClick={() => setNFmt(nf.id)}
                    >
                      <div className="font-medium text-[12px]">{nf.label}</div>
                      <div className="text-[11px] text-[#616161]">{nf.sample}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="aw-fieldset grid grid-cols-12 gap-2.5 items-center text-[12px]">
                <div className="aw-fieldset-title">Настройка формата и нумерации</div>
                <label className="col-span-3 aw-lbl">Префикс:</label>
                <input className="col-span-3 aw-inp" placeholder="Напр. §" value={nPrefix} onChange={(e) => setNPrefix(e.target.value)} />
                <label className="col-span-3 aw-lbl">Суффикс:</label>
                <input className="col-span-3 aw-inp" placeholder=". или )" value={nSuffix} onChange={(e) => setNSuffix(e.target.value)} />
                <div className="col-span-12 flex items-center gap-4 pt-1">
                  <label className="flex items-center gap-1.5">
                    <input type="radio" name="nmode" checked={nMode === "restart"} onChange={() => setNMode("restart")} />
                    Начать заново с:
                  </label>
                  <input type="number" className="aw-inp w-20" min={0} disabled={nMode !== "restart"} value={nStart} onChange={(e) => setNStart(e.target.value)} />
                  <label className="flex items-center gap-1.5 ml-3">
                    <input type="radio" name="nmode" checked={nMode === "continue"} onChange={() => setNMode("continue")} />
                    Продолжить предыдущий список
                  </label>
                </div>
              </div>
            </>
          )}

          {tab === "multi" && (
            <div className="grid grid-cols-12 gap-3 text-[12px]">
              <div className="col-span-3 flex flex-col gap-1">
                <div className="aw-lbl font-semibold">Уровень:</div>
                <select className="aw-inp" size={9} style={{ height: 220 }} value={mlIdx} onChange={(e) => setMlIdx(Number(e.target.value))}>
                  {ml.map((item, i) => <option key={item.level} value={i}>Уровень {item.level}</option>)}
                </select>
              </div>
              <div className="col-span-9 aw-fieldset flex flex-col gap-2.5">
                <div className="aw-fieldset-title">Параметры уровня {activeMl.level}</div>
                <label className="flex flex-col gap-1">
                  <span className="aw-lbl">Формат номера (маска, %1 — уровень 1):</span>
                  <input className="aw-inp" value={activeMl.pattern} onChange={(e) => updateMl({ pattern: e.target.value })} />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="aw-lbl">Нумерация для уровня:</span>
                    <select className="aw-inp" value={activeMl.format} onChange={(e) => updateMl({ format: e.target.value })}>
                      {NUMBER_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="aw-lbl">Начать с:</span>
                    <input type="number" className="aw-inp" min={0} value={activeMl.startAt} onChange={(e) => updateMl({ startAt: Math.max(0, +e.target.value || 1) })} />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="aw-lbl">Отступ (см):</span>
                    <input type="number" className="aw-inp" step={0.1} value={activeMl.indentCm} onChange={(e) => updateMl({ indentCm: +e.target.value || 0 })} />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="aw-lbl">Связать с заголовком:</span>
                    <select className="aw-inp" value={activeMl.linkHeading} onChange={(e) => updateMl({ linkHeading: +e.target.value })}>
                      <option value={0}>(нет)</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((h) => <option key={h} value={h}>Заголовок {h}</option>)}
                    </select>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={tab === "bullets" ? applyBullet : tab === "numbers" ? applyNumbering : applyMultilevel}>ОК</button>
        </div>
      </div>
    </div>
  );
}
