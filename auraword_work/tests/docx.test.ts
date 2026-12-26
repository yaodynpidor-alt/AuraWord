// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { parseDocument, modelToHtml } from '../src/model/domModel';
import { writeDocx } from '../src/docx/write';
import { readDocx } from '../src/docx/read';
import { defaultStyles } from '../src/model/styles';
import { defaultProps } from '../src/model/types';
import { parseLatex, toMathML, toOMML } from '../src/model/math';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const secAttr = 'data-sid="s1" data-pw="794" data-ph="1123" data-mt="96" data-mb="96" data-ml="96" data-mr="96"';
const sec2 = 'data-sid="s2" data-pw="1123" data-ph="794" data-mt="72" data-mb="72" data-ml="72" data-mr="72" data-orient="landscape" data-cols="2"';
const SRC = `
<div class="sec" ${secAttr}>
<div class="hf-src" data-hf="header-default" hidden><p data-style="Header">Колонтитул <span class="fld" data-instr="PAGE">1</span></p></div>
<p data-style="Heading1">Заголовок Heading</p>
<p data-style="Normal" style="text-align:justify">Привет, <span style="font-weight:700">жирный</span> и <span style="font-style:italic;color:#FF0000;font-size:14pt">курсив</span> Hello world<sup class="fnref" data-fn="f1" data-kind="fn">1</sup></p>
<ul style="list-style-type:disc"><li>Пункт 1<ul style="list-style-type:circle"><li>Вложенный</li></ul></li><li>Пункт 2</li></ul>
<ol style="list-style-type:upper-roman"><li>One</li><li>Two</li></ol>
<table class="tbl" data-bd="all|1|#000000" data-header="1" style="width:400px"><colgroup><col style="width:200px"><col style="width:100px"><col style="width:100px"></colgroup><tbody>
<tr><td colspan="2" style="background-color:#FFFF00"><p data-style="Normal">A1:B1</p></td><td rowspan="2"><p data-style="Normal">C1:C2</p></td></tr>
<tr><td>A2</td><td>B2</td></tr></tbody></table>
<p data-style="Normal"><span class="obj imgbox" data-obj="image" data-w="100" data-h="50" data-wrap="square-r" data-rot="0" data-crop="0.1,0,0,0"><img src="${PNG}" alt="pic"></span>Текст с <ins class="rev" data-rid="1" data-author="Ann" data-date="2024-01-01T00:00:00Z">вставкой</ins><del class="rev" data-rid="2" data-author="Ann" data-date="2024-01-01T00:00:00Z">удалением</del> и <span class="cmt" data-cid="c1">комментарием</span>. <span class="obj eq" data-obj="eq" data-latex="\\frac{a}{b}+x^{2}"></span></p>
</div>
<div class="sec" ${sec2}><p data-style="Normal">Секция 2 альбомная</p></div>
<div class="note-src" data-fn="f1" data-kind="fn" hidden><p data-style="FootnoteText">Текст сноски</p></div>`;

async function roundtrip() {
  const root = document.createElement('div'); root.innerHTML = SRC;
  const model = parseDocument(root, { styles: defaultStyles(), comments: [{ id: 'c1', author: 'Ann', date: '2024-01-01T00:00:00Z', text: 'Коммент', resolved: false }, { id: 'c2', author: 'Bob', date: '2024-01-02T00:00:00Z', text: 'Ответ', resolved: true, parent: 'c1' }], props: { ...defaultProps(), title: 'T' }, trackRevisions: true });
  const bytes = await writeDocx(model);
  return { model, bytes, back: await readDocx(bytes) };
}
describe('DOCX round trip', () => {
  it('parses DOM into structured model', async () => {
    const { model } = await roundtrip();
    expect(model.sections).toHaveLength(2);
    const b = model.sections[0].blocks;
    expect(b[0]).toMatchObject({ k: 'p', style: 'Heading1' });
    expect(b.filter((x) => x.k === 'p' && x.list)).toHaveLength(5);
    expect(b.find((x) => x.k === 'tbl')).toBeTruthy();
    expect(model.notes[0].blocks[0]).toMatchObject({ k: 'p' });
  });
  it('writes a valid OOXML package with required parts', async () => {
    const { bytes } = await roundtrip();
    const z = await JSZip.loadAsync(bytes);
    for (const f of ['[Content_Types].xml', 'word/document.xml', 'word/styles.xml', 'word/numbering.xml', 'word/footnotes.xml', 'word/comments.xml', 'word/commentsExtended.xml', 'word/header1.xml', 'docProps/core.xml']) expect(z.file(f), f).toBeTruthy();
    const doc = await z.file('word/document.xml')!.async('string');
    expect(doc).toContain('<w:ins '); expect(doc).toContain('<w:delText'); expect(doc).toContain('w:vMerge'); expect(doc).toContain('w:gridSpan'); expect(doc).toContain('<m:f>'); expect(doc).toContain('w:orient="landscape"'); expect(doc).toContain('wp:anchor');
    expect(doc).toContain('<w:commentRangeStart'); expect(doc).toContain('w:footnoteReference');
    expect(Object.keys(z.files).some((n) => n.startsWith('word/media/'))).toBe(true);
  });
  it('re-reads text, formatting, lists, tables, sections, comments, revisions, notes', async () => {
    const { back } = await roundtrip();
    expect(back.sections).toHaveLength(2);
    expect(back.sections[1].props.orient).toBe('landscape'); expect(back.sections[1].props.cols).toBe(2);
    expect(back.sections[0].hf['header-default']).toBeTruthy();
    const html = modelToHtml(back);
    expect(html).toContain('Привет, '); expect(html).toContain('font-weight:700'); expect(html).toContain('font-style:italic'); expect(html).toContain('color:#FF0000'); expect(html).toContain('font-size:14pt');
    expect(html).toContain('<ins class="rev"'); expect(html).toContain('<del class="rev"'); expect(html).toContain('data-cid="c0"');
    expect(html).toContain('colspan="2"'); expect(html).toContain('rowspan="2"'); expect(html).toContain('background-color:#FFFF00');
    expect(html).toContain('upper-roman'); expect(html).toContain('circle'); expect(html).toContain('data-wrap="square-r"');
    expect(back.notes).toHaveLength(1); expect(back.comments).toHaveLength(2); expect(back.comments[1].parent).toBe(back.comments[0].id); expect(back.comments[1].resolved).toBe(true);
    expect(back.trackRevisions).toBe(true);
    expect(html).toContain('\\frac{a}{b}+{x}^{2}');
  });
  it('is stable on a second round trip (model equality of text structure)', async () => {
    const { back } = await roundtrip();
    const root = document.createElement('div'); root.innerHTML = modelToHtml(back);
    const again = parseDocument(root, { styles: back.styles, comments: back.comments, props: back.props, trackRevisions: true });
    const bytes2 = await writeDocx(again); const back2 = await readDocx(bytes2);
    const txt = (m: typeof back) => JSON.stringify(m.sections.map((s) => s.blocks.map((b) => (b.k === 'p' ? b.inlines.length + ':' + b.style : 'tbl:' + b.rows.length))));
    expect(txt(back2)).toBe(txt(back));
  });
});
describe('math', () => {
  it('converts LaTeX subset to MathML and OMML', () => {
    const ast = parseLatex('x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}');
    expect(toMathML(ast)).toContain('<mfrac>'); expect(toMathML(ast)).toContain('<msqrt>'); expect(toOMML(ast)).toContain('<m:rad>');
    expect(toOMML(parseLatex('\\sum_{i=1}^{n}i^{2}'))).toContain('<m:nary>');
    expect(toMathML(parseLatex('\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}'))).toContain('<mtable>');
  });
});
