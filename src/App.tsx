import * as smartart from '@/engine/smartart';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ChevronDown20Regular, ChevronUp20Regular, Mic20Regular, Settings20Regular, QuestionCircle20Regular, Dismiss20Regular, PanelLeft20Regular } from '@fluentui/react-icons';
import { Editor } from '@/engine/editor';
import { newDoc, docToText, findAll } from '@/engine/doc';
import { computeLayout, colHTML, type Layout } from '@/engine/layout';
import { computeNoteNums, computeNumbering, htmlExport, type RenderOpts } from '@/engine/render';
import { readDocx, writeDocx, type ReadReport } from '@/engine/docx';
import type { Doc } from '@/engine/types';
import { AppCtx, initialUI, type Actions, type Ctx, type UIState } from '@/app/ctx';
import { DOCX_MIME, insertImageFiles, pickFile, pickImages, recoveryClear, recoveryGet, recoveryPut, saveBytes, type Picked, type Recovery } from '@/app/files';
import { fragToHtml, fragToText, htmlToFrag } from '@/app/clip';
import { docFromText } from '@/app/sample';
import { Header } from '@/ui/Header';
import { Ribbon } from '@/ui/Ribbon';
import { DocView } from '@/ui/DocView';
import { CommentsPane, NavPane, Ruler, StatusBar } from '@/ui/Panes';
import { Dialogs } from '@/ui/Dialogs';
import { Backstage } from '@/ui/Backstage';

function printHTML(doc: Doc, L: Layout, ro: RenderOpts): string {
  const total = L.pages.length;
  const hf = (t: string, i: number) => t.replace(/\{PAGE\}/g, String(i + 1)).replace(/\{NUMPAGES\}/g, String(total));
  const font = "font-family:Aptos,Calibri,Arial,sans-serif;font-size:12pt;color:#444;";
  return L.pages
    .map((pg, i) => {
      const cols = pg.cols.map((c, k) => `<div class="doc-col" style="left:${L.ml + k * (L.colW + L.gap)}px;top:${L.mt}px;width:${L.colW}px">${colHTML(doc, c, ro, L.colW)}</div>`).join('');
      const h = doc.header.text ? `<div style="position:absolute;left:${L.ml}px;width:${L.pw - L.ml - L.mr}px;top:48px;text-align:${doc.header.align};${font}">${hf(doc.header.text, i)}</div>` : '';
      const f = doc.footer.text ? `<div style="position:absolute;left:${L.ml}px;width:${L.pw - L.ml - L.mr}px;bottom:48px;text-align:${doc.footer.align};${font}">${hf(doc.footer.text, i)}</div>` : '';
      return `<div class="doc-page" style="width:${L.pw}px;height:${L.ph}px;background:${doc.page.bg}">${h}${f}${cols}</div>`;
    })
    .join('');
}

const baseName = (n: string) => n.replace(/\.(docx|txt|html?)$/i, '');

export default function App() {
  const [ed] = useState(() => new Editor(newDoc()));
  useSyncExternalStore(ed.subscribe, ed.getVersion);
  const [ui, setUI] = useState<UIState>(initialUI);
  const uiRef = useRef(ui);
  uiRef.current = ui;
  const set = useCallback((p: Partial<UIState>) => {
    setUI((u) => ({ ...u, ...p }));
    if (p.find?.open) window.setTimeout(() => (document.getElementById('find-input') as HTMLInputElement | null)?.focus(), 60);
  }, []);
  const [, force] = useState(0);
  const bump = useCallback(() => force((x) => x + 1), []);
  const curPage = useRef({ current: 0 }).current;
  const doc = ed.doc;

  const ro = useMemo<RenderOpts>(
    () => ({ track: ui.trackView, notes: computeNoteNums(doc), numbering: computeNumbering(doc), activeComment: ui.activeComment }),
    [doc, ui.trackView, ui.activeComment],
  );
  const read = ui.view === 'read';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => {
    const d = read ? { ...doc, page: { ...doc.page, w: 600, mt: 36, mb: 36, ml: 48, mr: 48, cols: 1, border: false } } : doc;
    return computeLayout(d, ro, { continuous: read });
  }, [doc, ro.track, ro.notes, ro.numbering, read]);
  const matches = useMemo(() => (ui.find.open && ui.find.q ? findAll(doc, ui.find.q, ui.find.mc, ui.find.whole) : []), [doc, ui.find.open, ui.find.q, ui.find.mc, ui.find.whole]);

  /* ----------------------------------------------------------- actions */
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const act = useRef({} as Actions).current;
  const recRef = useRef<{ rec: { stop(): void } | null }>({ rec: null });

  const toast = useCallback((msg: string) => {
    set({ toast: msg });
    window.setTimeout(() => setUI((u) => (u.toast === msg ? { ...u, toast: null } : u)), 3200);
  }, [set]);

  useEffect(() => {
    const dlg = (name: string, data?: unknown) => set({ dialog: { name, data } });
    const guard = (fn: () => void | Promise<void>) => { if (ed.dirty) dlg('confirm', { action: fn }); else void fn(); };
    const focusDoc = () => (document.querySelector('textarea[aria-label="Текст документа"]') as HTMLTextAreaElement | null)?.focus();
    const loadPicked = async (f: Picked) => {
      try {
        const lower = f.name.toLowerCase();
        let d: Doc;
        const report: ReadReport = { warnings: [] };
        const t0 = performance.now();
        if (lower.endsWith('.docx')) d = await readDocx(f.data, report);
        else if (lower.endsWith('.html') || lower.endsWith('.htm')) {
          d = newDoc();
          const fr = htmlToFrag(new TextDecoder().decode(f.data));
          d.blocks = fr.paras.map((p) => ({ t: 'p' as const, id: Math.random().toString(36).slice(2), style: p.style ?? 'Normal', runs: p.runs, list: p.list, align: p.align }));
        } else d = docFromText(new TextDecoder().decode(f.data));
        ed.load(d, f.name, lower.endsWith('.docx') ? f.handle : null);
        console.info(`[AuraWord] открыт «${f.name}» за ${(performance.now() - t0).toFixed(0)} мс`);
        void recoveryClear();
        const uniq = [...new Set(report.warnings)];
        if (uniq.length) dlg('openreport', uniq);
      } catch (e) {
        toast('Не удалось открыть файл: ' + (e as Error).message);
      }
    };
    const saveCurrent = async (forceDialog: boolean, kind: 'docx' | 'txt' | 'html' = 'docx'): Promise<boolean> => {
      try {
        const name = baseName(ed.fileName);
        if (kind === 'docx') {
          const t0 = performance.now();
          const bytes = await writeDocx(ed.doc);
          const r = await saveBytes(bytes, name + '.docx', DOCX_MIME, 'docx', ed.fileHandle, forceDialog);
          if (!r) return false;
          ed.fileHandle = r.handle;
          ed.fileName = r.name;
          ed.markSaved();
          void recoveryClear();
          console.info(`[AuraWord] сохранение DOCX: ${(performance.now() - t0).toFixed(0)} мс, ${bytes.length} байт`);
          toast('Документ сохранён');
          return true;
        }
        const data = kind === 'txt' ? docToText(ed.doc) : htmlExport(ed.doc);
        const r = await saveBytes(data, name + '.' + kind, kind === 'txt' ? 'text/plain' : 'text/html', kind, null, true);
        if (r) toast('Файл экспортирован');
        return !!r;
      } catch (e) {
        toast('Ошибка сохранения: ' + (e as Error).message);
        return false;
      }
    };
    Object.assign(act, {
      focusDoc,
      toast,
      newDoc: () => guard(() => { ed.load(newDoc(), 'Document 1'); void recoveryClear(); }),
      open: () => guard(async () => { const f = await pickFile(); if (f) await loadPicked(f); }),
      save: () => { void saveCurrent(!ed.fileHandle || !/\.docx$/i.test(ed.fileName) && !ed.fileHandle); },
      saveAs: (kind: 'docx' | 'txt' | 'html' = 'docx') => { void saveCurrent(true, kind); },
      saveAndThen: async (next: () => void) => { if (await saveCurrent(!ed.fileHandle)) next(); },
      close: () => guard(() => { ed.load(newDoc(), 'Document 1'); void recoveryClear(); }),
      print: () => {
        const root = document.getElementById('print-root')!;
        const pl = computeLayout(ed.doc, ro, { showNotes: true });
        root.innerHTML = printHTML(ed.doc, pl, ro);
        const style = document.createElement('style');
        style.textContent = `@page{size:${ed.doc.page.w}pt ${ed.doc.page.h}pt;margin:0}`;
        document.head.appendChild(style);
        const done = () => { root.innerHTML = ''; style.remove(); window.removeEventListener('afterprint', done); };
        window.addEventListener('afterprint', done);
        window.setTimeout(() => window.print(), 50);
      },
      pickImage: async () => { const fs = await pickImages(true); if (fs.length) await insertImageFiles(ed, fs, layoutRef.current.colW); focusDoc(); },
      scrollToPid: () => undefined,
      pages: () => layoutRef.current.pageOf,
      copy: () => { focusDoc(); document.execCommand('copy'); },
      cut: () => { focusDoc(); document.execCommand('cut'); },
      paste: async () => {
        focusDoc();
        try {
          const items = await navigator.clipboard.read();
          for (const it of items) {
            if (it.types.includes('text/html')) { ed.pasteFragment(htmlToFrag(await (await it.getType('text/html')).text())); return; }
            const img = it.types.find((t) => t.startsWith('image/'));
            if (img) { const b = await it.getType(img); await insertImageFiles(ed, [new File([b], 'image', { type: img })], layoutRef.current.colW); return; }
            if (it.types.includes('text/plain')) { ed.pasteText(await (await it.getType('text/plain')).text()); return; }
          }
        } catch {
          try { ed.pasteText(await navigator.clipboard.readText()); } catch { toast('Браузер запретил доступ к буферу обмена — используйте Ctrl+V'); }
        }
      },
      toggleDictation: () => {
        const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
        interface SR { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { resultIndex: number; results: { isFinal: boolean; 0: { transcript: string }; length: number }[] }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null }
        if (recRef.current.rec) { recRef.current.rec.stop(); recRef.current.rec = null; set({ listening: false }); return; }
        const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
        set({ dictation: true });
        if (!Ctor) { toast('Диктовка недоступна: среда не поддерживает распознавание речи'); return; }
        const r = new Ctor();
        r.lang = uiRef.current.lang; r.continuous = true; r.interimResults = false;
        r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) ed.type(e.results[i][0].transcript.trim() + ' ', 'dictate'); };
        r.onerror = (e) => { toast('Ошибка распознавания: ' + e.error); };
        r.onend = () => { recRef.current.rec = null; set({ listening: false }); };
        try { r.start(); recRef.current.rec = r; set({ listening: true }); } catch { toast('Не удалось запустить микрофон'); }
      },
      applyRecovery: (r: Recovery) => { ed.load(r.doc, r.name); ed.savedDoc = newDoc(); ed.setSel(ed.sel); toast('Документ восстановлен'); },
      discardRecovery: () => { void recoveryClear(); },
    });
    // crash recovery
    void recoveryGet().then((r) => { if (r && r.doc.blocks.some((b) => b.t === 'tbl' || b.runs.some((x) => x.text))) dlg('recovery', r); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* autosave for crash recovery, unload guard, title, global shortcuts */
  useEffect(() => {
    let lastV = -1;
    const timer = window.setInterval(() => {
      if (ed.dirty && ed.version !== lastV) { lastV = ed.version; void recoveryPut({ doc: ed.doc, name: ed.fileName, time: Date.now() }); }
    }, 5000);
    const before = (e: BeforeUnloadEvent) => { if (ed.dirty) { e.preventDefault(); e.returnValue = ''; } };
    const hide = () => { if (!ed.dirty) void recoveryClear(); };
    const key = (e: KeyboardEvent) => {
      const c = e.ctrlKey || e.metaKey;
      if (c && ['KeyS', 'KeyP', 'KeyO', 'KeyN'].includes(e.code)) {
        e.preventDefault();
        if (e.code === 'KeyS') act.save(); else if (e.code === 'KeyP') act.print(); else if (e.code === 'KeyO') act.open(); else act.newDoc();
      }
      if (e.altKey && (e.code === 'KeyQ')) { e.preventDefault(); document.getElementById('cmd-search')?.focus(); }
    };
    window.addEventListener('beforeunload', before);
    window.addEventListener('pagehide', hide);
    window.addEventListener('keydown', key);
    return () => { clearInterval(timer); window.removeEventListener('beforeunload', before); window.removeEventListener('pagehide', hide); window.removeEventListener('keydown', key); };
  }, [ed, act]);

  useEffect(() => { (window as unknown as Record<string, unknown>).__auraword = { ed, readDocx, writeDocx, computeLayout, smartart }; }, [ed]);
  useEffect(() => { document.title = `${ed.fileName}${ed.dirty ? ' •' : ''} — AuraWord`; });

  const dialog = useCallback((name: string, data?: unknown) => set({ dialog: { name, data } }), [set]);
  const ctx: Ctx = { ed, ui, set, layout, ro, act, matches, curPage, bump, dialog };

  return (
    <AppCtx.Provider value={ctx}>
      <div className="h-full flex flex-col bg-[#f5f5f5]">
        <Header />
        {ui.ribbonOpen && (
          <div className="relative mx-2 h-[100px] shrink-0 bg-white rounded-lg shadow-[0_0_2px_rgba(0,0,0,.12),0_2px_4px_rgba(0,0,0,.14)] pr-8">
            <Ribbon />
            <button className="absolute right-2 bottom-1 rb-btn rb-ic !w-6 !h-6" title="Свернуть ленту" onClick={() => set({ ribbonOpen: false })}><ChevronUp20Regular /></button>
          </div>
        )}
        {!ui.ribbonOpen && (
          <div className="relative h-0"><button className="absolute right-3 -top-7 rb-btn rb-ic !w-6 !h-6 z-10" title="Развернуть ленту" onClick={() => set({ ribbonOpen: true })}><ChevronDown20Regular /></button></div>
        )}
        <div className="flex-1 min-h-0 flex mt-0">
          {ui.nav && <NavPane />}
          <div className="flex-1 min-w-0 flex flex-col relative">
            {ui.ruler && <Ruler />}
            <DocView />
            {!ui.nav && (
              <button className="absolute left-1 top-3 z-10 h-[38px] w-[40px] rounded-lg bg-white shadow-[0_0_2px_rgba(0,0,0,.14),0_2px_4px_rgba(0,0,0,.14)] flex items-center justify-center hover:bg-[#f5f5f5]" title="Область навигации" onClick={() => set({ nav: true })}><PanelLeft20Regular /></button>
            )}
            {ui.dictation && (
              <div className="absolute right-6 top-3 z-10 h-[48px] px-3 rounded-lg bg-white shadow-[0_0_2px_rgba(0,0,0,.14),0_2px_4px_rgba(0,0,0,.14)] flex items-center gap-1">
                <button className={`rb-btn rb-ic !w-9 !h-9 ${ui.listening ? 'on' : ''}`} title={ui.listening ? 'Остановить диктовку' : 'Диктовать'} onClick={act.toggleDictation}><Mic20Regular style={{ color: '#185abd', width: 22, height: 22 }} /></button>
                <button className="rb-btn rb-ic !w-9 !h-9" title="Параметры диктовки" onClick={() => dialog('settings')}><Settings20Regular style={{ width: 22, height: 22 }} /></button>
                <button className="rb-btn rb-ic !w-9 !h-9" title="Справка по диктовке" onClick={() => dialog('help')}><QuestionCircle20Regular style={{ color: '#185abd', width: 22, height: 22 }} /></button>
                <span className="w-px h-6 bg-[#d1d1d1] mx-1" />
                <button className="rb-btn rb-ic !w-8 !h-9" title="Закрыть" onClick={() => { if (recRef.current.rec) act.toggleDictation(); set({ dictation: false }); }}><Dismiss20Regular /></button>
              </div>
            )}
            {read && <ReadAloud />}
          </div>
          {ui.comments && <CommentsPane />}
        </div>
        <StatusBar />
        <Dialogs />
        {ui.dialog?.name === 'backstage' && <Backstage />}
        {ui.toast && <div className="fixed bottom-10 left-1/2 -translate-x-1/2 bg-[#323232] text-white text-[13px] px-4 py-2 rounded-md shadow-lg z-[2000]">{ui.toast}</div>}
      </div>
      <div id="print-root" />
    </AppCtx.Provider>
  );
}

function ReadAloud() {
  const { ed } = useApp2();
  const [on, setOn] = useState(false);
  useEffect(() => () => { window.speechSynthesis?.cancel(); }, []);
  return (
    <button
      className="absolute left-1 top-[60px] z-10 btn !h-9 shadow"
      onClick={() => {
        if (!window.speechSynthesis) return;
        if (on) { window.speechSynthesis.cancel(); setOn(false); return; }
        const u = new SpeechSynthesisUtterance(docToText(ed.doc));
        u.lang = 'ru-RU';
        u.onend = () => setOn(false);
        window.speechSynthesis.speak(u);
        setOn(true);
      }}
    >{on ? '■ Остановить чтение' : '▶ Читать вслух'}</button>
  );
}

import { useApp as useApp2 } from '@/app/ctx';
export { fragToHtml, fragToText };
