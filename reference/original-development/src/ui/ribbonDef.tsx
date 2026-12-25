import type { BtnProps, MI } from './kit';
import { SHAPES, } from '../model/objects';
import { THEMES } from '../model/styles';
import { EQ_TEMPLATES } from '../model/math';
import { PAPER } from '../app/ops';

export type Item = ({ t: 'b' } & BtnProps) | { t: 'font' } | { t: 'size' } | { t: 'styles' } | { t: 'sep' } | { t: 'num'; cmd: string; label: string; unit: string; field: string; step?: number; min?: number; icon?: string; conv?: number } | { t: 'tool'; tool: string; icon: string; label: string } | { t: 'pen'; color: string } | { t: 'chk'; cmd: string; label: string; field: string } | { t: 'zoomctl' } | { t: 'tcolor'; kind: 'fontColor' | 'highlight' | 'shading' | 'pageColor' | 'shapeFill' | 'shapeOutline' | 'imgBorder' | 'shapeTextColor' | 'watermarkdummy'; icon: string; label: string; size?: 'sm' | 'lg' };
export type Blk = Item | Item[][];
export interface Grp { title: string; w: number; min?: number; blocks: Blk[]; launcher?: string; icon?: string }
export interface TabDef { id: string; title: string; ctx?: boolean; groups: Grp[]; show?: (s: any) => boolean }

const b = (p: BtnProps): Item => ({ t: 'b', ...p });
const sm = (cmd: string, icon: string, o: Partial<BtnProps> = {}): Item => b({ cmd, icon, size: 'sm', ...o });
const smt = (cmd: string, icon: string, label: string, o: Partial<BtnProps> = {}): Item => b({ cmd, icon, label, size: 'smt', ...o });
const lg = (cmd: string, icon: string, label: string, o: Partial<BtnProps> = {}): Item => b({ cmd, icon, label, size: 'lg', ...o });
const sep = (): Item => ({ t: 'sep' });
const m = (cmd: string, arg?: any, label?: string, icon?: string): MI => ({ cmd, arg, label, icon });
const hd = (head: string): MI => ({ head });
const S: MI = { sep: true };
const rows = (...r: Item[][]): Blk => r;

const underlineMenu: MI[] = [m('underlineStyle', 'single', 'Underline'), m('underlineStyle', 'double', 'Double underline'), m('underlineStyle', 'dotted', 'Dotted underline'), m('underlineStyle', 'dashed', 'Dashed underline'), m('underlineStyle', 'wavy', 'Wavy underline'), S, m('underlineStyle', 'none', 'No underline')];
const caseMenu: MI[] = [m('changeCase', 'sentence', 'Sentence case.'), m('changeCase', 'lower', 'lowercase'), m('changeCase', 'upper', 'UPPERCASE'), m('changeCase', 'title', 'Capitalize Each Word'), m('changeCase', 'toggle', 'tOGGLE cASE')];
const effectsMenu: MI[] = [m('textEffect', 'shadow', 'Shadow'), m('textEffect', 'outline', 'Outline'), m('textEffect', 'glow', 'Glow'), m('textEffect', 'none', 'Clear effects'), S, m('allCaps', undefined, 'All Caps'), m('smallCaps', undefined, 'Small Caps')];
const bulletMenu: MI[] = [hd('Bullet Library'), m('bullets', 'disc', '● Disc'), m('bullets', 'circle', '○ Circle'), m('bullets', 'square', '■ Square')];
const numMenu: MI[] = [hd('Numbering Library'), m('numbering', 'decimal', '1. 2. 3.'), m('numbering', 'lower-alpha', 'a. b. c.'), m('numbering', 'upper-alpha', 'A. B. C.'), m('numbering', 'lower-roman', 'i. ii. iii.'), m('numbering', 'upper-roman', 'I. II. III.')];
const multiMenu: MI[] = [hd('List Library'), m('multilevel', ['decimal', 'lower-alpha', 'lower-roman'], '1) a) i)'), m('multilevel', ['upper-roman', 'upper-alpha', 'decimal'], 'I. A. 1.'), m('multilevel', ['disc', 'circle', 'square'], '● ○ ■')];
const lineMenu: MI[] = [m('lineSpacing', 1, '1.0'), m('lineSpacing', 1.15, '1.15'), m('lineSpacing', 1.5, '1.5'), m('lineSpacing', 2, '2.0'), m('lineSpacing', 2.5, '2.5'), m('lineSpacing', 3, '3.0'), S, m('lineSpacing', { line: 12, lineRule: 'exact' }, 'Exactly 12 pt'), m('lineSpacing', { line: 14, lineRule: 'atLeast' }, 'At least 14 pt'), S, m('spaceBefore', 12, 'Add Space Before Paragraph'), m('spaceBefore', 0, 'Remove Space Before Paragraph'), m('spaceAfter', 10, 'Add Space After Paragraph'), m('spaceAfter', 0, 'Remove Space After Paragraph'), S, m('paraDialog', undefined, 'Line Spacing Options…')];
const bordersMenu: MI[] = [m('borders', 'bottom', 'Bottom Border'), m('borders', 'top', 'Top Border'), m('borders', 'left', 'Left Border'), m('borders', 'right', 'Right Border'), S, m('borders', 'none', 'No Border'), m('borders', 'all', 'All Borders'), m('borders', 'outside', 'Outside Borders'), m('borders', 'inside', 'Inside Borders (table)')];
const pasteMenu: MI[] = [m('pasteKeep', undefined, 'Keep Source Formatting', 'paste'), m('pasteMerge', undefined, 'Merge Formatting'), m('pasteText', undefined, 'Keep Text Only'), S, m('pasteSpecial')];
const selectMenu: MI[] = [m('selectAll', undefined, 'Select All'), m('selectObjects', undefined, 'Select Objects'), m('goto', undefined, 'Go To…')];
const findMenu: MI[] = [m('find', undefined, 'Find'), m('findAdvanced', undefined, 'Advanced Find…'), m('goto', undefined, 'Go To…')];
const shapesMenu: MI[] = [hd('Shapes'), ...SHAPES.map((s) => m('shape', s.id, s.name, 'shapes'))];
const chartMenu: MI[] = ['column', 'bar', 'line', 'pie', 'doughnut', 'area', 'scatter'].map((c) => m('chart', c, { column: 'Column', bar: 'Bar', line: 'Line', pie: 'Pie', doughnut: 'Doughnut', area: 'Area', scatter: 'Scatter (XY)' }[c], 'chart'));
const smartMenu: MI[] = [m('smartart', 'list', 'Basic List'), m('smartart', 'process', 'Basic Process'), m('smartart', 'cycle', 'Basic Cycle'), m('smartart', 'hierarchy', 'Hierarchy')];
const headerMenu: MI[] = [hd('Built-in'), m('header', 0, 'Blank'), m('header', 1, 'Blank (Three Columns)'), m('header', 2, 'Title centered'), m('header', 3, 'Author + Date'), S, m('editHeader', undefined, 'Edit Header'), m('removeHeader', undefined, 'Remove Header')];
const footerMenu: MI[] = [hd('Built-in'), m('footer', 0, 'Blank'), m('footer', 1, 'Blank (Three Columns)'), m('footer', 2, 'Title centered'), m('footer', 3, 'Author + Date'), S, m('editFooter', undefined, 'Edit Footer'), m('removeFooter', undefined, 'Remove Footer')];
const pnMenu: MI[] = [{ label: 'Top of Page', sub: [m('pageNumber', { pos: 'top', align: 'left' }, 'Plain Number 1 (left)'), m('pageNumber', { pos: 'top', align: 'center' }, 'Plain Number 2 (center)'), m('pageNumber', { pos: 'top', align: 'right' }, 'Plain Number 3 (right)')] }, { label: 'Bottom of Page', sub: [m('pageNumber', { pos: 'bottom', align: 'left' }, 'Plain Number 1 (left)'), m('pageNumber', { pos: 'bottom', align: 'center' }, 'Plain Number 2 (center)'), m('pageNumber', { pos: 'bottom', align: 'right' }, 'Plain Number 3 (right)'), m('pageNumber', { pos: 'bottom', align: 'center', fmt: 'Page X of Y' }, 'Page X of Y')] }, S, m('pageNumFormat', undefined, 'Format Page Numbers…')];
const wordartMenu: MI[] = [0, 1, 2, 3, 4].map((i) => m('wordArt', i, `WordArt ${i + 1}`, 'wordart'));
const eqMenu: MI[] = [m('equation', undefined, 'Insert New Equation…', 'eq'), S, hd('Built-In'), ...EQ_TEMPLATES.slice(0, 20).map((t) => m('eqTemplate', t.tex, t.name))];
const propMenu: MI[] = [m('docProperty', 'TITLE', 'Title'), m('docProperty', 'AUTHOR', 'Author'), m('docProperty', 'FILENAME', 'File name'), m('docProperty', 'NUMWORDS', 'Word count')];
const fieldPartsMenu: MI[] = [m('quickParts', 'save', 'Save Selection to Quick Part Gallery…'), m('quickParts', 'gallery', 'Building Blocks…')];
const coverMenu: MI[] = [m('coverPage', 0, 'Centered'), m('coverPage', 1, 'Left aligned')];
const themeMenu: MI[] = Object.entries(THEMES).map(([k, t]) => m('theme', k, t.name));
const themeColorMenu: MI[] = Object.entries(THEMES).map(([k, t]) => m('themeColors', k, t.name));
const themeFontMenu: MI[] = Object.entries(THEMES).map(([k, t]) => m('themeFonts', k, `${t.heading} / ${t.body}`));
const spacingMenu: MI[] = [['default', 'Default (8 pt, 1.08)'], ['none', 'No Paragraph Space'], ['compact', 'Compact'], ['tight', 'Tight'], ['open', 'Open'], ['relaxed', 'Relaxed'], ['double', 'Double']].map(([k, l]) => m('paraSpacingPreset', k, l));
const styleSetMenu: MI[] = [['basic', 'Basic (Simple)'], ['lines', 'Lines (Simple)'], ['shaded', 'Shaded'], ['centered', 'Centered Headings'], ['classic', 'Classic (Times New Roman)']].map(([k, l]) => m('styleSet', k, l));
const marginMenu: MI[] = [m('margins', 'normal', 'Normal (2.54 cm)'), m('margins', 'narrow', 'Narrow (1.27 cm)'), m('margins', 'moderate', 'Moderate'), m('margins', 'wide', 'Wide'), S, m('margins', 'custom', 'Custom Margins…')];
const orientMenu: MI[] = [m('orientation', 'portrait', 'Portrait'), m('orientation', 'landscape', 'Landscape')];
const sizeMenu: MI[] = [...Object.keys(PAPER).map((k) => m('paperSize', k, `${k} (${PAPER[k].map((x) => Math.round(x / 3.7795 / 10 * 100) / 100).join(' × ')} cm)`)), S, m('paperSize', undefined, 'More Paper Sizes…')];
const colMenu: MI[] = [m('columns', 1, 'One'), m('columns', 2, 'Two'), m('columns', 3, 'Three'), m('pageDialog', undefined, 'More Columns…')];
const breaksMenu: MI[] = [hd('Page Breaks'), m('pageBreak', undefined, 'Page'), m('columnBreak', undefined, 'Column'), hd('Section Breaks'), m('sectionBreak', undefined, 'Next Page'), m('removeSectionBreak', undefined, 'Remove Section Break')];
const positionMenu: MI[] = [m('position', 'inline', 'In Line with Text'), m('position', 'square-l', 'Square — left'), m('position', 'square-r', 'Square — right'), m('position', 'tb', 'Top and Bottom (centered)')];
const wrapMenu: MI[] = [m('wrapText', 'inline', 'In Line with Text'), m('wrapText', 'square-l', 'Square (left)'), m('wrapText', 'square-r', 'Square (right)'), m('wrapText', 'tb', 'Top and Bottom'), m('wrapText', 'behind', 'Behind Text'), m('wrapText', 'front', 'In Front of Text')];
const alignObjMenu: MI[] = [m('alignObj', 'left', 'Align Left'), m('alignObj', 'center', 'Align Center'), m('alignObj', 'right', 'Align Right')];
const rotateMenu: MI[] = [m('rotate', 90, 'Rotate Right 90°'), m('rotate', -90, 'Rotate Left 90°'), m('rotate', 180, 'Rotate 180°'), m('rotate', 'reset', 'Reset rotation')];
const tocMenu: MI[] = [hd('Built-In'), m('toc', 3, 'Automatic Table 1 (levels 1–3)'), m('toc', 2, 'Automatic Table 2 (levels 1–2)'), S, m('tocRemove', undefined, 'Remove Table of Contents')];
const levelsMenu: MI[] = [1, 2, 3, 4].map((n) => m('tocLevels', n, `Show levels 1–${n}`));
const addTextMenu: MI[] = [m('addText', 0, 'Do Not Show in Table of Contents'), m('addText', 1, 'Level 1'), m('addText', 2, 'Level 2'), m('addText', 3, 'Level 3')];
const citeStyleMenu: MI[] = ['APA', 'MLA', 'Chicago', 'IEEE', 'ГОСТ'].map((x) => ({ label: x, cmd: 'citeStyle', arg: x }));
const mergeFieldMenu: MI[] = [m('insertMergeField', undefined, 'Insert Merge Field…')];
const langMenu: MI[] = [m('setLanguage', undefined, 'Set Proofing Language…')];
const displayMenu: MI[] = [m('displayReview', 'all', 'All Markup'), m('displayReview', 'simple', 'Simple Markup'), m('displayReview', 'none', 'No Markup'), m('displayReview', 'original', 'Original')];
const acceptMenu: MI[] = [m('accept', undefined, 'Accept and Move to Next'), m('acceptAll', undefined, 'Accept All Changes')];
const rejectMenu: MI[] = [m('reject', undefined, 'Reject and Move to Next'), m('rejectAll', undefined, 'Reject All Changes')];
const zoomMenu: MI[] = [50, 75, 100, 125, 150, 200].map((z) => m('zoom', z, z + '%'));
const switchMenu: MI[] = [m('switchWindows', undefined, 'Switch Windows…')];
const wcMenu: MI[] = [m('wordCount')];
const sortMenu: MI[] = [m('sortParas', 'asc', 'Sort A → Z'), m('sortParas', 'desc', 'Sort Z → A')];
const tblSelectMenu: MI[] = [m('tblSelect', 'cell', 'Select Cell'), m('tblSelect', 'col', 'Select Column'), m('tblSelect', 'row', 'Select Row'), m('tblSelect', 'table', 'Select Table')];
const autoFitMenu: MI[] = [m('tblAutoFit', 'content', 'AutoFit Contents'), m('tblAutoFit', 'window', 'AutoFit Window')];
const delMenu: MI[] = [m('tblDelete', undefined, 'Delete Table'), m('tblDeleteCol', undefined, 'Delete Columns'), m('tblDeleteRow', undefined, 'Delete Rows')];
const tstyleMenu: MI[] = ['grid', 'plain', 'blue', 'orange', 'green', 'gray', 'dark'].map((k) => ({ label: ({ grid: 'Table Grid', plain: 'Plain Table', blue: 'Grid — Blue', orange: 'Grid — Orange', green: 'Grid — Green', gray: 'List — Gray', dark: 'Dark Blue' } as any)[k], cmd: 'tblStyle', arg: k }));
const tblBorderMenu: MI[] = [['all', 'All Borders'], ['box', 'Outside Borders'], ['inside', 'Inside Borders'], ['top', 'Top Border'], ['bottom', 'Bottom Border'], ['left', 'Left Border'], ['right', 'Right Border'], ['none', 'No Border']].map(([k, l]) => ({ label: l, cmd: 'tblBorderStyle', arg: { kind: k, w: 1, color: '#000000' } }));
const weightMenu: MI[] = [0.5, 1, 1.5, 2.25, 3, 4.5].map((w) => ({ label: w + ' pt', run: undefined, cmd: 'shapeWeight', arg: w }));
const dirMenu: MI[] = [m('tblDir', '', 'Horizontal'), m('tblDir', 'btLr', 'Rotate all text 270°'), m('tblDir', 'tbRl', 'Rotate all text 90°')];
const marginsCellMenu: MI[] = [m('tblMargins', 7, 'Normal'), m('tblMargins', 0, 'None'), m('tblMargins', 14, 'Wide')];
const cellAlignMenu: MI[] = [['left', 'top'], ['center', 'top'], ['right', 'top'], ['left', 'middle'], ['center', 'middle'], ['right', 'middle'], ['left', 'bottom'], ['center', 'bottom'], ['right', 'bottom']].map(([h, v]) => ({ label: `${v[0].toUpperCase() + v.slice(1)} ${h}`, cmd: 'tblAlign', arg: [h, v] }));
const imgEffectsMenu: MI[] = [m('imgEffects', 'drop-shadow(4px 4px 4px rgba(0,0,0,.45))', 'Shadow'), m('imgEffects', 'blur(1px)', 'Soften'), m('imgEffects', '', 'No effects')];
const correctMenu: MI[] = [m('imgCorrect', 'brightness(1.25)', 'Brightness +25%'), m('imgCorrect', 'brightness(0.8)', 'Brightness −20%'), m('imgCorrect', 'contrast(1.35)', 'Contrast +35%'), m('imgCorrect', 'contrast(0.75)', 'Contrast −25%'), m('imgCorrect', '', 'Reset')];
const imgColorMenu: MI[] = [m('imgColor', 'grayscale(1)', 'Grayscale'), m('imgColor', 'sepia(1)', 'Sepia'), m('imgColor', 'saturate(2)', 'Saturation 200%'), m('imgColor', 'saturate(0.4)', 'Saturation 40%'), m('imgColor', '', 'Original')];
const transpMenu: MI[] = [0.85, 0.65, 0.4].map((a) => m('imgTransp', a, `Transparency ${Math.round((1 - a) * 100)}%`)).concat([m('imgTransp', 1, 'No transparency')]);
const picStyleMenu: MI[] = [m('imgStyle', 'none', 'Simple'), m('imgStyle', 'black', 'Black frame'), m('imgStyle', 'frame', 'White frame'), m('imgStyle', 'shadow', 'Thin gray frame')];
const shapeEffMenu: MI[] = [m('shapeEffects', 'shadow', 'Shadow'), m('shapeEffects', 'glow', 'Glow'), m('shapeEffects', '', 'No effects')];
const editShapeMenu: MI[] = SHAPES.map((s) => m('shapeEdit', s.id, s.name));
const chartTypeMenu: MI[] = ['column', 'bar', 'line', 'pie', 'doughnut', 'area', 'scatter'].map((c) => m('chartType', c, c[0].toUpperCase() + c.slice(1)));
const chartLayoutMenu: MI[] = [m('chartLayout', 1, 'Layout 1: title + legend'), m('chartLayout', 2, 'Layout 2: no legend'), m('chartLayout', 3, 'Layout 3: no title')];
const smartLayoutMenu: MI[] = [m('smartLayout', 'list', 'Basic List'), m('smartLayout', 'process', 'Basic Process'), m('smartLayout', 'cycle', 'Basic Cycle'), m('smartLayout', 'hierarchy', 'Hierarchy')];
const eqGroups = ['Fractions', 'Scripts', 'Radicals', 'Integrals', 'Large Operators', 'Brackets', 'Functions', 'Accents', 'Limits and Logs', 'Matrices', 'Operators'];
const eqGroupMenu = (g: string): MI[] => EQ_TEMPLATES.filter((t) => t.group === g).map((t) => m('eqTemplate', t.tex, t.name));
const ccMenu: MI[] = [m('contentControl', 'richtext', 'Rich Text'), m('contentControl', 'text', 'Plain Text'), m('contentControl', 'picture', 'Picture'), m('contentControl', 'combo', 'Combo Box'), m('contentControl', 'dropdown', 'Drop-Down List'), m('contentControl', 'date', 'Date Picker'), m('contentControl', 'checkbox', 'Check Box')];
const quickMenu = (c: string): MI => ({ label: c });
void quickMenu; void langMenu; void wcMenu; void switchMenu; void zoomMenu; void mergeFieldMenu;

export const TABS: TabDef[] = [
  { id: 'home', title: 'Home', groups: [
    { title: 'Clipboard', w: 118, launcher: 'pastespecial', blocks: [lg('paste', 'paste', 'Paste', { menu: pasteMenu, split: true }), rows([sm('cut', 'cut')], [sm('copy', 'copy')], [sm('copyFormat', 'painter', { onDouble: () => (window as any).__runCmd('copyFormat', 'multi') })])] },
    { title: 'Font', w: 348, launcher: 'font', blocks: [rows([{ t: 'font' }, { t: 'size' }, sm('fontGrow', 'grow'), sm('fontShrink', 'shrink'), sm('clearFormat', 'clear')], [sm('bold', 'bold'), sm('italic', 'italic'), b({ cmd: 'underline', icon: 'underline', size: 'sm', menu: underlineMenu, split: true }), sm('strike', 'strike'), sm('subscript', 'sub'), sm('superscript', 'sup'), b({ icon: 'effects', size: 'sm', menu: effectsMenu, title: 'Text Effects and Typography', cmd: 'textEffect', arg: 'shadow', split: true }), { t: 'tcolor', kind: 'highlight', icon: 'highlight', label: 'Text Highlight Color' }, { t: 'tcolor', kind: 'fontColor', icon: 'color', label: 'Font Color' }, b({ icon: 'case', size: 'sm', menu: caseMenu, title: 'Change Case', cmd: 'changeCase' })])] },
    { title: 'Paragraph', w: 312, launcher: 'paragraph', blocks: [rows([b({ cmd: 'bullets', icon: 'ul', size: 'sm', menu: bulletMenu, split: true }), b({ cmd: 'numbering', icon: 'ol', size: 'sm', menu: numMenu, split: true }), b({ cmd: 'multilevel', icon: 'multi', size: 'sm', menu: multiMenu, split: true }), sep(), sm('indentLess', 'indentLess'), sm('indentMore', 'indentMore'), b({ cmd: 'sortParas', icon: 'sort', size: 'sm', menu: sortMenu }), sm('toggleMarks', 'pilcrow')], [sm('alignLeft', 'alignL'), sm('alignCenter', 'alignC'), sm('alignRight', 'alignR'), sm('alignJustify', 'alignJ'), b({ cmd: 'lineSpacing', icon: 'spacing', size: 'sm', menu: lineMenu, title: 'Line and Paragraph Spacing' }), { t: 'tcolor', kind: 'shading', icon: 'shading', label: 'Shading' }, b({ cmd: 'borders', icon: 'borders', size: 'sm', menu: bordersMenu, split: true, arg: 'bottom' })])] },
    { title: 'Styles', w: 592, min: 190, launcher: 'managestyles', blocks: [{ t: 'styles' }] },
    { title: 'Editing', w: 208, blocks: [rows([b({ cmd: 'find', icon: 'search', label: 'Find', size: 'smt', menu: findMenu, split: true })], [smt('replace', 'replace', 'Replace')], [b({ cmd: 'selectAll', icon: 'select', label: 'Select', size: 'smt', menu: selectMenu })])] },
  ] },
  { id: 'insert', title: 'Insert', groups: [
    { title: 'Pages', w: 110, blocks: [lg('coverPage', 'cover', 'Cover Page', { menu: coverMenu }), rows([smt('blankPage', 'blank', 'Blank Page')], [smt('pageBreak', 'pagebreak', 'Page Break')])] },
    { title: 'Tables', w: 90, blocks: [lg('insertTable', 'table', 'Table', { menu: (close) => <TableMenuProxy close={close} /> as any, popupWidth: 240 })] },
    { title: 'Illustrations', w: 320, blocks: [lg('pictureFile', 'image', 'Pictures'), lg('shape', 'shapes', 'Shapes', { menu: shapesMenu }), rows([b({ cmd: 'icons', icon: 'icons', label: 'Icons', size: 'smt' }), b({ cmd: 'smartart', icon: 'smartart', label: 'SmartArt', size: 'smt', menu: smartMenu })], [b({ cmd: 'chart', icon: 'chart', label: 'Chart', size: 'smt', menu: chartMenu }), smt('screenshot', 'screenshot', 'Screenshot')])] },
    { title: 'Media', w: 120, blocks: [lg('onlinePictures', 'online', 'Online Pictures')] },
    { title: 'Links', w: 120, blocks: [rows([smt('link', 'link', 'Link')], [smt('bookmark', 'bookmark', 'Bookmark')], [smt('crossRef', 'xref', 'Cross-reference')])] },
    { title: 'Comments', w: 80, blocks: [lg('newComment', 'comment', 'Comment')] },
    { title: 'Header & Footer', w: 140, blocks: [rows([b({ cmd: 'header', icon: 'header', label: 'Header', size: 'smt', menu: headerMenu })], [b({ cmd: 'footer', icon: 'footer', label: 'Footer', size: 'smt', menu: footerMenu })], [b({ cmd: 'pageNumber', icon: 'pagenum', label: 'Page Number', size: 'smt', menu: pnMenu })])] },
    { title: 'Text', w: 220, blocks: [rows([smt('textBox', 'textbox', 'Text Box'), b({ cmd: 'wordArt', icon: 'wordart', label: 'WordArt', size: 'smt', menu: wordartMenu })], [smt('dropCap', 'dropcap', 'Drop Cap'), smt('dateTime', 'date', 'Date & Time')], [smt('signatureLine', 'signature', 'Signature'), b({ cmd: 'quickParts', icon: 'quick', label: 'Quick Parts', size: 'smt', menu: fieldPartsMenu })]), rows([smt('field', 'field', 'Field'), b({ cmd: 'docProperty', icon: 'info', label: 'Property', size: 'smt', menu: propMenu })], [smt('objectOle', 'object', 'Object')])] },
    { title: 'Symbols', w: 110, blocks: [lg('equation', 'eq', 'Equation', { menu: eqMenu, split: true }), rows([smt('symbol', 'symbol', 'Symbol')], [smt('specialChars', 'symbol', 'Special')])] },
  ] },
  { id: 'draw', title: 'Draw', groups: [
    { title: 'Tools', w: 130, blocks: [{ t: 'tool', tool: 'select', icon: 'select', label: 'Select' }, { t: 'tool', tool: 'eraser', icon: 'eraser', label: 'Eraser' }, rows([smt('inkRuler', 'ruler', 'Ruler')], [smt('inkClear', 'trash', 'Clear ink')])] },
    { title: 'Pens', w: 360, blocks: [{ t: 'tool', tool: 'pen', icon: 'pen', label: 'Pen' }, { t: 'tool', tool: 'marker', icon: 'highlight', label: 'Highlighter' }, rows([{ t: 'pen', color: '#C00000' }, { t: 'pen', color: '#0070C0' }, { t: 'pen', color: '#00B050' }, { t: 'pen', color: '#000000' }, { t: 'pen', color: '#FFC000' }], [sm('penSize', 'minus', { arg: 1, title: 'Thin (1 pt)' }), sm('penSize', 'dot', { arg: 3, title: 'Medium (3 pt)' }), sm('penSize', 'plus', { arg: 6, title: 'Thick (6 pt)' })])] },
    { title: 'Convert', w: 180, blocks: [lg('inkShape', 'inkshape', 'Ink to Shape'), lg('inkMath', 'eq', 'Ink to Math')] },
    { title: 'Insert', w: 120, blocks: [lg('shape', 'shapes', 'Drawing', { menu: shapesMenu })] },
  ] },
  { id: 'design', title: 'Design', groups: [
    { title: 'Themes', w: 240, blocks: [lg('theme', 'theme', 'Themes', { menu: themeMenu }), rows([b({ cmd: 'themeColors', icon: 'colors', label: 'Colors', size: 'smt', menu: themeColorMenu })], [b({ cmd: 'themeFonts', icon: 'fonts', label: 'Fonts', size: 'smt', menu: themeFontMenu })], [smt('themeEffects', 'effects', 'Effects')])] },
    { title: 'Document Formatting', w: 440, blocks: [lg('styleSet', 'docfmt', 'Style Sets', { menu: styleSetMenu }), lg('paraSpacingPreset', 'paraspace', 'Paragraph Spacing', { menu: spacingMenu })] },
    { title: 'Page Background', w: 300, blocks: [lg('watermark', 'watermark', 'Watermark'), { t: 'tcolor', kind: 'pageColor', icon: 'pagecolor', label: 'Page Color', size: 'lg' }, lg('pageBorders', 'pageborder', 'Page Borders')] },
  ] },
  { id: 'layout', title: 'Layout', groups: [
    { title: 'Page Setup', w: 470, launcher: 'pagesetup', blocks: [lg('margins', 'margins', 'Margins', { menu: marginMenu }), lg('orientation', 'orient', 'Orientation', { menu: orientMenu }), lg('paperSize', 'size', 'Size', { menu: sizeMenu }), lg('columns', 'columns', 'Columns', { menu: colMenu }), rows([b({ cmd: 'pageBreak', icon: 'breaks', label: 'Breaks', size: 'smt', menu: breaksMenu })], [smt('lineNumbers', 'linenum', 'Line Numbers')], [smt('hyphenation', 'hyphen', 'Hyphenation')])] },
    { title: 'Paragraph', w: 230, launcher: 'paragraph', blocks: [rows([{ t: 'num', cmd: 'indentLeft', label: 'Left', unit: 'cm', field: 'left', conv: 2.54 / 96, step: 0.25, min: 0 }, { t: 'num', cmd: 'indentRight', label: 'Right', unit: 'cm', field: 'right', conv: 2.54 / 96, step: 0.25, min: 0 }], [{ t: 'num', cmd: 'spaceBefore', label: 'Before', unit: 'pt', field: 'before', step: 6, min: 0 }, { t: 'num', cmd: 'spaceAfter', label: 'After', unit: 'pt', field: 'after', step: 6, min: 0 }])] },
    { title: 'Arrange', w: 440, blocks: [lg('position', 'position', 'Position', { menu: positionMenu }), lg('wrapText', 'wrap', 'Wrap Text', { menu: wrapMenu }), lg('bringForward', 'front', 'Bring Forward'), lg('sendBackward', 'back', 'Send Backward'), rows([smt('selectionPane', 'selpane', 'Selection Pane'), b({ cmd: 'alignObj', icon: 'align', label: 'Align', size: 'smt', menu: alignObjMenu })], [smt('group', 'group', 'Group'), b({ cmd: 'rotate', icon: 'rotate', label: 'Rotate', size: 'smt', menu: rotateMenu })])] },
  ] },
  { id: 'references', title: 'References', groups: [
    { title: 'Table of Contents', w: 190, blocks: [lg('toc', 'toc', 'Table of Contents', { menu: tocMenu }), rows([b({ cmd: 'addText', icon: 'addtext', label: 'Add Text', size: 'smt', menu: addTextMenu })], [smt('tocUpdate', 'refresh', 'Update Table')], [b({ cmd: 'tocLevels', icon: 'toc', label: 'Show Levels', size: 'smt', menu: levelsMenu })])] },
    { title: 'Footnotes', w: 180, blocks: [lg('insertFootnote', 'footnote', 'Insert Footnote'), rows([smt('insertEndnote', 'endnote', 'Insert Endnote')], [smt('nextFootnote', 'nextfn', 'Next Footnote')], [smt('showNotes', 'shownotes', 'Show Notes')])] },
    { title: 'Citations & Bibliography', w: 300, blocks: [lg('insertCitation', 'cite', 'Insert Citation'), rows([smt('addSource', 'source', 'Add New Source')], [smt('manageSources', 'sources', 'Manage Sources')], [b({ cmd: 'citeStyle', icon: 'type', label: 'Style', size: 'smt', menu: citeStyleMenu })]), lg('bibliography', 'bib', 'Bibliography')] },
    { title: 'Captions', w: 220, blocks: [lg('insertCaption', 'caption', 'Insert Caption'), rows([smt('tableOfFigures', 'tof', 'Table of Figures')], [smt('updateFields', 'refresh', 'Update Table')], [smt('crossRef', 'xref', 'Cross-reference')])] },
    { title: 'Index', w: 200, blocks: [lg('markEntry', 'mark', 'Mark Entry'), rows([smt('insertIndex', 'index', 'Insert Index')], [smt('updateIndex', 'refresh', 'Update Index')])] },
    { title: 'Authorities', w: 190, blocks: [lg('markCitation', 'authorities', 'Mark Citation'), lg('insertToa', 'toc', 'Insert Table')] },
  ] },
  { id: 'mailings', title: 'Mailings', groups: [
    { title: 'Create', w: 160, blocks: [lg('envelopes', 'envelope', 'Envelopes'), lg('labels', 'labels', 'Labels')] },
    { title: 'Start Mail Merge', w: 210, blocks: [lg('startMerge', 'merge', 'Start Mail Merge'), rows([b({ cmd: 'selectRecipients', icon: 'recipients', label: 'Select Recipients', size: 'smt', menu: [m('selectRecipients', undefined, 'Use an Existing List (CSV)…'), m('typeRecipients', undefined, 'Type a New List…')] })], [smt('editRecipients', 'editrec', 'Edit Recipient List')])] },
    { title: 'Write & Insert Fields', w: 360, blocks: [lg('addressBlock', 'address', 'Address Block'), lg('greetingLine', 'greeting', 'Greeting Line'), lg('insertMergeField', 'mfield', 'Insert Merge Field'), rows([smt('mergeRules', 'rules', 'Rules')], [smt('matchFields', 'match', 'Match Fields')], [smt('updateLabels', 'refresh', 'Update Labels')])] },
    { title: 'Preview Results', w: 290, blocks: [lg('previewResults', 'preview', 'Preview Results'), rows([sm('mergePrev', 'left'), sm('mergeNext', 'right')], [smt('findRecipient', 'findrec', 'Find Recipient')], [smt('checkErrors', 'errors', 'Check for Errors')])] },
    { title: 'Finish', w: 180, blocks: [lg('finishMerge', 'finish', 'Finish & Merge')] },
  ] },
  { id: 'review', title: 'Review', groups: [
    { title: 'Proofing', w: 210, blocks: [lg('spelling', 'spell', 'Spelling'), rows([smt('grammar', 'grammar', 'Grammar')], [smt('thesaurus', 'thes', 'Thesaurus')], [smt('wordCount', 'count', 'Word Count')])] },
    { title: 'Speech', w: 100, blocks: [lg('readAloud', 'read', 'Read Aloud')] },
    { title: 'Language', w: 140, blocks: [lg('translate', 'translate', 'Translate'), lg('setLanguage', 'lang', 'Language')] },
    { title: 'Comments', w: 190, blocks: [lg('newComment', 'comment', 'New Comment'), rows([smt('deleteComment', 'delcmt', 'Delete')], [sm('prevComment', 'left', { title: 'Previous Comment' }), sm('nextComment', 'right', { title: 'Next Comment' })], [smt('showComments', 'cmts', 'Show Comments')])] },
    { title: 'Tracking', w: 270, blocks: [lg('toggleTrack', 'track', 'Track Changes'), rows([b({ cmd: 'displayReview', arg: 'all', icon: 'markup', label: 'Display for Review', size: 'smt', menu: displayMenu })], [smt('showMarkup', 'markup', 'Show Markup')], [smt('reviewPane', 'revpane', 'Reviewing Pane')])] },
    { title: 'Changes', w: 220, blocks: [lg('accept', 'accept', 'Accept', { menu: acceptMenu, split: true }), lg('reject', 'reject', 'Reject', { menu: rejectMenu, split: true }), rows([sm('prevChange', 'left', { title: 'Previous Change' })], [sm('nextChange', 'right', { title: 'Next Change' })])] },
    { title: 'Compare', w: 150, blocks: [lg('compare', 'compare', 'Compare'), lg('combine', 'merge', 'Combine')] },
    { title: 'Protect', w: 150, blocks: [lg('restrictEditing', 'protect', 'Restrict Editing')] },
  ] },
  { id: 'view', title: 'View', groups: [
    { title: 'Views', w: 300, blocks: [lg('viewRead', 'readmode', 'Read Mode'), lg('viewPrint', 'printlayout', 'Print Layout'), lg('viewWeb', 'web', 'Web Layout'), lg('viewOutline', 'outlineview', 'Outline'), lg('viewDraft', 'draft', 'Draft')] },
    { title: 'Immersive', w: 140, blocks: [lg('focus', 'focus', 'Focus'), lg('immersive', 'immersive', 'Immersive Reader')] },
    { title: 'Page Movement', w: 150, blocks: [lg('pageVertical', 'vertical', 'Vertical'), lg('pageSide', 'side', 'Side to Side')] },
    { title: 'Show', w: 170, blocks: [rows([{ t: 'chk', cmd: 'ruler', label: 'Ruler', field: 'ruler' }], [{ t: 'chk', cmd: 'gridlines', label: 'Gridlines', field: 'grid' }], [{ t: 'chk', cmd: 'navPane', label: 'Navigation Pane', field: 'navPane' }])] },
    { title: 'Zoom', w: 230, blocks: [lg('zoomDialog', 'zoom', 'Zoom'), lg('zoom100', 'page1', '100%'), rows([smt('zoomOnePage', 'page1', 'One Page')], [smt('zoomMulti', 'pagesmulti', 'Multiple Pages')], [smt('zoomWidth', 'pagewidth', 'Page Width')])] },
    { title: 'Window', w: 300, blocks: [lg('newWindow', 'newwin', 'New Window'), lg('arrangeAll', 'arrange', 'Arrange All'), lg('split', 'split', 'Split'), rows([smt('sideBySide', 'side2', 'View Side by Side')], [smt('syncScroll', 'sync', 'Synchronous Scrolling')], [b({ cmd: 'switchWindows', icon: 'switch', label: 'Switch Windows', size: 'smt', menu: (close) => <SwitchMenuProxy close={close} /> as any })])] },
    { title: 'Macros', w: 100, blocks: [lg('viewMacros', 'macros', 'Macros', { menu: [m('viewMacros', undefined, 'View Macros'), m('recordMacro', undefined, 'Record / Stop Macro')] })] },
  ] },
  { id: 'help', title: 'Help', groups: [
    { title: 'Help', w: 500, blocks: [lg('help', 'help', 'Help'), lg('help', 'search', 'Search Help'), lg('help', 'training', 'Training'), lg('contactSupport', 'support', 'Contact Support'), lg('feedback', 'feedback', 'Feedback'), lg('shortcuts', 'keyboard', 'Keyboard Shortcuts'), lg('about', 'info', 'About AuraWord')] },
  ] },
  { id: 'developer', title: 'Developer', groups: [
    { title: 'Code', w: 240, blocks: [lg('viewMacros', 'macros', 'Macros'), lg('recordMacro', 'record', 'Record Macro'), lg('vba', 'dev', 'Visual Basic')] },
    { title: 'Add-ins', w: 100, blocks: [lg('options', 'quick', 'Add-ins')] },
    { title: 'Controls', w: 320, blocks: [lg('contentControl', 'controls', 'Content Controls', { menu: ccMenu }), rows([smt('contentControl', 'check2', 'Check Box', { arg: 'checkbox' })], [smt('contentControl', 'date', 'Date Picker', { arg: 'date' })])] },
    { title: 'XML', w: 100, blocks: [lg('xmlMap', 'xml', 'XML Mapping')] },
    { title: 'Protect', w: 130, blocks: [lg('restrictEditing', 'protect', 'Restrict Editing')] },
  ] },
  // ---- contextual ----
  { id: 'tabledesign', title: 'Table Design', ctx: true, show: (s) => s.fmt.inTable, groups: [
    { title: 'Table Style Options', w: 190, blocks: [rows([smt('tblHeader', 'headrow', 'Header Row')], [smt('tblBanded', 'band', 'Banded Rows')], [smt('tblFirstCol', 'tcol', 'First Column')])] },
    { title: 'Table Styles', w: 320, blocks: [lg('tblStyle', 'table', 'Table Styles', { menu: tstyleMenu }), { t: 'tcolor', kind: 'shading', icon: 'shading', label: 'Shading', size: 'lg' }, lg('tblBorderStyle', 'borders', 'Borders', { menu: tblBorderMenu })] },
    { title: 'Borders', w: 240, blocks: [rows([smt('tblDraw', 'pen', 'Draw Borders')], [smt('tblDelete', 'trash', 'Delete Table')])] },
  ] },
  { id: 'tablelayout', title: 'Table Layout', ctx: true, show: (s) => s.fmt.inTable, groups: [
    { title: 'Table', w: 150, blocks: [rows([b({ cmd: 'tblSelect', icon: 'select', label: 'Select', size: 'smt', menu: tblSelectMenu })], [smt('tblGrid', 'grid', 'View Gridlines')], [smt('tblProps', 'tprops', 'Properties')])] },
    { title: 'Rows & Columns', w: 340, blocks: [b({ cmd: 'tblDelete', icon: 'trash', label: 'Delete', size: 'md', menu: delMenu }), rows([smt('tblRowAbove', 'rowup', 'Insert Above')], [smt('tblRowBelow', 'rowdown', 'Insert Below')]), rows([smt('tblColLeft', 'colleft', 'Insert Left')], [smt('tblColRight', 'colright', 'Insert Right')])] },
    { title: 'Merge', w: 210, blocks: [lg('tblMerge', 'merge2', 'Merge Cells'), lg('tblSplit', 'split2', 'Split Cells'), lg('tblSplitTable', 'split', 'Split Table')] },
    { title: 'Cell Size', w: 270, blocks: [b({ cmd: 'tblAutoFit', icon: 'autofit', label: 'AutoFit', size: 'md', menu: autoFitMenu }), rows([smt('tblDistRows', 'dist', 'Distribute Rows')], [smt('tblDistCols', 'dist', 'Distribute Columns')])] },
    { title: 'Alignment', w: 260, blocks: [b({ cmd: 'tblAlign', icon: 'alignC', label: 'Alignment', size: 'md', menu: cellAlignMenu }), b({ cmd: 'tblDir', icon: 'rotate', label: 'Direction', size: 'md', menu: dirMenu }), b({ cmd: 'tblMargins', icon: 'margins', label: 'Margins', size: 'md', menu: marginsCellMenu })] },
    { title: 'Data', w: 260, blocks: [lg('tblSort', 'sort', 'Sort'), lg('tblFormula', 'tformula', 'Formula'), lg('tblRepeat', 'headrow', 'Repeat Header Rows')] },
  ] },
  { id: 'picture', title: 'Picture Format', ctx: true, show: (s) => s.selObj === 'image', groups: [
    { title: 'Adjust', w: 340, blocks: [lg('imgRemoveBg', 'bg', 'Remove Background'), rows([b({ cmd: 'imgCorrect', icon: 'correct', label: 'Corrections', size: 'smt', menu: correctMenu })], [b({ cmd: 'imgColor', icon: 'colors', label: 'Color', size: 'smt', menu: imgColorMenu })], [smt('imgArtistic', 'artistic', 'Artistic Effects')]), rows([b({ cmd: 'imgTransp', icon: 'transp', label: 'Transparency', size: 'smt', menu: transpMenu })], [smt('imgCompress', 'compress', 'Compress Pictures')], [smt('imgChange', 'change', 'Change Picture')]), sm('imgReset', 'reset', { title: 'Reset Picture' })] },
    { title: 'Picture Styles', w: 260, blocks: [lg('imgStyle', 'pstyle', 'Picture Styles', { menu: picStyleMenu }), rows([{ t: 'tcolor', kind: 'imgBorder', icon: 'outline', label: 'Picture Border' }], [b({ cmd: 'imgEffects', icon: 'effectsb', label: 'Picture Effects', size: 'smt', menu: imgEffectsMenu })], [smt('imgLayout', 'layout', 'Layout')])] },
    { title: 'Accessibility', w: 90, blocks: [lg('imgAlt', 'alt', 'Alt Text')] },
    { title: 'Arrange', w: 420, blocks: [lg('position', 'position', 'Position', { menu: positionMenu }), lg('wrapText', 'wrap', 'Wrap Text', { menu: wrapMenu }), lg('bringForward', 'front', 'Bring Forward'), lg('sendBackward', 'back', 'Send Backward'), rows([smt('selectionPane', 'selpane', 'Selection Pane')], [b({ cmd: 'alignObj', icon: 'align', label: 'Align', size: 'smt', menu: alignObjMenu })], [b({ cmd: 'rotate', icon: 'rotate', label: 'Rotate', size: 'smt', menu: rotateMenu })])] },
    { title: 'Size', w: 260, launcher: 'imagelayout', blocks: [lg('imgCrop', 'crop', 'Crop'), { t: 'num', cmd: 'imgH', label: 'Height', unit: 'px', field: 'objh', step: 10, min: 4 }, { t: 'num', cmd: 'imgW', label: 'Width', unit: 'px', field: 'objw', step: 10, min: 4 }] },
  ] },
  { id: 'shape', title: 'Shape Format', ctx: true, show: (s) => s.selObj === 'shape' || s.selObj === 'wordart', groups: [
    { title: 'Insert Shapes', w: 240, blocks: [lg('shape', 'shapes', 'Shapes', { menu: shapesMenu }), rows([b({ cmd: 'shapeEdit', icon: 'edit', label: 'Edit Shape', size: 'smt', menu: editShapeMenu })], [smt('shapeText', 'addtextshape', 'Add Text'), smt('wordartEdit', 'wordart', 'Edit WordArt')])] },
    { title: 'Shape Styles', w: 330, blocks: [{ t: 'tcolor', kind: 'shapeFill', icon: 'fill', label: 'Shape Fill', size: 'lg' }, { t: 'tcolor', kind: 'shapeOutline', icon: 'outline', label: 'Shape Outline', size: 'lg' }, lg('shapeWeight', 'minus', 'Weight', { menu: weightMenu }), lg('shapeEffects', 'effectsb', 'Shape Effects', { menu: shapeEffMenu })] },
    { title: 'WordArt Styles', w: 220, blocks: [{ t: 'tcolor', kind: 'shapeTextColor', icon: 'textfill', label: 'Text Fill', size: 'lg' }, lg('wordartStyle', 'wordart', 'WordArt Style', { menu: [0, 1, 2, 3, 4].map((i) => m('wordartStyle', i, `Style ${i + 1}`)) })] },
    { title: 'Arrange', w: 420, blocks: [lg('position', 'position', 'Position', { menu: positionMenu }), lg('wrapText', 'wrap', 'Wrap Text', { menu: wrapMenu }), lg('bringForward', 'front', 'Bring Forward'), lg('sendBackward', 'back', 'Send Backward'), rows([smt('selectionPane', 'selpane', 'Selection Pane')], [smt('group', 'group', 'Group')], [b({ cmd: 'rotate', icon: 'rotate', label: 'Rotate', size: 'smt', menu: rotateMenu })])] },
    { title: 'Size', w: 200, blocks: [{ t: 'num', cmd: 'imgH', label: 'Height', unit: 'px', field: 'objh', step: 10, min: 4 }, { t: 'num', cmd: 'imgW', label: 'Width', unit: 'px', field: 'objw', step: 10, min: 4 }] },
  ] },
  { id: 'chart', title: 'Chart Design', ctx: true, show: (s) => s.selObj === 'chart', groups: [
    { title: 'Chart Layouts', w: 240, blocks: [lg('chartTitle', 'title', 'Add Chart Element', { menu: [m('chartTitle', undefined, 'Chart Title (toggle)'), m('chartLegend', undefined, 'Legend (toggle)')] }), lg('chartLayout', 'layout', 'Quick Layout', { menu: chartLayoutMenu })] },
    { title: 'Chart Styles', w: 160, blocks: [lg('chartType', 'chart', 'Change Chart Type', { menu: chartTypeMenu })] },
    { title: 'Data', w: 260, blocks: [lg('chartSwitch', 'switchrc', 'Switch Row/Column'), lg('chartData', 'data', 'Select Data'), lg('chartData', 'edit', 'Edit Data')] },
    { title: 'Format', w: 300, blocks: [{ t: 'tcolor', kind: 'shapeFill', icon: 'fill', label: 'Shape Fill', size: 'lg' }, lg('wrapText', 'wrap', 'Wrap Text', { menu: wrapMenu }), lg('position', 'position', 'Position', { menu: positionMenu }), lg('selectionPane', 'selpane', 'Selection Pane'), { t: 'num', cmd: 'imgH', label: 'Height', unit: 'px', field: 'objh', step: 10, min: 40 }, { t: 'num', cmd: 'imgW', label: 'Width', unit: 'px', field: 'objw', step: 10, min: 40 }] },
  ] },
  { id: 'smartart', title: 'SmartArt Design', ctx: true, show: (s) => s.selObj === 'smartart', groups: [
    { title: 'Create Graphic', w: 360, blocks: [lg('smartAdd', 'plus', 'Add Shape'), lg('smartBullet', 'ul', 'Add Bullet'), lg('smartEdit', 'edit', 'Text Pane'), lg('smartEdit', 'promote', 'Promote / Demote'), lg('smartEdit', 'up2', 'Move Up / Down'), lg('smartEdit', 'rtl', 'Right to Left')] },
    { title: 'Layouts', w: 140, blocks: [lg('smartLayout', 'layout', 'Change Layout', { menu: smartLayoutMenu })] },
    { title: 'SmartArt Styles', w: 220, blocks: [lg('smartColor', 'colors', 'Change Colors', { menu: [0, 1, 2, 3, 5].map((i) => m('smartColor', i, `Color ${i + 1}`)) }), lg('imgReset', 'reset', 'Reset Graphic')] },
  ] },
  { id: 'equation', title: 'Equation Design', ctx: true, show: (s) => s.selObj === 'eq', groups: [
    { title: 'Tools', w: 200, blocks: [lg('equation', 'eq', 'Professional / Linear', { desc: 'Редактор LaTeX-подобной линейной записи с предпросмотром' }), lg('equation', 'edit', 'Edit Equation')] },
    ...[['Symbols', ['Operators']], ['Structures', eqGroups.slice(0, 5)], ['Structures 2', eqGroups.slice(5, 10)]].map(([title, gs]) => ({ title: title as string, w: 380, blocks: (gs as string[]).map((g) => lg('eqTemplate', 'eq', g, { menu: eqGroupMenu(g) })) })),
  ] },
  { id: 'hftools', title: 'Header & Footer', ctx: true, show: (s) => s.hfMode, groups: [
    { title: 'Header & Footer', w: 290, blocks: [lg('header', 'header', 'Header', { menu: headerMenu }), lg('footer', 'footer', 'Footer', { menu: footerMenu }), lg('pageNumber', 'pagenum', 'Page Number', { menu: pnMenu })] },
    { title: 'Insert', w: 240, blocks: [lg('hfDate', 'date', 'Date & Time'), lg('hfNumPages', 'count', 'Number of Pages'), lg('quickParts', 'quick', 'Quick Parts', { menu: fieldPartsMenu })] },
    { title: 'Navigation', w: 300, blocks: [lg('hfGoHeader', 'up2', 'Go to Header'), lg('hfGoFooter', 'down2', 'Go to Footer'), lg('hfPrevSection', 'left', 'Previous'), lg('hfNextSection', 'right', 'Next'), lg('hfLink', 'link', 'Link to Previous')] },
    { title: 'Options', w: 260, blocks: [rows([{ t: 'chk', cmd: 'hfFirst', label: 'Different First Page', field: 'titlepg' }], [{ t: 'chk', cmd: 'hfOddEven', label: 'Different Odd & Even Pages', field: 'evenodd' }])] },
    { title: 'Close', w: 120, blocks: [lg('hfClose', 'x', 'Close Header and Footer')] },
  ] },
];
import { TableMenuProxy, SwitchMenuProxy } from './ribbonProxies';
