/**
 * AuraWord dictation controller.
 *
 * Engines
 *  1. "vosk"  — offline Kaldi/Vosk (WebAssembly) running in a Web Worker. Models for ru / de / en are shipped with the
 *               desktop build (resources/models/*.tar.gz) and are served through the `aura-model:` protocol of the
 *               Electron shell (no HTTP server, no network). This is the only engine used in the desktop application.
 *  2. "webspeech" — Chromium SpeechRecognition (online, vendor service). Used only when the page runs in a regular
 *               browser that has no local models next to it. It cannot work inside Electron (no Google API keys).
 *
 * States: ready · listening · processing · paused · error (DictState). Every error carries a human explanation
 * (what happened, why, how to fix) — see explain().
 */
import { useSyncExternalStore } from 'react';

export type DictLang = 'ru' | 'de' | 'en';
export type DictState = 'ready' | 'listening' | 'processing' | 'paused' | 'error';
export type DictEngine = 'vosk' | 'webspeech';

export interface DictError { what: string; why: string; fix: string }
export interface DictSnapshot {
  state: DictState;
  lang: DictLang;
  engine: DictEngine | null;
  status: string;
  partial: string;
  level: number;
  error: DictError | null;
  inserted: number;
}

export const DICT_LANGS: { id: DictLang; label: string; bcp47: string }[] = [
  { id: 'ru', label: 'Русский', bcp47: 'ru-RU' },
  { id: 'de', label: 'Deutsch', bcp47: 'de-DE' },
  { id: 'en', label: 'English', bcp47: 'en-US' },
];

interface Desktop { modelUrl?: (lang: string) => string }
const desktop = (): Desktop | undefined => (window as unknown as { auraDesktop?: Desktop }).auraDesktop;
export const isDesktop = () => !!desktop();

/* ------------------------------------------------ spoken punctuation & capitalisation */
// JS \b is ASCII-only, so word borders are expressed with Unicode lookarounds (works for Cyrillic and umlauts).
const cmd = (phrase: string, rep: string): [RegExp, string] => [new RegExp(`\\s*(?<![\\p{L}\\p{N}])${phrase}(?![\\p{L}\\p{N}])`, 'giu'), rep];
const COMMANDS: Record<DictLang, [RegExp, string][]> = {
  ru: [
    cmd('новый абзац', '\n'), cmd('новая строка', '\n'), cmd('вопросительный знак', '?'), cmd('восклицательный знак', '!'),
    cmd('двоеточие', ':'), cmd('точка с запятой', ';'), cmd('многоточие', '…'), cmd('запятая', ','), cmd('точка', '.'),
  ],
  de: [
    cmd('neuer absatz', '\n'), cmd('neue zeile', '\n'), cmd('fragezeichen', '?'), cmd('ausrufezeichen', '!'),
    cmd('doppelpunkt', ':'), cmd('semikolon', ';'), cmd('komma', ','), cmd('punkt', '.'),
  ],
  en: [
    cmd('new paragraph', '\n'), cmd('new line', '\n'), cmd('question mark', '?'), cmd('exclamation (?:mark|point)', '!'),
    cmd('colon', ':'), cmd('semicolon', ';'), cmd('comma', ','), cmd('(?:period|full stop)', '.'),
  ],
};

/** Turns a raw recognizer phrase into text to insert, given the text that precedes the caret in its paragraph. */
export function formatPhrase(raw: string, lang: DictLang, before: string): string {
  let t = raw.trim();
  if (!t) return '';
  for (const [re, rep] of COMMANDS[lang]) t = t.replace(re, rep);
  t = t.replace(/ +\n/g, '\n').replace(/\n +/g, '\n').replace(/^ +/, '');
  if (!t.trim()) return t.includes('\n') ? '\n' : '';
  const atStart = before.trim() === '' || /[.!?…]\s*$/.test(before);
  if ((atStart || t.startsWith('\n')) && !/^[,.:;!?…]/.test(t)) t = t.replace(/^(\n*)(\p{L})/u, (_m, nl: string, c: string) => nl + c.toUpperCase());
  const glue = before === '' || /\s$/.test(before) || /^[,.:;!?…\n]/.test(t) ? '' : ' ';
  return glue + t;
}

/* ------------------------------------------------------------------ errors */
export function explain(e: unknown, ctx: { lang: DictLang }): DictError {
  const name = (e as { name?: string })?.name ?? '';
  const msg = (e as { message?: string })?.message ?? String(e);
  const code = (e as { code?: string })?.code;
  const langLabel = DICT_LANGS.find((l) => l.id === ctx.lang)?.label;
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError' || name === 'NotSupportedError' || code === 'not-allowed' || code === 'service-not-allowed')
    return {
      what: 'Нет доступа к микрофону.',
      why: 'Windows или приложение запретили использовать микрофон.',
      fix: 'Откройте «Параметры Windows → Конфиденциальность и защита → Микрофон», включите «Доступ к микрофону» и «Разрешить классическим приложениям доступ к микрофону», затем нажмите «Диктовать» ещё раз.',
    };
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || code === 'audio-capture')
    return {
      what: 'Микрофон не найден.',
      why: 'В системе нет подключённого устройства записи или оно отключено.',
      fix: 'Подключите микрофон, проверьте «Параметры Windows → Система → Звук → Ввод» и повторите попытку.',
    };
  if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError')
    return {
      what: 'Микрофон занят или недоступен.',
      why: 'Устройство используется другой программой или заблокировано драйвером.',
      fix: 'Закройте программы, которые используют микрофон (Teams, Zoom и т. п.), и повторите попытку.',
    };
  if (code === 'model-missing')
    return {
      what: `Не найден компонент распознавания для языка «${langLabel}».`,
      why: 'Офлайн-модель речи отсутствует рядом с приложением (папка resources/models), а браузерный движок недоступен.',
      fix: 'Используйте полный Portable-архив AuraWord (в нём есть resources/models/ru.tar.gz, de.tar.gz, en.tar.gz) либо откройте приложение в Chrome/Edge с доступом к интернету.',
    };
  if (code === 'network')
    return { what: 'Служба распознавания речи браузера недоступна.', why: 'Браузерному движку нужен интернет.', fix: 'Проверьте подключение к сети или используйте офлайн-версию AuraWord для Windows.' };
  if (code === 'unsupported')
    return { what: 'Распознавание речи не поддерживается в этой среде.', why: 'Нет ни офлайн-модели, ни браузерного API SpeechRecognition.', fix: 'Используйте Portable-версию AuraWord для Windows (в ней есть офлайн-модели) либо Chrome/Edge.' };
  if (code === 'insecure')
    return { what: 'Микрофон недоступен на этой странице.', why: 'Браузер разрешает микрофон только в защищённом контексте (https или локальный файл).', fix: 'Откройте приложение как локальный файл или по https.' };
  return { what: 'Ошибка распознавания речи.', why: msg || 'Неизвестная ошибка.', fix: 'Остановите диктовку и запустите её снова. Если ошибка повторяется — перезапустите приложение.' };
}

/* ------------------------------------------------------------------ controller */
type VoskModel = import('vosk-browser').Model;
type VoskRec = import('vosk-browser').KaldiRecognizer;
interface SRResult { isFinal: boolean; 0: { transcript: string }; length: number }
interface SRLike {
  lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<SRResult> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
}
const coded = (message: string, code: string, name?: string) => Object.assign(new Error(message), { code, ...(name ? { name } : {}) });

export class DictationController {
  private snap: DictSnapshot = { state: 'ready', lang: 'ru', engine: null, status: 'Готово к диктовке', partial: '', level: 0, error: null, inserted: 0 };
  private subs = new Set<() => void>();
  private models = new Map<DictLang, Promise<VoskModel>>();
  private rec: VoskRec | null = null;
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private node: ScriptProcessorNode | null = null;
  private src: MediaStreamAudioSourceNode | null = null;
  private sr: SRLike | null = null;
  private session = 0;
  private flushing: (() => void) | null = null;
  /** receives final phrases; the host (App) inserts them into the document */
  onPhrase: (text: string, lang: DictLang) => void = () => undefined;

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  getSnapshot = () => this.snap;
  private upd(p: Partial<DictSnapshot>) { this.snap = { ...this.snap, ...p }; this.subs.forEach((f) => f()); }

  setLang(lang: DictLang) {
    if (lang === this.snap.lang) return;
    const running = this.snap.state === 'listening' || this.snap.state === 'paused';
    this.upd({ lang, status: running ? this.snap.status : 'Язык диктовки: ' + DICT_LANGS.find((l) => l.id === lang)!.label });
    if (running) void this.stop().then(() => this.start());
  }

  private loadModel(lang: DictLang): Promise<VoskModel> {
    let p = this.models.get(lang);
    if (!p) {
      const d = desktop();
      const url = d?.modelUrl ? d.modelUrl(lang) : new URL(`models/${lang}.tar.gz`, location.href).toString();
      p = import('vosk-browser').then(async ({ createModel }) => {
        try { return await createModel(url, -1); } catch (e) { throw coded('model: ' + ((e as Error)?.message ?? e), 'model-missing'); }
      });
      p.catch(() => this.models.delete(lang));
      this.models.set(lang, p);
    }
    return p;
  }

  async start() {
    const st = this.snap.state;
    if (st === 'listening' || (st === 'processing' && this.session > 0)) return;
    if (st === 'paused') { this.resume(); return; }
    const my = ++this.session;
    const lang = this.snap.lang;
    this.upd({ state: 'processing', error: null, partial: '', status: 'Проверка микрофона…', engine: null });
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw coded('insecure', 'insecure');
      const devs = await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[]);
      if (devs.length && !devs.some((d) => d.kind === 'audioinput')) throw coded('no input', 'audio-capture', 'NotFoundError');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
      if (my !== this.session) { stream.getTracks().forEach((t) => t.stop()); return; }
      this.stream = stream;
      let voskErr: unknown = null;
      try { await this.startVosk(my, lang); return; } catch (e) { voskErr = e; if (isDesktop()) throw e; }
      if (my !== this.session) return;
      // regular browser without local models: fall back to the browser recogniser
      if (!this.startWebSpeech(my, lang)) throw voskErr ?? coded('unsupported', 'unsupported');
    } catch (e) {
      if (my !== this.session) return;
      this.teardown();
      this.upd({ state: 'error', engine: null, error: explain(e, { lang }), status: 'Ошибка диктовки', partial: '', level: 0 });
    }
  }

  private async startVosk(my: number, lang: DictLang) {
    this.upd({ status: 'Загрузка модели распознавания…', engine: 'vosk' });
    const model = await this.loadModel(lang);
    if (my !== this.session) return;
    const ctx = new AudioContext();
    if (ctx.state === 'suspended') await ctx.resume();
    const rec = new model.KaldiRecognizer(ctx.sampleRate);
    rec.on('result', (m) => {
      const text = (m as unknown as { result?: { text?: string } }).result?.text ?? '';
      if (text.trim()) { this.upd({ inserted: this.snap.inserted + 1 }); this.onPhrase(text, lang); }
      this.upd({ partial: '' });
      const f = this.flushing; this.flushing = null; f?.();
    });
    rec.on('partialresult', (m) => { if (this.snap.state === 'listening') this.upd({ partial: (m as unknown as { result?: { partial?: string } }).result?.partial ?? '' }); });
    this.rec = rec; this.ctx = ctx;
    const src = ctx.createMediaStreamSource(this.stream!);
    const node = ctx.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = (ev) => {
      if (this.snap.state !== 'listening') return;
      const data = ev.inputBuffer.getChannelData(0);
      let s = 0; for (let i = 0; i < data.length; i += 4) s += data[i] * data[i];
      this.upd({ level: Math.min(1, Math.sqrt(s / (data.length / 4)) * 6) });
      try { rec.acceptWaveformFloat(new Float32Array(data), ctx.sampleRate); } catch { /* recognizer already removed */ }
    };
    src.connect(node); node.connect(ctx.destination);
    this.src = src; this.node = node;
    this.upd({ state: 'listening', status: 'Слушаю… говорите', engine: 'vosk' });
  }

  private startWebSpeech(my: number, lang: DictLang): boolean {
    const w = window as unknown as { SpeechRecognition?: new () => SRLike; webkitSpeechRecognition?: new () => SRLike };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return false;
    this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; // permission is granted; the recogniser opens its own capture
    const r = new Ctor();
    r.lang = DICT_LANGS.find((l) => l.id === lang)!.bcp47; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => {
      let partial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) { this.upd({ inserted: this.snap.inserted + 1 }); this.onPhrase(e.results[i][0].transcript, lang); } else partial += e.results[i][0].transcript;
      }
      this.upd({ partial });
    };
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted' || my !== this.session) return;
      this.teardown();
      this.upd({ state: 'error', error: explain({ code: e.error }, { lang }), status: 'Ошибка диктовки', partial: '', level: 0 });
    };
    r.onend = () => { if (my === this.session && this.snap.state === 'listening' && this.sr === r) { try { r.start(); } catch { /* restart refused */ } } };
    r.start();
    this.sr = r;
    this.upd({ state: 'listening', engine: 'webspeech', status: 'Слушаю… (браузерный движок, нужен интернет)' });
    return true;
  }

  pause() {
    if (this.snap.state !== 'listening') return;
    if (this.snap.engine === 'vosk') this.rec?.retrieveFinalResult();
    else { const r = this.sr; this.sr = null; r?.stop(); }
    this.upd({ state: 'paused', status: 'Диктовка приостановлена', level: 0, partial: '' });
  }

  resume() {
    if (this.snap.state !== 'paused') return;
    if (this.snap.engine === 'vosk') { this.upd({ state: 'listening', status: 'Слушаю… говорите' }); return; }
    if (!this.startWebSpeech(this.session, this.snap.lang)) this.upd({ state: 'error', error: explain({ code: 'unsupported' }, { lang: this.snap.lang }) });
  }

  /** Stops capture; waits for the recogniser to flush the last phrase (state «processing»). */
  async stop() {
    const st = this.snap.state;
    if (st === 'error') { this.upd({ state: 'ready', error: null, status: 'Готово к диктовке' }); return; }
    if (st === 'ready') return;
    this.session++;
    if (this.rec && this.snap.engine === 'vosk' && st === 'listening') {
      this.upd({ state: 'processing', status: 'Распознавание последней фразы…', level: 0 });
      await new Promise<void>((res) => {
        this.flushing = res;
        window.setTimeout(() => { this.flushing = null; res(); }, 2500);
        try { this.rec!.retrieveFinalResult(); } catch { res(); }
      });
    }
    this.teardown();
    this.upd({ state: 'ready', status: 'Готово к диктовке', partial: '', level: 0, error: null, engine: null });
  }

  /** Releases the microphone and the audio graph. Loaded models stay cached. */
  private teardown() {
    try { this.node?.disconnect(); this.src?.disconnect(); } catch { /* ignore */ }
    if (this.node) this.node.onaudioprocess = null;
    try { this.rec?.remove(); } catch { /* ignore */ }
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => undefined);
    const sr = this.sr; this.sr = null;
    if (sr) { sr.onend = null; sr.onerror = null; try { sr.abort(); } catch { /* ignore */ } }
    this.node = this.src = this.rec = this.ctx = this.stream = null;
  }

  /** Application shutdown: microphone, audio context and worker threads are released. */
  dispose() {
    this.session++;
    this.teardown();
    for (const p of this.models.values()) void p.then((m) => m.terminate()).catch(() => undefined);
    this.models.clear();
    this.upd({ state: 'ready', engine: null, partial: '', level: 0 });
  }

  get micOpen() { return !!this.stream?.getTracks().some((t) => t.readyState === 'live') || !!this.sr; }
}

export const dictation = new DictationController();
export const useDictation = () => useSyncExternalStore(dictation.subscribe, dictation.getSnapshot);
