import { useState } from 'react';
import { ArrowLeftRegular, DocumentAddRegular, FolderOpenRegular, SaveRegular, SaveCopyRegular, PrintRegular, InfoRegular, DismissRegular, DocumentTextRegular, GlobeRegular } from '@fluentui/react-icons';
import { useApp } from '@/app/ctx';
import { docStats } from '@/engine/doc';
import { makeDemo, makeLarge } from '@/app/sample';
import { cn } from '@/utils/cn';

type Page = 'new' | 'open' | 'save' | 'saveas' | 'print' | 'info';

export function Backstage() {
  const { ed, set, act, dialog, layout } = useApp();
  const [page, setPage] = useState<Page>('new');
  const close = () => set({ dialog: null });
  const nav: [Page, string, React.ReactNode][] = [
    ['new', 'Создать', <DocumentAddRegular />], ['open', 'Открыть', <FolderOpenRegular />], ['save', 'Сохранить', <SaveRegular />],
    ['saveas', 'Сохранить как', <SaveCopyRegular />], ['print', 'Печать', <PrintRegular />], ['info', 'Сведения', <InfoRegular />],
  ];
  const Tile = ({ icon, title, sub, onClick }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void }) => (
    <button onClick={() => { close(); onClick(); }} className="flex items-center gap-4 w-[420px] p-4 rounded-lg border border-[#e0e0e0] bg-white hover:bg-[#f5f5f5] text-left">
      <span className="[&>svg]:w-8 [&>svg]:h-8 text-[#185abd]">{icon}</span>
      <span><span className="block text-[14px] font-semibold">{title}</span><span className="block text-[12px] text-[#616161]">{sub}</span></span>
    </button>
  );
  const st = docStats(ed.doc);
  return (
    <div className="fixed inset-0 z-[800] bg-[#f5f5f5] flex">
      <div className="w-[280px] bg-[#ebebeb] pt-3 flex flex-col">
        <button className="flex items-center gap-2 h-10 px-4 hover:bg-[#dcdcdc] text-[13px]" onClick={close}><ArrowLeftRegular style={{ width: 20, height: 20 }} />Назад к документу</button>
        <div className="mt-2">
          {nav.map(([id, label, icon]) => (
            <button key={id} onClick={() => setPage(id)} className={cn('flex items-center gap-3 h-11 w-full px-4 text-[14px] hover:bg-[#dcdcdc]', page === id && 'bg-white font-semibold')}>
              <span className="[&>svg]:w-5 [&>svg]:h-5">{icon}</span>{label}
            </button>
          ))}
          <button onClick={() => { close(); act.close(); }} className="flex items-center gap-3 h-11 w-full px-4 text-[14px] hover:bg-[#dcdcdc]"><span className="[&>svg]:w-5 [&>svg]:h-5"><DismissRegular /></span>Закрыть</button>
        </div>
      </div>
      <div className="flex-1 p-10 overflow-auto thin">
        <h1 className="text-[28px] font-semibold mb-6">{nav.find((n) => n[0] === page)![1]}</h1>
        <div className="flex flex-col gap-3">
          {page === 'new' && (
            <>
              <Tile icon={<DocumentAddRegular />} title="Новый документ" sub="Пустой документ A4" onClick={act.newDoc} />
              <Tile icon={<DocumentTextRegular />} title="Демонстрационный документ" sub="Заголовки, списки, таблица, фигура" onClick={() => { const go = () => ed.load(makeDemo(), 'Демо'); if (ed.dirty) dialog('confirm', { action: go }); else go(); }} />
              <Tile icon={<DocumentTextRegular />} title="Большой тестовый документ (≈200 страниц)" sub="Для проверки пагинации и производительности" onClick={() => { const go = () => ed.load(makeLarge(200), 'Тест 200 страниц'); if (ed.dirty) dialog('confirm', { action: go }); else go(); }} />
            </>
          )}
          {page === 'open' && <Tile icon={<FolderOpenRegular />} title="Обзор…" sub="Открыть DOCX, TXT или HTML с компьютера" onClick={act.open} />}
          {page === 'save' && <Tile icon={<SaveRegular />} title="Сохранить" sub={ed.fileHandle ? `Запись в «${ed.fileName}»` : 'Выбор места сохранения (DOCX)'} onClick={act.save} />}
          {page === 'saveas' && (
            <>
              <Tile icon={<SaveCopyRegular />} title="Документ Word (.docx)" sub="Основной формат" onClick={() => act.saveAs('docx')} />
              <Tile icon={<DocumentTextRegular />} title="Обычный текст (.txt)" sub="Без форматирования" onClick={() => act.saveAs('txt')} />
              <Tile icon={<GlobeRegular />} title="Веб-страница (.html)" sub="Форматирование сохраняется как HTML" onClick={() => act.saveAs('html')} />
            </>
          )}
          {page === 'print' && <Tile icon={<PrintRegular />} title="Печать / сохранить как PDF" sub="Откроется системный диалог печати: выберите «Сохранить как PDF»" onClick={act.print} />}
          {page === 'info' && (
            <div className="bg-white rounded-lg border border-[#e0e0e0] p-5 w-[520px] text-[13px] leading-7">
              <div><b>Файл:</b> {ed.fileName}</div>
              <div><b>Автор:</b> {ed.doc.props.author}</div>
              <div><b>Страниц:</b> {layout.pages.length} · <b>слов:</b> {st.words} · <b>знаков:</b> {st.chars}</div>
              <div><b>Изменён:</b> {new Date(ed.doc.props.modified).toLocaleString('ru-RU')}</div>
              <div><b>Состояние:</b> {ed.dirty ? 'есть несохранённые изменения' : 'сохранён'}</div>
              <button className="btn mt-3" onClick={() => { close(); dialog('props'); }}>Свойства документа…</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
