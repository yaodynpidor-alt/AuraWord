import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '@/app/ctx';
import { MenuItem, Sep } from './primitives';

export function ContextMenu({ x, y, onClose }: { x: number; y: number; onClose: () => void }) {
  const { ed, act, dialog, set, ui } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', down, true);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down, true); document.removeEventListener('keydown', key); };
  }, [onClose]);
  const c = (fn: () => void) => () => { onClose(); fn(); setTimeout(() => act.focusDoc(), 0); };
  const sel = !ed.collapsed;
  const inTable = !!ed.tableCtx();
  const ro = ui.mode === 'view';
  const left = Math.min(x, window.innerWidth - 240);
  const top = Math.min(y, window.innerHeight - (inTable ? 520 : 300));
  return createPortal(
    <div ref={ref} className="menu fixed" style={{ left, top, width: 232 }} onContextMenu={(e) => e.preventDefault()}>
      <MenuItem disabled={!sel || ro} hint="Ctrl+X" onClick={c(act.cut)}>Вырезать</MenuItem>
      <MenuItem disabled={!sel} hint="Ctrl+C" onClick={c(act.copy)}>Копировать</MenuItem>
      <MenuItem disabled={ro} hint="Ctrl+V" onClick={c(act.paste)}>Вставить</MenuItem>
      <Sep />
      <MenuItem disabled={ro} hint="Ctrl+K" onClick={c(() => dialog('link'))}>Ссылка…</MenuItem>
      <MenuItem disabled={ro || !ed.formatState().link} onClick={c(() => ed.removeLink())}>Удалить ссылку</MenuItem>
      <MenuItem onClick={c(() => { set({ comments: true }); dialog('comment'); })}>Создать примечание</MenuItem>
      {inTable && (
        <>
          <Sep />
          <MenuItem disabled={ro} onClick={c(() => ed.tableOp('rowAbove'))}>Вставить строку выше</MenuItem>
          <MenuItem disabled={ro} onClick={c(() => ed.tableOp('rowBelow'))}>Вставить строку ниже</MenuItem>
          <MenuItem disabled={ro} onClick={c(() => ed.tableOp('colLeft'))}>Вставить столбец слева</MenuItem>
          <MenuItem disabled={ro} onClick={c(() => ed.tableOp('colRight'))}>Вставить столбец справа</MenuItem>
          <MenuItem disabled={ro} onClick={c(() => ed.tableOp('merge'))}>Объединить с ячейкой справа</MenuItem>
          <MenuItem disabled={ro} onClick={c(() => ed.tableOp('split'))}>Разделить ячейку</MenuItem>
          <MenuItem disabled={ro} onClick={c(() => ed.tableOp('delRow'))}>Удалить строку</MenuItem>
          <MenuItem disabled={ro} onClick={c(() => ed.tableOp('delCol'))}>Удалить столбец</MenuItem>
          <MenuItem disabled={ro} onClick={c(() => ed.tableOp('delTable'))}>Удалить таблицу</MenuItem>
        </>
      )}
      <Sep />
      <MenuItem hint="Ctrl+A" onClick={c(() => ed.selectAll())}>Выделить всё</MenuItem>
    </div>,
    document.body,
  );
}
