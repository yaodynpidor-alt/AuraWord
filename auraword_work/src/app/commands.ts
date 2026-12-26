// Central command system: every ribbon/QAT/menu/shortcut action goes through this registry.
import { getState, setState, toast, updateSettings } from './store';
import type { AppState } from './store';
import * as E from './editor';
import * as O from './ops';
import * as D from './doc';
import { THEMES, defaultStyles } from '../model/styles';
import { esc } from '../model/types';
import type { StyleDef } from '../model/types';

export interface Command {
  id: string; title: string; desc: string; cat: string; key?: string;
  enabled?: (s: AppState) => boolean; active?: (s: AppState) => 0 | 1 | 2 | boolean; run: (arg?: any) => void | Promise<void>;
  status: 'implemented' | 'partial' | 'unsupported'; reason?: string;
}
export const registry: Record<string, Command> = {};
const dlg = (id: string, props?: any) => setState({ dialog: { id, props } });
function C(id: string, title: string, cat: string, run: (arg?: any) => void | Promise<void>, o: Partial<Command> = {}) {
  registry[id] = { id, title, desc: o.desc || title, cat, run, status: 'implemented', ...o };
}
function NA(id: string, title: string, cat: string, reason: string, status: 'unsupported' | 'partial' = 'unsupported') { registry[id] = { id, title, desc: title, cat, run: () => toast(`«${title}» недоступно: ${reason}`, 'info'), status, reason, enabled: () => false }; }
const edit = (s: AppState) => s.protect !== 'readonly';
const tri = (k: 'b' | 'i' | 'u' | 'strike' | 'sub' | 'sup') => (s: AppState) => s.fmt[k];
const hasObj = (s: AppState) => !!s.selObj;
const KEY: Record<string, string> = E.SHORTCUTS;
const keyOf = (id: string) => Object.entries(KEY).find(([, v]) => v === id)?.[0]?.split('+').map((x) => (x.length === 1 ? x.toUpperCase() : x[0].toUpperCase() + x.slice(1))).join('+');
let recording: { name: string; steps: { id: string; arg?: any }[] } | null = null;
export const isRecording = () => recording;

export function mergeFieldMarkup(name: string): string {
  const safe = esc(name);
  return `<span class="fld mf" data-instr="MERGEFIELD ${safe}" contenteditable="false">«${safe}»</span>`;
}

// ---------- File ----------
C('new', 'New', 'File', () => D.newDocument(), { desc: 'Создать пустой документ' });
C('open', 'Open', 'File', () => D.openFile(), { desc: 'Открыть DOCX, TXT или HTML' });
C('save', 'Save', 'File', async () => { await D.saveDoc(false); }, { desc: 'Сохранить документ' });
C('saveAs', 'Save As', 'File', () => { setState({ backstage: 'saveas' }); }, { desc: 'Сохранить под другим именем/форматом' });
C('print', 'Print', 'File', () => setState({ backstage: 'print' }), { desc: 'Печать и предпросмотр' });
C('printNow', 'Print (system dialog)', 'File', () => D.printDoc());
C('close', 'Close', 'File', () => D.requestClose(), { desc: 'Закрыть документ' });
C('exit', 'Exit', 'File', () => { D.requestClose(); }, { desc: 'Закрыть текущий документ' });
C('exportPdf', 'Export to PDF', 'File', () => { toast('В диалоге печати выберите принтер «Сохранить как PDF»', 'info'); D.printDoc(); }, { desc: 'PDF формируется системной печатью браузера из постраничного представления', status: 'partial' });
C('exportTxt', 'Export as Text', 'File', () => D.exportAs('txt'));
C('exportHtml', 'Export as HTML', 'File', () => D.exportAs('html'));
C('exportDocx', 'Export as DOCX', 'File', () => D.exportAs('docx'));
C('backstage', 'File', 'File', (a) => setState({ backstage: a || 'home' }));
C('closeBackstage', 'Back', 'File', () => setState({ backstage: null }));
C('printPreview', 'Print Preview', 'File', () => dlg('printpreview'));
C('docInfo', 'Document Properties', 'File', () => setState({ backstage: 'info' }));
C('versions', 'Version History (local)', 'File', () => dlg('versions'), { desc: 'Локальная история версий (сохранения)' });
C('share', 'Share', 'File', () => dlg('share'), { desc: 'Экспорт и передача файла', status: 'partial' });
NA('cloudSync', 'Cloud sync / Co-authoring', 'File', 'требуется внешний сервис; такого сервиса в проекте нет');

// ---------- Edit / clipboard ----------
C('undo', 'Undo', 'Edit', () => E.doUndo(), { enabled: (s) => s.canUndo, desc: 'Отменить последнее действие' });
C('redo', 'Redo', 'Edit', () => E.doRedo(), { enabled: (s) => s.canRedo, desc: 'Повторить отменённое действие' });
C('cut', 'Cut', 'Clipboard', () => E.copySelection(true), { enabled: (s) => edit(s) && s.fmt.hasSel, desc: 'Вырезать выделенное в буфер обмена' });
C('copy', 'Copy', 'Clipboard', () => E.copySelection(false), { enabled: (s) => s.fmt.hasSel, desc: 'Копировать выделенное в буфер обмена' });
C('paste', 'Paste', 'Clipboard', () => E.pasteFromClipboard(getState().settings.pasteDefault === 'text' ? 'text' : getState().settings.pasteDefault === 'merge' ? 'merge' : 'source'), { enabled: edit });
C('pasteKeep', 'Keep Source Formatting', 'Clipboard', () => E.pasteFromClipboard('source'), { enabled: edit });
C('pasteMerge', 'Merge Formatting', 'Clipboard', () => E.pasteFromClipboard('merge'), { enabled: edit });
C('pasteText', 'Keep Text Only', 'Clipboard', () => E.pasteFromClipboard('text'), { enabled: edit });
C('pasteSpecial', 'Paste Special…', 'Clipboard', () => dlg('pastespecial'), { enabled: edit });
C('copyFormat', 'Format Painter', 'Clipboard', (a) => { const s = getState(); if (s.painter) E.stopPainter(); else E.startPainter(a === 'multi' ? 'multi' : 'once'); }, { desc: 'Скопировать форматирование (двойной щелчок — многократно, Esc — выключить)', active: (s) => !!s.painter });
C('selectAll', 'Select All', 'Editing', () => { E.focusEditor(); E.selectAll(); });
C('selectObjects', 'Select Objects', 'Editing', () => toast('Щёлкните по объекту, чтобы выбрать его', 'info'));

// ---------- Font ----------
C('bold', 'Bold', 'Font', () => E.toggleFmt('bold'), { active: tri('b'), enabled: edit, desc: 'Сделать выделенный текст полужирным' });
C('italic', 'Italic', 'Font', () => E.toggleFmt('italic'), { active: tri('i'), enabled: edit, desc: 'Применить курсив' });
C('underline', 'Underline', 'Font', () => E.toggleFmt('underline'), { active: tri('u'), enabled: edit, desc: 'Подчеркнуть текст' });
C('underlineStyle', 'Underline Style', 'Font', (a) => E.setUnderlineStyle(a), { enabled: edit });
C('strike', 'Strikethrough', 'Font', () => E.toggleFmt('strikeThrough'), { active: tri('strike'), enabled: edit });
C('subscript', 'Subscript', 'Font', () => E.toggleFmt('subscript'), { active: tri('sub'), enabled: edit });
C('superscript', 'Superscript', 'Font', () => E.toggleFmt('superscript'), { active: tri('sup'), enabled: edit });
C('fontGrow', 'Increase Font Size', 'Font', () => E.stepFontSize(1), { enabled: edit });
C('fontShrink', 'Decrease Font Size', 'Font', () => E.stepFontSize(-1), { enabled: edit });
C('fontName', 'Font', 'Font', (a) => E.setFont(a), { enabled: edit });
C('fontSize', 'Font Size', 'Font', (a) => E.setFontSize(+a), { enabled: edit });
C('fontColor', 'Font Color', 'Font', (a) => E.setColor(a || getState().settings.recentColors[0] || '#FF0000'), { enabled: edit });
C('highlight', 'Text Highlight Color', 'Font', (a) => E.setHighlight(a === undefined ? '#FFFF00' : a), { enabled: edit });
C('clearFormat', 'Clear All Formatting', 'Font', () => E.clearFormatting(), { enabled: edit });
C('changeCase', 'Change Case', 'Font', (a) => E.changeCase(a || 'upper'), { enabled: edit });
C('allCaps', 'All Caps', 'Font', () => E.applyInline({ 'text-transform': 'uppercase' }), { enabled: edit });
C('smallCaps', 'Small Caps', 'Font', () => E.applyInline({ 'font-variant': 'small-caps' }), { enabled: edit });
C('textEffect', 'Text Effects and Typography', 'Font', (a) => E.applyInline(a === 'shadow' ? { 'text-shadow': '1px 1px 2px rgba(0,0,0,.5)' } : a === 'outline' ? { '-webkit-text-stroke': '0.6px currentColor' } : a === 'glow' ? { 'text-shadow': '0 0 6px #5B9BD5' } : { 'text-shadow': 'none', '-webkit-text-stroke': '0' }), { enabled: edit, desc: 'Тени, контур, свечение (только экран/печать; в DOCX не сохраняется)', status: 'partial' });
C('fontDialog', 'Font…', 'Font', () => dlg('font'), { key: 'Ctrl+D' });
C('charStyle', 'Character Style', 'Styles', (a) => E.applyCharStyle(a), { enabled: edit });

// ---------- Paragraph ----------
C('alignLeft', 'Align Left', 'Paragraph', () => E.setAlign('left'), { active: (s) => s.fmt.align === 'left', enabled: edit });
C('alignCenter', 'Center', 'Paragraph', () => E.setAlign('center'), { active: (s) => s.fmt.align === 'center', enabled: edit });
C('alignRight', 'Align Right', 'Paragraph', () => E.setAlign('right'), { active: (s) => s.fmt.align === 'right', enabled: edit });
C('alignJustify', 'Justify', 'Paragraph', () => E.setAlign('justify'), { active: (s) => s.fmt.align === 'justify', enabled: edit });
C('bullets', 'Bullets', 'Paragraph', (a) => E.setList('ul', a), { active: (s) => s.fmt.list === 'ul', enabled: edit });
C('numbering', 'Numbering', 'Paragraph', (a) => E.setList('ol', a), { active: (s) => s.fmt.list === 'ol', enabled: edit });
C('multilevel', 'Multilevel List', 'Paragraph', (a) => E.setList('ol', undefined, a || ['decimal', 'lower-alpha', 'lower-roman']), { enabled: edit });
C('indentMore', 'Increase Indent', 'Paragraph', () => E.changeIndent(1), { enabled: edit });
C('indentLess', 'Decrease Indent', 'Paragraph', () => E.changeIndent(-1), { enabled: edit });
C('sortParas', 'Sort', 'Paragraph', (a) => E.sortParagraphs(a === 'desc'), { enabled: edit });
C('toggleMarks', 'Show/Hide ¶', 'Paragraph', () => setState({ marks: !getState().marks }), { active: (s) => s.marks, desc: 'Показать знаки абзацев и скрытые символы форматирования' });
C('lineSpacing', 'Line and Paragraph Spacing', 'Paragraph', (a) => E.setSpacing(typeof a === 'number' ? { line: a, lineRule: 'auto' } : a), { enabled: edit });
C('line1', 'Single spacing', 'Paragraph', () => E.setSpacing({ line: 1, lineRule: 'auto' }), { enabled: edit });
C('line15', '1.5 lines', 'Paragraph', () => E.setSpacing({ line: 1.5, lineRule: 'auto' }), { enabled: edit });
C('line2', 'Double spacing', 'Paragraph', () => E.setSpacing({ line: 2, lineRule: 'auto' }), { enabled: edit });
C('spaceBefore', 'Space Before', 'Paragraph', (a) => E.setSpacing({ before: +a }), { enabled: edit });
C('spaceAfter', 'Space After', 'Paragraph', (a) => E.setSpacing({ after: +a }), { enabled: edit });
C('indentLeft', 'Indent Left', 'Paragraph', (a) => E.setSpacing({ left: Math.round(+a * 96 / 2.54) }), { enabled: edit });
C('indentRight', 'Indent Right', 'Paragraph', (a) => E.setSpacing({ right: Math.round(+a * 96 / 2.54) }), { enabled: edit });
C('shading', 'Shading', 'Paragraph', (a) => E.setShading(a ?? '#FFFF00'), { enabled: edit });
C('borders', 'Borders', 'Paragraph', (a) => { if (getState().fmt.inTable && a && a !== 'none-par') O.setTableBorders(a === 'none' ? 'none' : a === 'outside' ? 'box' : a === 'inside' ? 'inside' : 'all'); else E.setParaBorder(a === 'none' ? 'none' : a === 'outside' || a === 'box' ? 'box' : a || 'bottom'); }, { enabled: edit });
C('paraDialog', 'Paragraph…', 'Paragraph', () => dlg('paragraph'));

// ---------- Styles ----------
export function applyStyleCmd(id: string) { const st = getState().styles.find((s) => s.id === id); if (!st) { toast('Стиль не найден: ' + id, 'err'); return; } if (st.type === 'character') E.applyCharStyle(id); else E.applyParaStyle(id); }
C('applyStyle', 'Apply Style', 'Styles', (a) => applyStyleCmd(a), { enabled: edit });
C('newStyle', 'New Style…', 'Styles', () => dlg('style', { mode: 'new' }));
C('modifyStyle', 'Modify Style…', 'Styles', (a) => dlg('style', { mode: 'modify', id: a || getState().fmt.style }));
C('manageStyles', 'Manage Styles', 'Styles', () => dlg('managestyles'));
C('updateStyle', 'Update Style to Match Selection', 'Styles', () => {
  const f = getState().fmt; const id = f.style; const styles = getState().styles.map((s) => (s.id === id ? { ...s, rp: { ...s.rp, font: f.font || s.rp.font, size: parseFloat(f.size) || s.rp.size, b: f.b === 1, i: f.i === 1, color: f.color && f.color.startsWith('rgb') ? rgbHex(f.color) : s.rp.color }, pp: { ...s.pp, align: f.align as any, before: f.before, after: f.after, left: f.left, first: f.first } } : s)); setStyles(styles); toast(`Стиль «${id}» обновлён по образцу выделения`, 'ok');
}, { enabled: edit });
const rgbHex = (c: string) => { const m = c.match(/\d+/g); return m ? '#' + m.slice(0, 3).map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase() : c; };
export function setStyles(styles: StyleDef[]) { E.pushUndo(); setState({ styles }); E.setStyleSheet(styles); E.commit(); }

// ---------- Editing ----------
C('find', 'Find', 'Editing', () => { setState({ navPane: true, navTab: 'results' }); setTimeout(() => document.getElementById('nav-search')?.focus(), 50); }, { desc: 'Найти текст в документе' });
C('replace', 'Replace', 'Editing', () => dlg('find', { replace: true }), { desc: 'Найти и заменить текст' });
C('findAdvanced', 'Advanced Find', 'Editing', () => dlg('find'));
C('goto', 'Go To', 'Editing', () => dlg('goto'));

// ---------- Insert ----------
C('coverPage', 'Cover Page', 'Pages', (a) => O.insertCoverPage(a || 0), { enabled: edit });
C('blankPage', 'Blank Page', 'Pages', () => O.insertBlankPage(), { enabled: edit });
C('pageBreak', 'Page Break', 'Pages', () => O.insertPageBreak(), { enabled: edit, desc: 'Начать новую страницу' });
C('insertTable', 'Insert Table', 'Tables', (a) => (a ? O.insertTable(a.r, a.c) : dlg('inserttable')), { enabled: edit });
C('drawTable', 'Draw Table', 'Tables', () => dlg('inserttable'), { desc: 'Вставка таблицы через диалог (рисование мышью не реализовано)', status: 'partial' });
C('convertTable', 'Convert Text to Table', 'Tables', () => dlg('converttable'), { enabled: edit });
C('quickTable', 'Quick Tables', 'Tables', (a) => { if (a === 'calendar') { O.insertTable(6, 7); setTimeout(() => ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].forEach((d, i) => { const t = E.ed.root!.querySelector<HTMLElement>('table.tbl:has(.sel-none)'); void t; void d; void i; }), 0); } else if (a === 'matrix') O.insertTable(3, 3); else O.insertTable(4, 3); }, { enabled: edit });
C('pictureFile', 'Pictures from this device', 'Illustrations', () => O.pickImage(), { enabled: edit });
NA('onlinePictures', 'Online Pictures', 'Illustrations', 'нет подключённого источника изображений (Cloud Dependent)');
C('shape', 'Shapes', 'Illustrations', (a) => O.insertShape(a || 'rect'), { enabled: edit });
C('smartart', 'SmartArt', 'Illustrations', (a) => O.insertSmartArt(a || 'list'), { enabled: edit, status: 'partial', desc: 'Структурированная схема (не формат Office SmartArt; в DOCX — рисунок + данные)' });
C('chart', 'Chart', 'Illustrations', (a) => O.insertChart(a || 'column'), { enabled: edit, desc: 'Диаграмма с редактируемыми данными' });
C('screenshot', 'Screenshot', 'Illustrations', async () => { try { const st = await (navigator.mediaDevices as any).getDisplayMedia({ video: true }); const v = document.createElement('video'); v.srcObject = st; await v.play(); const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d')!.drawImage(v, 0, 0); st.getTracks().forEach((t: MediaStreamTrack) => t.stop()); const w = Math.min(560, c.width); O.insertImage(c.toDataURL('image/png'), w, Math.round((c.height * w) / c.width), 'Screenshot'); } catch (e: any) { toast('Снимок экрана не выполнен: ' + (e?.message || 'доступ отклонён'), 'err'); } }, { enabled: edit, desc: 'Захват экрана средствами браузера' });
C('icons', 'Icons', 'Illustrations', () => dlg('symbol', { tab: 'icons' }), { enabled: edit, status: 'partial', desc: 'Набор символов-значков (Unicode)' });
C('link', 'Link', 'Links', () => dlg('hyperlink'), { enabled: edit, key: 'Ctrl+K' });
C('unlink', 'Remove Link', 'Links', () => O.removeLink(), { enabled: edit });
C('bookmark', 'Bookmark', 'Links', () => dlg('bookmark'), { enabled: edit });
C('crossRef', 'Cross-reference', 'Links', () => dlg('crossref'), { enabled: edit, status: 'partial', desc: 'Перекрёстная ссылка как внутренняя гиперссылка на закладку' });
C('newComment', 'New Comment', 'Comments', () => { setState({ commentsPane: true }); setTimeout(() => document.getElementById('new-comment-text')?.focus(), 60); const r = E.currentRange(); if (!r) toast('Поместите курсор в документ и повторите', 'info'); }, { desc: 'Добавить комментарий к выделенному фрагменту', key: 'Ctrl+Alt+M' });
C('header', 'Header', 'Header & Footer', (a) => { if (typeof a === 'number') O.applyHFTemplate('header', a); else O.enterHF('header'); });
C('footer', 'Footer', 'Header & Footer', (a) => { if (typeof a === 'number') O.applyHFTemplate('footer', a); else O.enterHF('footer'); });
C('editHeader', 'Edit Header', 'Header & Footer', () => O.enterHF('header'));
C('editFooter', 'Edit Footer', 'Header & Footer', () => O.enterHF('footer'));
C('removeHeader', 'Remove Header', 'Header & Footer', () => O.removeHF('header'));
C('removeFooter', 'Remove Footer', 'Header & Footer', () => O.removeHF('footer'));
C('pageNumber', 'Page Number', 'Header & Footer', (a) => O.insertPageNumber(a?.pos || 'bottom', a?.align || 'center', a?.fmt));
C('pageNumFormat', 'Format Page Numbers', 'Header & Footer', () => dlg('pagenumfmt'));
C('textBox', 'Text Box', 'Text', () => O.insertTextBox(), { enabled: edit });
C('wordArt', 'WordArt', 'Text', (a) => O.insertWordArt(a || 0, E.selRange()?.toString() || 'WordArt'), { enabled: edit });
C('dropCap', 'Drop Cap', 'Text', () => O.dropCap(), { enabled: edit });
C('dateTime', 'Date & Time', 'Text', () => dlg('datetime'), { enabled: edit });
C('signatureLine', 'Signature Line', 'Text', () => O.insertSignatureLine(), { enabled: edit, desc: 'Строка для подписи (текстовая; цифровая подпись не реализована)', status: 'partial' });
C('quickParts', 'Quick Parts', 'Text', (a) => dlg('quickparts', { mode: a }), { enabled: edit });
C('field', 'Field', 'Text', () => dlg('field'), { enabled: edit });
C('docProperty', 'Document Property', 'Text', (a) => O.insertField(a || 'TITLE'), { enabled: edit });
NA('objectOle', 'Object (OLE)', 'Text', 'OLE-объекты не поддерживаются браузерной платформой');
C('equation', 'Equation', 'Symbols', () => dlg('equation'), { enabled: edit });
C('eqTemplate', 'Equation Template', 'Symbols', (a) => { const o = E.ed.selObj; if (o?.dataset.obj === 'eq') O.updateSelObj((el) => { el.dataset.latex = (el.dataset.latex || '') + a; import('../model/math').then((m) => { el.innerHTML = m.latexToMathML(el.dataset.latex!); }); }); else O.insertEquation(a); }, { enabled: edit });
C('symbol', 'Symbol', 'Symbols', () => dlg('symbol'), { enabled: edit });
C('specialChars', 'Special Characters', 'Symbols', () => dlg('symbol', { tab: 'special' }), { enabled: edit });
C('insertText', 'Insert Text', 'Symbols', (a) => O.insertText(a), { enabled: edit });
C('contentControl', 'Content Control', 'Controls', (a) => O.insertContentControl(a), { enabled: edit, status: 'partial', desc: 'Элемент управления содержимым (хранится в DOM; в DOCX — как обычный текст)' });

// ---------- Draw ----------
C('drawTool', 'Draw Tool', 'Draw', (a) => setState({ drawTool: a }), { desc: 'Инструмент рисования' });
C('penColor', 'Pen Color', 'Draw', (a) => setState({ penColor: a }));
C('penSize', 'Pen Thickness', 'Draw', (a) => setState({ penSize: +a }));
NA('inkShape', 'Ink to Shape', 'Draw', 'распознавание фигур по штрихам не реализовано');
NA('inkMath', 'Ink to Math', 'Draw', 'распознавание формул не реализовано');
C('inkRuler', 'Ruler', 'Draw', () => setState({ ruler: !getState().ruler }), { active: (s) => s.ruler });
C('inkClear', 'Delete all ink', 'Draw', () => E.tx(() => E.ed.root!.querySelectorAll('.obj[data-obj="ink"]').forEach((x) => x.remove())));

// ---------- Design ----------
export function updateStyle(id: string, fn: (s: StyleDef) => StyleDef) { setStyles(getState().styles.map((s) => (s.id === id ? fn(s) : s))); }
C('theme', 'Themes', 'Design', (a) => { const t = THEMES[a]; if (!t) return; const styles = getState().styles.map((s) => { if (/^Heading\d$/.test(s.id) || s.id === 'Title') return { ...s, rp: { ...s.rp, font: t.heading, color: s.id === 'Title' ? s.rp.color : t.colors[+s.id.slice(7) % 2 === 0 ? 1 : 0] } }; if (s.id === 'Normal') return { ...s, rp: { ...s.rp, font: t.body } }; return s; }); setStyles(styles); toast(`Тема «${t.name}» применена к стилям документа`, 'ok'); }, { enabled: edit });
C('themeColors', 'Colors', 'Design', (a) => { const t = THEMES[a]; if (!t) return; setStyles(getState().styles.map((s) => (/^Heading\d$/.test(s.id) ? { ...s, rp: { ...s.rp, color: t.colors[+s.id.slice(7) % 3 === 0 ? 2 : +s.id.slice(7) % 2 === 0 ? 1 : 0] } } : s))); }, { enabled: edit });
C('themeFonts', 'Fonts', 'Design', (a) => { const t = THEMES[a]; if (!t) return; setStyles(getState().styles.map((s) => (/^Heading\d$/.test(s.id) || s.id === 'Title' ? { ...s, rp: { ...s.rp, font: t.heading } } : s.id === 'Normal' ? { ...s, rp: { ...s.rp, font: t.body } } : s))); }, { enabled: edit });
NA('themeEffects', 'Effects', 'Design', 'эффекты темы (DrawingML) не реализованы');
C('paraSpacingPreset', 'Paragraph Spacing', 'Design', (a) => { const P: Record<string, [number, number]> = { default: [8, 1.08], none: [0, 1], compact: [4, 1], tight: [6, 1.1], open: [10, 1.15], relaxed: [10, 1.5], double: [8, 2] }; const [after, line] = P[a] || P.default; updateStyle('Normal', (s) => ({ ...s, pp: { ...s.pp, after, line, lineRule: 'auto' } })); }, { enabled: edit });
C('styleSet', 'Document Formatting', 'Design', (a) => { const sets: Record<string, (s: StyleDef) => StyleDef> = { basic: (s) => s, lines: (s) => (s.id === 'Heading1' ? { ...s, pp: { ...s.pp, border: 'tb:#2F5496' } } : s), shaded: (s) => (s.id === 'Heading1' ? { ...s, rp: { ...s.rp, color: '#FFFFFF' }, pp: { ...s.pp, shade: '#2F5496', before: 12 } } : s), centered: (s) => (/^(Heading\d|Title)$/.test(s.id) ? { ...s, pp: { ...s.pp, align: 'center' } } : s), classic: (s) => (/^Heading\d$/.test(s.id) ? { ...s, rp: { ...s.rp, font: 'Times New Roman', color: '#000000', b: true } } : s.id === 'Normal' ? { ...s, rp: { ...s.rp, font: 'Times New Roman', size: 12 } } : s) }; const base = defaultStyles().map((s) => (sets[a] || sets.basic)(s)); setStyles(base); }, { enabled: edit });
C('watermark', 'Watermark', 'Design', (a) => (a === undefined ? dlg('watermark') : O.setWatermark(a)), { enabled: edit, status: 'partial', desc: 'Водяной знак (экран и печать; в DOCX не сохраняется)' });
C('pageColor', 'Page Color', 'Design', (a) => O.applyWordBackground(a ?? ''), { enabled: edit });
C('pageBorders', 'Page Borders', 'Design', (a) => (a === undefined ? dlg('pageborders') : O.setPageBorder(a)), { enabled: edit, status: 'partial', desc: 'Границы страницы (экран и печать; в DOCX не сохраняются)' });

// ---------- Layout ----------
C('margins', 'Margins', 'Page Setup', (a) => { const M: Record<string, number[]> = { normal: [96, 96, 96, 96], narrow: [48, 48, 48, 48], moderate: [96, 96, 72, 72], wide: [96, 96, 192, 192] }; const m = M[a]; if (m) O.setMargins(...(m as [number, number, number, number])); else dlg('pagesetup'); }, { enabled: edit });
C('pageDialog', 'Page Setup…', 'Page Setup', () => dlg('pagesetup'));
C('orientation', 'Orientation', 'Page Setup', (a) => O.setOrientation(a), { enabled: edit });
C('paperSize', 'Size', 'Page Setup', (a) => (a ? O.setPaper(a) : dlg('pagesetup')), { enabled: edit });
C('columns', 'Columns', 'Page Setup', (a) => O.pageSetup({ cols: +a || 1 }), { enabled: edit, status: 'partial', desc: 'Колонки (экранная вёрстка в колонки; постраничный перенос по колонкам не реализован)' });
C('sectionBreak', 'Section Break (Next Page)', 'Page Setup', () => O.insertSectionBreak(), { enabled: edit });
C('removeSectionBreak', 'Remove Section Break', 'Page Setup', () => O.removeSectionBreak(), { enabled: edit });
NA('columnBreak', 'Column Break', 'Page Setup', 'разрыв колонки не реализован');
C('lineNumbers', 'Line Numbers', 'Page Setup', () => { const s = E.currentSec(); if (s) O.pageSetup({ lnNum: !(s.dataset.lnnum === '1') }); }, { enabled: edit, status: 'partial', active: () => !!E.currentSec() && E.currentSec()!.dataset.lnnum === '1', desc: 'Нумерация строк (нумерация абзацев на экране; сохраняется в DOCX)' });
C('hyphenation', 'Hyphenation', 'Page Setup', () => updateSettings({ hyphenate: !getState().settings.hyphenate }), { active: (s) => s.settings.hyphenate });
C('position', 'Position', 'Arrange', (a) => O.setWrap(a || 'square-r'), { enabled: hasObj });
C('wrapText', 'Wrap Text', 'Arrange', (a) => O.setWrap(a), { enabled: hasObj });
C('bringForward', 'Bring Forward', 'Arrange', () => O.zOrder('forward'), { enabled: hasObj });
C('sendBackward', 'Send Backward', 'Arrange', () => O.zOrder('backward'), { enabled: hasObj });
C('bringFront', 'Bring to Front', 'Arrange', () => O.zOrder('front'), { enabled: hasObj });
C('sendBack', 'Send to Back', 'Arrange', () => O.zOrder('back'), { enabled: hasObj });
C('selectionPane', 'Selection Pane', 'Arrange', () => setState({ selPane: !getState().selPane }), { active: (s) => s.selPane });
C('alignObj', 'Align', 'Arrange', (a) => O.alignObj(a), { enabled: hasObj });
NA('group', 'Group', 'Arrange', 'группировка объектов не реализована');
NA('ungroup', 'Ungroup', 'Arrange', 'группировка объектов не реализована');
C('rotate', 'Rotate', 'Arrange', (a) => O.rotateObj(a === 'reset' ? 0 : +a, a === 'reset'), { enabled: hasObj });

// ---------- References ----------
C('toc', 'Table of Contents', 'References', (a) => O.insertTOC(a || 3), { enabled: edit });
C('tocUpdate', 'Update Table', 'References', () => { if (!O.updateTOC()) toast('В документе нет оглавления', 'info'); });
C('tocRemove', 'Remove Table of Contents', 'References', () => O.removeTOC(), { enabled: edit });
C('tocLevels', 'Show Levels', 'References', (a) => { E.tx(() => E.ed.root!.querySelectorAll<HTMLElement>('.bfield[data-kind="toc"]').forEach((f) => { f.dataset.lv = String(a); })); O.updateTOC(); }, { enabled: edit });
C('addText', 'Add Text (heading level)', 'References', (a) => (a === 0 ? E.applyParaStyle('Normal') : E.applyParaStyle('Heading' + a)), { enabled: edit });
C('insertFootnote', 'Insert Footnote', 'Footnotes', () => O.insertNote('fn'), { enabled: edit, key: 'Ctrl+Alt+F', desc: 'Вставить сноску (хранится структурно, в DOCX — footnotes.xml)' });
C('insertEndnote', 'Insert Endnote', 'Footnotes', () => O.insertNote('en'), { enabled: edit });
C('nextFootnote', 'Next Footnote', 'Footnotes', () => O.nextNote(1));
C('prevFootnote', 'Previous Footnote', 'Footnotes', () => O.nextNote(-1));
C('showNotes', 'Show Notes', 'Footnotes', () => setState({ notesPane: !getState().notesPane }), { active: (s) => s.notesPane });
C('insertCitation', 'Insert Citation', 'Citations', (a) => (a ? O.insertCitation(a) : dlg('sources')), { enabled: edit });
C('addSource', 'Add New Source', 'Citations', () => dlg('source'));
C('manageSources', 'Manage Sources', 'Citations', () => dlg('sources'));
C('citeStyle', 'Style', 'Citations', (a) => { setState({ citeStyle: a }); O.updateBibliography(); E.commit(); });
C('bibliography', 'Bibliography', 'Citations', () => O.insertBibliography(), { enabled: edit });
C('insertCaption', 'Insert Caption', 'Captions', () => dlg('caption'), { enabled: edit });
C('tableOfFigures', 'Insert Table of Figures', 'Captions', () => O.insertTOF(getState().find ? 'Figure' : 'Figure'), { enabled: edit });
C('updateFields', 'Update Fields', 'Captions', () => { O.updateFields(); toast('Поля, оглавление и списки обновлены', 'ok'); });
C('markEntry', 'Mark Entry', 'Index', () => dlg('markentry'), { enabled: edit });
C('insertIndex', 'Insert Index', 'Index', () => O.insertIndex(), { enabled: edit });
C('updateIndex', 'Update Index', 'Index', () => { O.updateIndex(); E.commit(); });
NA('markCitation', 'Mark Citation (Table of Authorities)', 'Authorities', 'таблица ссылок на правовые акты не реализована');
NA('insertToa', 'Insert Table of Authorities', 'Authorities', 'таблица ссылок на правовые акты не реализована');

// ---------- Mailings ----------
C('envelopes', 'Envelopes', 'Create', () => dlg('envelope'), { enabled: edit });
C('labels', 'Labels', 'Create', () => dlg('labels'), { enabled: edit });
C('startMerge', 'Start Mail Merge', 'Mailings', () => dlg('mergestart'), { enabled: edit });
C('selectRecipients', 'Select Recipients', 'Mailings', () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.csv,.txt,.tsv'; i.onchange = async () => { const f = i.files?.[0]; if (!f) return; try { const d = D.parseCsv(await f.text()); setState({ merge: { fields: d.fields, rows: d.rows, preview: false, idx: 0 } }); toast(`Загружено получателей: ${d.rows.length}, полей: ${d.fields.length}`, 'ok'); } catch (e: any) { toast('Ошибка источника данных: ' + e.message, 'err'); } }; i.click(); });
C('typeRecipients', 'Type a New List', 'Mailings', () => dlg('recipients', { create: true }));
C('editRecipients', 'Edit Recipient List', 'Mailings', () => (getState().merge ? dlg('recipients') : toast('Сначала выберите получателей', 'info')));
C('addressBlock', 'Address Block', 'Mailings', () => { const f = getState().merge?.fields; if (!f) { toast('Сначала выберите получателей', 'err'); return; } const pick = (re: RegExp) => f.find((x) => re.test(x)); const names = [pick(/first|имя/i), pick(/last|фамил/i), pick(/addr|адрес|street/i), pick(/city|город/i)].filter(Boolean) as string[]; if (!names.length) { toast('В источнике нет полей адреса', 'err'); return; } const m = (n: string) => mergeFieldMarkup(n); E.tx(() => E.insertHtmlAtCaret(`<p data-style="NoSpacing">${names.slice(0, 2).map(m).join(' ')}</p>${names.slice(2).map((n) => `<p data-style="NoSpacing">${m(n)}</p>`).join('')}`)); }, { enabled: edit });
C('greetingLine', 'Greeting Line', 'Mailings', () => { const f = getState().merge?.fields; if (!f) { toast('Сначала выберите получателей', 'err'); return; } const n = f.find((x) => /first|имя/i.test(x)) || f[0]; E.tx(() => E.insertHtmlAtCaret(`<p data-style="Normal">Уважаемый(ая) ${mergeFieldMarkup(n)},</p>`)); }, { enabled: edit });
C('insertMergeField', 'Insert Merge Field', 'Mailings', (a) => { if (!a) { dlg('mergefield'); return; } E.tx(() => E.insertHtmlAtCaret(mergeFieldMarkup(String(a)))); }, { enabled: edit });
NA('mergeRules', 'Rules (If…Then…Else)', 'Mailings', 'правила слияния не реализованы');
C('matchFields', 'Match Fields', 'Mailings', () => dlg('matchfields'), { status: 'partial' });
NA('updateLabels', 'Update Labels', 'Mailings', 'размножение шаблона этикеток не реализовано');
C('previewResults', 'Preview Results', 'Mailings', () => { const m = getState().merge; if (!m) { toast('Сначала выберите получателей', 'err'); return; } D.previewMerge(!m.preview, m.idx); }, { active: (s) => !!s.merge?.preview });
C('mergePrev', 'Previous Record', 'Mailings', () => { const m = getState().merge; if (m?.preview) D.previewMerge(true, Math.max(0, m.idx - 1)); });
C('mergeNext', 'Next Record', 'Mailings', () => { const m = getState().merge; if (m?.preview) D.previewMerge(true, Math.min(m.rows.length - 1, m.idx + 1)); });
C('findRecipient', 'Find Recipient', 'Mailings', () => (getState().merge ? dlg('findrecipient') : toast('Сначала выберите получателей', 'info')));
C('checkErrors', 'Check for Errors', 'Mailings', () => { const e = D.checkMerge(); if (e.length) toast(e.join('; '), 'err'); else toast('Ошибок слияния не найдено', 'ok'); });
C('finishMerge', 'Finish & Merge', 'Mailings', () => { D.finishMerge(); });

// ---------- Review ----------
C('spelling', 'Spelling', 'Proofing', () => { const on = E.ed.root!.spellcheck; E.ed.root!.spellcheck = !on; E.ed.root!.setAttribute('lang', getState().props.lang); toast(!on ? 'Проверка орфографии включена (словарь браузера)' : 'Проверка орфографии выключена', 'info'); }, { active: () => !!E.ed.root?.spellcheck, status: 'partial', desc: 'Проверка орфографии выполняется словарём браузера' });
NA('grammar', 'Grammar', 'Proofing', 'проверка грамматики не реализована');
NA('thesaurus', 'Thesaurus', 'Proofing', 'словарь синонимов не подключён');
C('wordCount', 'Word Count', 'Proofing', () => dlg('wordcount'));
C('readAloud', 'Read Aloud', 'Proofing', () => { const t = E.selRange()?.toString() || E.ed.root!.textContent || ''; if (!('speechSynthesis' in window)) { toast('Синтез речи недоступен в этом браузере', 'err'); return; } if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; } const u = new SpeechSynthesisUtterance(t.slice(0, 20000)); u.lang = getState().props.lang; speechSynthesis.speak(u); }, { desc: 'Озвучить выделенный текст или документ (синтез речи ОС)' });
NA('translate', 'Translate', 'Proofing', 'требуется внешний сервис перевода (Cloud Dependent)');
C('setLanguage', 'Language', 'Language', () => dlg('language'));
C('deleteComment', 'Delete Comment', 'Comments', () => { const a = E.ed.root!.querySelector<HTMLElement>('.cmt-active'); const id = a?.dataset.cid || (() => { const r = E.selRange(); return ((r?.startContainer.nodeType === 1 ? r.startContainer as Element : r?.startContainer.parentElement)?.closest('.cmt') as HTMLElement | null)?.dataset.cid; })(); if (id) O.deleteComment(id); else toast('Выберите комментарий', 'info'); });
C('prevComment', 'Previous Comment', 'Comments', () => O.gotoComment(-1));
C('nextComment', 'Next Comment', 'Comments', () => O.gotoComment(1));
C('showComments', 'Show Comments', 'Comments', () => setState({ commentsPane: !getState().commentsPane }), { active: (s) => s.commentsPane });
C('toggleTrack', 'Track Changes', 'Tracking', () => { setState({ track: !getState().track }); E.markDirty(); toast(getState().track ? 'Отслеживание исправлений включено' : 'Отслеживание исправлений выключено', 'info'); }, { active: (s) => s.track, key: 'Ctrl+Shift+E', desc: 'Записывать вставки и удаления как исправления (изменения форматирования не отслеживаются)', status: 'partial' });
C('displayReview', 'Display for Review', 'Tracking', (a) => { setState({ reviewDisplay: a }); E.schedule(); });
C('showMarkup', 'Show Markup', 'Tracking', () => { setState({ showMarkup: !getState().showMarkup }); E.schedule(); }, { active: (s) => s.showMarkup });
C('reviewPane', 'Reviewing Pane', 'Tracking', () => setState({ revPane: !getState().revPane }), { active: (s) => s.revPane });
C('accept', 'Accept', 'Changes', () => O.acceptReject(true, 'sel'), { enabled: edit });
C('reject', 'Reject', 'Changes', () => O.acceptReject(false, 'sel'), { enabled: edit });
C('acceptAll', 'Accept All Changes', 'Changes', () => O.acceptReject(true, 'all'), { enabled: edit });
C('rejectAll', 'Reject All Changes', 'Changes', () => O.acceptReject(false, 'all'), { enabled: edit });
C('prevChange', 'Previous Change', 'Changes', () => O.gotoRev(-1));
C('nextChange', 'Next Change', 'Changes', () => O.gotoRev(1));
C('compare', 'Compare', 'Compare', () => dlg('compare', { combine: false }), { enabled: edit, status: 'partial', desc: 'Сравнение на уровне абзацев' });
C('combine', 'Combine', 'Compare', () => dlg('compare', { combine: true }), { enabled: edit, status: 'partial' });
C('restrictEditing', 'Restrict Editing', 'Protect', () => dlg('restrict'), { desc: 'Ограничить редактирование (защита работает в AuraWord; в DOCX не принудительна)', status: 'partial' });
C('protectDoc', 'Protect Document', 'Protect', () => dlg('restrict'), { status: 'partial' });

// ---------- View ----------
const setView = (v: AppState['view']) => { setState({ view: v }); if (v === 'read') setState({ ruler: false }); E.schedule(); };
C('viewRead', 'Read Mode', 'Views', () => setView('read'), { active: (s) => s.view === 'read' });
C('viewPrint', 'Print Layout', 'Views', () => { setView('print'); setState({ ruler: getState().settings.showRuler }); }, { active: (s) => s.view === 'print' });
C('viewWeb', 'Web Layout', 'Views', () => setView('web'), { active: (s) => s.view === 'web', status: 'partial', desc: 'Непрерывная вёрстка без страниц' });
C('viewOutline', 'Outline', 'Views', () => setView('outline'), { active: (s) => s.view === 'outline', status: 'partial', desc: 'Показывает только заголовки' });
C('viewDraft', 'Draft', 'Views', () => setView('draft'), { active: (s) => s.view === 'draft' });
C('focus', 'Focus', 'Immersive', () => setState({ focus: !getState().focus }), { active: (s) => s.focus });
NA('immersive', 'Immersive Reader', 'Immersive', 'не реализовано (используйте Read Aloud)');
C('pageVertical', 'Vertical', 'Page Movement', () => setState({ pageMove: 'vertical' }), { active: (s) => s.pageMove === 'vertical' });
NA('pageSide', 'Side to Side', 'Page Movement', 'горизонтальная прокрутка страниц не реализована');
C('navPane', 'Navigation Pane', 'Show', () => setState({ navPane: !getState().navPane }), { active: (s) => s.navPane });
C('ruler', 'Ruler', 'Show', () => setState({ ruler: !getState().ruler }), { active: (s) => s.ruler });
C('gridlines', 'Gridlines', 'Show', () => setState({ grid: !getState().grid }), { active: (s) => s.grid });
C('zoomDialog', 'Zoom', 'Zoom', () => dlg('zoom'));
const setZoom = (z: number, mode: AppState['zoomMode'] = 'pct') => { setState({ zoom: Math.max(10, Math.min(500, Math.round(z))), zoomMode: mode }); E.schedule(); };
C('zoom', 'Zoom', 'Zoom', (a) => setZoom(+a));
C('zoom100', '100%', 'Zoom', () => setZoom(100));
C('zoomIn', 'Zoom In', 'Zoom', () => setZoom(getState().zoom + 10));
C('zoomOut', 'Zoom Out', 'Zoom', () => setZoom(getState().zoom - 10));
C('zoomOnePage', 'One Page', 'Zoom', () => { const sc = document.getElementById('scroller'); const s = E.currentSec(); if (!sc || !s) return; const h = parseFloat(s.dataset.ph || '1123'); setZoom(((sc.clientHeight - 30) / h) * 100, 'page'); });
C('zoomMulti', 'Multiple Pages', 'Zoom', () => { const sc = document.getElementById('scroller'); const s = E.currentSec(); if (!sc || !s) return; const h = parseFloat(s.dataset.ph || '1123'); setZoom(((sc.clientHeight - 30) / h) * 100 * 0.6, 'multi'); }, { status: 'partial', desc: 'Уменьшает масштаб для просмотра нескольких страниц' });
C('zoomWidth', 'Page Width', 'Zoom', () => { const sc = document.getElementById('scroller'); const s = E.currentSec(); if (!sc || !s) return; const w = parseFloat(s.dataset.pw || '794'); setZoom(((sc.clientWidth - 48) / w) * 100, 'width'); });
C('newWindow', 'New Window', 'Window', () => { window.open(location.href, '_blank'); }, { desc: 'Открыть AuraWord в новом окне браузера (отдельный документ)' });
NA('arrangeAll', 'Arrange All', 'Window', 'управление окнами недоступно в браузере');
NA('split', 'Split', 'Window', 'разделение окна не реализовано');
NA('sideBySide', 'View Side by Side', 'Window', 'не реализовано');
NA('syncScroll', 'Synchronous Scrolling', 'Window', 'не реализовано');
C('switchWindows', 'Switch Windows', 'Window', (a) => (a ? D.switchDoc(a) : toast('Откройте несколько документов для переключения', 'info')));
C('viewMacros', 'View Macros', 'Macros', () => dlg('macros'), { status: 'partial', desc: 'Макросы AuraWord — последовательности команд (не VBA)' });
C('recordMacro', 'Record Macro', 'Macros', () => { if (recording) { const m = recording; recording = null; if (m.steps.length) { const list = [...getState().macros.filter((x) => x.name !== m.name), { name: m.name, code: JSON.stringify(m.steps) }]; setState({ macros: list }); try { localStorage.setItem('aur:macros', JSON.stringify(list)); } catch { /* ignore */ } toast(`Макрос «${m.name}» записан: шагов — ${m.steps.length}`, 'ok'); } else toast('Запись остановлена: команд не записано', 'info'); setState({ tick: getState().tick + 1 }); } else { const name = prompt('Имя макроса', 'Макрос' + (getState().macros.length + 1)); if (!name) return; recording = { name, steps: [] }; toast('Идёт запись макроса. Повторно нажмите Record Macro для остановки', 'info'); setState({ tick: getState().tick + 1 }); } }, { active: () => !!recording, status: 'partial' });
C('runMacro', 'Run Macro', 'Macros', (a) => { const m = getState().macros.find((x) => x.name === a); if (!m) { dlg('macros'); return; } try { (JSON.parse(m.code) as { id: string; arg?: any }[]).forEach((s) => runCommand(s.id, s.arg, true)); toast(`Макрос «${a}» выполнен`, 'ok'); } catch (e: any) { toast('Ошибка макроса: ' + e.message, 'err'); } });
NA('xmlMap', 'XML Mapping', 'Developer', 'сопоставление XML не реализовано');
NA('vba', 'VBA', 'Macros', 'движок VBA и модель безопасности не реализованы (Proprietary)');

// ---------- Help / misc ----------
C('help', 'Help', 'Help', () => dlg('help'));
C('shortcuts', 'Keyboard Shortcuts', 'Help', () => dlg('shortcuts'));
C('about', 'About AuraWord', 'Help', () => dlg('about'));
C('feedback', 'Feedback', 'Help', () => dlg('feedback'));
NA('contactSupport', 'Contact Support', 'Help', 'нет сервиса поддержки (Cloud Dependent)');
C('options', 'Options', 'File', (a) => dlg('options', { tab: a }));
C('account', 'Account', 'File', () => setState({ backstage: 'account' }));
C('customizeQat', 'Customize Quick Access Toolbar', 'File', () => dlg('options', { tab: 'qat' }));
C('toggleTheme', 'Toggle Dark Mode', 'View', () => updateSettings({ theme: getState().settings.theme === 'dark' ? 'light' : 'dark' }));
C('ribbonCollapse', 'Collapse the Ribbon', 'View', () => updateSettings({ ribbonCollapsed: !getState().settings.ribbonCollapsed }), { active: (s) => s.settings.ribbonCollapsed });
C('selectionToQuick', 'Save Selection to Quick Part Gallery', 'Text', () => dlg('quickparts', { mode: 'save' }));

// ---------- Tables (context) ----------
const T = (id: string, title: string, run: (a?: any) => void, o: Partial<Command> = {}) => C(id, title, 'Table', run, { enabled: (s) => s.fmt.inTable && edit(s), ...o });
T('tblRowAbove', 'Insert Above', () => O.tableRow('above')); T('tblRowBelow', 'Insert Below', () => O.tableRow('below')); T('tblColLeft', 'Insert Left', () => O.tableCol('left')); T('tblColRight', 'Insert Right', () => O.tableCol('right'));
T('tblDeleteRow', 'Delete Rows', () => O.deleteRow()); T('tblDeleteCol', 'Delete Columns', () => O.deleteCol()); T('tblDelete', 'Delete Table', () => O.deleteTable());
T('tblMerge', 'Merge Cells', () => O.mergeCells()); T('tblSplit', 'Split Cells', () => dlg('splitcells')); T('tblSplitTable', 'Split Table', () => O.splitTable());
T('tblAutoFit', 'AutoFit', (a) => O.autoFit(a || 'window')); T('tblRowH', 'Row Height', (a) => O.setRowHeight(+a * 96 / 2.54)); T('tblColW', 'Column Width', (a) => O.setColWidth(+a * 96 / 2.54));
T('tblDistRows', 'Distribute Rows', () => O.distribute('rows')); T('tblDistCols', 'Distribute Columns', () => O.distribute('cols'));
T('tblAlign', 'Cell Alignment', (a) => O.cellAlign(a[0], a[1])); T('tblDir', 'Text Direction', (a) => O.cellDirection(a)); T('tblMargins', 'Cell Margins', (a) => O.cellMargins(+a));
T('tblSort', 'Sort', (a) => O.sortTable(null, a === 'desc')); T('tblFormula', 'Formula', () => dlg('formula')); T('tblRepeat', 'Repeat Header Rows', () => O.repeatHeader());
T('tblProps', 'Properties', () => dlg('tableprops')); T('tblStyle', 'Table Styles', (a) => O.applyTableStyle(a));
T('tblHeader', 'Header Row', () => O.applyTableStyle(undefined, { header: getState().fmt.inTable && !(cellState('header')) }), { active: () => cellState('header') });
T('tblBanded', 'Banded Rows', () => O.applyTableStyle(undefined, { band: !cellState('band') }), { active: () => cellState('band') });
T('tblFirstCol', 'First Column', () => O.applyTableStyle(undefined, { firstCol: !cellState('firstcol') }), { active: () => cellState('firstcol') });
T('tblBorderStyle', 'Table Borders', (a) => O.setTableBorders(a.kind, a.w, a.color));
T('tblSelect', 'Select', (a) => { const c = O.cellOf(); if (!c) return; const t = c.closest('table')!; if (a === 'table') { const r = document.createRange(); r.selectNode(t); getSelection()!.removeAllRanges(); getSelection()!.addRange(r); } else if (a === 'row') { const r = document.createRange(); r.selectNodeContents(c.parentElement!); getSelection()!.removeAllRanges(); getSelection()!.addRange(r); } else if (a === 'col') { const m = O.tmap(t as HTMLTableElement); const ci = m.findIndex((row) => row.includes(c)) >= 0 ? m[m.findIndex((row) => row.includes(c))].indexOf(c) : 0; const cells = m.map((r) => r[ci]); const r = document.createRange(); r.setStart(cells[0], 0); r.setEnd(cells[cells.length - 1], cells[cells.length - 1].childNodes.length); getSelection()!.removeAllRanges(); getSelection()!.addRange(r); } else E.selectNodeContents(c); });
T('tblGrid', 'View Gridlines', () => setState({ grid: !getState().grid }), { active: (s) => s.grid });
NA('tblDraw', 'Draw Borders', 'Table', 'рисование границ мышью не реализовано');
function cellState(k: string) { const t = O.cellOf()?.closest('table'); return !!t && (t as HTMLElement).dataset[k] === '1'; }

// ---------- Picture / shape / chart / SmartArt / equation / HF (context) ----------
const P = (id: string, title: string, run: (a?: any) => void, o: Partial<Command> = {}) => C(id, title, 'Picture', run, { enabled: hasObj, ...o });
P('imgCrop', 'Crop', () => dlg('crop')); P('imgReset', 'Reset Picture', () => O.resetPicture()); P('imgLayout', 'Layout Options', () => dlg('imagelayout'));
P('imgBorder', 'Picture Border', (a) => O.setObjData({ border: a ? `2px solid ${a}` : '' })); P('imgCorrect', 'Corrections', (a) => O.objFilter(a)); P('imgColor', 'Color', (a) => O.objFilter(a)); P('imgTransp', 'Transparency', (a) => O.objFilter(`opacity(${a})`));
P('imgEffects', 'Picture Effects', (a) => O.objFilter(a)); P('imgStyle', 'Picture Styles', (a) => O.setObjData({ border: a === 'frame' ? '6px solid #fff' : a === 'black' ? '2px solid #000' : a === 'shadow' ? '1px solid #bbb' : '' }));
P('imgChange', 'Change Picture', () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => { const f = i.files?.[0]; if (!f) return; const fr = new FileReader(); fr.onload = () => O.updateSelObj((el) => { const im = el.querySelector('img'); if (im) im.src = fr.result as string; }); fr.readAsDataURL(f); }; i.click(); });
P('imgSize', 'Size', (a) => O.setObjSize(a.w, a.h, a.lock !== false)); P('imgAlt', 'Alt Text', () => dlg('alttext'));
NA('imgRemoveBg', 'Remove Background', 'Picture', 'удаление фона не реализовано'); NA('imgArtistic', 'Artistic Effects', 'Picture', 'художественные эффекты не реализованы'); NA('imgCompress', 'Compress Pictures', 'Picture', 'сжатие изображений не реализовано');
P('shapeFill', 'Shape Fill', (a) => O.setObjData({ fill: a || 'none' })); P('shapeOutline', 'Shape Outline', (a) => O.setObjData({ stroke: a || 'none' })); P('shapeWeight', 'Weight', (a) => O.setObjData({ sw: String(a) }));
P('shapeEffects', 'Shape Effects', (a) => O.updateSelObj((el) => { el.style.filter = a === 'shadow' ? 'drop-shadow(3px 3px 3px rgba(0,0,0,.4))' : a === 'glow' ? 'drop-shadow(0 0 6px #5B9BD5)' : ''; }), { status: 'partial', desc: 'Эффекты фигур (экран/печать; в DOCX не сохраняются)' });
P('shapeText', 'Add Text', () => dlg('shapetext')); P('shapeTextColor', 'Text Fill', (a) => O.setObjData({ tcolor: a })); P('shapeEdit', 'Change Shape', (a) => O.setObjData({ shape: a }));
P('wordartStyle', 'WordArt Style', (a) => O.setObjData({ wstyle: String(a) })); P('wordartEdit', 'Edit WordArt', () => dlg('wordart'));
P('chartType', 'Change Chart Type', (a) => O.chartUpdate((c) => { c.ctype = a; })); P('chartData', 'Edit Data', () => dlg('chartdata'));
P('chartTitle', 'Chart Title', (a) => O.chartUpdate((c) => { c.title = a ?? (c.title ? '' : 'Chart Title'); })); P('chartLegend', 'Legend', () => O.chartUpdate((c) => { c.legend = !c.legend; }));
P('chartSwitch', 'Switch Row/Column', () => O.chartUpdate((c) => { const n = c.cats.length; const m = c.series.length; const ns = Array.from({ length: n }, (_, i) => ({ name: c.cats[i], values: c.series.map((s) => s.values[i] ?? 0) })); c.cats = c.series.map((s) => s.name); c.series = ns; void m; }));
P('chartLayout', 'Quick Layout', (a) => O.chartUpdate((c) => { c.legend = a !== 2; c.title = a === 3 ? '' : c.title || 'Chart Title'; }));
P('smartLayout', 'Change Layout', (a) => O.setObjData({ layout: a })); P('smartEdit', 'Text Pane', () => dlg('smartart'));
P('smartAdd', 'Add Shape', () => smartMod((it) => { it.push({ t: 'Новый элемент', l: 0 }); })); P('smartBullet', 'Add Bullet', () => smartMod((it) => { it.push({ t: 'Подпункт', l: 1 }); }));
P('smartColor', 'Change Colors', (a) => O.setObjData({ sacolor: String(a) }), { status: 'partial' });
function smartMod(fn: (items: { t: string; l: number }[]) => void) { O.updateSelObj((el) => { let it = []; try { it = JSON.parse(el.dataset.items || '[]'); } catch { /* */ } fn(it); el.dataset.items = JSON.stringify(it); }); }
C('hfClose', 'Close Header and Footer', 'Header & Footer', () => O.closeHF());
C('hfFirst', 'Different First Page', 'Header & Footer', () => { const s = E.currentSec(); if (s) O.hfOption('titlePg', !(s.dataset.titlepg === '1')); const s2 = E.currentSec(); if (s2) O.enterHF('header'); }, { active: () => E.currentSec()?.dataset.titlepg === '1' });
C('hfOddEven', 'Different Odd & Even Pages', 'Header & Footer', () => { const s = E.currentSec(); if (s) O.hfOption('evenOdd', !(s.dataset.evenodd === '1')); O.enterHF('header'); }, { active: () => E.currentSec()?.dataset.evenodd === '1' });
C('hfPrevSection', 'Previous Section', 'Header & Footer', () => { const s = E.currentSec()?.previousElementSibling as HTMLElement | null; if (s?.matches('.sec')) setState({ hfSec: s.dataset.sid! }); else toast('Это первый раздел', 'info'); });
C('hfNextSection', 'Next Section', 'Header & Footer', () => { const s = E.currentSec()?.nextElementSibling as HTMLElement | null; if (s?.matches('.sec')) setState({ hfSec: s.dataset.sid! }); else toast('Это последний раздел', 'info'); });
NA('hfLink', 'Link to Previous', 'Header & Footer', 'при чтении DOCX колонтитулы связанных разделов копируются; динамическая связь не реализована', 'partial');
C('hfGoHeader', 'Go to Header', 'Header & Footer', () => O.enterHF('header')); C('hfGoFooter', 'Go to Footer', 'Header & Footer', () => O.enterHF('footer'));
C('hfPos', 'Header & Footer Position', 'Header & Footer', () => toast('Положение определяется полями страницы (Layout → Margins)', 'info'), { status: 'partial' });
C('hfDate', 'Date & Time', 'Header & Footer', () => O.insertField('DATE'));
C('hfPageNum', 'Page Number field', 'Header & Footer', () => O.insertField('PAGE')); C('hfNumPages', 'Number of Pages field', 'Header & Footer', () => O.insertField('NUMPAGES'));

// ---------- dispatcher ----------
export function cmdState(id: string, arg?: any): { enabled: boolean; active: 0 | 1 | 2; cmd?: Command } {
  const c = registry[id]; if (!c) return { enabled: false, active: 0 }; const s = getState();
  const base = id.startsWith('style:') ? { enabled: true, active: (s.fmt.style === id.slice(6) ? 1 : 0) as 0 | 1 } : null; if (base) return base;
  const en = c.enabled ? c.enabled(s) : true; const a = c.active ? c.active(s) : 0; void arg;
  return { enabled: en, active: a === true ? 1 : a === false ? 0 : a, cmd: c };
}
export function runCommand(id: string, arg?: any, fromMacro = false) {
  if (id.startsWith('style:')) { applyStyleCmd(id.slice(6)); return; }
  const c = registry[id]; if (!c) { toast(`Неизвестная команда: ${id}`, 'err'); return; }
  const st = getState(); if (c.enabled && !c.enabled(st)) { if (c.status !== 'unsupported') toast(`Команда «${c.title}» сейчас недоступна`, 'info'); else c.run(arg); return; }
  if (recording && !fromMacro && !['recordMacro', 'viewMacros'].includes(id)) recording.steps.push({ id, arg });
  try { const r = c.run(arg); if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch((e) => toast(`Ошибка «${c.title}»: ${e.message || e}`, 'err')); } catch (e: any) { console.error(e); toast(`Ошибка «${c.title}»: ${e.message || e}`, 'err'); }
}
Object.values(registry).forEach((c) => { if (!c.key) { const k = keyOf(c.id); if (k) c.key = k; } });
E.bindRunner(runCommand);
export function searchCommands(q: string): Command[] { const t = q.trim().toLowerCase(); if (!t) return []; return Object.values(registry).filter((c) => c.title.toLowerCase().includes(t) || c.desc.toLowerCase().includes(t) || c.cat.toLowerCase().includes(t) || c.id.toLowerCase().includes(t)).slice(0, 12); }
export function loadMacros() { try { const m = JSON.parse(localStorage.getItem('aur:macros') || '[]'); setState({ macros: m }); } catch { /* ignore */ } }
