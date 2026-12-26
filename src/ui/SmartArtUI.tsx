import { useMemo, useState } from 'react';
import {
  AddRegular, ArrowDownRegular, ArrowUpRegular, ArrowLeftRegular, ArrowRightRegular, DeleteRegular, DiagramRegular, TextBulletListSquareRegular,
  ArrowSwapRegular, ArrowCounterclockwiseRegular, ImageAddRegular, ArrowMaximizeRegular, ArrowMinimizeRegular, ColorRegular,
} from '@fluentui/react-icons';
import { useApp } from '@/app/ctx';
import { Dialog, Group, MenuItem, RB } from './primitives';
import {
  LAYOUTS, SMART_CATEGORIES, SMART_COLORS, SMART_STYLES, addNode, layoutDef, moveNode, newSmartArt, removeNode, setLevel, smartDataUrl,
  type SmartArtData, type SmartCategory, type SmartStyle,
} from '@/engine/smartart';
import { cn } from '@/utils/cn';

const PX_CM = 37.795;

/* ---------------------------------------------------------------- gallery */

export function SmartGallery({ onClose }: { onClose: () => void }) {
  const { ed, set, act } = useApp();
  const [cat, setCat] = useState<SmartCategory | 'all'>('all');
  const [sel, setSel] = useState('basic-process');
  const list = LAYOUTS.filter((l) => cat === 'all' || l.cat === cat);
  const def = layoutDef(sel);
  const thumbs = useMemo(() => new Map(LAYOUTS.map((l) => [l.id, smartDataUrl(newSmartArt(l.id), 150, 100)])), []);
  const big = useMemo(() => smartDataUrl(newSmartArt(sel), 300, 200), [sel]);
  const insert = () => {
    const data = newSmartArt(sel);
    onClose();
    ed.insertImage({ src: smartDataUrl(data, 480, 300), w: 480, h: 300, alt: data.title, smart: data });
    { const f = ed.sel.focus; ed.setSel({ anchor: { pid: f.pid, off: f.off - 1 }, focus: f }); }
    set({ tab: 'smartart' });
    setTimeout(() => act.focusDoc(), 0);
  };
  return (
    <Dialog
      title="Выбор рисунка SmartArt" onClose={onClose} width={860}
      footer={<><button className="btn" onClick={onClose}>Отмена</button><button className="btn btn-p" onClick={insert}>ОК</button></>}
    >
      <div className="flex gap-3 h-[430px] -mx-2">
        <div className="w-[170px] shrink-0 border-r border-[#e0e0e0] pr-2 overflow-auto thin">
          {([['all', 'Все']] as [string, string][]).concat(SMART_CATEGORIES).map(([id, name]) => (
            <button key={id} className={cn('menu-item !h-8', cat === id && '!bg-[#e5eefb] font-semibold')} onClick={() => setCat(id as SmartCategory | 'all')}>{name}</button>
          ))}
        </div>
        <div className="flex-1 overflow-auto thin">
          <div className="grid grid-cols-3 gap-2 p-1">
            {list.map((l) => (
              <button key={l.id} title={l.name} onClick={() => setSel(l.id)} onDoubleClick={insert}
                className={cn('rounded-md border p-1 text-[11px] hover:bg-[#f5f5f5] flex flex-col items-center', sel === l.id ? 'border-[#185abd] bg-[#eef4fc]' : 'border-[#e0e0e0]')}>
                <img src={thumbs.get(l.id)} className="w-full h-[84px] object-contain" draggable={false} />
                <span className="truncate max-w-full">{l.name}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="w-[270px] shrink-0 border-l border-[#e0e0e0] pl-3 flex flex-col gap-2">
          <img src={big} className="w-full border border-[#e0e0e0] rounded bg-white" draggable={false} />
          <div className="font-semibold">{def.name}</div>
          <div className="text-[#424242] text-[12px] leading-4">{def.desc}</div>
          <div className="text-[11px] text-[#616161] mt-auto">Категория: {SMART_CATEGORIES.find(([c]) => c === def.cat)?.[1]}. Рисунок хранится как редактируемая структура (элементы, уровни, цвета, стиль), а не как картинка.</div>
        </div>
      </div>
    </Dialog>
  );
}

/* ----------------------------------------------------------------- editor */

export function SmartEditor({ onClose }: { onClose: () => void }) {
  const { ed, act } = useApp();
  const cur = ed.smartAt();
  const [data, setData] = useState<SmartArtData | null>(cur?.data ?? null);
  const [active, setActive] = useState(0);
  if (!cur || !data) return <Dialog title="SmartArt" onClose={onClose}><p>Выделите рисунок SmartArt.</p></Dialog>;
  const upd = (d: SmartArtData) => setData(d);
  const setText = (i: number, text: string) => upd({ ...data, nodes: data.nodes.map((n, k) => (k === i ? { ...n, text } : n)) });
  const pickImage = (i: number) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => { const f = inp.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => upd({ ...data, nodes: data.nodes.map((n, k) => (k === i ? { ...n, img: String(r.result) } : n)) }); r.readAsDataURL(f); };
    inp.click();
  };
  const apply = () => { ed.setSmart(cur.pid, cur.off, data); onClose(); setTimeout(() => act.focusDoc(), 0); };
  const ib = 'rb-btn !w-7 !h-7';
  const preview = smartDataUrl(data, 420, Math.round(420 * cur.h / cur.w));
  const pic = layoutDef(data.layout).cat === 'picture';
  return (
    <Dialog
      title="Область текста SmartArt" onClose={onClose} width={820}
      footer={<><button className="btn" onClick={onClose}>Отмена</button><button className="btn btn-p" onClick={apply}>ОК</button></>}
    >
      <div className="flex gap-4 h-[440px]">
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex items-center gap-0.5 mb-2 pb-2 border-b border-[#e0e0e0]">
            <button className={ib} title="Добавить фигуру после" onClick={() => { const r = addNode(data, active); upd(r.data); setActive(r.index); }}><AddRegular /></button>
            <button className={ib} title="Добавить подчинённый элемент" onClick={() => { const r = addNode(data, active, (data.nodes[active]?.level ?? -1) + 1); upd(r.data); setActive(r.index); }}><TextBulletListSquareRegular /></button>
            <button className={ib} title="Удалить" disabled={data.nodes.length <= 1} onClick={() => { upd(removeNode(data, active)); setActive(Math.max(0, active - 1)); }}><DeleteRegular /></button>
            <span className="w-px h-5 bg-[#d1d1d1] mx-1" />
            <button className={ib} title="Повысить уровень (Shift+Tab)" onClick={() => upd(setLevel(data, active, -1))}><ArrowLeftRegular /></button>
            <button className={ib} title="Понизить уровень (Tab)" onClick={() => upd(setLevel(data, active, 1))}><ArrowRightRegular /></button>
            <button className={ib} title="Переместить вверх" onClick={() => { const r = moveNode(data, active, -1); upd(r.data); setActive(r.index); }}><ArrowUpRegular /></button>
            <button className={ib} title="Переместить вниз" onClick={() => { const r = moveNode(data, active, 1); upd(r.data); setActive(r.index); }}><ArrowDownRegular /></button>
          </div>
          <div className="flex-1 overflow-auto thin pr-1">
            {data.nodes.map((n, i) => (
              <div key={n.id} className={cn('flex items-center gap-1 rounded', active === i && 'bg-[#eef4fc]')} style={{ paddingLeft: n.level * 22 }}>
                <span className="w-4 text-center text-[#616161]">{n.level === 0 ? '■' : '•'}</span>
                <input
                  className="inp !h-7 flex-1" value={n.text} aria-label={`Элемент ${i + 1}`} onFocus={() => setActive(i)} onChange={(e) => setText(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Tab') { e.preventDefault(); upd(setLevel(data, i, e.shiftKey ? -1 : 1)); }
                    if (e.key === 'Enter') { e.preventDefault(); const r = addNode(data, i); upd(r.data); setActive(r.index); setTimeout(() => (document.querySelectorAll('.dlg input[aria-label^="Элемент"]')[r.index] as HTMLInputElement | undefined)?.focus(), 0); }
                  }}
                />
                {pic && n.level === 0 && <button className={ib} title="Выбрать рисунок" onClick={() => pickImage(i)}><ImageAddRegular /></button>}
                <input type="color" className="w-6 h-6 p-0 border-0 bg-transparent" title="Цвет элемента" value={n.color ?? '#156082'} onChange={(e) => upd({ ...data, nodes: data.nodes.map((m, k) => (k === i ? { ...m, color: e.target.value } : m)) })} />
              </div>
            ))}
          </div>
          <div className="text-[11px] text-[#616161] pt-2">Enter — новый элемент, Tab / Shift+Tab — изменить уровень.</div>
        </div>
        <div className="w-[420px] shrink-0 flex flex-col gap-2">
          <img src={preview} className="w-full border border-[#e0e0e0] rounded bg-white" draggable={false} />
          <label className="flex items-center gap-2">Макет:
            <select className="inp !h-7" value={data.layout} onChange={(e) => upd({ ...data, layout: e.target.value, title: layoutDef(e.target.value).name })}>
              {SMART_CATEGORIES.map(([c, name]) => <optgroup key={c} label={name}>{LAYOUTS.filter((l) => l.cat === c).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>)}
            </select>
          </label>
          <label className="flex items-center gap-2">Цвета:
            <select className="inp !h-7" value={data.colors} onChange={(e) => upd({ ...data, colors: e.target.value, nodes: data.nodes.map((n) => ({ ...n, color: undefined })) })}>
              {Object.entries(SMART_COLORS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">Стиль:
            <select className="inp !h-7" value={data.style} onChange={(e) => upd({ ...data, style: e.target.value as SmartStyle })}>
              {SMART_STYLES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!data.rtl} onChange={(e) => upd({ ...data, rtl: e.target.checked })} /> Справа налево</label>
        </div>
      </div>
    </Dialog>
  );
}

/* --------------------------------------------------------- contextual tab */

function SizeField({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [txt, setTxt] = useState<string | null>(null);
  const shown = txt ?? (Math.round((value / PX_CM) * 100) / 100).toString().replace('.', ',');
  const commit = () => { const v = parseFloat((txt ?? '').replace(',', '.')); setTxt(null); if (v > 0.3) onCommit(v * PX_CM); };
  return (
    <label className="flex items-center gap-1 h-[26px]"><span className="w-[52px]">{label}</span>
      <input className="rb-field !w-[64px] !h-6" value={shown} onFocus={(e) => { setTxt(shown); e.target.select(); }} onChange={(e) => setTxt(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /> <span>см</span>
    </label>
  );
}

export function SmartTab() {
  const { ed, ui, dialog, act } = useApp();
  const s = ed.smartAt();
  if (!s) return null;
  const ro = ui.mode === 'view';
  const d = s.data;
  const cat = layoutDef(d.layout).cat;
  const apply = (n: Partial<SmartArtData>) => ed.setSmart(s.pid, s.off, { ...d, ...n });
  const thumb = (x: SmartArtData) => smartDataUrl(x, 72, 48);
  const sameCat = LAYOUTS.filter((l) => l.cat === cat).slice(0, 6);
  const resize = (w: number, h: number) => ed.resizeImage(s.pid, s.off, w, h);
  return (
    <>
      <Group label="Создание рисунка">
        <RB kind="big" icon={<AddRegular />} label="Добавить фигуру" disabled={ro} menu={(close) => (
          <>
            <MenuItem onClick={() => { close(); apply({ nodes: addNode(d, d.nodes.length - 1, 0).data.nodes }); }}>Добавить фигуру в конец</MenuItem>
            <MenuItem onClick={() => { close(); apply({ nodes: addNode(d, d.nodes.length - 1, 1).data.nodes }); }}>Добавить маркер</MenuItem>
          </>
        )} />
        <RB kind="big" icon={<TextBulletListSquareRegular />} label="Область текста" disabled={ro} onClick={() => dialog('smarted')} />
      </Group>
      <Group label="Макеты">
        <div className="flex items-center gap-1">
          {sameCat.map((l) => (
            <button key={l.id} title={l.name} disabled={ro} onMouseDown={(e) => e.preventDefault()} onClick={() => apply({ layout: l.id, title: l.name })}
              className={cn('rounded border bg-white p-0.5 hover:bg-[#f5f5f5]', d.layout === l.id ? 'border-[#185abd] ring-1 ring-[#185abd]' : 'border-[#d1d1d1]')}>
              <img src={thumb({ ...d, layout: l.id })} width={72} height={48} draggable={false} />
            </button>
          ))}
          <RB kind="ic" icon={<DiagramRegular />} title="Другие макеты" disabled={ro} menu={(close) => (
            <div className="w-[260px] max-h-[360px] overflow-auto thin">
              {SMART_CATEGORIES.map(([c, name]) => (
                <div key={c}><div className="px-2 pt-1 text-[11px] text-[#616161]">{name}</div>
                  {LAYOUTS.filter((l) => l.cat === c).map((l) => <MenuItem key={l.id} checked={d.layout === l.id} onClick={() => { close(); apply({ layout: l.id, title: l.name }); }}>{l.name}</MenuItem>)}
                </div>
              ))}
              <div className="menu-sep" /><MenuItem onClick={() => { close(); dialog('smartart'); }}>Вставить новый SmartArt…</MenuItem>
            </div>
          )} />
        </div>
      </Group>
      <Group label="Стили SmartArt">
        <RB kind="big" icon={<ColorRegular />} label="Изменить цвета" disabled={ro} menu={(close) => (
          <div className="w-[200px]">{Object.entries(SMART_COLORS).map(([k, v]) => (
            <MenuItem key={k} checked={d.colors === k} onClick={() => { close(); apply({ colors: k, nodes: d.nodes.map((n) => ({ ...n, color: undefined })) }); }}>
              <span className="flex gap-0.5 mr-1">{(v.colors.length > 1 ? v.colors.slice(0, 4) : [v.colors[0], v.colors[0] + 'bb', v.colors[0] + '77']).map((c, i) => <i key={i} className="w-3 h-3 rounded-sm" style={{ background: c }} />)}</span>{v.name}
            </MenuItem>
          ))}</div>
        )} />
        <div className="flex gap-1 items-center">
          {SMART_STYLES.map(([k, name]) => (
            <button key={k} title={name} disabled={ro} onMouseDown={(e) => e.preventDefault()} onClick={() => apply({ style: k })}
              className={cn('rounded border bg-white p-0.5 hover:bg-[#f5f5f5]', d.style === k ? 'border-[#185abd] ring-1 ring-[#185abd]' : 'border-[#d1d1d1]')}>
              <img src={thumb({ ...d, style: k })} width={60} height={40} draggable={false} />
            </button>
          ))}
        </div>
      </Group>
      <Group label="Направление">
        <RB kind="big" icon={<ArrowSwapRegular />} label="Справа налево" on={!!d.rtl} disabled={ro} onClick={() => apply({ rtl: !d.rtl })} />
        <RB kind="big" icon={<ArrowCounterclockwiseRegular />} label="Сбросить рисунок" disabled={ro} onClick={() => apply({ colors: 'colorful', style: 'flat', rtl: false, nodes: d.nodes.map((n) => ({ ...n, color: undefined })) })} />
      </Group>
      <Group label="Размер">
        <div className="flex flex-col gap-[2px]">
          <SizeField label="Высота:" value={s.h} onCommit={(v) => resize(s.w, v)} />
          <SizeField label="Ширина:" value={s.w} onCommit={(v) => resize(v, s.h)} />
        </div>
        <div className="flex flex-col">
          <RB kind="sm" icon={<ArrowMaximizeRegular />} label="Увеличить" className="justify-start" disabled={ro} onClick={() => resize(s.w * 1.1, s.h * 1.1)} />
          <RB kind="sm" icon={<ArrowMinimizeRegular />} label="Уменьшить" className="justify-start" disabled={ro} onClick={() => resize(s.w / 1.1, s.h / 1.1)} />
          <RB kind="sm" icon={<DeleteRegular />} label="Удалить" className="justify-start" disabled={ro} onClick={() => { ed.backspace(); act.focusDoc(); }} />
        </div>
      </Group>
    </>
  );
}
