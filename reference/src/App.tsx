import { useEffect, useRef } from 'react';
import { getState, loadSettings, setState, toast, useStore } from './app/store';
import * as E from './app/editor';
import * as D from './app/doc';
import { ed } from './app/editor';
import { runCommand, loadMacros } from './app/commands';
import { secAttrs } from './model/domModel';
import { defaultSection } from './model/types';
import { Ribbon } from './ui/Ribbon';
import { TitleBar, StatusBar, Ruler, VRuler, LeftPanes, RightPanes, ObjectOverlay, InkLayer, ContextMenu } from './ui/Chrome';
import { DialogHost } from './ui/Dialogs';
import { Backstage } from './ui/Backstage';
import { Tooltip } from './ui/kit';
import { toggleCheckbox } from './app/ops';

function Workspace() {
  const zoom = useStore((s) => s.zoom); const view = useStore((s) => s.view); const ruler = useStore((s) => s.ruler); const hf = useStore((s) => s.hfMode); const grid = useStore((s) => s.grid); const marks = useStore((s) => s.marks);
  const gap = useStore((s) => s.settings.pageGap); const hyph = useStore((s) => s.settings.hyphenate); const lang = useStore((s) => s.props.lang); const spell = useStore((s) => s.settings.spell);
  const el = useRef<HTMLDivElement>(null); const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = el.current!; if (ed.root === root) return; E.mount(root);
    E.loadHtml(`<div class="sec" ${secAttrs(defaultSection())}><p data-style="Normal"><br></p></div>`); E.setStyleSheet(getState().styles);
    root.addEventListener('click', (e) => { const cc = (e.target as HTMLElement).closest?.('.cc[data-cc="checkbox"]') as HTMLElement | null; if (cc) toggleCheckbox(cc); });
    root.focus();
  }, []);
  useEffect(() => { E.schedule(); }, [zoom, view, hf, gap]);
  useEffect(() => { const r = el.current; if (!r) return; r.spellcheck = spell; r.setAttribute('lang', lang); }, [lang, spell]);
  useEffect(() => { document.body.classList.toggle('hyph', hyph); }, [hyph]);
  useEffect(() => { const r = el.current; if (!r) return; r.classList.toggle('marks', marks); r.classList.toggle('grid-on', grid); r.classList.toggle('hf-mode', hf); r.classList.toggle('outline', view === 'outline'); r.classList.toggle('grid-page', grid); }, [marks, grid, hf, view]);
  useEffect(() => { const sc = document.getElementById('scroller'); if (!sc) return; const f = () => E.scheduleFmt(); const ro = new ResizeObserver(() => { if (getState().zoomMode !== 'pct') runCommand(getState().zoomMode === 'width' ? 'zoomWidth' : getState().zoomMode === 'page' ? 'zoomOnePage' : 'zoomMulti'); }); ro.observe(sc); sc.addEventListener('scroll', f); return () => { ro.disconnect(); sc.removeEventListener('scroll', f); }; }, []);
  const readonly = view === 'read';
  return <div className="workspace">
    <LeftPanes />
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      {ruler && view === 'print' ? <Ruler /> : null}
      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        {ruler && view === 'print' ? <VRuler /> : null}
        <div id="scroller" onMouseDown={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('doc-wrap')) { e.preventDefault(); ed.root?.focus(); } }}>
          <div className="doc-wrap" ref={wrap} style={{ position: 'relative' }}>
            <div className="zoomwrap" style={{ zoom: zoom / 100 } as React.CSSProperties}>
              <div id="editor" ref={el} contentEditable={!readonly} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Document" tabIndex={0} />
            </div>
            <InkLayer wrap={wrap} />
          </div>
        </div>
      </div>
    </div>
    <RightPanes />
    <ObjectOverlay />
  </div>;
}
let recoveryPrompted = false;
export default function App() {
  const theme = useStore((s) => s.settings.theme); const focus = useStore((s) => s.focus); const toastS = useStore((s) => s.toast); const track = useStore((s) => s.track);
  useEffect(() => {
    loadSettings(); loadMacros();
    try { setState({ sources: JSON.parse(localStorage.getItem('aur:sources') || '[]') }); } catch { /* ignore */ }
    const s = getState().settings; setState({ ruler: s.showRuler, marks: s.showMarks }); D.startAutosave();
    D.recoverableDocs().then((r) => { if (!recoveryPrompted && r.length) { recoveryPrompted = true; if (confirm(`Найдено несохранённых документов после сбоя: ${r.length}. Восстановить «${r[0].name}»?`)) D.recoverDoc(r[0]); } });
    const bu = (e: BeforeUnloadEvent) => { if (getState().doc.dirty || getState().doc.saving || getState().docs.some((d) => d.meta.dirty || d.meta.saving)) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', bu);
    const kd = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return; const st = getState(); if (st.dialog || st.backstage) return; const t = e.target as HTMLElement;
      if (e.altKey && e.key.toLowerCase() === 'q') { e.preventDefault(); (document.querySelector('.tsearch input') as HTMLInputElement)?.focus(); return; }
      if (e.ctrlKey && e.key === 'F1') { e.preventDefault(); runCommand('ribbonCollapse'); return; }
      if (t.closest('#editor')) return;
      const inField = t.matches('input,textarea,select,[contenteditable="true"]'); const combo = E.comboOf(e); const cmd = E.SHORTCUTS[combo];
      if (!cmd || (inField && !['ctrl+s', 'ctrl+p', 'ctrl+o', 'ctrl+shift+s'].includes(combo))) return;
      e.preventDefault(); runCommand(cmd);
    };
    const dismissMenu = (e: KeyboardEvent) => { if (e.key === 'Escape' && getState().menu) setState({ menu: null }); };
    window.addEventListener('keydown', kd);
    document.addEventListener('keydown', dismissMenu);
    return () => { window.removeEventListener('beforeunload', bu); window.removeEventListener('keydown', kd); document.removeEventListener('keydown', dismissMenu); D.stopAutosave(); };
  }, []);
  useEffect(() => {
    const apply = () => { const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }; apply();
    if (theme === 'system') { const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener('change', apply); return () => mq.removeEventListener('change', apply); }
  }, [theme]);
  useEffect(() => { document.title = `${getState().doc.name} — AuraWord`; });
  useEffect(() => { void track; }, [track]);
  useEffect(() => { E.ed.onChange = () => {}; }, []);
  void toast;
  useEffect(() => { if (location.search.includes('e2e=1')) (window as any).__aw = { getState, setState, runCommand, ed, E, D }; }, []);
  return <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
    {!focus ? <><TitleBar /><Ribbon /></> : <button className="pillbtn" style={{ position: 'fixed', top: 8, right: 8, zIndex: 100 }} onClick={() => runCommand('focus')}>Exit Focus</button>}
    <Workspace />
    {!focus ? <StatusBar /> : null}
    <Backstage /><DialogHost /><ContextMenu /><Tooltip />
    {toastS ? <div className={'toast ' + toastS.kind} role="alert">{toastS.msg}</div> : null}
  </div>;
}
