import { dictation, DICT_LANGS, type DictLang } from '@/app/dictation';
import { SmartEditor, SmartGallery } from './SmartArtUI';
import { useMemo, useState } from 'react';
import { useApp } from '@/app/ctx';
import { Dialog } from './primitives';
import { CM, PAGE_SIZES } from '@/engine/styles';
import { docStats, indexDoc, plen, ptext, uid, findPara, type Match } from '@/engine/doc';
import { EQUATIONS } from './shapes';
import { Logo } from './Header';
import { readAsDataURL, imageSize, type Recovery } from '@/app/files';

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block mb-3"><span className="block text-[12px] text-[#424242] mb-1">{label}</span>{children}</label>
);
const Btn = ({ p, ...r }: { p?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...r} className={`btn ${p ? 'btn-p' : ''}`} />;

/* ----------------------------------------------------------------- spelling */

interface Issue { pid: string; off: number; len: number; msg: string; fix: string; ctx: string }

function scan(doc: import('@/engine/types').Doc): Issue[] {
  const out: Issue[] = [];
  for (const p of indexDoc(doc).order) {
    const t = ptext(p);
    const ctx = (i: number, l: number) => t.slice(Math.max(0, i - 18), i) + '[' + t.slice(i, i + l) + ']' + t.slice(i + l, i + l + 18);
    let m: RegExpExecArray | null;
    const rep = /(^|[^\p{L}\p{N}])(\p{L}{2,})\s+\2(?![\p{L}\p{N}])/giu;
    while ((m = rep.exec(t))) out.push({ pid: p.id, off: m.index + m[1].length, len: m[0].length - m[1].length, msg: 'Повтор слова', fix: m[2], ctx: ctx(m.index + m[1].length, m[0].length - m[1].length) });
    const dbl = / {2,}/g;
    while ((m = dbl.exec(t))) out.push({ pid: p.id, off: m.index, len: m[0].length, msg: 'Лишние пробелы', fix: ' ', ctx: ctx(m.index, m[0].length) });
    const sp = / +([,.;:!?])/g;
    while ((m = sp.exec(t))) out.push({ pid: p.id, off: m.index, len: m[0].length, msg: 'Пробел перед знаком препинания', fix: m[1], ctx: ctx(m.index, m[0].length) });
    const ns = /([,;:])(\p{L})/gu;
    while ((m = ns.exec(t))) out.push({ pid: p.id, off: m.index, len: 2, msg: 'Нет пробела после знака препинания', fix: m[1] + ' ' + m[2], ctx: ctx(m.index, 2) });
    const cap = /([.!?…]\s+)(\p{Ll})/gu;
    while ((m = cap.exec(t))) out.push({ pid: p.id, off: m.index + m[1].length, len: 1, msg: 'Предложение должно начинаться с заглавной буквы', fix: m[2].toUpperCase(), ctx: ctx(m.index + m[1].length, 1) });
  }
  return out;
}

function Spelling({ close }: { close: () => void }) {
  const { ed, act } = useApp();
  const [tick, setTick] = useState(0);
  const issues = useMemo(() => scan(ed.doc), [ed.doc, tick]);
  return (
    <Dialog title="Редактор: правописание" onClose={close} width={560}>
      <p className="text-[#616161] mb-2">Проверка по правилам оформления (повторы, пробелы, знаки препинания, заглавные буквы). Словарная проверка орфографии в автономной версии отсутствует.</p>
      {issues.length === 0 ? <p className="py-6 text-center">Замечаний не найдено ✓</p> : (
        <div className="border rounded divide-y max-h-[320px] overflow-auto thin">
          {issues.slice(0, 200).map((it, i) => (
            <div key={i} className="flex items-center gap-2 px-3 py-2">
              <div className="flex-1 min-w-0">
                <div className="font-medium">{it.msg}</div>
                <div className="text-[12px] text-[#616161] truncate font-mono">{it.ctx}</div>
              </div>
              <Btn onClick={() => { ed.setSel({ anchor: { pid: it.pid, off: it.off }, focus: { pid: it.pid, off: it.off + it.len } }); act.scrollToPid(it.pid, it.off); }}>Найти</Btn>
              <Btn p onClick={() => { ed.replaceMatch({ pid: it.pid, off: it.off, len: it.len } as Match, it.fix); setTick(tick + 1); }}>Исправить</Btn>
            </div>
          ))}
        </div>
      )}
      <div className="mt-2 text-[12px] text-[#616161]">Найдено: {issues.length}</div>
    </Dialog>
  );
}

const syl = (w: string) => (w.match(/[аеёиоуыэюяaeiouy]/gi) ?? []).length || 1;

function Readability({ close }: { close: () => void }) {
  const { ed } = useApp();
  const st = docStats(ed.doc);
  const words = indexDoc(ed.doc).order.flatMap((p) => ptext(p).match(/[\p{L}]+/gu) ?? []);
  const sy = words.reduce((s, w) => s + syl(w), 0);
  const asl = st.sentences ? st.words / st.sentences : 0;
  const asw = words.length ? sy / words.length : 0;
  const flesch = words.length ? 206.835 - 1.3 * asl - 60.1 * asw : 0;
  const level = flesch >= 80 ? 'Очень легко читать' : flesch >= 60 ? 'Легко читать' : flesch >= 40 ? 'Средняя сложность' : flesch >= 20 ? 'Сложный текст' : 'Очень сложный текст';
  return (
    <Dialog title="Проверка читаемости" onClose={close}>
      {words.length === 0 ? <p>В документе нет текста.</p> : (
        <table className="w-full">
          <tbody>
            <tr><td className="py-1">Средняя длина предложения</td><td className="text-right">{asl.toFixed(1)} слов</td></tr>
            <tr><td className="py-1">Среднее число слогов на слово</td><td className="text-right">{asw.toFixed(2)}</td></tr>
            <tr><td className="py-1">Индекс Флеша (адаптация Оборневой для русского)</td><td className="text-right">{flesch.toFixed(0)}</td></tr>
            <tr><td className="py-1 font-semibold">Оценка</td><td className="text-right font-semibold">{level}</td></tr>
          </tbody>
        </table>
      )}
    </Dialog>
  );
}

function Stats({ close }: { close: () => void }) {
  const { ed, layout } = useApp();
  const s = docStats(ed.doc);
  const rows: [string, number][] = [['Страницы', layout.pages.length], ['Слова', s.words], ['Знаки (без пробелов)', s.charsNoSpace], ['Знаки (с пробелами)', s.chars], ['Абзацы', s.paras], ['Предложения', s.sentences]];
  return (
    <Dialog title="Статистика" onClose={close} width={340}>
      <table className="w-full">{<tbody>{rows.map(([k, v]) => <tr key={k}><td className="py-1">{k}</td><td className="text-right font-medium">{v}</td></tr>)}</tbody>}</table>
      <p className="mt-3 text-[11px] text-[#616161]">Пагинация: {layout.ms.toFixed(1)} мс, измерено блоков: {layout.measured}</p>
    </Dialog>
  );
}

/* --------------------------------------------------------------- main switch */

export function Dialogs() {
  const app = useApp();
  const { ed, ui, set, act } = app;
  const d = ui.dialog;
  const [t1, setT1] = useState('');
  const [t2, setT2] = useState('');
  const [n1, setN1] = useState(3);
  const [n2, setN2] = useState(3);
  const [src, setSrc] = useState({ author: '', title: '', year: '', publisher: '' });
  const [hf, setHf] = useState({ h: ed.doc.header.text, ha: ed.doc.header.align as string, f: ed.doc.footer.text, fa: ed.doc.footer.align as string });
  const [pgs, setPgs] = useState({ mt: 0, mb: 0, ml: 0, mr: 0, cols: 1, size: 'A4', land: false });
  const [pr, setPr] = useState({ align: 'left', l: 0, r: 0, first: 0, before: 0, after: 0, line: 1.08 });
  const [err, setErr] = useState('');
  const [init, setInit] = useState(false);
  const [st, setSt] = useState({ author: ed.author, lang: dictation.getSnapshot().lang as string });
  if (!d) return null;
  const close = () => { set({ dialog: null }); setTimeout(() => act.focusDoc(), 0); setT1(''); setT2(''); setErr(''); setInit(false); };

  switch (d.name) {
    case 'link': {
      const sel = ed.formatState();
      return (
        <Dialog title="Вставка ссылки" onClose={close} footer={<><Btn onClick={close}>Отмена</Btn><Btn p disabled={!t1} onClick={() => { ed.insertLink(/^[a-z]+:|^#/i.test(t1) ? t1 : 'https://' + t1, t2 || undefined); close(); }}>Вставить</Btn></>}>
          <Field label="Адрес"><input autoFocus className="inp" placeholder="https://…" value={t1 || sel.link || ''} onChange={(e) => setT1(e.target.value)} /></Field>
          <Field label={ed.collapsed ? 'Отображаемый текст' : 'Отображаемый текст (оставьте пустым — ссылка применится к выделенному тексту)'}><input className="inp" value={t2} onChange={(e) => setT2(e.target.value)} /></Field>
        </Dialog>
      );
    }
    case 'table':
      return (
        <Dialog title="Вставка таблицы" width={320} onClose={close} footer={<><Btn onClick={close}>Отмена</Btn><Btn p onClick={() => { ed.insertTable(Math.max(1, Math.min(200, n2)), Math.max(1, Math.min(20, n1))); close(); }}>Вставить</Btn></>}>
          <Field label="Столбцов"><input type="number" min={1} max={20} className="inp" value={n1} onChange={(e) => setN1(Number(e.target.value))} /></Field>
          <Field label="Строк"><input type="number" min={1} max={200} className="inp" value={n2} onChange={(e) => setN2(Number(e.target.value))} /></Field>
        </Dialog>
      );
    case 'imageUrl':
      return (
        <Dialog title="Рисунок по адресу" onClose={close} footer={<><Btn onClick={close}>Отмена</Btn><Btn p disabled={!t1} onClick={async () => {
          try { const r = await fetch(t1); const b = await r.blob(); const src2 = await readAsDataURL(b); const s = await imageSize(src2); const k = Math.min(1, app.layout.colW / s.w); ed.insertImage({ src: src2, w: Math.round(s.w * k), h: Math.round(s.h * k) }); close(); }
          catch { setErr('Не удалось загрузить изображение (сервер запретил доступ или адрес неверен). Сохраните файл и вставьте его с устройства.'); }
        }}>Вставить</Btn></>}>
          <Field label="URL изображения"><input autoFocus className="inp" value={t1} onChange={(e) => setT1(e.target.value)} /></Field>
          {err && <p className="text-[#c50f1f]">{err}</p>}
        </Dialog>
      );
    case 'video':
      return (
        <Dialog title="Видео из Интернета" onClose={close} footer={<><Btn onClick={close}>Отмена</Btn><Btn p disabled={!t1} onClick={() => { ed.insertLink(t1, 'Видео: ' + t1); close(); }}>Вставить ссылку</Btn></>}>
          <p className="mb-3 text-[#616161]">Встроенное воспроизведение видео в документе не поддерживается — будет вставлена ссылка на видео (как в экспортированном DOCX).</p>
          <Field label="Адрес видео"><input autoFocus className="inp" value={t1} onChange={(e) => setT1(e.target.value)} /></Field>
        </Dialog>
      );
    case 'bookmark': {
      const marks: { name: string; pid: string; off: number }[] = [];
      for (const p of indexDoc(ed.doc).order) { let pos = 0; for (const r of p.runs) { if (r.f.bm && !marks.find((m) => m.name === r.f.bm)) marks.push({ name: r.f.bm, pid: p.id, off: pos }); pos += r.text.length; } }
      return (
        <Dialog title="Закладки" onClose={close}>
          <Field label="Имя закладки (выделите текст перед добавлением)"><div className="flex gap-2"><input className="inp" value={t1} onChange={(e) => setT1(e.target.value.replace(/\s/g, '_'))} /><Btn p disabled={!t1 || ed.collapsed} onClick={() => { ed.addBookmark(t1); setT1(''); }}>Добавить</Btn></div></Field>
          <div className="border rounded max-h-[200px] overflow-auto thin">
            {marks.length === 0 && <p className="p-3 text-[#616161]">Закладок нет.</p>}
            {marks.map((m) => <div key={m.name} className="flex items-center gap-2 px-3 py-1.5 border-b last:border-0"><span className="flex-1">{m.name}</span><Btn onClick={() => { ed.setSel({ anchor: { pid: m.pid, off: m.off }, focus: { pid: m.pid, off: m.off } }); act.scrollToPid(m.pid, m.off); close(); }}>Перейти</Btn></div>)}
          </div>
        </Dialog>
      );
    }
    case 'comment':
      return (
        <Dialog title="Создать примечание" onClose={close} footer={<><Btn onClick={close}>Отмена</Btn><Btn p disabled={!t1.trim()} onClick={() => { if (!ed.addComment(t1.trim())) act.toast('Поставьте курсор на слово или выделите фрагмент текста'); else set({ comments: true }); close(); }}>Добавить</Btn></>}>
          <Field label="Текст примечания (будет привязано к выделенному фрагменту или слову под курсором)"><textarea autoFocus className="inp !h-[100px] py-2" value={t1} onChange={(e) => setT1(e.target.value)} /></Field>
        </Dialog>
      );
    case 'note': {
      const kind = d.data === 'en' ? 'en' : 'fn';
      return (
        <Dialog title={kind === 'fn' ? 'Вставить сноску' : 'Вставить концевую сноску'} onClose={close} footer={<><Btn onClick={close}>Отмена</Btn><Btn p disabled={!t1.trim()} onClick={() => { ed.insertNote(kind, t1.trim()); close(); }}>Вставить</Btn></>}>
          <Field label="Текст сноски"><textarea autoFocus className="inp !h-[90px] py-2" value={t1} onChange={(e) => setT1(e.target.value)} /></Field>
          <p className="text-[12px] text-[#616161]">Сноски выводятся в конце документа в разделе «Сноски».</p>
        </Dialog>
      );
    }
    case 'source':
      return (
        <Dialog title="Добавить источник" onClose={close} footer={<><Btn onClick={close}>Отмена</Btn><Btn p disabled={!src.author || !src.title} onClick={() => { ed.addSource({ id: uid(), ...src }); ed.type(`(${src.author}, ${src.year})`); close(); setSrc({ author: '', title: '', year: '', publisher: '' }); }}>Добавить и вставить ссылку</Btn></>}>
          {(['author', 'title', 'year', 'publisher'] as const).map((k) => <Field key={k} label={{ author: 'Автор', title: 'Название', year: 'Год', publisher: 'Издательство' }[k]}><input className="inp" value={src[k]} onChange={(e) => setSrc({ ...src, [k]: e.target.value })} /></Field>)}
        </Dialog>
      );
    case 'equation':
      return (
        <Dialog title="Уравнение" onClose={close} width={480}>
          <p className="mb-2 text-[#616161]">Вставляются текстовые шаблоны формул (шрифт Cambria Math). Полноценный редактор формул OMML пока не реализован.</p>
          <div className="border rounded divide-y">
            {EQUATIONS.map((e) => <button key={e.name} className="w-full text-left px-3 py-2 hover:bg-[#f3f3f3]" onClick={() => { ed.typing = { font: 'Cambria Math', i: false }; ed.type(e.text); close(); }}><div className="text-[11px] text-[#616161]">{e.name}</div><div style={{ fontFamily: 'Cambria Math, Cambria, serif', fontSize: 16 }}>{e.text}</div></button>)}
          </div>
          <Field label="Своя формула"><div className="flex gap-2 mt-2"><input className="inp" value={t1} onChange={(e) => setT1(e.target.value)} /><Btn p disabled={!t1} onClick={() => { ed.typing = { font: 'Cambria Math' }; ed.type(t1); close(); }}>Вставить</Btn></div></Field>
        </Dialog>
      );
    case 'headerfooter':
      return (
        <Dialog title="Колонтитулы" onClose={close} width={480} footer={<><Btn onClick={close}>Отмена</Btn><Btn p onClick={() => { ed.setHeader(hf.h, hf.ha as 'left'); ed.setFooter(hf.f, hf.fa as 'left'); close(); }}>Применить</Btn></>}>
          <div className="grid grid-cols-[1fr_110px] gap-2">
            <Field label="Верхний колонтитул"><input className="inp" value={hf.h} onChange={(e) => setHf({ ...hf, h: e.target.value })} /></Field>
            <Field label="Выравнивание"><select className="inp" value={hf.ha} onChange={(e) => setHf({ ...hf, ha: e.target.value })}><option value="left">Слева</option><option value="center">По центру</option><option value="right">Справа</option></select></Field>
            <Field label="Нижний колонтитул"><input className="inp" value={hf.f} onChange={(e) => setHf({ ...hf, f: e.target.value })} /></Field>
            <Field label="Выравнивание"><select className="inp" value={hf.fa} onChange={(e) => setHf({ ...hf, fa: e.target.value })}><option value="left">Слева</option><option value="center">По центру</option><option value="right">Справа</option></select></Field>
          </div>
          <p className="text-[12px] text-[#616161]">Поля: <code>{'{PAGE}'}</code> — номер страницы, <code>{'{NUMPAGES}'}</code> — число страниц.</p>
        </Dialog>
      );
    case 'pagesetup': {
      const pg = ed.doc.page;
      if (!init) { setInit(true); setPgs({ mt: pg.mt / CM, mb: pg.mb / CM, ml: pg.ml / CM, mr: pg.mr / CM, cols: pg.cols, size: Object.values(PAGE_SIZES).find((s) => Math.abs(Math.min(pg.w, pg.h) - s.w) < 2)?.name ?? 'A4', land: pg.w > pg.h }); }
      const num = (k: 'mt' | 'mb' | 'ml' | 'mr', l: string) => <Field label={l}><input type="number" step={0.1} min={0} className="inp" value={Number(pgs[k].toFixed(2))} onChange={(e) => setPgs({ ...pgs, [k]: Number(e.target.value) })} /></Field>;
      return (
        <Dialog title="Параметры страницы" onClose={close} width={420} footer={<><Btn onClick={close}>Отмена</Btn><Btn p onClick={() => {
          const s = PAGE_SIZES[pgs.size];
          ed.setPage({ mt: pgs.mt * CM, mb: pgs.mb * CM, ml: pgs.ml * CM, mr: pgs.mr * CM, cols: pgs.cols, ...(pgs.land ? { w: s.h, h: s.w } : { w: s.w, h: s.h }) });
          close();
        }}>ОК</Btn></>}>
          <div className="grid grid-cols-2 gap-x-3">{num('mt', 'Верхнее поле, см')}{num('mb', 'Нижнее поле, см')}{num('ml', 'Левое поле, см')}{num('mr', 'Правое поле, см')}</div>
          <div className="grid grid-cols-3 gap-x-3">
            <Field label="Размер бумаги"><select className="inp" value={pgs.size} onChange={(e) => setPgs({ ...pgs, size: e.target.value })}>{Object.keys(PAGE_SIZES).map((k) => <option key={k}>{k}</option>)}</select></Field>
            <Field label="Ориентация"><select className="inp" value={pgs.land ? 'l' : 'p'} onChange={(e) => setPgs({ ...pgs, land: e.target.value === 'l' })}><option value="p">Книжная</option><option value="l">Альбомная</option></select></Field>
            <Field label="Столбцов"><select className="inp" value={pgs.cols} onChange={(e) => setPgs({ ...pgs, cols: Number(e.target.value) })}><option>1</option><option>2</option><option>3</option></select></Field>
          </div>
        </Dialog>
      );
    }
    case 'paragraph': {
      const fs = ed.formatState();
      if (!init) { setInit(true); setPr({ align: fs.align, l: fs.indL / CM, r: fs.indR / CM, first: (fs.para.ind?.first ?? 0) / CM, before: fs.before, after: fs.after, line: fs.line }); }
      const n = (k: 'l' | 'r' | 'first' | 'before' | 'after' | 'line', l: string, step = 0.1) => <Field label={l}><input type="number" step={step} className="inp" value={Number((pr[k] as number).toFixed(2))} onChange={(e) => setPr({ ...pr, [k]: Number(e.target.value) })} /></Field>;
      return (
        <Dialog title="Абзац" width={440} onClose={close} footer={<><Btn onClick={close}>Отмена</Btn><Btn p onClick={() => {
          ed.paraDialog({ align: pr.align as 'left', l: pr.l * CM, r: pr.r * CM, first: pr.first * CM, before: pr.before, after: pr.after, line: pr.line });
          close();
        }}>ОК</Btn></>}>
          <Field label="Выравнивание"><select className="inp" value={pr.align} onChange={(e) => setPr({ ...pr, align: e.target.value })}><option value="left">По левому краю</option><option value="center">По центру</option><option value="right">По правому краю</option><option value="justify">По ширине</option></select></Field>
          <div className="grid grid-cols-3 gap-x-3">{n('l', 'Слева, см')}{n('r', 'Справа, см')}{n('first', 'Первая строка (− выступ), см')}{n('before', 'Перед, пт', 1)}{n('after', 'После, пт', 1)}{n('line', 'Множитель интервала', 0.05)}</div>
        </Dialog>
      );
    }
    case 'smartart': return <SmartGallery onClose={close} />;
    case 'smarted': return <SmartEditor onClose={close} />;
    case 'spelling': return <Spelling close={close} />;
    case 'stats': return <Stats close={close} />;
    case 'readability': return <Readability close={close} />;
    case 'translate':
      return <Dialog title="Перевод" onClose={close}><p>Для перевода требуется онлайн-сервис (например, Microsoft Translator), а AuraWord работает автономно и не передаёт содержимое документов по сети. Функция недоступна; в матрице функций она отмечена как «Нет» (P4, требует серверной части).</p></Dialog>;
    case 'addins':
      return <Dialog title="Надстройки" onClose={close}><p>Модель расширений (Office.js) не реализована. Это пункт P4 в плане разработки.</p></Dialog>;
    case 'meeting':
      return <Dialog title="Встреча" onClose={close}><p>Видеовстречи и совместная работа требуют серверной инфраструктуры (сигнальный сервер, хранилище). В автономном приложении эта функция отсутствует.</p></Dialog>;
    case 'share':
      return <Dialog title="Совместная работа" onClose={close}><p>Одновременное редактирование и облачная синхронизация требуют сервера и не реализованы. Для обмена используйте «Скачать копию (DOCX)» — файл открывается в Microsoft Word.</p></Dialog>;
    case 'help':
      return (
        <Dialog title="Справка: сочетания клавиш" width={560} onClose={close}>
          <table className="w-full text-[13px]"><tbody>
            {[['Ctrl+B / I / U', 'Полужирный / курсив / подчёркивание'], ['Ctrl+Z / Y', 'Отменить / вернуть'], ['Ctrl+C / X / V', 'Копировать / вырезать / вставить'], ['Ctrl+A', 'Выделить всё'], ['Ctrl+F / H', 'Найти / заменить'],
              ['Ctrl+S / O / N / P', 'Сохранить / открыть / создать / печать'], ['Ctrl+L / E / R / J', 'Выравнивание'], ['Ctrl+K', 'Ссылка'], ['Ctrl+Enter', 'Разрыв страницы'], ['Ctrl+Shift+L', 'Маркированный список'],
              ['Ctrl+] / Ctrl+[', 'Увеличить / уменьшить размер шрифта'], ['Tab / Shift+Tab', 'Уровень списка, переход по ячейкам таблицы'], ['Ctrl+колесо', 'Масштаб'], ['Ctrl+клик', 'Перейти по ссылке'], ['Alt+Ы (Alt+Q)', 'Поиск команд']].map(([k, v]) => <tr key={k} className="border-b"><td className="py-1.5 pr-4 font-mono text-[12px] whitespace-nowrap">{k}</td><td>{v}</td></tr>)}
          </tbody></table>
        </Dialog>
      );
    case 'support': return <Dialog title="Обращение в службу поддержки" onClose={close}><p>AuraWord — автономное приложение без серверной части. Чтобы сообщить о проблеме, приложите DOCX-файл, на котором она воспроизводится, к задаче в репозитории проекта.</p></Dialog>;
    case 'feedback': return <Dialog title="Отзывы и предложения" onClose={close}><p>Предложения принимаются в репозитории проекта (Issues). Список известных ограничений — в файле AURAWORD_FEATURE_MATRIX.md.</p></Dialog>;
    case 'a11y':
      return (
        <Dialog title="Специальные возможности" onClose={close}>
          <p className="mb-2">Доступны: полная работа с клавиатуры (поле ввода поддерживает экранные клавиатуры и IME), масштаб до 400%, режим «Иммерсивное средство чтения» с озвучиванием текста.</p>
          <div className="flex gap-2"><Btn onClick={() => { set({ view: 'read' }); close(); }}>Открыть средство чтения</Btn><Btn onClick={() => { set({ zoom: 150 }); close(); }}>Масштаб 150%</Btn></div>
        </Dialog>
      );
    case 'whatsnew':
      return <Dialog title="Новые возможности" onClose={close}><ul className="list-disc pl-5 space-y-1"><li>Собственный движок документа и постраничная вёрстка (колонки, сноски, таблицы, повтор заголовка таблицы).</li><li>Открытие и сохранение DOCX, экспорт HTML/TXT, печать/PDF.</li><li>Отслеживание изменений, примечания, оглавление, закладки.</li><li>Автовосстановление после сбоя.</li></ul></Dialog>;
    case 'about':
      return (
        <Dialog title="AuraWord" onClose={close}>
          <div className="flex items-center gap-3 mb-3"><Logo size={48} /><div><div className="font-semibold text-[16px]">AuraWord 0.1</div><div className="text-[#616161]">Текстовый процессор с собственным движком документа</div></div></div>
          <p>Лицензия не требуется. Документы остаются на вашем компьютере. Это веб-сборка (Vite + React); упаковка в Windows-приложение описана в AURAWORD_ARCHITECTURE_DECISION.md.</p>
        </Dialog>
      );
    case 'settings':
      return (
        <Dialog title="Параметры" onClose={close} footer={<><Btn onClick={close}>Отмена</Btn><Btn p onClick={() => { ed.author = st.author || 'Пользователь'; dictation.setLang(st.lang as DictLang); ed.setSel(ed.sel); close(); }}>Сохранить</Btn></>}>
          <Field label="Имя автора (для примечаний и исправлений)"><input className="inp" value={st.author} onChange={(e) => setSt({ ...st, author: e.target.value })} /></Field>
          <Field label="Язык диктовки"><select className="inp" value={st.lang} onChange={(e) => setSt({ ...st, lang: e.target.value })}>{DICT_LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></Field>
          <p className="text-[12px] text-[#616161]">Автосохранение копии для восстановления после сбоя включено (каждые 5 секунд при наличии изменений).</p>
        </Dialog>
      );
    case 'props':
      return (
        <Dialog title="Свойства документа" onClose={close}>
          <Field label="Название"><input className="inp" value={t1 || ed.doc.props.title} onChange={(e) => { setT1(e.target.value); ed.setProps({ title: e.target.value }); }} /></Field>
          <p className="text-[12px] text-[#616161]">Автор: {ed.doc.props.author}<br />Создан: {new Date(ed.doc.props.created).toLocaleString('ru-RU')}<br />Изменён: {new Date(ed.doc.props.modified).toLocaleString('ru-RU')}</p>
        </Dialog>
      );
    case 'confirm': {
      const data = d.data as { action: () => void; saveThen?: boolean };
      return (
        <Dialog title="Несохранённые изменения" onClose={close} footer={<><Btn onClick={close}>Отмена</Btn><Btn onClick={() => { close(); data.action(); }}>Не сохранять</Btn><Btn p onClick={async () => { close(); await act.saveAndThen(data.action); }}>Сохранить</Btn></>}>
          <p>В документе «{ed.fileName}» есть несохранённые изменения. Сохранить их перед продолжением?</p>
        </Dialog>
      );
    }
    case 'recovery': {
      const r = d.data as Recovery;
      return (
        <Dialog title="Восстановление документа" onClose={close} footer={<><Btn onClick={() => { close(); act.discardRecovery(); }}>Отбросить</Btn><Btn p onClick={() => { close(); act.applyRecovery(r); }}>Восстановить</Btn></>}>
          <p>Найден несохранённый документ «{r.name}» от {new Date(r.time).toLocaleString('ru-RU')} (приложение было закрыто без сохранения). Восстановить его?</p>
        </Dialog>
      );
    }
    case 'openreport': {
      const w = d.data as string[];
      return <Dialog title="Документ открыт с ограничениями" onClose={close}><p className="mb-2">Часть элементов исходного файла пока не поддерживается и при сохранении будет потеряна:</p><ul className="list-disc pl-5">{w.map((x, i) => <li key={i}>{x}</li>)}</ul></Dialog>;
    }
    default: {
      void plen; void findPara;
      return null;
    }
  }
}
