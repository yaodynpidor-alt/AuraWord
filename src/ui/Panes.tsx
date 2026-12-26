import { useDictation } from '@/app/dictation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown12Regular, ChevronUp12Regular, DismissRegular, CommentAddRegular, DeleteRegular, CheckmarkRegular, SearchRegular, Add16Regular, Subtract16Regular, ArrowSwapRegular } from '@fluentui/react-icons';
import { useApp } from '@/app/ctx';
import { docStats, findPara, indexDoc, plen, ptext } from '@/engine/doc';
import { px } from '@/engine/styles';
import { cn } from '@/utils/cn';

/* ------------------------------------------------------------ navigation */

export function NavPane() {
  const { ed, ui, set, layout, matches, act } = useApp();
  const f = ui.find;
  const setF = (p: Partial<typeof f>) => set({ find: { ...f, ...p } });
  const headings = useMemo(
    () => indexDoc(ed.doc).order.filter((p) => (ed.doc.styles[p.style]?.outline ?? 0) > 0 && plen(p) > 0 && !p.toc).map((p) => ({ id: p.id, lv: ed.doc.styles[p.style].outline!, text: ptext(p) })),
    [ed.doc],
  );
  const goMatch = (i: number) => {
    if (!matches.length) return;
    const n = (i + matches.length) % matches.length;
    const m = matches[n];
    setF({ idx: n });
    ed.setSel({ anchor: { pid: m.pid, off: m.off }, focus: { pid: m.pid, off: m.off + m.len } });
    act.scrollToPid(m.pid, m.off);
  };
  const ro = ui.mode === 'view';
  const tabs: ['headings' | 'pages' | 'results', string][] = [['headings', 'Заголовки'], ['pages', 'Страницы'], ['results', 'Результаты']];
  return (
    <aside className="w-[300px] shrink-0 bg-white border-r border-[#e0e0e0] flex flex-col min-h-0" aria-label="Область навигации">
      <div className="flex items-center justify-between px-3 h-10">
        <h2 className="text-[14px] font-semibold">Навигация</h2>
        <button className="rb-btn rb-ic" onClick={() => set({ nav: false })} aria-label="Закрыть"><DismissRegular /></button>
      </div>
      <div className="px-3 pb-2 flex flex-col gap-1.5">
        <div className="flex items-center gap-1">
          <div className="flex-1 flex items-center border border-[#c8c8c8] rounded h-8 px-2 gap-1 bg-white focus-within:border-[#185abd]">
            <SearchRegular style={{ width: 16, height: 16 }} />
            <input
              id="find-input" className="flex-1 outline-none text-[13px] bg-transparent" placeholder="Поиск в документе" value={f.q}
              onChange={(e) => setF({ q: e.target.value, idx: 0, open: true })}
              onKeyDown={(e) => { if (e.key === 'Enter') goMatch(f.idx + (e.shiftKey ? -1 : 1)); if (e.key === 'Escape') act.focusDoc(); }}
              onFocus={() => set({ find: { ...f, open: true }, navTab: 'results' })}
            />
            <span className="text-[11px] text-[#616161] whitespace-nowrap">{f.q ? `${matches.length ? f.idx + 1 : 0}/${matches.length}` : ''}</span>
          </div>
          <button className="rb-btn rb-ic" title="Назад" disabled={!matches.length} onClick={() => goMatch(f.idx - 1)}><ChevronUp12Regular /></button>
          <button className="rb-btn rb-ic" title="Далее" disabled={!matches.length} onClick={() => goMatch(f.idx + 1)}><ChevronDown12Regular /></button>
        </div>
        <div className="flex items-center gap-3 text-[12px]">
          <label className="flex items-center gap-1"><input type="checkbox" checked={f.mc} onChange={(e) => setF({ mc: e.target.checked, idx: 0 })} />Учитывать регистр</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={f.whole} onChange={(e) => setF({ whole: e.target.checked, idx: 0 })} />Слово целиком</label>
          <button className="ml-auto text-[#185abd] hover:underline" onClick={() => setF({ replace: !f.replace })}>{f.replace ? 'Скрыть замену' : 'Заменить'}</button>
        </div>
        {f.replace && (
          <div className="flex items-center gap-1">
            <input className="inp !h-8 flex-1" placeholder="Заменить на" value={f.r} onChange={(e) => setF({ r: e.target.value })} />
            <button className="btn !h-8 !px-2 text-[12px]" disabled={!matches.length || ro} onClick={() => { const m = matches[Math.min(f.idx, matches.length - 1)]; if (m) ed.replaceMatch(m, f.r); }}>Заменить</button>
            <button className="btn !h-8 !px-2 text-[12px]" disabled={!matches.length || ro} title="Заменить все" onClick={() => { const n = ed.replaceAll(f.q, f.r, f.mc, f.whole); act.toast(`Выполнено замен: ${n}`); }}><ArrowSwapRegular style={{ width: 16, height: 16 }} /></button>
          </div>
        )}
      </div>
      <div className="flex border-b border-[#e0e0e0] px-3 text-[13px]">
        {tabs.map(([id, l]) => (
          <button key={id} onClick={() => set({ navTab: id })} className={cn('px-2 h-8 relative', ui.navTab === id && 'font-semibold')}>
            {l}{ui.navTab === id && <span className="absolute left-1 right-1 bottom-0 h-[2px] bg-[#185abd]" />}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-auto thin text-[13px]">
        {ui.navTab === 'headings' && (
          headings.length === 0 ? <p className="p-4 text-[#616161]">Заголовки появятся здесь, когда вы примените к тексту стили заголовков (Главная → Стили).</p> :
            headings.map((h) => (
              <button key={h.id} className="w-full text-left py-1.5 pr-3 hover:bg-[#f3f3f3] truncate" style={{ paddingLeft: 12 + (h.lv - 1) * 16, fontWeight: h.lv === 1 ? 600 : 400 }}
                onClick={() => { ed.setSel({ anchor: { pid: h.id, off: 0 }, focus: { pid: h.id, off: 0 } }); act.scrollToPid(h.id); }}>{h.text}</button>
            ))
        )}
        {ui.navTab === 'pages' && (
          <div className="grid grid-cols-2 gap-3 p-3">
            {layout.pages.map((_, i) => (
              <button key={i} className="flex flex-col items-center gap-1 hover:bg-[#f3f3f3] p-1 rounded" onClick={() => act.scrollToPid('', i)}>
                <div className="bg-white border border-[#c8c8c8] shadow-sm" style={{ width: 80, height: 80 * (layout.ph / layout.pw) }} />
                <span className="text-[11px]">{i + 1}</span>
              </button>
            ))}
          </div>
        )}
        {ui.navTab === 'results' && (
          !f.q ? <p className="p-4 text-[#616161]">Введите текст для поиска. Результаты подсвечиваются в документе.</p> :
            matches.length === 0 ? <p className="p-4 text-[#616161]">Ничего не найдено.</p> :
              matches.slice(0, 300).map((m, i) => {
                const p = findPara(ed.doc, m.pid)!;
                const t = ptext(p);
                return (
                  <button key={i} className={cn('w-full text-left px-3 py-1.5 hover:bg-[#f3f3f3] truncate', i === f.idx && 'bg-[#e8f0fb]')} onClick={() => goMatch(i)}>
                    {t.slice(Math.max(0, m.off - 25), m.off)}<b className="bg-[#ffe27a]">{t.slice(m.off, m.off + m.len)}</b>{t.slice(m.off + m.len, m.off + m.len + 35)}
                  </button>
                );
              })
        )}
      </div>
    </aside>
  );
}

/* -------------------------------------------------------------- comments */

export function CommentsPane() {
  const { ed, ui, set, act, dialog } = useApp();
  const [reply, setReply] = useState<Record<string, string>>({});
  const list = ed.doc.comments;
  const fmt = (t: number) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const ro = ui.mode === 'view';
  return (
    <aside className="w-[320px] shrink-0 bg-[#f5f5f5] border-l border-[#e0e0e0] flex flex-col min-h-0" aria-label="Примечания">
      <div className="flex items-center justify-between px-3 h-10 bg-white border-b border-[#e0e0e0]">
        <h2 className="text-[14px] font-semibold">Примечания ({list.length})</h2>
        <div className="flex items-center">
          <button className="rb-btn rb-sm" onClick={() => dialog('comment')}><CommentAddRegular />Создать</button>
          <button className="rb-btn rb-ic" onClick={() => set({ comments: false })} aria-label="Закрыть"><DismissRegular /></button>
        </div>
      </div>
      <div className="flex-1 overflow-auto thin p-2 flex flex-col gap-2">
        {list.length === 0 && <p className="p-3 text-[#616161] text-[13px]">Нет примечаний. Выделите текст и нажмите «Создать».</p>}
        {list.map((c) => (
          <div key={c.id} className={cn('bg-white rounded-lg p-3 shadow-sm border', ui.activeComment === c.id ? 'border-[#185abd]' : 'border-transparent', c.resolved && 'opacity-60')}
            onClick={() => { set({ activeComment: c.id }); const p = ed.commentPos(c.id); if (p) { ed.setSel({ anchor: p, focus: p }); act.scrollToPid(p.pid, p.off); } }}>
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold">{c.author}</span>
              <span className="text-[#616161]">{fmt(c.date)}</span>
            </div>
            <p className="text-[13px] my-1.5 whitespace-pre-wrap break-words select-text">{c.text}</p>
            {c.replies.map((r, i) => (
              <div key={i} className="border-t border-[#eee] mt-1.5 pt-1.5 text-[12px]"><b>{r.author}</b> <span className="text-[#616161]">{fmt(r.date)}</span><div className="text-[13px] select-text">{r.text}</div></div>
            ))}
            {ui.activeComment === c.id && !ro && (
              <div className="mt-2 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <input className="inp !h-7 text-[12px]" placeholder="Ответить" value={reply[c.id] ?? ''} onChange={(e) => setReply({ ...reply, [c.id]: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter' && reply[c.id]) { ed.updateComment(c.id, { replies: [...c.replies, { author: ed.author, text: reply[c.id], date: Date.now() }] }); setReply({ ...reply, [c.id]: '' }); } }} />
                <button className="rb-btn rb-ic" title={c.resolved ? 'Открыть снова' : 'Решить'} onClick={() => ed.updateComment(c.id, { resolved: !c.resolved })}><CheckmarkRegular /></button>
                <button className="rb-btn rb-ic" title="Удалить" onClick={() => { ed.deleteComment(c.id); set({ activeComment: null }); }}><DeleteRegular /></button>
              </div>
            )}
          </div>
        ))}
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------- status bar */

export function StatusBar() {
  const { ed, ui, set, layout, curPage, dialog } = useApp();
  const st = useMemo(() => docStats(ed.doc), [ed.doc]);
  const ch = ed.changes().length;
  const d = useDictation();
  const dictLabel = d.state === 'ready' ? '' : d.state === 'listening' ? 'Диктовка: слушаю' : d.state === 'processing' ? 'Диктовка: обработка' : d.state === 'paused' ? 'Диктовка: пауза' : 'Диктовка: ошибка';
  const pageNo = Math.min(layout.pages.length, curPage.current + 1);
  const setZoom = (z: number) => set({ zoom: Math.max(25, Math.min(400, Math.round(z))) });
  return (
    <div className="h-[28px] shrink-0 bg-[#f5f5f5] border-t border-[#e0e0e0] flex items-center px-2 gap-0.5 text-[12px] text-[#424242] select-none" role="status" aria-label="Строка состояния">
      <button className="sb-item" title="Область навигации: страницы" onClick={() => set({ nav: true, navTab: 'pages' })}>Страница {pageNo} из {layout.pages.length}</button>
      <i className="sb-sep" />
      <button className="sb-item" title="Статистика документа" onClick={() => dialog('stats')}>Слов: {st.words}</button>
      <i className="sb-sep" />
      <span className="sb-item" title="Язык проверки правописания">Русский</span>
      {dictLabel && (<><i className="sb-sep" /><button className="sb-item" style={{ color: d.state === 'error' ? '#a4262c' : d.state === 'listening' ? '#a4262c' : '#0f548c' }} title="Диктовка: открыть панель" onClick={() => set({ dictation: true })}><span className="inline-block w-2 h-2 rounded-full" style={{ background: d.state === 'listening' ? '#d13438' : d.state === 'error' ? '#d13438' : d.state === 'paused' ? '#c98f00' : '#185abd' }} />{dictLabel}</button></>)}
      {ed.tracking && (<><i className="sb-sep" /><span className="sb-item text-[#c43e1c]">Исправления включены{ch ? ` (${ch})` : ''}</span></>)}
      {ui.mode === 'view' && (<><i className="sb-sep" /><span className="sb-item">Только чтение</span></>)}
      {ed.painter && (<><i className="sb-sep" /><span className="sb-item text-[#185abd]">Формат по образцу: выделите текст</span></>)}
      <div className="ml-auto flex items-center gap-0.5">
        <button className="sb-item !px-1.5" title="Уменьшить масштаб" aria-label="Уменьшить масштаб" onClick={() => setZoom(ui.zoom - 10)}><Subtract16Regular /></button>
        <input type="range" min={25} max={300} step={5} value={Math.min(300, ui.zoom)} onChange={(e) => setZoom(Number(e.target.value))} className="zoom-range" aria-label="Масштаб" />
        <button className="sb-item !px-1.5" title="Увеличить масштаб" aria-label="Увеличить масштаб" onClick={() => setZoom(ui.zoom + 10)}><Add16Regular /></button>
        <button className="sb-item w-[48px] justify-center tabular-nums" title="Сбросить масштаб до 100%" onClick={() => setZoom(100)}>{ui.zoom}%</button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ ruler */

export function Ruler() {
  const { ed, ui, layout } = useApp();
  const [geo, setGeo] = useState({ left: 0, w: 0 });
  const [dragM, setDragM] = useState<{ side: 'l' | 'r'; x: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const zoom = (ui.zoom / 100) * (ui.view === 'read' ? 1.15 : 1);
  useEffect(() => {
    const sc = document.getElementById('docscroll');
    if (!sc) return;
    const up = () => {
      const wrapW = sc.clientWidth;
      const pageW = layout.pw * zoom;
      const mid = Math.max(24 + pageW / 2, wrapW / 2 + (sc.scrollWidth > wrapW ? 0 : 0));
      const left = Math.max(24, (Math.max(wrapW, pageW + 48) - pageW) / 2) - sc.scrollLeft;
      void mid;
      setGeo({ left, w: pageW });
    };
    up();
    sc.addEventListener('scroll', up);
    window.addEventListener('resize', up);
    return () => { sc.removeEventListener('scroll', up); window.removeEventListener('resize', up); };
  }, [layout.pw, zoom, ui.nav, ui.comments]);
  const cm = 96 / 2.54 * zoom;
  const ml = px(ed.doc.page.ml) * zoom, mr = px(ed.doc.page.mr) * zoom;
  const ticks: React.ReactNode[] = [];
  const total = geo.w / cm;
  const originX = ml;
  for (let t = Math.ceil(-originX / (cm / 2)); t * (cm / 2) <= geo.w - originX; t++) {
    const x = originX + t * (cm / 2);
    if (x < 0 || x > geo.w) continue;
    const whole = t % 2 === 0;
    ticks.push(<line key={t} x1={x} x2={x} y1={whole ? 7 : 9} y2={whole ? 13 : 11} stroke="#777" strokeWidth="1" />);
    if (whole && t !== 0) ticks.push(<text key={'l' + t} x={x} y={10} fontSize="8.5" textAnchor="middle" fill="#666" dominantBaseline="middle" style={{ transform: 'translateY(0.5px)' }}>{Math.abs(t / 2)}</text>);
  }
  void total;
  const startDrag = (side: 'l' | 'r') => (e: React.MouseEvent) => {
    e.preventDefault();
    const move = (ev: MouseEvent) => {
      const rect = ref.current!.getBoundingClientRect();
      setDragM({ side, x: Math.max(0, Math.min(geo.w, ev.clientX - rect.left - geo.left)) });
    };
    const up = (ev: MouseEvent) => {
      window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
      const rect = ref.current!.getBoundingClientRect();
      const x = Math.max(0, Math.min(geo.w, ev.clientX - rect.left - geo.left));
      const pt = (side === 'l' ? x : geo.w - x) / zoom * 0.75;
      setDragM(null);
      if (ui.mode !== 'view') ed.setPage(side === 'l' ? { ml: Math.max(0, Math.min(pt, ed.doc.page.w - ed.doc.page.mr - 36)) } : { mr: Math.max(0, Math.min(pt, ed.doc.page.w - ed.doc.page.ml - 36)) });
    };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  };
  const lx = dragM?.side === 'l' ? dragM.x : ml;
  const rx = dragM?.side === 'r' ? dragM.x : geo.w - mr;
  return (
    <div ref={ref} className="h-[20px] relative overflow-hidden shrink-0 bg-[#f5f5f5]" aria-label="Линейка">
      <svg className="absolute top-0" style={{ left: geo.left }} width={geo.w} height={20}>
        <rect x={0} y={3} width={geo.w} height={14} fill="#cfcfcf" />
        <rect x={lx} y={3} width={Math.max(0, rx - lx)} height={14} fill="#fff" />
        {ticks}
        <rect x={lx - 3} y={1} width={6} height={18} rx={1} fill="#185abd" opacity={0.85} style={{ cursor: 'col-resize' }} onMouseDown={startDrag('l')}><title>Левое поле</title></rect>
        <rect x={rx - 3} y={1} width={6} height={18} rx={1} fill="#185abd" opacity={0.85} style={{ cursor: 'col-resize' }} onMouseDown={startDrag('r')}><title>Правое поле</title></rect>
      </svg>
    </div>
  );
}
