import { useEffect, useState } from 'react';
import {
  ArrowRedoRegular, ArrowUndoRegular, ClipboardPasteRegular, CutRegular, CopyRegular, PaintBrushRegular, TextBoldRegular, TextItalicRegular,
  TextUnderlineRegular, TextStrikethroughRegular, TextSubscriptRegular, TextSuperscriptRegular, TextCaseTitleRegular, HighlightRegular,
  TextColorRegular, FontIncreaseRegular, FontDecreaseRegular, TextClearFormattingRegular, TextBulletListRegular, TextNumberListLtrRegular,
  TextIndentDecreaseRegular, TextIndentIncreaseRegular, TextParagraphRegular, TextAlignLeftRegular, TextAlignCenterRegular,
  TextAlignRightRegular, TextAlignJustifyRegular, TextLineSpacingRegular, BorderAllRegular, PaintBucketRegular, SearchRegular, ArrowSwapRegular,
  CursorHoverRegular, MicRegular, EditRegular, TableRegular, ImageRegular, ShapesRegular, LinkRegular, BookmarkRegular, VideoRegular,
  CommentAddRegular, DocumentHeaderRegular, DocumentPageNumberRegular, MathFormulaRegular, SymbolsRegular, EmojiRegular, DocumentPageBreakRegular,
  PageFitRegular, DocumentMarginsRegular, TextColumnTwoRegular, ArrowMoveRegular, TextBulletListSquareRegular, NotebookRegular, ArrowSyncRegular,
  DeleteRegular, BookRegular, TranslateRegular, CommentRegular, CommentArrowLeftRegular, CommentArrowRightRegular, CommentOffRegular,
  ArrowLeftRegular, ArrowRightRegular, DocumentRegular, ImmersiveReaderRegular, ZoomInRegular, RulerRegular, NavigationRegular, QuestionCircleRegular,
  PersonSupportRegular, PersonFeedbackRegular, AccessibilityRegular, AlertRegular, DocumentCheckmarkRegular, TextWordCountRegular, EyeRegular, BookOpenRegular,
  DocumentSearchRegular, ChevronDownRegular, ChevronUpRegular, CheckmarkRegular, DismissRegular, TextFootnoteRegular, ShieldCheckmarkRegular,
  OrientationRegular, DocumentTextRegular, TextIndentIncreaseRegular as IndRight, TextAddSpaceBeforeRegular, TextAddSpaceAfterRegular, ClipboardRegular,
  BoardRegular, DiagramRegular, TableAddRegular, TableDismissRegular, TableCellsMergeRegular, TableSplitRegular, ColorRegular, TextDirectionHorizontalLtrRegular, TextDirectionHorizontalRtlRegular,
} from '@fluentui/react-icons';
import { useApp } from '@/app/ctx';
import { FONT_LIST, FONT_SIZES, GALLERY_STYLES, PAGE_SIZES, CM, DEFAULT_STYLES, fontStack } from '@/engine/styles';
import { findPara, indexDoc } from '@/engine/doc';
import { Group, HL_PALETTE, MenuItem, PALETTE, Popup, RB, Sep, ColorGrid, useAnchor } from './primitives';
import { EMOJI, SHAPES, SYMBOLS, shapeDataUrl } from './shapes';
import { cn } from '@/utils/cn';
import { SmartTab } from './SmartArtUI';

/* ------------------------------------------------------------------ fields */

function Combo({ value, options, onCommit, width, title, align = 'left' }: { value: string; options: string[]; onCommit: (v: string) => void; width: number; title: string; align?: 'left' | 'center' }) {
  const { act } = useApp();
  const [text, setText] = useState(value);
  const [focus, setFocus] = useState(false);
  const a = useAnchor();
  useEffect(() => { if (!focus) setText(value); }, [value, focus]);
  return (
    <div ref={a.setEl} className="rb-field flex items-center p-0 overflow-hidden" style={{ width, height: 24 }} title={title}>
      <input
        className="flex-1 min-w-0 h-full px-1.5 outline-none bg-transparent" style={{ textAlign: align }} value={text} aria-label={title}
        onFocus={(e) => { setFocus(true); e.target.select(); }}
        onBlur={() => setFocus(false)}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { onCommit(text); (e.target as HTMLInputElement).blur(); act.focusDoc(); }
          if (e.key === 'Escape') { setText(value); (e.target as HTMLInputElement).blur(); act.focusDoc(); }
        }}
      />
      <button className="h-full w-5 flex items-center justify-center hover:bg-[#ebebeb]" onMouseDown={(e) => e.preventDefault()} onClick={() => a.setOpen(!a.open)} tabIndex={-1}><ChevronDownRegular style={{ width: 12, height: 12 }} /></button>
      {a.open && (
        <Popup anchor={a.el} onClose={() => a.setOpen(false)} className="!min-w-0 max-h-[320px] overflow-auto thin">
          {options.map((o) => (
            <button key={o} className="menu-item" style={{ fontFamily: title.includes('Шрифт') ? fontStack(o) : undefined, minWidth: width - 12 }} onClick={() => { onCommit(o); a.setOpen(false); act.focusDoc(); }}>{o}</button>
          ))}
        </Popup>
      )}
    </div>
  );
}

function Spin({ label, value, unit, step, min = 0, max = 999, onCommit, icon }: { label: string; value: number; unit: string; step: number; min?: number; max?: number; onCommit: (v: number) => void; icon: React.ReactNode }) {
  const { act } = useApp();
  const fmt = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');
  const [text, setText] = useState(fmt(value) + ' ' + unit);
  const [focus, setFocus] = useState(false);
  useEffect(() => { if (!focus) setText(fmt(value) + ' ' + unit); }, [value, unit, focus]);
  const commit = (v: number) => { if (!Number.isNaN(v)) onCommit(Math.max(min, Math.min(max, v))); };
  return (
    <div className="flex items-center gap-1 h-[26px]">
      <span className="w-5 flex justify-center text-[#424242]">{icon}</span>
      <span className="w-[36px] text-[12px]">{label}</span>
      <div className="rb-field flex items-center p-0 overflow-hidden" style={{ width: 70, height: 24 }}>
        <input
          className="flex-1 min-w-0 h-full px-1.5 outline-none bg-transparent" aria-label={label} value={text}
          onFocus={(e) => { setFocus(true); e.target.select(); }} onBlur={() => { setFocus(false); commit(parseFloat(text.replace(',', '.'))); }}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { commit(parseFloat(text.replace(',', '.'))); (e.target as HTMLInputElement).blur(); act.focusDoc(); } }}
        />
        <div className="flex flex-col h-full w-4">
          <button className="flex-1 hover:bg-[#ebebeb] flex items-center justify-center" onMouseDown={(e) => e.preventDefault()} onClick={() => commit(value + step)} tabIndex={-1}><ChevronUpRegular style={{ width: 10, height: 10 }} /></button>
          <button className="flex-1 hover:bg-[#ebebeb] flex items-center justify-center" onMouseDown={(e) => e.preventDefault()} onClick={() => commit(value - step)} tabIndex={-1}><ChevronDownRegular style={{ width: 10, height: 10 }} /></button>
        </div>
      </div>
    </div>
  );
}

function ColorBtn({ icon, title, color, onPick, palette, none }: { icon: React.ReactNode; title: string; color: string; onPick: (c: string | undefined) => void; palette: string[]; none: string }) {
  return (
    <RB
      kind="ic" title={title}
      icon={<span className="relative flex flex-col items-center">{icon}<span className="absolute -bottom-[2px] left-[3px] right-[3px] h-[3px]" style={{ background: color }} /></span>}
      onClick={() => onPick(color)}
      menu={(close) => <ColorGrid colors={palette} none={none} onPick={(c) => { onPick(c); close(); }} />}
    />
  );
}

function Select({ value, options, onChange, width, title }: { value: string; options: [string, string][]; onChange: (v: string) => void; width: number; title: string }) {
  return (
    <select className="rb-field" style={{ width, height: 24 }} value={value} title={title} onChange={(e) => onChange(e.target.value)} onMouseDown={(e) => e.stopPropagation()}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

const Col = ({ children, gap = 3 }: { children: React.ReactNode; gap?: number }) => <div className="flex flex-col" style={{ gap }}>{children}</div>;
const Row = ({ children }: { children: React.ReactNode }) => <div className="flex items-center h-[26px]">{children}</div>;

/* ------------------------------------------------------------------- tabs */

function HomeTab() {
  const { ed, ui, set, act, dialog } = useApp();
  const fs = ed.formatState();
  const sel = !ed.collapsed;
  const ro = ui.mode === 'view';
  const [allStyles, setAllStyles] = useState(false);
  const styleCard = (id: string) => {
    const s = ed.doc.styles[id] ?? DEFAULT_STYLES[id];
    const n = ed.doc.styles.Normal;
    const size = s.size ?? n.size ?? 12;
    return (
      <button
        key={id} disabled={ro} onMouseDown={(e) => e.preventDefault()} onClick={() => { ed.setStyle(id); act.focusDoc(); }}
        className={cn('flex flex-col items-center justify-center rounded-[4px] border bg-white overflow-hidden hover:bg-[#f5f5f5]', fs.style === id ? 'border-[#242424]' : 'border-[#d1d1d1]')}
        style={{ width: id === 'Heading1' ? 112 : 120, height: 44 }} title={s.name}
      >
        <span className="truncate max-w-full px-1" style={{ fontFamily: fontStack(s.font ?? n.font), fontSize: Math.min(20, size * 1.15), fontWeight: s.b ? 700 : 400, fontStyle: s.i ? 'italic' : 'normal', color: s.color ?? '#000', lineHeight: 1.15 }}>{s.name}</span>
        <span className="text-[9px] text-[#616161] leading-3">{s.font ?? n.font}, {size}</span>
      </button>
    );
  };
  return (
    <>
      <Group label="Отменить">
        <div className="flex flex-col -mt-3">
          <RB kind="ic" icon={<ArrowUndoRegular />} title="Отменить (Ctrl+Z)" disabled={!ed.canUndo || ro} onClick={() => { ed.undo(); act.focusDoc(); }} />
          <RB kind="ic" icon={<ArrowRedoRegular />} title="Вернуть (Ctrl+Y)" disabled={!ed.canRedo || ro} onClick={() => { ed.redo(); act.focusDoc(); }} />
        </div>
      </Group>
      <Group label="Буфер обмена">
        <RB kind="big" icon={<ClipboardPasteRegular />} label="Вставить" disabled={ro} menu={(close) => (
          <>
            <MenuItem icon={<ClipboardPasteRegular />} onClick={() => { close(); act.paste(); }}>Вставить</MenuItem>
            <MenuItem icon={<DocumentTextRegular />} onClick={async () => { close(); try { ed.pasteText(await navigator.clipboard.readText()); } catch { act.toast('Нет доступа к буферу обмена'); } act.focusDoc(); }}>Вставить как текст</MenuItem>
          </>
        )} />
        <Col gap={0}>
          <RB kind="sm" icon={<CutRegular />} label="Вырезать" disabled={!sel || ro} onClick={act.cut} className="justify-start" />
          <RB kind="sm" icon={<CopyRegular />} label="Копировать" disabled={!sel} onClick={act.copy} className="justify-start" />
          <RB kind="sm" icon={<PaintBrushRegular />} label="Форматирование по образцу" disabled={ro} on={!!ed.painter} onClick={() => { if (ed.painter) { ed.painter = null; ed.setSel(ed.sel); } else ed.copyFormat(); act.focusDoc(); }} className="justify-start" />
        </Col>
      </Group>
      <Group label="Шрифт">
        <Col>
          <Row>
            <Combo title="Шрифт" value={fs.font} width={128} options={FONT_LIST} onCommit={(v) => ed.setFmt({ font: v })} />
            <span className="w-1" />
            <Combo title="Размер шрифта" value={String(fs.size)} width={58} options={FONT_SIZES.map(String)} align="center" onCommit={(v) => { const n = parseFloat(v.replace(',', '.')); if (n > 0 && n < 1639) ed.setFmt({ size: n }); }} />
            <RB kind="ic" icon={<FontIncreaseRegular />} title="Увеличить размер шрифта" disabled={ro} onClick={() => ed.changeSize(1)} />
            <RB kind="ic" icon={<FontDecreaseRegular />} title="Уменьшить размер шрифта" disabled={ro} onClick={() => ed.changeSize(-1)} />
            <RB kind="ic" icon={<TextClearFormattingRegular />} title="Очистить форматирование" disabled={ro} onClick={() => ed.clearFormatting()} />
          </Row>
          <Row>
            <RB kind="ic" icon={<TextBoldRegular />} title="Полужирный (Ctrl+B)" on={fs.b} disabled={ro} onClick={() => ed.toggle('b')} />
            <RB kind="ic" icon={<TextItalicRegular />} title="Курсив (Ctrl+I)" on={fs.i} disabled={ro} onClick={() => ed.toggle('i')} />
            <RB kind="ic" icon={<TextUnderlineRegular />} title="Подчёркнутый (Ctrl+U)" on={fs.u} disabled={ro} onClick={() => ed.toggle('u')} />
            <RB kind="ic" icon={<TextStrikethroughRegular />} title="Зачёркнутый" on={fs.s} disabled={ro} onClick={() => ed.toggle('s')} />
            <RB kind="ic" icon={<TextSubscriptRegular />} title="Подстрочный (Ctrl+=)" on={fs.sub} disabled={ro} onClick={() => ed.toggle('sub')} />
            <RB kind="ic" icon={<TextSuperscriptRegular />} title="Надстрочный (Ctrl+Shift+=)" on={fs.sup} disabled={ro} onClick={() => ed.toggle('sup')} />
            <RB kind="ic" icon={<TextCaseTitleRegular />} title="Регистр" disabled={!sel || ro} menu={(close) => (
              <>
                {([['sentence', 'Как в предложениях.'], ['lower', 'все строчные'], ['upper', 'ВСЕ ПРОПИСНЫЕ'], ['title', 'Начинать С Прописных']] as const).map(([m, l]) => (
                  <MenuItem key={m} onClick={() => { ed.changeCase(m); close(); act.focusDoc(); }}>{l}</MenuItem>
                ))}
              </>
            )} />
            <ColorBtn icon={<HighlightRegular />} title="Цвет выделения текста" color={fs.hl ?? '#FFFF00'} palette={HL_PALETTE} none="Нет цвета" onPick={(c) => ed.setFmt({ hl: c })} />
            <ColorBtn icon={<TextColorRegular />} title="Цвет шрифта" color={fs.color === '#000000' ? '#E81123' : fs.color} palette={PALETTE} none="Автоматический" onPick={(c) => ed.setFmt({ color: c })} />
          </Row>
        </Col>
      </Group>
      <Group label="Абзац" launcher={() => dialog('paragraph')}>
        <Col>
          <Row>
            <RB kind="ic" icon={<TextBulletListRegular />} title="Маркированный список" on={fs.list?.type === 'bullet'} disabled={ro} onClick={() => ed.toggleList('bullet')} menu={(close) => (
              <><MenuItem onClick={() => { ed.toggleList('bullet'); close(); }}>Маркированный список</MenuItem><MenuItem onClick={() => { ed.toggleList('number'); close(); }}>Нумерованный список</MenuItem></>
            )} />
            <RB kind="ic" icon={<TextNumberListLtrRegular />} title="Нумерованный список" on={fs.list?.type === 'number'} disabled={ro} onClick={() => ed.toggleList('number')} menu={(close) => (
              <><MenuItem onClick={() => { ed.toggleList('number'); close(); }}>1. 2. 3.</MenuItem><MenuItem onClick={() => { ed.toggleList('bullet'); close(); }}>Маркеры</MenuItem></>
            )} />
            <RB kind="ic" icon={<TextBulletListSquareRegular />} title="Многоуровневый список (Tab / Shift+Tab меняют уровень)" disabled={ro} onClick={() => ed.toggleList('number')} />
            <RB kind="ic" icon={<TextIndentDecreaseRegular />} title="Уменьшить отступ" disabled={ro} onClick={() => ed.indent(-1)} />
            <RB kind="ic" icon={<TextIndentIncreaseRegular />} title="Увеличить отступ" disabled={ro} onClick={() => ed.indent(1)} />
            <RB kind="ic" icon={<TextDirectionHorizontalLtrRegular />} title="Слева направо" disabled />
            <RB kind="ic" icon={<TextDirectionHorizontalRtlRegular />} title="Справа налево" disabled />
            <RB kind="ic" icon={<TextParagraphRegular />} title="Показать или скрыть знаки абзацев" on={ui.marks} onClick={() => set({ marks: !ui.marks })} />
          </Row>
          <Row>
            <RB kind="ic" icon={<TextAlignLeftRegular />} title="По левому краю (Ctrl+L)" on={fs.align === 'left'} disabled={ro} onClick={() => ed.setAlign('left')} />
            <RB kind="ic" icon={<TextAlignCenterRegular />} title="По центру (Ctrl+E)" on={fs.align === 'center'} disabled={ro} onClick={() => ed.setAlign('center')} />
            <RB kind="ic" icon={<TextAlignRightRegular />} title="По правому краю (Ctrl+R)" on={fs.align === 'right'} disabled={ro} onClick={() => ed.setAlign('right')} />
            <RB kind="ic" icon={<TextAlignJustifyRegular />} title="По ширине (Ctrl+J)" on={fs.align === 'justify'} disabled={ro} onClick={() => ed.setAlign('justify')} />
            <RB kind="ic" icon={<TextLineSpacingRegular />} title="Междустрочный интервал" disabled={ro} menu={(close) => (
              <>
                {[1, 1.15, 1.5, 2, 2.5, 3].map((v) => <MenuItem key={v} checked={Math.abs(fs.line - v) < 0.02} onClick={() => { ed.setSpacing({ line: v }); close(); act.focusDoc(); }}>{String(v).replace('.', ',')}</MenuItem>)}
                <Sep />
                <MenuItem onClick={() => { ed.setSpacing({ before: fs.before > 0 ? 0 : 12 }); close(); }}>{fs.before > 0 ? 'Удалить интервал перед абзацем' : 'Добавить интервал перед абзацем'}</MenuItem>
                <MenuItem onClick={() => { ed.setSpacing({ after: fs.after > 0 ? 0 : 8 }); close(); }}>{fs.after > 0 ? 'Удалить интервал после абзаца' : 'Добавить интервал после абзаца'}</MenuItem>
              </>
            )} />
            <RB kind="ic" icon={<BorderAllRegular />} title="Границы" on={!!fs.para.border} disabled={ro} onClick={() => ed.toggleBorder()} />
            <ColorBtn icon={<PaintBucketRegular />} title="Заливка абзаца" color={fs.para.shade ?? '#FFF2CC'} palette={PALETTE} none="Нет заливки" onPick={(c) => ed.setShade(c)} />
          </Row>
        </Col>
      </Group>
      <Group label="Стили">
        <div className="flex items-start gap-1 pt-0.5">
          {['Normal', 'NoSpacing', 'Heading1'].map(styleCard)}
          <button className="rb-btn rb-ic" style={{ height: 44, width: 18 }} title="Дополнительные стили" onMouseDown={(e) => e.preventDefault()} onClick={() => setAllStyles(true)}><ChevronDownRegular /></button>
          {allStyles && (
            <Popup anchor={document.querySelector('[title="Дополнительные стили"]')} onClose={() => setAllStyles(false)} className="grid grid-cols-3 gap-1 p-2" >
              {Object.keys(ed.doc.styles).filter((id) => GALLERY_STYLES.includes(id) || (ed.doc.styles[id].outline ?? 0) > 0 || !DEFAULT_STYLES[id]).map((id) => <div key={id} onClick={() => setAllStyles(false)}>{styleCard(id)}</div>)}
            </Popup>
          )}
        </div>
      </Group>
      <Group label="Редактирование">
        <Col gap={0}>
          <RB kind="sm" icon={<SearchRegular />} label="Найти" className="justify-start" onClick={() => set({ find: { ...ui.find, open: true, replace: false }, nav: true, navTab: 'results' })} />
          <RB kind="sm" icon={<ArrowSwapRegular />} label="Заменить" disabled={ro} className="justify-start" onClick={() => set({ find: { ...ui.find, open: true, replace: true }, nav: true, navTab: 'results' })} />
          <RB kind="sm" icon={<CursorHoverRegular />} label="Выделить" className="justify-start" menu={(close) => <MenuItem onClick={() => { ed.selectAll(); close(); act.focusDoc(); }} hint="Ctrl+A">Выделить всё</MenuItem>} />
        </Col>
      </Group>
      <Group label="Голос">
        <RB kind="big" icon={<MicRegular style={{ color: '#185abd' }} />} label="Диктовать" on={ui.listening || ui.dictation} menu={(close) => (
          <>
            <MenuItem icon={<MicRegular />} onClick={() => { close(); set({ dictation: true }); act.toggleDictation(); }}>{ui.listening ? 'Остановить диктовку' : 'Начать диктовку'}</MenuItem>
            <MenuItem checked={ui.dictation} onClick={() => { close(); set({ dictation: !ui.dictation }); }}>Панель диктовки</MenuItem>
            <Sep />
            <MenuItem onClick={() => { close(); dialog('settings'); }}>Параметры диктовки…</MenuItem>
            <MenuItem onClick={() => { close(); dialog('help'); }}>Справка по диктовке</MenuItem>
          </>
        )} />
      </Group>
      <Group label="Проверка правописания">
        <RB kind="big" icon={<EditRegular style={{ color: '#185abd' }} />} label="Редактор" onClick={() => dialog('spelling')} />
      </Group>
      <Group label="Надстройки">
        <RB kind="big" icon={<BoardRegular style={{ color: '#d83b01' }} />} label="Надстройки" menu={(close) => <div className="p-3 text-[12px] w-[260px]">Сторонние надстройки (Office.js) не поддерживаются в автономной версии. <button className="underline text-[#185abd]" onClick={() => { close(); dialog('addins'); }}>Подробнее</button></div>} />
      </Group>
    </>
  );
}

function TablePicker({ onPick }: { onPick: (r: number, c: number) => void }) {
  const [h, setH] = useState<[number, number]>([0, 0]);
  return (
    <div className="p-2">
      <div className="text-[12px] mb-1 h-4">{h[0] ? `${h[1]} × ${h[0]}` : 'Вставить таблицу'}</div>
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: 'repeat(10, 18px)' }} onMouseLeave={() => setH([0, 0])}>
        {Array.from({ length: 80 }, (_, i) => {
          const r = Math.floor(i / 10) + 1, c = (i % 10) + 1;
          return <button key={i} onMouseEnter={() => setH([r, c])} onClick={() => onPick(r, c)} className="w-[18px] h-[18px] border" style={{ borderColor: r <= h[0] && c <= h[1] ? '#185abd' : '#c8c8c8', background: r <= h[0] && c <= h[1] ? '#d6e4f7' : '#fff' }} />;
        })}
      </div>
    </div>
  );
}

function InsertTab() {
  const { ed, ui, act, dialog } = useApp();
  const ro = ui.mode === 'view';
  const inTable = !!ed.tableCtx();
  const fs = ed.formatState();
  let imgSel = false;
  {
    const { a, b } = { a: ed.sel.anchor, b: ed.sel.focus };
    if (a.pid === b.pid && Math.abs(a.off - b.off) === 1) {
      const p = findPara(ed.doc, a.pid);
      let pos = 0;
      for (const r of p?.runs ?? []) { if (pos === Math.min(a.off, b.off) && r.f.img) imgSel = true; pos += r.text.length; }
    }
  }
  const resizeSel = (k: number) => {
    const a = ed.sel.anchor.off < ed.sel.focus.off ? ed.sel.anchor : ed.sel.focus;
    const p = findPara(ed.doc, a.pid)!;
    let pos = 0;
    for (const r of p.runs) { if (pos === a.off && r.f.img) ed.resizeImage(a.pid, a.off, r.f.img.w * k, r.f.img.h * k); pos += r.text.length; }
  };
  return (
    <>
      <Group label="Страницы"><RB kind="big" icon={<DocumentPageBreakRegular />} label="Разрыв страницы" disabled={ro} onClick={() => ed.insertBreak()} /></Group>
      <Group label="Таблицы"><RB kind="big" icon={<TableRegular />} label="Таблица" disabled={ro} menu={(close) => (<><TablePicker onPick={(r, c) => { ed.insertTable(r, c); close(); act.focusDoc(); }} /><Sep /><MenuItem onClick={() => { close(); dialog('table'); }}>Вставить таблицу…</MenuItem></>)} /></Group>
      <Group label="Иллюстрации">
        <RB kind="big" icon={<ImageRegular />} label="Рисунки" disabled={ro} menu={(close) => (<><MenuItem onClick={() => { close(); act.pickImage(); }}>Это устройство…</MenuItem><MenuItem onClick={() => { close(); dialog('imageUrl'); }}>По адресу (URL)…</MenuItem></>)} />
        <RB kind="big" icon={<DiagramRegular />} label="SmartArt" disabled={ro} onClick={() => dialog('smartart')} />
        <RB kind="big" icon={<ShapesRegular />} label="Объект" disabled={ro} menu={(close) => (
          <div className="p-1 w-[220px]">
            <div className="px-2 py-1 text-[11px] text-[#616161]">Фигуры</div>
            <div className="grid grid-cols-4 gap-1 p-1">{SHAPES.map((s) => <button key={s.id} title={s.name} className="h-[44px] border rounded hover:bg-[#f0f0f0] flex items-center justify-center" onClick={() => { close(); ed.insertImage({ src: shapeDataUrl(s.id), w: s.id === 'line' ? 200 : 160, h: s.id === 'line' ? 12 : 96, alt: s.name }); act.focusDoc(); }}><img src={shapeDataUrl(s.id)} className="w-9 h-6" /></button>)}</div>
          </div>
        )} />
      </Group>
      <Group label="Ссылки"><RB kind="big" icon={<LinkRegular />} label="Ссылка" disabled={ro} menu={(close) => (<><MenuItem onClick={() => { close(); dialog('link'); }} hint="Ctrl+K">Вставить ссылку…</MenuItem><MenuItem disabled={!fs.link} onClick={() => { close(); ed.removeLink(); }}>Удалить ссылку</MenuItem></>)} /></Group>
      <Group label="Оглавление"><RB kind="big" icon={<TextBulletListSquareRegular />} label="Оглавление" disabled={ro} onClick={() => (ed.hasToc ? ed.updateToc(act.pages()) : ed.insertToc(act.pages()))} /></Group>
      <Group label="Закладки"><RB kind="big" icon={<BookmarkRegular />} label="Закладки" disabled={ro} menu={(close) => (<MenuItem onClick={() => { close(); dialog('bookmark'); }}>Добавить / перейти к закладке…</MenuItem>)} /></Group>
      <Group label="Носитель"><RB kind="big" icon={<VideoRegular />} label="Видео из Интернета" disabled={ro} onClick={() => dialog('video')} /></Group>
      <Group label="Примечания"><RB kind="big" icon={<CommentAddRegular />} label="Создать примечание" onClick={() => dialog('comment')} /></Group>
      <Group label="Колонтитулы">
        <RB kind="big" icon={<DocumentHeaderRegular style={{ color: '#d83b01' }} />} label="Колонтитулы" disabled={ro} onClick={() => dialog('headerfooter')} />
        <RB kind="big" icon={<DocumentPageNumberRegular style={{ color: '#185abd' }} />} label="Номера страниц" disabled={ro} menu={(close) => (
          <>
            {([['footer', 'center', 'Внизу страницы, по центру'], ['footer', 'right', 'Внизу страницы, справа'], ['footer', 'left', 'Внизу страницы, слева'], ['header', 'right', 'Вверху страницы, справа'], ['header', 'center', 'Вверху страницы, по центру']] as const).map(([w, al, l]) => (
              <MenuItem key={l} onClick={() => { close(); if (w === 'footer') ed.setFooter('{PAGE}', al); else ed.setHeader('{PAGE}', al); }}>{l}</MenuItem>
            ))}
            <Sep />
            <MenuItem onClick={() => { close(); ed.setFooter('Страница {PAGE} из {NUMPAGES}', 'center'); }}>Страница X из Y</MenuItem>
            <MenuItem onClick={() => { close(); ed.setHeader('', 'left'); ed.setFooter('', 'center'); }}>Удалить номера страниц</MenuItem>
          </>
        )} />
      </Group>
      <Group label="Символы">
        <RB kind="big" icon={<MathFormulaRegular />} label="Уравнение" disabled={ro} onClick={() => dialog('equation')} />
        <RB kind="big" icon={<SymbolsRegular />} label="Символ" disabled={ro} menu={(close) => (
          <div className="grid grid-cols-12 gap-0 p-1 w-[330px] max-h-[260px] overflow-auto thin">
            {SYMBOLS.map((s, i) => <button key={i} className="w-6 h-6 text-[15px] hover:bg-[#e6e6e6] rounded" onClick={() => { ed.insertSymbol(s); close(); act.focusDoc(); }}>{s}</button>)}
          </div>
        )} />
      </Group>
      <Group label="Эмодзи">
        <RB kind="big" icon={<EmojiRegular />} label="Эмодзи" disabled={ro} menu={(close) => (
          <div className="grid grid-cols-8 gap-0 p-1 w-[240px]">
            {EMOJI.map((s, i) => <button key={i} className="w-7 h-7 text-[18px] hover:bg-[#e6e6e6] rounded" onClick={() => { ed.insertSymbol(s); close(); act.focusDoc(); }}>{s}</button>)}
          </div>
        )} />
      </Group>
      {inTable && (
        <Group label="Работа с таблицей">
          <Col gap={0}>
            <RB kind="sm" icon={<TableAddRegular />} label="Строка выше" className="justify-start" onClick={() => ed.tableOp('rowAbove')} />
            <RB kind="sm" icon={<TableAddRegular />} label="Строка ниже" className="justify-start" onClick={() => ed.tableOp('rowBelow')} />
            <RB kind="sm" icon={<TableAddRegular />} label="Столбец слева" className="justify-start" onClick={() => ed.tableOp('colLeft')} />
          </Col>
          <Col gap={0}>
            <RB kind="sm" icon={<TableAddRegular />} label="Столбец справа" className="justify-start" onClick={() => ed.tableOp('colRight')} />
            <RB kind="sm" icon={<TableCellsMergeRegular />} label="Объединить" className="justify-start" onClick={() => ed.tableOp('merge')} />
            <RB kind="sm" icon={<TableSplitRegular />} label="Разделить" className="justify-start" onClick={() => ed.tableOp('split')} />
          </Col>
          <Col gap={0}>
            <RB kind="sm" icon={<TableDismissRegular />} label="Удалить" className="justify-start" menu={(close) => (<><MenuItem onClick={() => { close(); ed.tableOp('delRow'); }}>Удалить строку</MenuItem><MenuItem onClick={() => { close(); ed.tableOp('delCol'); }}>Удалить столбец</MenuItem><MenuItem onClick={() => { close(); ed.tableOp('delTable'); }}>Удалить таблицу</MenuItem></>)} />
            <RB kind="sm" icon={<BorderAllRegular />} label="Границы" className="justify-start" onClick={() => ed.tableOp('borders')} />
            <RB kind="sm" icon={<ColorRegular />} label="Заливка" className="justify-start" menu={(close) => <ColorGrid colors={PALETTE} none="Нет заливки" onPick={(c) => { close(); ed.tableOp('shade', c); }} />} />
          </Col>
          <Col gap={0}>
            <RB kind="sm" icon={<TableRegular />} label="Заголовок" className="justify-start" onClick={() => ed.tableOp('header')} />
            <RB kind="sm" icon={<TableRegular />} label="Выровнять столбцы" className="justify-start" onClick={() => ed.tableOp('distribute')} />
          </Col>
        </Group>
      )}
      {imgSel && (
        <Group label="Рисунок">
          <Col gap={0}>
            <RB kind="sm" icon={<ZoomInRegular />} label="Увеличить на 10%" className="justify-start" onClick={() => resizeSel(1.1)} />
            <RB kind="sm" icon={<ZoomInRegular />} label="Уменьшить на 10%" className="justify-start" onClick={() => resizeSel(1 / 1.1)} />
            <RB kind="sm" icon={<DeleteRegular />} label="Удалить" className="justify-start" onClick={() => ed.backspace()} />
          </Col>
        </Group>
      )}
    </>
  );
}


function LayoutTab() {
  const { ed, ui, dialog } = useApp();
  const fs = ed.formatState();
  const pg = ed.doc.page;
  const ro = ui.mode === 'view';
  const marginSet = (t: number, b: number, l: number, r: number) => ed.setPage({ mt: t, mb: b, ml: l, mr: r });
  return (
    <>
      <Group label="Параметры страницы">
        <RB kind="big" icon={<DocumentMarginsRegular />} label="Поля" disabled={ro} menu={(close) => (
          <>
            <MenuItem onClick={() => { marginSet(72, 72, 72, 72); close(); }} hint="2,54 см">Обычные</MenuItem>
            <MenuItem onClick={() => { marginSet(36, 36, 36, 36); close(); }} hint="1,27 см">Узкие</MenuItem>
            <MenuItem onClick={() => { marginSet(72, 72, 54, 54); close(); }} hint="2,54 / 1,91 см">Умеренные</MenuItem>
            <MenuItem onClick={() => { marginSet(72, 72, 144, 144); close(); }} hint="2,54 / 5,08 см">Широкие</MenuItem>
            <Sep /><MenuItem onClick={() => { close(); dialog('pagesetup'); }}>Настраиваемые поля…</MenuItem>
          </>
        )} />
        <RB kind="big" icon={<OrientationRegular />} label="Ориентация" disabled={ro} menu={(close) => (
          <>
            <MenuItem checked={pg.w <= pg.h} onClick={() => { if (pg.w > pg.h) ed.setPage({ w: pg.h, h: pg.w }); close(); }}>Книжная</MenuItem>
            <MenuItem checked={pg.w > pg.h} onClick={() => { if (pg.w <= pg.h) ed.setPage({ w: pg.h, h: pg.w }); close(); }}>Альбомная</MenuItem>
          </>
        )} />
        <RB kind="big" icon={<PageFitRegular />} label="Размер" disabled={ro} menu={(close) => (
          <>
            {Object.values(PAGE_SIZES).map((s) => {
              const land = pg.w > pg.h;
              const cur = Math.abs(Math.min(pg.w, pg.h) - s.w) < 2 && Math.abs(Math.max(pg.w, pg.h) - s.h) < 2;
              return <MenuItem key={s.name} checked={cur} hint={`${(s.w / CM).toFixed(1)} × ${(s.h / CM).toFixed(1)} см`} onClick={() => { ed.setPage(land ? { w: s.h, h: s.w } : { w: s.w, h: s.h }); close(); }}>{s.name}</MenuItem>;
            })}
          </>
        )} />
        <RB kind="big" icon={<TextColumnTwoRegular />} label="Столбцы" disabled={ro} menu={(close) => (
          <>{[[1, 'Один'], [2, 'Два'], [3, 'Три']].map(([n, l]) => <MenuItem key={n} checked={pg.cols === n} onClick={() => { ed.setPage({ cols: n as number }); close(); }}>{l}</MenuItem>)}</>
        )} />
        <RB kind="big" icon={<ArrowMoveRegular />} label="Разрывы" disabled={ro} menu={(close) => <MenuItem onClick={() => { ed.insertBreak(); close(); }} hint="Ctrl+Enter">Разрыв страницы</MenuItem>} />
      </Group>
      <Group label="Абзац" launcher={() => dialog('paragraph')}>
        <div className="flex gap-3 pt-0.5">
          <div>
            <div className="text-[12px] mb-0.5">Отступ</div>
            <Spin label="Слева:" icon={<IndRight />} unit="см" step={0.25} value={fs.indL / CM} onCommit={(v) => !ro && ed.setIndent('l', v * CM)} />
            <Spin label="Справа:" icon={<TextIndentDecreaseRegular />} unit="см" step={0.25} value={fs.indR / CM} onCommit={(v) => !ro && ed.setIndent('r', v * CM)} />
          </div>
          <div>
            <div className="text-[12px] mb-0.5">Интервал</div>
            <Spin label="Перед:" icon={<TextAddSpaceBeforeRegular />} unit="пт" step={6} value={fs.before} onCommit={(v) => !ro && ed.setSpacing({ before: v })} />
            <Spin label="После:" icon={<TextAddSpaceAfterRegular />} unit="пт" step={6} value={fs.after} onCommit={(v) => !ro && ed.setSpacing({ after: v })} />
          </div>
        </div>
      </Group>
      <Group label="Фон страницы">
        <RB kind="big" icon={<DocumentRegular />} label="Границы страницы" on={pg.border} disabled={ro} onClick={() => ed.setPage({ border: !pg.border })} />
        <RB kind="big" icon={<ColorRegular />} label="Цвет страницы" disabled={ro} menu={(close) => <ColorGrid colors={['#FFFFFF', '#FFF2CC', '#E2EFDA', '#DDEBF7', '#FCE4D6', '#EDEDED', ...PALETTE.slice(0, 14)]} onPick={(c) => { ed.setPage({ bg: c ?? '#ffffff' }); close(); }} />} />
      </Group>
    </>
  );
}

function RefsTab() {
  const { ed, ui, set, act, dialog } = useApp();
  const ro = ui.mode === 'view';
  const hasFn = ed.doc.notes.some((n) => n.kind === 'fn');
  const hasEn = ed.doc.notes.some((n) => n.kind === 'en');
  const go = (id: string) => { act.scrollToPid(id); };
  return (
    <>
      <Group label="Оглавление">
        <RB kind="big" icon={<NotebookRegular />} label="Вставить оглавление" disabled={ro} onClick={() => ed.insertToc(act.pages())} />
        <Col gap={0}>
          <RB kind="sm" icon={<ArrowSyncRegular />} label="Обновить оглавление" disabled={!ed.hasToc || ro} className="justify-start" onClick={() => ed.updateToc(act.pages())} />
          <RB kind="sm" icon={<DeleteRegular />} label="Удалить оглавление" disabled={!ed.hasToc || ro} className="justify-start" onClick={() => ed.removeToc()} />
        </Col>
      </Group>
      <Group label="Сноски">
        <RB kind="big" icon={<TextFootnoteRegular />} label="Вставить сноску" disabled={ro} onClick={() => dialog('note', 'fn')} />
        <Col gap={0}>
          <RB kind="sm" icon={<BookmarkRegular />} label="Вставить концевую сноску" disabled={ro} className="justify-start" onClick={() => dialog('note', 'en')} />
          <RB kind="sm" icon={<TextFootnoteRegular />} label="Показывать сноски" disabled={!hasFn} className="justify-start" onClick={() => go('note:h:fn')} />
          <RB kind="sm" icon={<TextFootnoteRegular />} label="Показывать концевые сноски" disabled={!hasEn} className="justify-start" onClick={() => go('note:h:en')} />
        </Col>
      </Group>
      <Group label="Ссылка и список литературы">
        <RB kind="big" icon={<BookOpenRegular />} label="Ссылки" disabled={ro} menu={(close) => (
          <>
            <MenuItem onClick={() => { close(); dialog('source'); }}>Добавить источник…</MenuItem>
            {ed.doc.sources.length > 0 && <Sep />}
            {ed.doc.sources.map((s) => <MenuItem key={s.id} onClick={() => { close(); ed.type(`(${s.author}, ${s.year})`); act.focusDoc(); }}>Вставить: ({s.author}, {s.year})</MenuItem>)}
            <Sep />
            <MenuItem disabled={!ed.doc.sources.length} onClick={() => { close(); ed.insertBibliography(); }}>Список литературы</MenuItem>
          </>
        )} />
      </Group>
      <span className="hidden">{String(set)}</span>
    </>
  );
}

function ReviewTab() {
  const { ed, ui, set, act, dialog } = useApp();
  const ro = ui.mode === 'view';
  const changes = ed.changes();
  const cm = ed.doc.comments;
  const stepComment = (dir: 1 | -1) => {
    if (!cm.length) return;
    const i = cm.findIndex((c) => c.id === ui.activeComment);
    const n = cm[(i + dir + cm.length) % cm.length] ?? cm[0];
    set({ activeComment: n.id, comments: true });
    const p = ed.commentPos(n.id);
    if (p) { ed.setSel({ anchor: p, focus: p }); act.scrollToPid(p.pid, p.off); }
  };
  const stepChange = (dir: 1 | -1) => {
    if (!changes.length) return;
    const ix = indexDoc(ed.doc);
    const cur = ix.byId.get(ed.sel.focus.pid)?.n ?? 0;
    const key = (c: { pid: string; off: number }) => (ix.byId.get(c.pid)?.n ?? 0) * 1e6 + c.off;
    const here = cur * 1e6 + ed.sel.focus.off;
    const sorted = changes.slice().sort((a, b) => key(a) - key(b));
    const next = dir > 0 ? sorted.find((c) => key(c) > here) ?? sorted[0] : [...sorted].reverse().find((c) => key(c) < here) ?? sorted[sorted.length - 1];
    ed.setSel({ anchor: { pid: next.pid, off: next.off }, focus: { pid: next.pid, off: next.off + next.len } });
    act.scrollToPid(next.pid, next.off);
  };
  return (
    <>
      <Group label="Проверка правописания">
        <RB kind="big" icon={<EditRegular style={{ color: '#185abd' }} />} label="Редактор" onClick={() => dialog('spelling')} />
        <RB kind="big" icon={<DocumentCheckmarkRegular />} label="Правописание" onClick={() => dialog('spelling')} />
        <RB kind="big" icon={<TextWordCountRegular />} label="Статистика" onClick={() => dialog('stats')} />
      </Group>
      <Group label="Специальные возможности"><RB kind="big" icon={<ShieldCheckmarkRegular />} label="Проверка читаемости" onClick={() => dialog('readability')} /></Group>
      <Group label="Перевод"><RB kind="big" icon={<TranslateRegular />} label="Перевод" onClick={() => dialog('translate')} /></Group>
      <Group label="Примечания">
        <RB kind="big" icon={<CommentAddRegular />} label="Создать примечание" onClick={() => dialog('comment')} />
        <RB kind="big" icon={<CommentArrowLeftRegular />} label="Предыдущее" disabled={!cm.length} onClick={() => stepComment(-1)} />
        <RB kind="big" icon={<CommentArrowRightRegular />} label="Следующее" disabled={!cm.length} onClick={() => stepComment(1)} />
        <RB kind="big" icon={<CommentOffRegular />} label="Удалить" disabled={!cm.length || ro} menu={(close) => (
          <>
            <MenuItem disabled={!ui.activeComment} onClick={() => { if (ui.activeComment) ed.deleteComment(ui.activeComment); close(); }}>Удалить</MenuItem>
            <MenuItem onClick={() => { cm.forEach((c) => ed.deleteComment(c.id)); close(); }}>Удалить все примечания</MenuItem>
          </>
        )} />
        <RB kind="big" icon={<CommentRegular />} label="Показать примечания" on={ui.comments} onClick={() => set({ comments: !ui.comments })} />
      </Group>
      <Group label="Разметка">
        <Col gap={4}>
          <div className="h-[26px] flex items-center gap-1 text-[12px]"><EyeRegular style={{ width: 18, height: 18 }} /> Режим исправлений:</div>
          <Select title="Режим исправлений" width={140} value={ui.trackView} onChange={(v) => set({ trackView: v as typeof ui.trackView })} options={[['all', 'Все исправления'], ['simple', 'Простая разметка'], ['none', 'Без исправлений'], ['original', 'Исходный документ']]} />
        </Col>
      </Group>
      <Group label="Отслеживание">
        <Col gap={4}>
          <div className="h-[26px] flex items-center gap-1 text-[12px]"><AlertRegular style={{ width: 18, height: 18 }} /> Отслеживать изменения:</div>
          <Select title="Отслеживание изменений" width={120} value={ed.tracking ? '1' : '0'} onChange={(v) => { ed.tracking = v === '1'; ed.setSel(ed.sel); }} options={[['0', 'Отключено'], ['1', 'Включено']]} />
        </Col>
        <RB kind="big" icon={<CheckmarkRegular style={{ color: '#107c10' }} />} label="Принять" disabled={!changes.length || ro} menu={(close) => (
          <><MenuItem onClick={() => { ed.resolveChanges(true, false); close(); }}>Принять выделенное</MenuItem><MenuItem onClick={() => { ed.resolveChanges(true, true); close(); }}>Принять все изменения</MenuItem></>
        )} />
        <RB kind="big" icon={<DismissRegular style={{ color: '#d13438' }} />} label="Отклонить" disabled={!changes.length || ro} menu={(close) => (
          <><MenuItem onClick={() => { ed.resolveChanges(false, false); close(); }}>Отклонить выделенное</MenuItem><MenuItem onClick={() => { ed.resolveChanges(false, true); close(); }}>Отклонить все изменения</MenuItem></>
        )} />
        <RB kind="big" icon={<ArrowLeftRegular />} label="Назад" disabled={!changes.length} onClick={() => stepChange(-1)} />
        <RB kind="big" icon={<ArrowRightRegular />} label="Далее" disabled={!changes.length} onClick={() => stepChange(1)} />
      </Group>
      <Group label="Изменения"><RB kind="big" icon={<DocumentSearchRegular />} label="Пометить все как прочтенные" className="!max-w-[104px]" disabled={!changes.length || ro} onClick={() => ed.resolveChanges(true, true)} /></Group>
    </>
  );
}

function ViewTab() {
  const { ed, ui, set, act } = useApp();
  const hasFn = ed.doc.notes.some((n) => n.kind === 'fn');
  const hasEn = ed.doc.notes.some((n) => n.kind === 'en');
  return (
    <>
      <Group label="Представления документа">
        <RB kind="big" icon={<DocumentRegular />} label="Отдельные страницы" on={ui.view === 'print'} onClick={() => set({ view: 'print' })} />
        <RB kind="big" icon={<ImmersiveReaderRegular style={{ color: '#185abd' }} />} label="Иммерсивное средство чтения" className="!max-w-[140px]" on={ui.view === 'read'} onClick={() => set({ view: ui.view === 'read' ? 'print' : 'read' })} />
      </Group>
      <Group label="Масштаб">
        <div className="flex items-start gap-1 pt-1">
          <div>
            <div className="flex items-center gap-1 h-[26px]"><SearchRegular style={{ width: 18, height: 18 }} /><span>Масштаб:</span></div>
            <Select title="Масштаб" width={70} value={String(ui.zoom)} onChange={(v) => set({ zoom: Number(v) })} options={[...new Set([50, 75, 90, 100, 110, 125, 150, 200, ui.zoom])].sort((a, b) => a - b).map((z) => [String(z), z + '%'] as [string, string])} />
          </div>
          <RB kind="big" icon={<span className="text-[10px] border border-[#185abd] rounded-sm px-0.5 leading-4 text-[#185abd] font-semibold mt-1 mb-1">100</span>} label="100%" onClick={() => set({ zoom: 100 })} />
        </div>
      </Group>
      <Group label="Показать">
        <RB kind="big" icon={<RulerRegular />} label="Линейка" on={ui.ruler} onClick={() => set({ ruler: !ui.ruler })} />
        <RB kind="big" icon={<NavigationRegular />} label="Навигация" on={ui.nav} onClick={() => set({ nav: !ui.nav })} />
        <RB kind="big" icon={<DocumentHeaderRegular style={{ color: '#d83b01' }} />} label="Колонтитулы" on={ui.showHF} onClick={() => set({ showHF: !ui.showHF })} />
        <RB kind="big" icon={<TextFootnoteRegular />} label="Сноски" disabled={!hasFn} onClick={() => act.scrollToPid('note:h:fn')} />
        <RB kind="big" icon={<BookmarkRegular />} label="Концевые сноски" disabled={!hasEn} onClick={() => act.scrollToPid('note:h:en')} />
      </Group>
    </>
  );
}

function HelpTab() {
  const { dialog } = useApp();
  return (
    <Group label="Справка">
      <RB kind="big" icon={<QuestionCircleRegular />} label="Справка" onClick={() => dialog('help')} />
      <RB kind="big" icon={<PersonSupportRegular />} label="Обратиться в службу поддержки" onClick={() => dialog('support')} />
      <RB kind="big" icon={<PersonFeedbackRegular />} label="Отзывы и предложения" onClick={() => dialog('feedback')} />
      <RB kind="big" icon={<AccessibilityRegular />} label="Специальные возможности" onClick={() => dialog('a11y')} />
      <RB kind="big" icon={<AlertRegular />} label="Новые возможности" onClick={() => dialog('whatsnew')} />
    </Group>
  );
}

export function Ribbon() {
  const { ui, ed } = useApp();
  return (
    <div className="flex h-full items-stretch overflow-x-auto overflow-y-hidden thin" role="toolbar">
      {ui.tab === 'home' && <HomeTab />}
      {ui.tab === 'insert' && <InsertTab />}
      {ui.tab === 'layout' && <LayoutTab />}
      {ui.tab === 'refs' && <RefsTab />}
      {ui.tab === 'review' && <ReviewTab />}
      {ui.tab === 'view' && <ViewTab />}
      {ui.tab === 'help' && <HelpTab />}
      {ui.tab === 'smartart' && (ed.smartAt() ? <SmartTab /> : <InsertTab />)}
    </div>
  );
}

export { BookRegular, ClipboardRegular };
