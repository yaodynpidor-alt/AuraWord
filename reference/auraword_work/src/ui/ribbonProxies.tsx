import { useState } from 'react';
import { useStore } from '../app/store';
import { runCommand } from '../app/commands';
import { switchDocTo } from '../app/docBridge';

export function TableMenuProxy({ close }: { close: () => void }) {
  const [hov, setHov] = useState({ r: 0, c: 0 });
  return <div onMouseLeave={() => setHov({ r: 0, c: 0 })}>
    <div className="mhead">{hov.r ? `${hov.c} × ${hov.r} Table` : 'Insert Table'}</div>
    <div className="tgrid">{Array.from({ length: 80 }, (_, i) => { const r = Math.floor(i / 10) + 1, c = (i % 10) + 1; return <button key={i} aria-label={`${c} столбцов, ${r} строк`} className={'tcell' + (r <= hov.r && c <= hov.c ? ' on' : '')} onMouseEnter={() => setHov({ r, c })} onClick={() => { close(); setTimeout(() => runCommand('insertTable', { r, c }), 0); }} />; })}</div>
    <div className="msep" />
    <button className="mi" onClick={() => { close(); runCommand('insertTable'); }}>Insert Table…</button>
    <button className="mi" onClick={() => { close(); runCommand('convertTable'); }}>Convert Text to Table…</button>
    <button className="mi" onClick={() => { close(); runCommand('quickTable', 'list'); }}>Quick Table: Tabular List</button>
  </div>;
}
export function SwitchMenuProxy({ close }: { close: () => void }) {
  const docs = useStore((s) => s.docs); const cur = useStore((s) => s.doc);
  return <div><button className="mi on" disabled>{cur.name}{cur.dirty ? ' *' : ''}</button>{docs.map((d) => <button key={d.meta.id} className="mi" onClick={() => { close(); switchDocTo(d.meta.id); }}>{d.meta.name}{d.meta.dirty ? ' *' : ''}</button>)}{!docs.length ? <div className="mhead">Других открытых документов нет</div> : null}</div>;
}
