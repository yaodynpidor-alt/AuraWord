import {
  AddCircle20Regular, FolderOpen20Regular, Share20Regular, Copy20Regular, ArrowExport20Regular, Print20Regular, Rename20Regular, Info20Regular,
  Save20Regular, Dismiss20Regular, CloudCheckmark20Regular, CloudArrowUp20Regular, DocumentText20Regular, Globe20Regular, DocumentPdf20Regular,
  DocumentAdd20Regular, DataBarVertical20Regular, TextWordCount20Regular,
} from '@fluentui/react-icons';
import { useApp } from '@/app/ctx';
import { makeDemo, makeLarge } from '@/app/sample';
import { MenuItem, Popup, Sep, SubMenu } from './primitives';

/** «Файл» — dropdown menu in the style of the reference (status line, grouped commands with icons and submenus). */
export function FileMenu({ anchor, onClose }: { anchor: HTMLElement | null; onClose: () => void }) {
  const { ed, act, dialog } = useApp();
  const c = onClose;
  const guarded = (go: () => void) => () => { c(); if (ed.dirty) dialog('confirm', { action: go }); else go(); };
  return (
    <Popup anchor={anchor} onClose={onClose} className="!min-w-[256px] !p-0 overflow-visible">
      <div className="flex items-center gap-2 h-[36px] px-3 bg-[#e8f4ef] text-[12px] font-semibold rounded-t-[7px]" title={ed.dirty ? 'Изменения копируются для восстановления каждые 5 секунд; сохраните файл (Ctrl+S)' : 'Все изменения сохранены'}>
        {ed.dirty ? <CloudArrowUp20Regular style={{ color: '#616161' }} /> : <CloudCheckmark20Regular style={{ color: '#107c10' }} />}
        <span className="truncate">{ed.dirty ? 'Есть несохранённые изменения' : 'Все изменения сохранены'}</span>
      </div>
      <div className="p-1">
        <SubMenu label="Создать" icon={<AddCircle20Regular style={{ color: '#107c10' }} />} onParentClose={c}>
          {(cc) => (<>
            <MenuItem icon={<DocumentAdd20Regular />} hint="Ctrl+N" onClick={() => { cc(); act.newDoc(); }}>Новый документ</MenuItem>
            <MenuItem icon={<DocumentText20Regular />} onClick={() => { cc(); guarded(() => ed.load(makeDemo(), 'Демо'))(); }}>Демонстрационный документ</MenuItem>
            <MenuItem icon={<DataBarVertical20Regular />} onClick={() => { cc(); guarded(() => ed.load(makeLarge(200), 'Тест 200 страниц'))(); }}>Большой тестовый документ (≈200 стр.)</MenuItem>
          </>)}
        </SubMenu>
        <SubMenu label="Открыть" icon={<FolderOpen20Regular style={{ color: '#c98f00' }} />} onParentClose={c}>
          {(cc) => <MenuItem icon={<FolderOpen20Regular />} hint="Ctrl+O" onClick={() => { cc(); act.open(); }}>Обзор… (DOCX, TXT, HTML)</MenuItem>}
        </SubMenu>
        <MenuItem icon={<Save20Regular style={{ color: '#185abd' }} />} hint="Ctrl+S" onClick={() => { c(); act.save(); }}>Сохранить</MenuItem>
        <Sep />
        <SubMenu label="Общий доступ" icon={<Share20Regular style={{ color: '#185abd' }} />} onParentClose={c}>
          {(cc) => (<>
            <MenuItem icon={<Copy20Regular />} onClick={() => { cc(); act.saveAs('docx'); }}>Отправить копию (DOCX)</MenuItem>
            <MenuItem icon={<Print20Regular />} onClick={() => { cc(); act.print(); }}>Печать / сохранить в PDF</MenuItem>
            <MenuItem icon={<Share20Regular />} onClick={() => { cc(); dialog('share'); }}>Совместная работа…</MenuItem>
          </>)}
        </SubMenu>
        <SubMenu label="Создать копию" icon={<Copy20Regular />} onParentClose={c}>
          {(cc) => (<>
            <MenuItem icon={<DocumentText20Regular />} onClick={() => { cc(); act.saveAs('docx'); }}>Сохранить как DOCX…</MenuItem>
            <MenuItem icon={<DocumentText20Regular />} onClick={() => { cc(); act.saveAs('txt'); }}>Сохранить как TXT…</MenuItem>
            <MenuItem icon={<Globe20Regular />} onClick={() => { cc(); act.saveAs('html'); }}>Сохранить как HTML…</MenuItem>
          </>)}
        </SubMenu>
        <SubMenu label="Экспорт" icon={<ArrowExport20Regular />} onParentClose={c}>
          {(cc) => (<>
            <MenuItem icon={<DocumentPdf20Regular style={{ color: '#d13438' }} />} onClick={() => { cc(); act.print(); }}>PDF (через печать)</MenuItem>
            <MenuItem icon={<Globe20Regular />} onClick={() => { cc(); act.saveAs('html'); }}>Веб-страница (HTML)</MenuItem>
            <MenuItem icon={<DocumentText20Regular />} onClick={() => { cc(); act.saveAs('txt'); }}>Обычный текст (TXT)</MenuItem>
          </>)}
        </SubMenu>
        <MenuItem icon={<Print20Regular style={{ color: '#0f548c' }} />} hint="Ctrl+P" onClick={() => { c(); act.print(); }}>Печать</MenuItem>
        <Sep />
        <MenuItem icon={<Rename20Regular style={{ color: '#0f6cbd' }} />} onClick={() => { c(); window.dispatchEvent(new Event('aw:rename')); }}>Переименовать</MenuItem>
        <MenuItem icon={<Dismiss20Regular style={{ color: '#d13438' }} />} onClick={() => { c(); act.close(); }}>Закрыть документ</MenuItem>
        <SubMenu label="Сведения" icon={<Info20Regular />} onParentClose={c}>
          {(cc) => (<>
            <MenuItem icon={<Info20Regular />} onClick={() => { cc(); dialog('props'); }}>Свойства документа…</MenuItem>
            <MenuItem icon={<TextWordCount20Regular />} onClick={() => { cc(); dialog('stats'); }}>Статистика…</MenuItem>
            <MenuItem icon={<Info20Regular />} onClick={() => { cc(); dialog('about'); }}>О программе AuraWord</MenuItem>
          </>)}
        </SubMenu>
      </div>
    </Popup>
  );
}
