import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Apps24Regular, ChevronDown16Regular, CloudCheckmark20Regular, CloudArrowUp20Regular, Search20Regular, Settings20Regular, Comment20Regular,
  Diamond20Regular, Pen20Regular, Share20Regular, VideoPerson20Regular,
} from '@fluentui/react-icons';
import { useApp, type TabId } from '@/app/ctx';
import { MenuItem, Popup, Sep, useAnchor } from './primitives';
import { cn } from '@/utils/cn';
import { FileMenu } from './FileMenu';

const TABS: [TabId, string][] = [
  ['file', 'Файл'], ['home', 'Главная'], ['insert', 'Вставка'], ['layout', 'Макет'], ['refs', 'Ссылки'], ['review', 'Рецензирование'], ['view', 'Вид'], ['help', 'Справка'],
];

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="1" y="2" width="22" height="20" rx="3" fill="#185abd" />
      <rect x="9" y="5" width="13" height="14" rx="1.5" fill="#fff" opacity=".95" />
      <rect x="11" y="8" width="9" height="1.5" fill="#185abd" opacity=".5" /><rect x="11" y="11.5" width="9" height="1.5" fill="#185abd" opacity=".5" /><rect x="11" y="15" width="6" height="1.5" fill="#185abd" opacity=".5" />
      <rect x="1" y="6" width="11" height="12" rx="2" fill="#103f91" />
      <text x="6.5" y="15.2" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#fff" fontFamily="Segoe UI, Arial">W</text>
    </svg>
  );
}

function CommandSearch() {
  const { ed, ui, set, act, dialog } = useApp();
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState(false);
  const inp = useRef<HTMLInputElement>(null);
  const cmds = useMemo(() => {
    const tab = (t: TabId) => () => set({ tab: t, ribbonOpen: true });
    const list: [string, string, () => void][] = [
      ['Полужирный', 'жирный bold', () => ed.toggle('b')], ['Курсив', 'italic', () => ed.toggle('i')], ['Подчёркнутый', 'underline', () => ed.toggle('u')],
      ['Таблица', 'вставить таблицу table', () => dialog('table')], ['Рисунок', 'картинка изображение image', () => act.pickImage()],
      ['Ссылка', 'гиперссылка link', () => dialog('link')], ['Оглавление', 'toc содержание', () => ed.insertToc(act.pages())],
      ['Колонтитулы', 'header footer', () => dialog('headerfooter')], ['Номера страниц', 'page number', () => ed.setFooter('{PAGE}', 'center')],
      ['Разрыв страницы', 'page break', () => ed.insertBreak()], ['Сноска', 'footnote', () => dialog('note', 'fn')],
      ['Найти', 'поиск find', () => set({ find: { ...ui.find, open: true, replace: false }, nav: true, navTab: 'results' })],
      ['Заменить', 'replace', () => set({ find: { ...ui.find, open: true, replace: true }, nav: true, navTab: 'results' })],
      ['Статистика', 'слова символы word count', () => dialog('stats')], ['Правописание', 'spelling орфография', () => dialog('spelling')],
      ['Создать примечание', 'comment', () => dialog('comment')], ['Печать', 'print pdf', () => act.print()],
      ['Сохранить', 'save', () => act.save()], ['Сохранить как', 'save as', () => act.saveAs()], ['Открыть', 'open', () => act.open()],
      ['Создать документ', 'new', () => act.newDoc()], ['Поля страницы', 'margins', () => dialog('pagesetup')], ['Абзац', 'отступы интервалы', () => dialog('paragraph')],
      ['Список литературы', 'bibliography источник', () => dialog('source')], ['Закладка', 'bookmark', () => dialog('bookmark')], ['SmartArt', 'схема диаграмма smartart', () => dialog('smartart')],
      ['Уравнение', 'formula math', () => dialog('equation')], ['Линейка', 'ruler', () => set({ ruler: !ui.ruler })], ['Навигация', 'navigation', () => set({ nav: !ui.nav })],
      ['Главная', 'вкладка', tab('home')], ['Вставка', 'вкладка', tab('insert')], ['Макет', 'вкладка', tab('layout')], ['Ссылки', 'вкладка', tab('refs')], ['Рецензирование', 'вкладка', tab('review')],
      ['Вид', 'вкладка', tab('view')], ['Справка', 'help', () => dialog('help')],
    ];
    return list;
  }, [ed, ui, set, act, dialog]);
  const found = q.trim() ? cmds.filter(([n, k]) => (n + ' ' + k).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8) : [];
  return (
    <div className="relative">
      <div className={cn('flex items-center h-[32px] rounded-[4px] bg-white border px-2 gap-2 shadow-[0_1px_2px_rgba(0,0,0,.08)]', focus ? 'border-[#185abd]' : 'border-[#e0e0e0]')} style={{ width: 450 }}>
        <Search20Regular className="text-[#616161]" />
        <input
          ref={inp} id="cmd-search" className="flex-1 bg-transparent outline-none text-[13px]" placeholder="Поиск инструментов, справки и другого (ALT + Ы)"
          value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
          onKeyDown={(e) => { if (e.key === 'Enter' && found[0]) { found[0][2](); setQ(''); inp.current?.blur(); } if (e.key === 'Escape') { setQ(''); inp.current?.blur(); act.focusDoc(); } }}
        />
      </div>
      {focus && q.trim() && (
        <div className="menu absolute left-0 top-[36px] w-full">
          {found.length === 0 && <div className="px-3 py-2 text-[#616161]">Ничего не найдено</div>}
          {found.map(([n, , run]) => <MenuItem key={n} onClick={() => { run(); setQ(''); }}>{n}</MenuItem>)}
        </div>
      )}
    </div>
  );
}

function TopButton({ icon, label, onClick, menu, primary }: { icon: React.ReactNode; label: string; onClick?: () => void; menu?: (close: () => void) => React.ReactNode; primary?: boolean }) {
  const a = useAnchor();
  return (
    <>
      <button
        ref={a.setEl} onMouseDown={(e) => e.preventDefault()}
        onClick={() => (menu ? a.setOpen(!a.open) : onClick?.())}
        className={cn('flex items-center gap-1.5 h-[26px] px-2.5 rounded-[4px] border text-[12px] whitespace-nowrap', primary ? 'bg-[#185abd] border-[#185abd] text-white hover:bg-[#124a9e]' : 'bg-white border-[#d1d1d1] hover:bg-[#f5f5f5]')}
      >
        <span className="[&>svg]:w-4 [&>svg]:h-4 flex">{icon}</span>{label}{menu && <ChevronDown16Regular style={{ width: 12, height: 12 }} />}
      </button>
      {menu && a.open && <Popup anchor={a.el} align="right" onClose={() => a.setOpen(false)}>{menu(() => a.setOpen(false))}</Popup>}
    </>
  );
}

interface Desktop { minimize(): void; toggleMaximize(): void; close(): void; onMaximize(cb: (m: boolean) => void): void }

/** Custom caption buttons: shown only when the app runs inside the frameless desktop shell (see /electron). */
function WindowControls() {
  const d = (window as unknown as { auraDesktop?: Desktop }).auraDesktop;
  const [max, setMax] = useState(false);
  useEffect(() => { d?.onMaximize(setMax); }, [d]);
  if (!d) return null;
  const b = 'h-[44px] w-[46px] flex items-center justify-center hover:bg-[#e5e5e5]';
  return (
    <div className="flex ml-2">
      <button className={b} title="Свернуть" onClick={() => d.minimize()}><svg width="10" height="10"><path d="M0 5h10" stroke="#222" /></svg></button>
      <button className={b} title={max ? 'Восстановить' : 'Развернуть'} onClick={() => d.toggleMaximize()}>
        {max ? <svg width="10" height="10"><path d="M2 2h6v6H2zM0 4v6h6" fill="none" stroke="#222" /></svg> : <svg width="10" height="10"><rect x=".5" y=".5" width="9" height="9" fill="none" stroke="#222" /></svg>}
      </button>
      <button className={b + ' hover:!bg-[#c42b1c] hover:[&_path]:!stroke-white'} title="Закрыть" onClick={() => d.close()}><svg width="10" height="10"><path d="M0 0l10 10M10 0L0 10" stroke="#222" /></svg></button>
    </div>
  );
}

export function Header() {
  const { ed, ui, set, act, dialog } = useApp();
  const [editing, setEditing] = useState(false);
  const fileA = useAnchor();
  useEffect(() => { const f = () => setEditing(true); window.addEventListener('aw:rename', f); return () => window.removeEventListener('aw:rename', f); }, []);
  const initials = (ed.author.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2) || 'П').toUpperCase();
  return (
    <div className="select-none">
      <div id="titlebar" className="relative h-[44px] flex items-center">
        <button className="h-full w-[48px] flex items-center justify-center hover:bg-[#ebebeb] bg-[#efefef]" title="О приложении" onClick={() => dialog('about')}><Apps24Regular style={{ width: 20, height: 20 }} /></button>
        <div className="ml-[8px] mr-[22px]"><Logo size={24} /></div>
        {editing ? (
          <input
            autoFocus className="rb-field !h-7 w-[200px]" defaultValue={ed.fileName.replace(/\.docx$/i, '')}
            onBlur={(e) => { ed.fileName = e.target.value || 'Document 1'; setEditing(false); ed.setSel(ed.sel); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur(); }}
          />
        ) : (
          <button className="text-[14px] px-1 hover:bg-[#ebebeb] rounded h-7" onClick={() => setEditing(true)} title="Переименовать">{ed.fileName.replace(/\.docx$/i, '')}</button>
        )}
        <span className="ml-2 text-[#616161] flex items-center" title={ed.dirty ? 'Есть несохранённые изменения (автосохранение для восстановления включено)' : 'Все изменения сохранены'}>
          {ed.dirty ? <CloudArrowUp20Regular /> : <CloudCheckmark20Regular style={{ color: '#107c10' }} />}
        </span>
        <div className="absolute left-1/2 -translate-x-1/2"><CommandSearch /></div>
        <div className="ml-auto flex items-center gap-3 pr-1">
          <button className="flex items-center gap-1.5 text-[13px] hover:bg-[#ebebeb] rounded px-2 h-8" onClick={() => dialog('about')}><Diamond20Regular />Покупка Microsoft 365</button>
          <button className="h-8 w-8 flex items-center justify-center hover:bg-[#ebebeb] rounded" title="Параметры" onClick={() => dialog('settings')}><Settings20Regular /></button>
          <button className="h-8 w-8 rounded-full border border-[#616161] text-[12px] flex items-center justify-center hover:bg-[#ebebeb]" title={ed.author} onClick={() => dialog('settings')}>{initials}</button>
          <WindowControls />
        </div>
      </div>
      <div id="tabrow" className="h-[36px] flex items-end justify-between pl-[6px] pr-[6px] pb-[5px]">
        {fileA.open && <FileMenu anchor={fileA.el} onClose={() => fileA.setOpen(false)} />}
        <div className="flex items-end h-full" role="tablist">
          {TABS.map(([id, label]) => (
            <button
              key={id} role="tab" aria-selected={ui.tab === id} ref={id === 'file' ? fileA.setEl : undefined} aria-haspopup={id === 'file' ? 'menu' : undefined}
              data-text={label}
              onClick={() => { if (id === 'file') fileA.setOpen(!fileA.open); else set({ tab: id, ribbonOpen: true }); }}
              onDoubleClick={() => set({ ribbonOpen: !ui.ribbonOpen })}
              className={cn('tab-btn relative h-[28px] px-[12px] text-[13px] hover:bg-[#ebebeb] rounded-t', ui.tab === id && id !== 'file' && 'active', id === 'file' && fileA.open && 'bg-[#e0e0e0]')}
            >
              {label}
              {ui.tab === id && id !== 'file' && <span className="absolute left-[8px] right-[8px] bottom-[2px] h-[2px] bg-[#185abd] rounded" />}
            </button>
          ))}
          {ed.smartAt() && (
            <button
              role="tab" aria-selected={ui.tab === 'smartart'} onClick={() => set({ tab: 'smartart', ribbonOpen: true })}
              className={cn('relative h-[28px] ml-2 px-[10px] text-[13px] rounded-t border-l-2 border-[#0F9ED5] bg-[#e8f5fb] hover:bg-[#d9eef8] text-[#0b6a8f]', ui.tab === 'smartart' && 'font-semibold')}
            >
              Конструктор SmartArt
              {ui.tab === 'smartart' && <span className="absolute left-[8px] right-[8px] bottom-[2px] h-[2px] bg-[#0F9ED5] rounded" />}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 pb-[1px]">
          <TopButton icon={<Comment20Regular />} label="Примечания" onClick={() => set({ comments: !ui.comments })} />
          <TopButton icon={<VideoPerson20Regular />} label="Встреча" onClick={() => dialog('meeting')} />
          <TopButton
            icon={<Pen20Regular />} label={ui.mode === 'edit' ? 'Редактирование' : ui.mode === 'suggest' ? 'Рецензирование' : 'Просмотр'}
            menu={(close) => (
              <>
                <MenuItem checked={ui.mode === 'edit'} onClick={() => { ed.tracking = false; set({ mode: 'edit' }); close(); }}>Редактирование</MenuItem>
                <MenuItem checked={ui.mode === 'suggest'} onClick={() => { ed.tracking = true; set({ mode: 'suggest' }); close(); }}>Рецензирование (отслеживать изменения)</MenuItem>
                <MenuItem checked={ui.mode === 'view'} onClick={() => { ed.tracking = false; set({ mode: 'view' }); close(); }}>Просмотр (только чтение)</MenuItem>
              </>
            )}
          />
          <TopButton
            primary icon={<Share20Regular />} label="Поделиться"
            menu={(close) => (
              <>
                <MenuItem onClick={() => { close(); act.saveAs('docx'); }}>Скачать копию (DOCX)</MenuItem>
                <MenuItem onClick={() => { close(); act.print(); }}>Печать / сохранить в PDF</MenuItem>
                <Sep />
                <MenuItem onClick={() => { close(); act.saveAs('html'); }}>Экспорт в HTML</MenuItem>
                <MenuItem onClick={() => { close(); act.saveAs('txt'); }}>Экспорт в TXT</MenuItem>
                <Sep />
                <MenuItem onClick={() => { close(); dialog('share'); }}>Совместная работа…</MenuItem>
              </>
            )}
          />
        </div>
      </div>
    </div>
  );
}
