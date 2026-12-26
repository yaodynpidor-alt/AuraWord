import { useState } from 'react';
import {
  Dismiss20Regular, ErrorCircle20Regular, Mic20Regular, MicOff20Regular, Pause20Regular, Play20Regular, QuestionCircle20Regular, Settings20Regular,
  Warning20Regular, Globe20Regular,
} from '@fluentui/react-icons';
import { useApp } from '@/app/ctx';
import { DICT_LANGS, dictation, isDesktop, useDictation } from '@/app/dictation';
import { MenuItem, Popup, Sep, useAnchor } from './primitives';
import { cn } from '@/utils/cn';

const STATE_LABEL = { ready: 'Готово', listening: 'Слушаю', processing: 'Обработка', paused: 'Пауза', error: 'Ошибка' } as const;

/** «Диктовать» in the ribbon: split button — the upper part starts/stops dictation, the chevron opens the options. */
export function DictateButton() {
  const { ui, set, act } = useApp();
  const d = useDictation();
  const a = useAnchor();
  const active = d.state !== 'ready';
  const icon = d.state === 'error' ? <ErrorCircle20Regular style={{ color: '#d13438' }} /> : d.state === 'paused' ? <Pause20Regular style={{ color: '#8a6d00' }} /> : <Mic20Regular style={{ color: d.state === 'listening' ? '#d13438' : '#185abd' }} />;
  const title = d.state === 'ready' ? 'Диктовать (начать голосовой ввод)' : d.state === 'listening' ? 'Остановить диктовку' : d.state === 'error' ? 'Диктовка: ошибка — нажмите, чтобы повторить' : 'Диктовка: ' + STATE_LABEL[d.state];
  return (
    <span className="rb-split">
      <button
        type="button" title={title} aria-label="Диктовать" aria-pressed={active} disabled={ui.mode === 'view' && d.state === 'ready'}
        className={cn('rb-btn rb-big rb-big-main rb-dict', active && d.state)} onMouseDown={(e) => e.preventDefault()}
        onClick={() => { if (d.state === 'error') { void dictation.stop().then(() => act.toggleDictation()); } else act.toggleDictation(); }}
      >
        {icon}<span>Диктовать</span>{d.state === 'listening' && <i className="rec-dot" />}
      </button>
      <button ref={a.setEl} type="button" aria-haspopup="menu" aria-expanded={a.open} title="Параметры диктовки" aria-label="Диктовать: меню" className={cn('rb-btn rb-split-chev', a.open && 'open')} onMouseDown={(e) => e.preventDefault()} onClick={() => a.setOpen(!a.open)}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {a.open && (
        <Popup anchor={a.el} onClose={() => a.setOpen(false)}>
          <DictationMenu close={() => { a.setOpen(false); }} onPanel={() => set({ dictation: !ui.dictation })} />
        </Popup>
      )}
    </span>
  );
}

function DictationMenu({ close, onPanel }: { close: () => void; onPanel: () => void }) {
  const { ui, act } = useApp();
  const d = useDictation();
  return (
    <>
      <MenuItem icon={d.state === 'listening' || d.state === 'processing' ? <MicOff20Regular /> : <Mic20Regular />} onClick={() => { close(); act.toggleDictation(); }}>{d.state === 'ready' || d.state === 'error' ? 'Начать диктовку' : 'Остановить диктовку'}</MenuItem>
      <MenuItem icon={d.state === 'paused' ? <Play20Regular /> : <Pause20Regular />} disabled={d.state !== 'listening' && d.state !== 'paused'} onClick={() => { close(); if (d.state === 'paused') dictation.resume(); else dictation.pause(); }}>{d.state === 'paused' ? 'Продолжить' : 'Приостановить'}</MenuItem>
      <Sep />
      <div className="menu-head">Язык диктовки</div>
      {DICT_LANGS.map((l) => <MenuItem key={l.id} checked={d.lang === l.id} onClick={() => { close(); dictation.setLang(l.id); }}>{l.label}</MenuItem>)}
      <Sep />
      <MenuItem checked={ui.dictation} onClick={() => { close(); onPanel(); }}>Панель диктовки</MenuItem>
    </>
  );
}

function IconBtn({ title, onClick, children, on, disabled }: { title: string; onClick: () => void; children: React.ReactNode; on?: boolean; disabled?: boolean }) {
  return <button type="button" title={title} aria-label={title} disabled={disabled} className={cn('rb-btn rb-ic !w-9 !h-9', on && 'on')} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{children}</button>;
}

function Meter({ level, on }: { level: number; on: boolean }) {
  return (
    <span className="flex items-end gap-[2px] h-[18px] w-[22px]" aria-hidden>
      {[0.35, 0.6, 1, 0.6, 0.35].map((k, i) => <i key={i} className="w-[3px] rounded-sm" style={{ height: on ? 4 + Math.min(14, level * 14 * k + 1) : 4, background: on ? '#d13438' : '#c4c4c4', transition: 'height .08s' }} />)}
    </span>
  );
}

/** Floating dictation toolbar (mic · pause · language · settings · help · close), like in the reference. */
export function DictationPanel() {
  const { ui, set, act } = useApp();
  const d = useDictation();
  const lang = useAnchor();
  const gear = useAnchor();
  const help = useAnchor();
  const [more, setMore] = useState(false);
  if (!ui.dictation) return null;
  const listening = d.state === 'listening';
  const busy = d.state === 'processing';
  return (
    <div className="absolute right-6 top-3 z-20 flex flex-col items-end gap-2" role="toolbar" aria-label="Диктовка">
      <div className="h-[48px] px-2 rounded-lg bg-white shadow-[0_0_2px_rgba(0,0,0,.14),0_2px_4px_rgba(0,0,0,.14)] flex items-center gap-1">
        <button
          type="button" title={d.state === 'ready' || d.state === 'error' ? 'Начать диктовку' : 'Остановить диктовку'} aria-label="Микрофон" aria-pressed={d.state !== 'ready' && d.state !== 'error'}
          className={cn('rb-btn !w-9 !h-9 !rounded-full', listening && '!bg-[#fde7e9]', d.state === 'paused' && '!bg-[#fff4ce]', busy && '!bg-[#e8f0fb]', d.state === 'error' && '!bg-[#fdf3f4]')}
          onMouseDown={(e) => e.preventDefault()} onClick={() => act.toggleDictation()}
        >
          {d.state === 'error' ? <ErrorCircle20Regular style={{ color: '#d13438', width: 22, height: 22 }} /> : <Mic20Regular style={{ color: listening ? '#d13438' : '#185abd', width: 22, height: 22 }} />}
        </button>
        {(listening || d.state === 'paused') && <IconBtn title={d.state === 'paused' ? 'Продолжить диктовку' : 'Приостановить диктовку'} onClick={() => (d.state === 'paused' ? dictation.resume() : dictation.pause())}>{d.state === 'paused' ? <Play20Regular style={{ width: 22, height: 22 }} /> : <Pause20Regular style={{ width: 22, height: 22 }} />}</IconBtn>}
        {d.state !== 'ready' && (
          <div className="flex items-center gap-2 px-1 min-w-[96px] max-w-[260px]" aria-live="polite" data-testid="dict-status">
            <Meter level={d.level} on={listening} />
            <div className="flex flex-col leading-4">
              <span className="text-[12px] font-semibold">{STATE_LABEL[d.state]}</span>
              <span className="text-[11px] text-[#616161] truncate max-w-[200px]">{d.partial || d.status}</span>
            </div>
          </div>
        )}
        <button ref={lang.setEl} type="button" title="Язык диктовки" aria-label="Язык диктовки" aria-haspopup="menu" className={cn('rb-btn !h-9 px-2 gap-1', lang.open && 'open')} onMouseDown={(e) => e.preventDefault()} onClick={() => lang.setOpen(!lang.open)}>
          <Globe20Regular style={{ width: 18, height: 18 }} /><span className="text-[12px] font-semibold">{d.lang.toUpperCase()}</span>
        </button>
        <button ref={gear.setEl} type="button" title="Параметры диктовки" aria-label="Параметры диктовки" aria-haspopup="menu" className={cn('rb-btn rb-ic !w-9 !h-9', gear.open && 'open')} onMouseDown={(e) => e.preventDefault()} onClick={() => gear.setOpen(!gear.open)}><Settings20Regular style={{ width: 22, height: 22 }} /></button>
        <button ref={help.setEl} type="button" title="Справка по диктовке" aria-label="Справка по диктовке" aria-haspopup="dialog" className={cn('rb-btn rb-ic !w-9 !h-9', help.open && 'open')} onMouseDown={(e) => e.preventDefault()} onClick={() => help.setOpen(!help.open)}><QuestionCircle20Regular style={{ color: '#185abd', width: 22, height: 22 }} /></button>
        <span className="w-px h-6 bg-[#d1d1d1] mx-1" />
        <IconBtn title="Закрыть панель диктовки" onClick={() => { void dictation.stop(); set({ dictation: false }); }}><Dismiss20Regular /></IconBtn>
      </div>

      {d.state === 'error' && d.error && (
        <div className="w-[340px] rounded-lg bg-white p-3 shadow-[0_0_2px_rgba(0,0,0,.2),0_6px_14px_rgba(0,0,0,.18)] border-l-4 border-[#d13438] text-[12px] leading-[18px] select-text" role="alert" data-testid="dict-error">
          <div className="flex items-start gap-2"><Warning20Regular style={{ color: '#d13438', flex: 'none' }} /><div className="font-semibold text-[13px]">{d.error.what}</div></div>
          <p className="mt-1"><b>Причина:</b> {d.error.why}</p>
          <p className="mt-1"><b>Как исправить:</b> {d.error.fix}</p>
          <div className="mt-2 flex justify-end gap-2">
            <button className="btn !h-7 !px-3 !text-[12px]" onClick={() => { void dictation.stop(); }}>Закрыть</button>
            <button className="btn btn-p !h-7 !px-3 !text-[12px]" onClick={() => { void dictation.stop().then(() => act.toggleDictation()); }}>Повторить</button>
          </div>
        </div>
      )}

      {lang.open && (
        <Popup anchor={lang.el} align="right" onClose={() => lang.setOpen(false)}>
          <div className="menu-head">Язык диктовки</div>
          {DICT_LANGS.map((l) => <MenuItem key={l.id} checked={d.lang === l.id} onClick={() => { lang.setOpen(false); dictation.setLang(l.id); }}>{l.label}</MenuItem>)}
        </Popup>
      )}
      {gear.open && (
        <Popup anchor={gear.el} align="right" onClose={() => gear.setOpen(false)}>
          <div className="menu-head">Распознавание</div>
          <div className="px-3 py-1 text-[12px] w-[280px] leading-[18px] select-text">
            Движок: <b>{isDesktop() ? 'офлайн Vosk (локально, без интернета)' : d.engine === 'webspeech' ? 'браузерный SpeechRecognition (онлайн)' : 'офлайн Vosk, при отсутствии моделей — браузерный'}</b>.
            Звук не покидает компьютер при офлайн-движке.
          </div>
          <Sep />
          <div className="menu-head">Язык</div>
          {DICT_LANGS.map((l) => <MenuItem key={l.id} checked={d.lang === l.id} onClick={() => { gear.setOpen(false); dictation.setLang(l.id); }}>{l.label}</MenuItem>)}
        </Popup>
      )}
      {help.open && (
        <Popup anchor={help.el} align="right" onClose={() => { help.setOpen(false); setMore(false); }}>
          <div className="px-3 py-2 w-[320px] text-[12px] leading-[18px] select-text">
            <div className="font-semibold text-[13px] mb-1">Голосовой ввод</div>
            <p>Нажмите «Диктовать», разрешите доступ к микрофону и говорите — распознанные слова вставляются в позицию курсора. Каждая фраза — отдельный шаг для «Отменить».</p>
            <p className="mt-1"><b>Голосовые команды</b> (на языке диктовки): «точка», «запятая», «вопросительный знак», «восклицательный знак», «двоеточие», «новая строка», «новый абзац». DE: «Punkt», «Komma», «neue Zeile». EN: «period», «comma», «new line».</p>
            {more && <p className="mt-1">Распознавание выполняется офлайн моделями Vosk (ru, de, en), которые входят в Portable-архив (resources/models). Если микрофон недоступен, программа покажет причину и способ исправления.</p>}
            <button className="mt-1 text-[#185abd] hover:underline" onClick={() => setMore(!more)}>{more ? 'Скрыть' : 'Подробнее'}</button>
          </div>
        </Popup>
      )}
    </div>
  );
}
