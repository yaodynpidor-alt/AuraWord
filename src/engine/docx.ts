import { parseSmart, serializeSmart, smartDataUrl, type SmartArtData } from './smartart';
import JSZip from 'jszip';
import {
  type Align, type Block, type Cell, type Comment, type Doc, type Note, type Para, type Row, type Run, type RunFmt, type StyleDef,
  type Table, type TrackMark, FN_CHAR, IMG_CHAR,
} from './types';
import { DEFAULT_STYLES, defaultPage } from './styles';
import { newDoc, newPara, normRuns, plen, ptext, uid, indexDoc } from './doc';

/* =========================================================================
 *  DOCX (OOXML WordprocessingML) reader / writer
 * ========================================================================= */

export const HL_COLORS: Record<string, string> = {
  yellow: '#FFFF00', green: '#00FF00', cyan: '#00FFFF', magenta: '#FF00FF', blue: '#0000FF', red: '#FF0000',
  darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000',
  darkYellow: '#808000', darkGray: '#808080', lightGray: '#C0C0C0', black: '#000000',
};

const STD_NAMES: Record<string, string> = {
  Normal: 'Normal', NoSpacing: 'No Spacing', Heading1: 'heading 1', Heading2: 'heading 2', Heading3: 'heading 3', Heading4: 'heading 4',
  Title: 'Title', Subtitle: 'Subtitle', Quote: 'Quote', ListParagraph: 'List Paragraph', TOCHeading: 'TOC Heading',
  TOC1: 'toc 1', TOC2: 'toc 2', TOC3: 'toc 3', Bibliography: 'Bibliography', NoteText: 'footnote text',
};
const NAME_TO_ID: Record<string, string> = Object.fromEntries(Object.entries(STD_NAMES).map(([k, v]) => [v.toLowerCase(), k]));

const xe = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tw = (pt: number) => Math.round(pt * 20);
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const hex = (c: string) => c.replace('#', '').toUpperCase();

/* -------------------------------------------------------------- writer */

interface Rel { id: string; type: string; target: string; external?: boolean }

function dataUrl(src: string): { mime: string; b64: string } | null {
  const m = /^data:([^;,]+)(?:;[a-z-]+=[^;,]+)*(;base64)?,(.*)$/s.exec(src);
  if (!m) return null;
  if (m[2]) return { mime: m[1], b64: m[3] };
  return { mime: m[1], b64: btoa(unescape(encodeURIComponent(decodeURIComponent(m[3])))) };
}

async function rasterize(src: string, w: number, h: number): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * 2)); c.height = Math.max(1, Math.round(h * 2));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/png'));
    };
    img.onerror = () => rej(new Error('img'));
    img.src = src;
  });
}

export async function writeDocx(doc: Doc): Promise<Uint8Array> {
  const zip = new JSZip();
  const rels: Rel[] = [];
  const media: { name: string; b64: string }[] = [];
  let relN = 0;
  const addRel = (type: string, target: string, external = false) => {
    const id = 'rId' + ++relN;
    rels.push({ id, type, target, external });
    return id;
  };
  const RT = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  addRel(RT + 'styles', 'styles.xml');
  addRel(RT + 'numbering', 'numbering.xml');
  addRel(RT + 'settings', 'settings.xml');

  const imgRel = new Map<string, string>();
  const imgIds = new Map<string, number>();
  const linkRel = new Map<string, string>();
  const noteNum = new Map<string, number>();
  const noteList: Note[] = [];
  const commentNum = new Map<string, number>();
  doc.comments.forEach((c, i) => commentNum.set(c.id, i));
  const smartList: string[] = [];
  let bmId = 100, trackId = 1, drawId = 1;
  const nums: { id: number }[] = [];
  const anchorTargets = new Set<string>();
  for (const p of indexDoc(doc).order) for (const r of p.runs) if (r.f.link?.startsWith('#')) anchorTargets.add(r.f.link.slice(1));

  const imageRel = async (src: string, w: number, h: number): Promise<string | null> => {
    if (imgRel.has(src)) return imgRel.get(src)!;
    let s = src;
    let d = dataUrl(s);
    if (d && !/^image\/(png|jpeg|jpg|gif|bmp)$/.test(d.mime)) {
      try { s = await rasterize(s, w, h); d = dataUrl(s); } catch { return null; }
    }
    if (!d) return null;
    const ext = d.mime.includes('jpeg') || d.mime.includes('jpg') ? 'jpeg' : d.mime.split('/')[1];
    const name = `image${media.length + 1}.${ext}`;
    media.push({ name, b64: d.b64 });
    const id = addRel(RT + 'image', 'media/' + name);
    imgRel.set(src, id);
    return id;
  };
  // pre-resolve images (async) so the paragraph writer can stay synchronous
  for (const p of indexDoc(doc).order) for (const r of p.runs) if (r.f.img) await imageRel(r.f.img.src, r.f.img.w, r.f.img.h);

  const rPr = (f: RunFmt, extra = ''): string => {
    let s = '';
    if (f.font) s += `<w:rFonts w:ascii="${xe(f.font)}" w:hAnsi="${xe(f.font)}" w:cs="${xe(f.font)}"/>`;
    if (f.b) s += '<w:b/><w:bCs/>';
    if (f.i) s += '<w:i/><w:iCs/>';
    if (f.caps) s += '<w:caps/>';
    if (f.s) s += '<w:strike/>';
    if (f.color) s += `<w:color w:val="${hex(f.color)}"/>`;
    if (f.size) s += `<w:sz w:val="${Math.round(f.size * 2)}"/><w:szCs w:val="${Math.round(f.size * 2)}"/>`;
    let shd = '';
    if (f.hl) {
      const name = Object.entries(HL_COLORS).find(([, v]) => v.toLowerCase() === f.hl!.toLowerCase())?.[0];
      if (name) s += `<w:highlight w:val="${name}"/>`;
      else shd = `<w:shd w:val="clear" w:color="auto" w:fill="${hex(f.hl)}"/>`;
    }
    if (f.u) s += '<w:u w:val="single"/>';
    s += shd;
    if (f.sup) s += '<w:vertAlign w:val="superscript"/>';
    if (f.sub) s += '<w:vertAlign w:val="subscript"/>';
    s += extra;
    return s ? `<w:rPr>${s}</w:rPr>` : '';
  };

  const textXml = (text: string, del: boolean) => {
    let out = '';
    const tag = del ? 'w:delText' : 'w:t';
    text.split(/(\t|\n)/).forEach((part) => {
      if (part === '\t') out += '<w:tab/>';
      else if (part === '\n') out += '<w:br/>';
      else if (part) out += `<${tag} xml:space="preserve">${xe(part)}</${tag}>`;
    });
    return out;
  };

  const runXml = (r: Run): string => {
    const f = r.f;
    let inner = '';
    if (f.img) {
      const rid = imgRel.get(f.img.src);
      if (!rid) inner = textXml('[изображение]', false);
      else {
        const id = imgIds.get(rid) ?? drawId++;
        imgIds.set(rid, id);
        const cx = Math.round(f.img.w * 9525), cy = Math.round(f.img.h * 9525);
        inner = `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${drawId++}" name="${f.img.smart ? 'SmartArt ' + (smartList.length + 1) : 'Picture ' + id}" descr="${xe(f.img.alt ?? '')}"${f.img.smart ? ' title="aw-smartart:' + (smartList.push(serializeSmart(f.img.smart)) - 1) + '"' : ''}/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="Picture ${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
      }
      return `<w:r>${rPr({ ...f, img: undefined })}${inner}</w:r>`;
    }
    if (f.fn) {
      const note = doc.notes.find((n) => n.id === f.fn);
      if (!note) return '';
      if (!noteNum.has(note.id)) { noteNum.set(note.id, noteList.length + 1); noteList.push(note); }
      const tag = note.kind === 'fn' ? 'footnoteReference' : 'endnoteReference';
      return `<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:${tag} w:id="${noteNum.get(note.id)}"/></w:r>`;
    }
    const del = f.tc?.k === 'del';
    let x = `<w:r>${rPr(f)}${textXml(r.text, del)}</w:r>`;
    if (f.link) {
      if (f.link.startsWith('#')) x = `<w:hyperlink w:anchor="_T${xe(f.link.slice(1))}" w:history="1">${x}</w:hyperlink>`;
      else {
        if (!linkRel.has(f.link)) linkRel.set(f.link, addRel(RT + 'hyperlink', f.link, true));
        x = `<w:hyperlink r:id="${linkRel.get(f.link)}" w:history="1">${x}</w:hyperlink>`;
      }
    }
    if (f.bm) { const id = bmId++; x = `<w:bookmarkStart w:id="${id}" w:name="${xe(f.bm)}"/>${x}<w:bookmarkEnd w:id="${id}"/>`; }
    if (f.tc) x = `<w:${f.tc.k} w:id="${trackId++}" w:author="${xe(f.tc.a)}" w:date="${new Date(f.tc.d).toISOString()}">${x}</w:${f.tc.k}>`;
    return x;
  };

  let numberRun = false, curNumId = 0;
  const paraXml = (p: Para): string => {
    const dead = new Set<string>();
    let pPr = `<w:pStyle w:val="${xe(p.style)}"/>`;
    if (p.breakBefore) pPr += '<w:pageBreakBefore/>';
    if (p.list) {
      let numId = p.list.type === 'bullet' ? 1 : 2;
      if (p.list.type === 'number') {
        if (!numberRun) { curNumId = 10 + nums.length; nums.push({ id: curNumId }); }
        numId = curNumId;
        numberRun = true;
      } else numberRun = false;
      pPr += `<w:numPr><w:ilvl w:val="${p.list.level}"/><w:numId w:val="${numId}"/></w:numPr>`;
    } else numberRun = false;
    if (p.border) pPr += '<w:pBdr><w:top w:val="single" w:sz="4" w:space="1" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="4" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="1" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="4" w:color="auto"/></w:pBdr>';
    if (p.shade) pPr += `<w:shd w:val="clear" w:color="auto" w:fill="${hex(p.shade)}"/>`;
    if (p.sp) {
      pPr += `<w:spacing${p.sp.before !== undefined ? ` w:before="${tw(p.sp.before)}"` : ''}${p.sp.after !== undefined ? ` w:after="${tw(p.sp.after)}"` : ''}${p.sp.line !== undefined ? ` w:line="${Math.round(p.sp.line * 240)}" w:lineRule="auto"` : ''}/>`;
    }
    if (p.ind) pPr += `<w:ind${p.ind.l !== undefined ? ` w:left="${tw(p.ind.l)}"` : ''}${p.ind.r !== undefined ? ` w:right="${tw(p.ind.r)}"` : ''}${p.ind.first !== undefined ? (p.ind.first < 0 ? ` w:hanging="${tw(-p.ind.first)}"` : ` w:firstLine="${tw(p.ind.first)}"`) : ''}/>`;
    if (p.align) pPr += `<w:jc w:val="${p.align === 'justify' ? 'both' : p.align}"/>`;
    let body = '';
    if (anchorTargets.has(p.id)) body += `<w:bookmarkStart w:id="${bmId}" w:name="_T${p.id}"/>`;
    let curCm: string | null = null;
    const closeCm = () => {
      if (curCm !== null && commentNum.has(curCm) && !dead.has(curCm)) {
        const n = commentNum.get(curCm)!;
        body += `<w:commentRangeEnd w:id="${n}"/><w:r><w:commentReference w:id="${n}"/></w:r>`;
        dead.add(curCm);
      }
      curCm = null;
    };
    for (const r of p.runs) {
      if (r.text === '' && !r.f.img) continue;
      const cm = r.f.cm && commentNum.has(r.f.cm) ? r.f.cm : null;
      if (cm !== curCm) {
        closeCm();
        if (cm) { body += `<w:commentRangeStart w:id="${commentNum.get(cm)}"/>`; curCm = cm; }
      }
      body += runXml(r);
    }
    closeCm();
    if (anchorTargets.has(p.id)) body += `<w:bookmarkEnd w:id="${bmId++}"/>`;
    return `<w:p><w:pPr>${pPr}</w:pPr>${body}</w:p>`;
  };

  const contentTw = tw(doc.page.w - doc.page.ml - doc.page.mr);
  const tableXml = (t: Table): string => {
    const bd = t.borders ? ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`).join('') : '';
    let x = `<w:tbl><w:tblPr><w:tblW w:w="${contentTw}" w:type="dxa"/>${bd ? `<w:tblBorders>${bd}</w:tblBorders>` : ''}<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>`;
    x += t.colW.map((w) => `<w:gridCol w:w="${Math.round(w * contentTw)}"/>`).join('') + '</w:tblGrid>';
    for (const row of t.rows) {
      x += `<w:tr>${row.header ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}`;
      let g = 0;
      for (const c of row.cells) {
        const span = c.span ?? 1;
        const wd = t.colW.slice(g, g + span).reduce((s, w) => s + w, 0) * contentTw;
        g += span;
        x += `<w:tc><w:tcPr><w:tcW w:w="${Math.round(wd)}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${c.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${hex(c.shade)}"/>` : ''}</w:tcPr>`;
        x += c.paras.map(paraXml).join('') || '<w:p/>';
        x += '</w:tc>';
      }
      x += '</w:tr>';
    }
    return x + '</w:tbl>';
  };

  let bodyXml = '';
  for (const b of doc.blocks) bodyXml += b.t === 'p' ? paraXml(b) : tableXml(b);

  // header / footer
  const hfXml = (text: string, align: Align, tag: 'hdr' | 'ftr') => {
    const parts = text.split(/(\{PAGE\}|\{NUMPAGES\})/);
    let runs = '';
    for (const part of parts) {
      if (part === '{PAGE}') runs += '<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>';
      else if (part === '{NUMPAGES}') runs += '<w:fldSimple w:instr=" NUMPAGES "><w:r><w:t>1</w:t></w:r></w:fldSimple>';
      else if (part) runs += `<w:r><w:t xml:space="preserve">${xe(part)}</w:t></w:r>`;
    }
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${tag} ${NS}><w:p><w:pPr><w:jc w:val="${align === 'justify' ? 'both' : align}"/></w:pPr>${runs}</w:${tag}>`;
  };
  let sect = '';
  const ct: string[] = [];
  if (doc.header.text) {
    zip.file('word/header1.xml', hfXml(doc.header.text, doc.header.align, 'hdr'));
    sect += `<w:headerReference w:type="default" r:id="${addRel(RT + 'header', 'header1.xml')}"/>`;
    ct.push('<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>');
  }
  if (doc.footer.text) {
    zip.file('word/footer1.xml', hfXml(doc.footer.text, doc.footer.align, 'ftr'));
    sect += `<w:footerReference w:type="default" r:id="${addRel(RT + 'footer', 'footer1.xml')}"/>`;
    ct.push('<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>');
  }
  const pg = doc.page;
  sect += `<w:pgSz w:w="${tw(pg.w)}" w:h="${tw(pg.h)}"${pg.w > pg.h ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(pg.mt)}" w:right="${tw(pg.mr)}" w:bottom="${tw(pg.mb)}" w:left="${tw(pg.ml)}" w:header="720" w:footer="720" w:gutter="0"/>`;
  if (pg.border) sect += '<w:pgBorders w:offsetFrom="page">' + ['top', 'left', 'bottom', 'right'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="24" w:color="auto"/>`).join('') + '</w:pgBorders>';
  sect += `<w:cols w:num="${pg.cols}" w:space="720"/>`;
  const bg = pg.bg && pg.bg.toLowerCase() !== '#ffffff' ? `<w:background w:color="${hex(pg.bg)}"/>` : '';

  // footnotes / endnotes (after the body so numbering is known)
  const noteXml = (kind: 'fn' | 'en') => {
    const tag = kind === 'fn' ? 'footnote' : 'endnote';
    let x = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${tag}s ${NS}><w:${tag} w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:${tag}><w:${tag} w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:${tag}>`;
    for (const n of noteList.filter((n) => n.kind === kind))
      x += `<w:${tag} w:id="${noteNum.get(n.id)}"><w:p><w:pPr><w:pStyle w:val="NoteText"/></w:pPr><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:${tag}Ref/></w:r><w:r><w:t xml:space="preserve"> ${xe(n.text)}</w:t></w:r></w:p></w:${tag}>`;
    return x + `</w:${tag}s>`;
  };
  const hasFn = noteList.some((n) => n.kind === 'fn'), hasEn = noteList.some((n) => n.kind === 'en');
  if (hasFn) { zip.file('word/footnotes.xml', noteXml('fn')); addRel(RT + 'footnotes', 'footnotes.xml'); ct.push('<Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/>'); }
  if (hasEn) { zip.file('word/endnotes.xml', noteXml('en')); addRel(RT + 'endnotes', 'endnotes.xml'); ct.push('<Override PartName="/word/endnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.endnotes+xml"/>'); }

  if (doc.comments.length) {
    let cx = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments ${NS}>`;
    doc.comments.forEach((c, i) => {
      const initials = c.author.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 3);
      cx += `<w:comment w:id="${i}" w:author="${xe(c.author)}" w:date="${new Date(c.date).toISOString()}" w:initials="${xe(initials)}"><w:p><w:r><w:t xml:space="preserve">${xe(c.text)}</w:t></w:r></w:p>`;
      for (const rp of c.replies) cx += `<w:p><w:r><w:t xml:space="preserve">${xe(rp.author)}: ${xe(rp.text)}</w:t></w:r></w:p>`;
      cx += '</w:comment>';
    });
    zip.file('word/comments.xml', cx + '</w:comments>');
    addRel(RT + 'comments', 'comments.xml');
    ct.push('<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>');
  }

  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}>${bg}<w:body>${bodyXml}<w:sectPr>${sect}</w:sectPr></w:body></w:document>`);

  // styles
  let st = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos" w:eastAsia="Aptos" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="ru-RU" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`;
  for (const [id, s] of Object.entries(doc.styles)) {
    const name = STD_NAMES[id] ?? s.name;
    let pp = '';
    if (s.keepNext) pp += '<w:keepNext/>';
    if (s.border) pp += '<w:pBdr><w:top w:val="single" w:sz="4" w:space="1" w:color="auto"/></w:pBdr>';
    if (s.before !== undefined || s.after !== undefined || s.line !== undefined)
      pp += `<w:spacing${s.before !== undefined ? ` w:before="${tw(s.before)}"` : ''}${s.after !== undefined ? ` w:after="${tw(s.after)}"` : ''}${s.line !== undefined ? ` w:line="${Math.round(s.line * 240)}" w:lineRule="auto"` : ''}/>`;
    if (s.indL !== undefined || s.indFirst !== undefined) pp += `<w:ind${s.indL !== undefined ? ` w:left="${tw(s.indL)}"` : ''}${s.indFirst !== undefined ? (s.indFirst < 0 ? ` w:hanging="${tw(-s.indFirst)}"` : ` w:firstLine="${tw(s.indFirst)}"`) : ''}/>`;
    if (s.align) pp += `<w:jc w:val="${s.align === 'justify' ? 'both' : s.align}"/>`;
    if (s.outline) pp += `<w:outlineLvl w:val="${s.outline - 1}"/>`;
    const rp = rPr({ font: s.font, size: s.size, color: s.color, b: s.b, i: s.i, u: s.u });
    st += `<w:style w:type="paragraph" ${id === 'Normal' ? 'w:default="1" ' : ''}w:styleId="${xe(id)}"><w:name w:val="${xe(name)}"/>${id !== 'Normal' ? '<w:basedOn w:val="Normal"/>' : ''}<w:qFormat/>${pp ? `<w:pPr>${pp}</w:pPr>` : ''}${rp}</w:style>`;
  }
  st += '</w:styles>';
  zip.file('word/styles.xml', st);

  // numbering
  const lvls = (bullet: boolean) => Array.from({ length: 9 }, (_, i) => {
    const fmt = bullet ? 'bullet' : ['decimal', 'lowerLetter', 'lowerRoman'][i % 3];
    const txt = bullet ? ['•', 'o', '▪'][i % 3] : `%${i + 1}.`;
    return `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${txt}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`;
  }).join('');
  let nx = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${NS}><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${lvls(true)}</w:abstractNum><w:abstractNum w:abstractNumId="2"><w:multiLevelType w:val="hybridMultilevel"/>${lvls(false)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num>`;
  for (const n of nums) nx += `<w:num w:numId="${n.id}"><w:abstractNumId w:val="2"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`;
  zip.file('word/numbering.xml', nx + '</w:numbering>');

  zip.file('word/settings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings ${NS}>${bg ? '<w:displayBackgroundShape/>' : ''}<w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/>${hasFn ? '<w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr>' : ''}${hasEn ? '<w:endnotePr><w:endnote w:id="-1"/><w:endnote w:id="0"/></w:endnotePr>' : ''}<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);

  if (smartList.length) {
    addRel(RT + 'customXml', '../customXml/auraword-smartart.xml');
    zip.file('customXml/auraword-smartart.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><aw:smartart xmlns:aw="urn:auraword:smartart:1">${smartList.map((j, i) => `<aw:i n="${i}">${xe(j)}</aw:i>`).join('')}</aw:smartart>`);
  }
  const relXml = rels.map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${xe(r.target)}"${r.external ? ' TargetMode="External"' : ''}/>`).join('');
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relXml}</Relationships>`);
  for (const m of media) zip.file('word/media/' + m.name, m.b64, { base64: true });

  const iso = (t: number) => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
  zip.file('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(doc.props.title)}</dc:title><dc:creator>${xe(doc.props.author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${iso(doc.props.created)}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${iso(doc.props.modified)}</dcterms:modified></cp:coreProperties>`);
  zip.file('docProps/app.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>AuraWord</Application></Properties>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>');
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Default Extension="bmp" ContentType="image/bmp"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>${ct.join('')}</Types>`);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

/* -------------------------------------------------------------- reader */

type El = Element;
const kids = (n: El | null | undefined, name?: string): El[] => (n ? [...n.children].filter((c) => !name || c.localName === name) : []);
const kid = (n: El | null | undefined, name: string): El | null => kids(n, name)[0] ?? null;
const A = (n: El | null | undefined, a: string): string | null => (n ? n.getAttribute('w:' + a) ?? n.getAttribute(a) : null);
const parseXml = (s: string) => new DOMParser().parseFromString(s, 'application/xml');

const on = (n: El | null): boolean | undefined => {
  if (!n) return undefined;
  const v = A(n, 'val');
  return !(v === '0' || v === 'false' || v === 'off');
};

function readRPr(rp: El | null): RunFmt {
  const f: RunFmt = {};
  if (!rp) return f;
  const b = on(kid(rp, 'b')); if (b) f.b = true;
  const i = on(kid(rp, 'i')); if (i) f.i = true;
  const u = kid(rp, 'u'); if (u && A(u, 'val') !== 'none') f.u = true;
  if (on(kid(rp, 'strike')) || on(kid(rp, 'dstrike'))) f.s = true;
  if (on(kid(rp, 'caps'))) f.caps = true;
  const va = A(kid(rp, 'vertAlign'), 'val');
  if (va === 'superscript') f.sup = true;
  if (va === 'subscript') f.sub = true;
  const rf = kid(rp, 'rFonts');
  const font = A(rf, 'ascii') ?? A(rf, 'hAnsi');
  if (font) f.font = font;
  const sz = A(kid(rp, 'sz'), 'val');
  if (sz) f.size = Number(sz) / 2;
  const col = A(kid(rp, 'color'), 'val');
  if (col && col !== 'auto' && /^[0-9a-f]{6}$/i.test(col)) f.color = '#' + col.toUpperCase();
  const hl = A(kid(rp, 'highlight'), 'val');
  if (hl && HL_COLORS[hl]) f.hl = HL_COLORS[hl];
  const shd = kid(rp, 'shd');
  if (!f.hl && shd) { const fill = A(shd, 'fill'); if (fill && /^[0-9a-f]{6}$/i.test(fill)) f.hl = '#' + fill.toUpperCase(); }
  return f;
}

function readStyleDef(s: El): StyleDef {
  const d: StyleDef = { name: A(kid(s, 'name'), 'val') ?? A(s, 'styleId') ?? 'Style' };
  const r = readRPr(kid(s, 'rPr'));
  if (r.font) d.font = r.font;
  if (r.size) d.size = r.size;
  if (r.color) d.color = r.color;
  if (r.b) d.b = true;
  if (r.i) d.i = true;
  if (r.u) d.u = true;
  const pp = kid(s, 'pPr');
  if (pp) {
    const jc = A(kid(pp, 'jc'), 'val');
    const al = mapJc(jc);
    if (al) d.align = al;
    const sp = kid(pp, 'spacing');
    if (sp) {
      const bf = A(sp, 'before'), af = A(sp, 'after');
      if (bf) d.before = Number(bf) / 20;
      if (af) d.after = Number(af) / 20;
      const ln = A(sp, 'line');
      if (ln) d.line = A(sp, 'lineRule') && A(sp, 'lineRule') !== 'auto' ? Number(ln) / 20 / ((d.size ?? 12) * 1.2) : Number(ln) / 240;
    }
    const ind = kid(pp, 'ind');
    if (ind) {
      const l = A(ind, 'left') ?? A(ind, 'start');
      if (l) d.indL = Number(l) / 20;
      const h = A(ind, 'hanging'), fl = A(ind, 'firstLine');
      if (h) d.indFirst = -Number(h) / 20;
      else if (fl) d.indFirst = Number(fl) / 20;
    }
    if (kid(pp, 'keepNext')) d.keepNext = true;
    const ol = A(kid(pp, 'outlineLvl'), 'val');
    if (ol !== null && Number(ol) < 9) d.outline = Number(ol) + 1;
  }
  return d;
}

function mapJc(jc: string | null): Align | undefined {
  if (jc === 'center') return 'center';
  if (jc === 'right' || jc === 'end') return 'right';
  if (jc === 'both' || jc === 'distribute') return 'justify';
  if (jc === 'left' || jc === 'start') return 'left';
  return undefined;
}

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp' };

export interface ReadReport { warnings: string[] }

export async function readDocx(buf: ArrayBuffer | Uint8Array, report: ReadReport = { warnings: [] }): Promise<Doc> {
  const zip = await JSZip.loadAsync(buf);
  const text = async (path: string) => { const f = zip.file(path); return f ? parseXml(await f.async('string')) : null; };
  const docXml = await text('word/document.xml');
  if (!docXml || docXml.querySelector('parsererror')) throw new Error('Файл не является корректным документом DOCX');
  const relDoc = await text('word/_rels/document.xml.rels');
  const rels = new Map<string, { target: string; type: string; ext: boolean }>();
  if (relDoc) for (const r of [...relDoc.getElementsByTagName('Relationship')]) rels.set(r.getAttribute('Id')!, { target: r.getAttribute('Target')!, type: r.getAttribute('Type')!, ext: r.getAttribute('TargetMode') === 'External' });
  const resolve = (t: string) => (t.startsWith('/') ? t.slice(1) : 'word/' + t.replace(/^\.\//, ''));

  const doc = newDoc();
  doc.blocks = [];

  /* styles */
  const stylesXml = await text('word/styles.xml');
  const styles: Record<string, StyleDef> = { ...DEFAULT_STYLES };
  const idMap = new Map<string, string>();
  if (stylesXml) {
    const dd = kid(kid(stylesXml.documentElement, 'docDefaults'), 'rPrDefault');
    const defR = readRPr(kid(dd, 'rPr'));
    const pd = kid(kid(kid(stylesXml.documentElement, 'docDefaults'), 'pPrDefault'), 'pPr');
    const raw = new Map<string, { def: StyleDef; basedOn: string | null; el: El }>();
    for (const s of kids(stylesXml.documentElement, 'style')) {
      if (A(s, 'type') !== 'paragraph') continue;
      const sid = A(s, 'styleId')!;
      raw.set(sid, { def: readStyleDef(s), basedOn: A(kid(s, 'basedOn'), 'val'), el: s });
      const nm = (A(kid(s, 'name'), 'val') ?? '').toLowerCase();
      idMap.set(sid, NAME_TO_ID[nm] ?? sid);
    }
    const resolved = new Map<string, StyleDef>();
    const resolveStyle = (sid: string, depth = 0): StyleDef => {
      const hit = resolved.get(sid);
      if (hit) return hit;
      const r = raw.get(sid);
      if (!r || depth > 12) return { name: sid };
      const base = r.basedOn ? resolveStyle(r.basedOn, depth + 1) : {};
      const out = { ...base, ...r.def, name: r.def.name } as StyleDef;
      resolved.set(sid, out);
      return out;
    };
    const base: StyleDef = { name: 'Normal', font: defR.font ?? 'Aptos', size: defR.size ?? 12, before: 0, after: 8, line: 1.08 };
    if (pd) {
      const sp = kid(pd, 'spacing');
      if (sp) {
        if (A(sp, 'before')) base.before = Number(A(sp, 'before')) / 20;
        if (A(sp, 'after')) base.after = Number(A(sp, 'after')) / 20;
        if (A(sp, 'line') && (!A(sp, 'lineRule') || A(sp, 'lineRule') === 'auto')) base.line = Number(A(sp, 'line')) / 240;
      }
    }
    for (const sid of raw.keys()) {
      const ours = idMap.get(sid)!;
      const r = resolveStyle(sid);
      if (ours === 'Normal') styles.Normal = { ...base, ...r, name: 'Обычный' };
      else styles[ours] = { ...(STD_NAMES[ours] ? { name: DEFAULT_STYLES[ours]?.name ?? r.name } : {}), ...r, name: DEFAULT_STYLES[ours]?.name ?? r.name };
    }
    if (!raw.has('Normal')) styles.Normal = { ...styles.Normal, ...base };
    // theme fonts (minor/major) are not resolved: fall back to Aptos
  }
  doc.styles = styles;
  const sid = (v: string | null) => (v ? idMap.get(v) ?? (styles[v] ? v : 'Normal') : 'Normal');

  /* numbering */
  const numXml = await text('word/numbering.xml');
  const numKind = new Map<string, 'bullet' | 'number'>();
  if (numXml) {
    const abs = new Map<string, Map<number, string>>();
    for (const a of kids(numXml.documentElement, 'abstractNum')) {
      const m = new Map<number, string>();
      for (const l of kids(a, 'lvl')) m.set(Number(A(l, 'ilvl')), A(kid(l, 'numFmt'), 'val') ?? 'decimal');
      abs.set(A(a, 'abstractNumId')!, m);
    }
    for (const n of kids(numXml.documentElement, 'num')) {
      const m = abs.get(A(kid(n, 'abstractNumId'), 'val') ?? '');
      if (m) for (const [lv, fmt] of m) numKind.set(`${A(n, 'numId')}:${lv}`, fmt === 'bullet' || fmt === 'none' ? 'bullet' : 'number');
    }
  }

  /* notes & comments */
  const noteText = async (path: string, tag: string): Promise<Map<string, string>> => {
    const m = new Map<string, string>();
    const x = await text(path);
    if (!x) return m;
    for (const n of kids(x.documentElement, tag)) {
      if (A(n, 'type') && A(n, 'type') !== 'normal') continue;
      m.set(A(n, 'id')!, [...n.getElementsByTagNameNS('*', 't')].map((t) => t.textContent ?? '').join('').trim());
    }
    return m;
  };
  const fnText = await noteText('word/footnotes.xml', 'footnote');
  const enText = await noteText('word/endnotes.xml', 'endnote');
  const noteIds = new Map<string, string>();
  const commentsXml = await text('word/comments.xml');
  const commentMap = new Map<string, Comment>();
  if (commentsXml)
    for (const c of kids(commentsXml.documentElement, 'comment')) {
      const paras = [...c.getElementsByTagNameNS('*', 'p')].map((p) => [...p.getElementsByTagNameNS('*', 't')].map((t) => t.textContent ?? '').join(''));
      const cid = uid();
      const cm: Comment = { id: cid, author: A(c, 'author') ?? 'Автор', text: paras[0] ?? '', date: Date.parse(A(c, 'date') ?? '') || Date.now(), replies: [] };
      for (const extra of paras.slice(1)) if (extra) cm.text += '\n' + extra;
      commentMap.set(A(c, 'id')!, cm);
    }
  const usedComments = new Set<string>();

  /* body */
  const smartItems = new Map<number, SmartArtData>();
  {
    const sx = await text('customXml/auraword-smartart.xml');
    if (sx) for (const it of Array.from(sx.getElementsByTagNameNS('*', 'i'))) { const sd = parseSmart(it.textContent ?? ''); if (sd) smartItems.set(Number(it.getAttribute('n')), sd); }
  }
  const readImage = async (blip: El, ext?: El | null, alt?: string): Promise<Run | null> => {
    const rid = blip.getAttribute('r:embed') ?? blip.getAttribute('r:id') ?? blip.getAttribute('embed');
    const rel = rid ? rels.get(rid) : null;
    if (!rel) return null;
    const path = resolve(rel.target);
    const f = zip.file(path);
    if (!f) return null;
    const e = path.split('.').pop()!.toLowerCase();
    const mime = MIME[e];
    if (!mime) { report.warnings.push(`Формат изображения .${e} не поддерживается и пропущен`); return null; }
    const b64 = await f.async('base64');
    let w = 200, h = 150;
    if (ext) { w = Number(ext.getAttribute('cx')) / 9525; h = Number(ext.getAttribute('cy')) / 9525; }
    if (!(w > 0 && h > 0)) { w = 200; h = 150; }
    return { text: IMG_CHAR, f: { img: { src: `data:${mime};base64,${b64}`, w: Math.round(w), h: Math.round(h), alt } } };
  };

  const bookmarks = new Map<string, string>();
  const pendingBreak = { next: false };

  const readPara = async (p: El): Promise<Para[]> => {
    const pPr = kid(p, 'pPr');
    const base: Partial<Para> = { style: sid(A(kid(pPr, 'pStyle'), 'val')) };
    const al = mapJc(A(kid(pPr, 'jc'), 'val'));
    if (al) base.align = al;
    const ind = kid(pPr, 'ind');
    if (ind) {
      const o: NonNullable<Para['ind']> = {};
      const l = A(ind, 'left') ?? A(ind, 'start'), r = A(ind, 'right') ?? A(ind, 'end');
      if (l) o.l = Number(l) / 20;
      if (r) o.r = Number(r) / 20;
      if (A(ind, 'hanging')) o.first = -Number(A(ind, 'hanging')) / 20;
      else if (A(ind, 'firstLine')) o.first = Number(A(ind, 'firstLine')) / 20;
      base.ind = o;
    }
    const sp = kid(pPr, 'spacing');
    if (sp) {
      const o: NonNullable<Para['sp']> = {};
      if (A(sp, 'before')) o.before = Number(A(sp, 'before')) / 20;
      if (A(sp, 'after')) o.after = Number(A(sp, 'after')) / 20;
      if (A(sp, 'line') && (!A(sp, 'lineRule') || A(sp, 'lineRule') === 'auto')) o.line = Number(A(sp, 'line')) / 240;
      if (Object.keys(o).length) base.sp = o;
    }
    const np = kid(pPr, 'numPr');
    if (np) {
      const nid = A(kid(np, 'numId'), 'val');
      const lv = Number(A(kid(np, 'ilvl'), 'val') ?? 0);
      if (nid && nid !== '0') base.list = { type: numKind.get(`${nid}:${lv}`) ?? 'bullet', level: Math.min(8, lv) };
    }
    if (kid(pPr, 'pageBreakBefore')) base.breakBefore = true;
    if (pendingBreak.next) { base.breakBefore = true; pendingBreak.next = false; }
    const shd = A(kid(pPr, 'shd'), 'fill');
    if (shd && /^[0-9a-f]{6}$/i.test(shd)) base.shade = '#' + shd.toUpperCase();
    if (kid(pPr, 'pBdr')) base.border = true;
    const sectInPara = kid(pPr, 'sectPr');
    if (sectInPara && A(kid(sectInPara, 'type'), 'val') !== 'continuous') pendingBreak.next = true;

    const out: Para[] = [];
    let runs: Run[] = [];
    const flush = (brk: boolean) => {
      out.push({ ...newPara(), ...base, t: 'p', id: uid(), runs: normRuns(runs) } as Para);
      runs = [];
      if (brk) base.breakBefore = true;
      else base.breakBefore = false;
    };
    const activeCm = new Set<string>();
    const activeBm: string[] = [];

    const walk = async (node: El, inherited: RunFmt, track?: TrackMark) => {
      for (const c of kids(node)) {
        switch (c.localName) {
          case 'r': {
            if (kid(c, 'instrText') || kid(c, 'fldChar')) { if (!kid(c, 't')) break; }
            const f: RunFmt = { ...inherited, ...readRPr(kid(c, 'rPr')) };
            if (track) f.tc = track;
            if (activeCm.size) { const id = [...activeCm][0]; if (commentMap.has(id)) { f.cm = commentMap.get(id)!.id; usedComments.add(id); } }
            if (activeBm.length) f.bm = activeBm[activeBm.length - 1];
            let buf = '';
            const pushText = () => { if (buf) { runs.push({ text: buf, f }); buf = ''; } };
            for (const cc of kids(c)) {
              switch (cc.localName) {
                case 't': case 'delText': buf += cc.textContent ?? ''; break;
                case 'tab': buf += '\t'; break;
                case 'noBreakHyphen': buf += '\u2011'; break;
                case 'cr': buf += '\n'; break;
                case 'br': {
                  const ty = A(cc, 'type');
                  if (ty === 'page') { pushText(); flush(true); }
                  else buf += '\n';
                  break;
                }
                case 'footnoteReference': case 'endnoteReference': {
                  pushText();
                  const isFn = cc.localName === 'footnoteReference';
                  const key = (isFn ? 'f' : 'e') + A(cc, 'id');
                  let nid = noteIds.get(key);
                  if (!nid) {
                    nid = uid(); noteIds.set(key, nid);
                    doc.notes.push({ id: nid, kind: isFn ? 'fn' : 'en', text: (isFn ? fnText : enText).get(A(cc, 'id')!) ?? '' });
                  }
                  runs.push({ text: FN_CHAR, f: { fn: nid } });
                  break;
                }
                case 'drawing': {
                  pushText();
                  const blip = cc.getElementsByTagNameNS('*', 'blip')[0];
                  const extent = cc.getElementsByTagNameNS('*', 'extent')[0];
                  const docPr = cc.getElementsByTagNameNS('*', 'docPr')[0];
                  if (blip) {
                    const im = await readImage(blip, extent, docPr?.getAttribute('descr') ?? undefined);
                    if (im) {
                      const m = /^aw-smartart:(\d+)$/.exec(docPr?.getAttribute('title') ?? '');
                      const sd = m ? smartItems.get(Number(m[1])) : undefined;
                      if (sd && im.f.img) im.f.img = { ...im.f.img, smart: sd, src: smartDataUrl(sd, im.f.img.w, im.f.img.h) };
                      runs.push({ text: im.text, f: { ...f, img: im.f.img } });
                    }
                  }
                  else report.warnings.push('Фигура / диаграмма / SmartArt пропущены (пока не поддерживаются)');
                  break;
                }
                case 'pict': {
                  pushText();
                  const idata = cc.getElementsByTagNameNS('*', 'imagedata')[0];
                  if (idata) { const im = await readImage(idata); if (im) runs.push(im); }
                  break;
                }
                default: break;
              }
            }
            pushText();
            break;
          }
          case 'hyperlink': {
            const rid = c.getAttribute('r:id');
            const anchor = A(c, 'anchor');
            const link = rid ? rels.get(rid)?.target : anchor ? '#' + anchor : undefined;
            await walk(c, { ...inherited, ...(link ? { link } : {}) }, track);
            break;
          }
          case 'ins': case 'del': {
            const t: TrackMark = { k: c.localName as 'ins' | 'del', a: A(c, 'author') ?? 'Автор', d: Date.parse(A(c, 'date') ?? '') || Date.now() };
            await walk(c, inherited, t);
            break;
          }
          case 'commentRangeStart': activeCm.add(A(c, 'id')!); break;
          case 'commentRangeEnd': activeCm.delete(A(c, 'id')!); break;
          case 'bookmarkStart': { const n = A(c, 'name')!; if (!n.startsWith('_')) { activeBm.push(n); bookmarks.set(A(c, 'id')!, n); } break; }
          case 'bookmarkEnd': { const n = bookmarks.get(A(c, 'id')!); if (n) { const i = activeBm.lastIndexOf(n); if (i >= 0) activeBm.splice(i, 1); } break; }
          case 'smartTag': case 'sdt': case 'sdtContent': case 'moveTo': case 'moveFrom': case 'customXml': case 'fldSimple': case 'ruby':
            await walk(c, inherited, track); break;
          default: break;
        }
      }
    };
    await walk(p, {});
    flush(false);
    return out;
  };

  const readTable = async (tbl: El): Promise<Table> => {
    const grid = kids(kid(tbl, 'tblGrid'), 'gridCol').map((g) => Number(A(g, 'w')) || 0);
    const rows: Row[] = [];
    for (const tr of kids(tbl, 'tr')) {
      const cells: Cell[] = [];
      for (const tc of kids(tr, 'tc')) {
        const tcPr = kid(tc, 'tcPr');
        const span = Number(A(kid(tcPr, 'gridSpan'), 'val') ?? 1);
        const fill = A(kid(tcPr, 'shd'), 'fill');
        const paras: Para[] = [];
        const collect = async (n: El) => {
          for (const c of kids(n)) {
            if (c.localName === 'p') paras.push(...(await readPara(c)));
            else if (c.localName === 'tbl') for (const r of kids(c, 'tr')) for (const cc of kids(r, 'tc')) await collect(cc);
            else if (c.localName === 'sdt') await collect(kid(c, 'sdtContent') ?? c);
          }
        };
        await collect(tc);
        cells.push({ id: uid(), paras: paras.length ? paras.map((p) => ({ ...p, breakBefore: false })) : [newPara({ style: 'NoSpacing' })], span: span > 1 ? span : undefined, shade: fill && /^[0-9a-f]{6}$/i.test(fill) ? '#' + fill.toUpperCase() : undefined });
      }
      rows.push({ cells, header: !!kid(kid(tr, 'trPr'), 'tblHeader') });
    }
    const ncols = Math.max(1, grid.length || Math.max(0, ...rows.map((r) => r.cells.reduce((s, c) => s + (c.span ?? 1), 0))));
    let colW = grid.length ? grid.slice() : Array(ncols).fill(1);
    const tot = colW.reduce((s, w) => s + w, 0) || 1;
    colW = colW.map((w) => w / tot);
    // pad rows that have fewer grid cells than the grid
    for (const r of rows) {
      const n = r.cells.reduce((s, c) => s + (c.span ?? 1), 0);
      if (n < ncols) r.cells.push({ id: uid(), paras: [newPara({ style: 'NoSpacing' })], span: ncols - n > 1 ? ncols - n : undefined });
    }
    const tb = kid(kid(tbl, 'tblPr'), 'tblBorders');
    const sty = A(kid(kid(tbl, 'tblPr'), 'tblStyle'), 'val') ?? '';
    const borders = tb ? kids(tb).some((b) => (A(b, 'val') ?? 'none') !== 'none' && A(b, 'val') !== 'nil') : /grid/i.test(sty);
    return { t: 'tbl', id: uid(), rows: rows.length ? rows : [{ cells: [{ id: uid(), paras: [newPara()] }] }], colW, borders };
  };

  const body = kid(docXml.documentElement, 'body')!;
  const readBlocks = async (n: El) => {
    for (const c of kids(n)) {
      if (c.localName === 'p') doc.blocks.push(...(await readPara(c)));
      else if (c.localName === 'tbl') doc.blocks.push(await readTable(c));
      else if (c.localName === 'sdt') await readBlocks(kid(c, 'sdtContent') ?? c);
    }
  };
  await readBlocks(body);
  if (!doc.blocks.length || doc.blocks[doc.blocks.length - 1].t === 'tbl') doc.blocks.push(newPara());

  // comments that were anchored
  doc.comments = [...commentMap.entries()].filter(([k]) => usedComments.has(k)).map(([, v]) => v);

  /* section properties */
  const sp = kid(body, 'sectPr');
  const page = defaultPage();
  if (sp) {
    const sz = kid(sp, 'pgSz');
    if (sz) { page.w = Number(A(sz, 'w')) / 20 || page.w; page.h = Number(A(sz, 'h')) / 20 || page.h; }
    const mg = kid(sp, 'pgMar');
    if (mg) {
      page.mt = Number(A(mg, 'top')) / 20 || page.mt; page.mb = Number(A(mg, 'bottom')) / 20 || page.mb;
      page.ml = Number(A(mg, 'left')) / 20 || page.ml; page.mr = Number(A(mg, 'right')) / 20 || page.mr;
    }
    const cols = Number(A(kid(sp, 'cols'), 'num') ?? 1);
    page.cols = cols >= 1 && cols <= 4 ? cols : 1;
    if (kid(sp, 'pgBorders')) page.border = true;
    const hf = async (tag: 'headerReference' | 'footerReference'): Promise<{ text: string; align: Align }> => {
      const refs = kids(sp, tag);
      const ref = refs.find((r) => A(r, 'type') === 'default') ?? refs[0];
      const rel = ref ? rels.get(ref.getAttribute('r:id') ?? '') : null;
      if (!rel) return { text: '', align: 'left' };
      const x = await text(resolve(rel.target));
      if (!x) return { text: '', align: 'left' };
      const paras = [...x.documentElement.getElementsByTagNameNS('*', 'p')];
      let s = '';
      let skip = false;
      let align: Align = 'left';
      paras.forEach((p, idx) => {
        if (idx === 0) align = mapJc(A(kid(kid(p, 'pPr'), 'jc'), 'val')) ?? 'left';
        if (idx > 0 && s) s += ' ';
        const walk = (n: El) => {
          for (const c of kids(n)) {
            if (c.localName === 'fldSimple') { const ins = A(c, 'instr') ?? ''; s += /NUMPAGES/i.test(ins) ? '{NUMPAGES}' : /PAGE/i.test(ins) ? '{PAGE}' : ''; continue; }
            if (c.localName === 't') { if (!skip) s += c.textContent ?? ''; continue; }
            if (c.localName === 'instrText') { const ins = c.textContent ?? ''; s += /NUMPAGES/i.test(ins) ? '{NUMPAGES}' : /PAGE/i.test(ins) ? '{PAGE}' : ''; skip = true; continue; }
            if (c.localName === 'fldChar' && A(c, 'fldCharType') === 'end') { skip = false; continue; }
            if (c.localName === 'tab') { if (!skip) s += '\t'; continue; }
            walk(c);
          }
        };
        walk(p);
      });
      return { text: s.trim(), align };
    };
    doc.header = await hf('headerReference');
    doc.footer = await hf('footerReference');
  }
  const bgc = A(kid(docXml.documentElement, 'background'), 'color');
  if (bgc && /^[0-9a-f]{6}$/i.test(bgc)) page.bg = '#' + bgc.toUpperCase();
  doc.page = page;

  const core = await text('docProps/core.xml');
  if (core) {
    const g = (t: string) => core.getElementsByTagNameNS('*', t)[0]?.textContent ?? '';
    doc.props = { title: g('title'), author: g('creator') || 'Пользователь', created: Date.parse(g('created')) || Date.now(), modified: Date.parse(g('modified')) || Date.now() };
  }
  for (const nm of ['word/theme/theme1.xml', 'word/charts', 'word/diagrams']) if (zip.file(nm) || Object.keys(zip.files).some((k) => k.startsWith(nm))) report.warnings.push(`Часть пакета «${nm}» не сохраняется при повторной записи`);
  void plen; void ptext;
  return doc;
}

export type { Block };
