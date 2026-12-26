import type { Doc, Para, Table } from '@/engine/types';
import { makeTable, newDoc, newPara } from '@/engine/doc';
import { shapeDataUrl } from '@/ui/shapes';

const LOREM = 'Современные текстовые процессоры решают задачу точной вёрстки: текст разбивается на строки, строки группируются в страницы, а изменения в одном абзаце не должны заставлять пересчитывать весь документ. Именно поэтому AuraWord хранит документ как структуру абзацев и фрагментов, а не как одну HTML-строку. ';

const p = (text: string, extra: Partial<Para> = {}): Para => newPara({ runs: [{ text, f: {} }], ...extra });

export function makeDemo(): Doc {
  const d = newDoc();
  const t: Table = makeTable(4, 3);
  const cells = [['Раздел', 'Статус', 'Приоритет'], ['Ядро документа', 'Готово', 'P0'], ['DOCX', 'Частично', 'P1'], ['Диаграммы', 'Нет', 'P2']];
  t.rows.forEach((r, i) => r.cells.forEach((c, j) => { c.paras[0] = { ...c.paras[0], runs: [{ text: cells[i][j], f: i === 0 ? { b: true } : {} }] }; if (i === 0) c.shade = '#DDEBF7'; }));
  t.rows[0].header = true;
  d.blocks = [
    p('AuraWord: демонстрационный документ', { style: 'Title' }),
    p('Редактор с собственным движком документа и постраничной вёрсткой', { style: 'Subtitle' }),
    p('1. Введение', { style: 'Heading1' }),
    newPara({ runs: [{ text: LOREM + 'Попробуйте ', f: {} }, { text: 'полужирный', f: { b: true } }, { text: ', ', f: {} }, { text: 'курсив', f: { i: true } }, { text: ', ', f: {} }, { text: 'подчёркнутый', f: { u: true } }, { text: ' и ', f: {} }, { text: 'цветной', f: { color: '#C00000' } }, { text: ' текст.', f: {} }], align: 'justify' }),
    p('2. Списки и таблицы', { style: 'Heading1' }),
    p('Маркированный список:', {}),
    p('Первый пункт', { list: { type: 'bullet', level: 0 } }),
    p('Вложенный пункт', { list: { type: 'bullet', level: 1 } }),
    p('Второй пункт', { list: { type: 'bullet', level: 0 } }),
    p('Нумерованный список:', {}),
    p('Откройте DOCX', { list: { type: 'number', level: 0 } }),
    p('Отредактируйте текст', { list: { type: 'number', level: 0 } }),
    p('Сохраните файл', { list: { type: 'number', level: 0 } }),
    t,
    p('', {}),
    newPara({ runs: [{ text: 'Фигура: ', f: {} }, { text: '\uFFFC', f: { img: { src: shapeDataUrl('round'), w: 160, h: 96 } } }] }),
    p('3. Длинный раздел', { style: 'Heading1' }),
    ...Array.from({ length: 14 }, (_, i) => p(`Абзац ${i + 1}. ` + LOREM.repeat(2), { align: 'justify' })),
    p('4. Заключение', { style: 'Heading1' }),
    p(LOREM),
  ];
  d.footer = { text: 'Страница {PAGE} из {NUMPAGES}', align: 'center' };
  return d;
}

/** Synthetic large document for performance measurements (≈ `pages` pages). */
export function makeLarge(pages: number): Doc {
  const d = newDoc();
  const blocks: Doc['blocks'] = [];
  for (let i = 0; i < pages * 3; i++) {
    if (i % 12 === 0) blocks.push(p(`Глава ${i / 12 + 1}`, { style: 'Heading1' }));
    blocks.push(p(LOREM.repeat(3), { align: 'justify' }));
    blocks.push(newPara({ runs: [{ text: 'Слова ', f: {} }, { text: 'с форматированием', f: { b: true, color: '#185ABD' } }, { text: ` и числами ${i}. ` + LOREM, f: { i: i % 2 === 0 } }] }));
    if (i % 40 === 20) blocks.push(makeTable(5, 4));
  }
  d.blocks = blocks;
  d.footer = { text: '{PAGE} / {NUMPAGES}', align: 'center' };
  return d;
}

export function docFromText(text: string): Doc {
  const d = newDoc();
  d.blocks = text.replace(/\r\n?/g, '\n').split('\n').map((l) => p(l));
  return d;
}
