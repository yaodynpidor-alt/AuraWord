// Structured equation engine: LaTeX subset -> AST -> MathML (screen) / OMML (DOCX), and OMML -> LaTeX (import).
import { esc } from './types';

export type MNode =
  | { t: 'row'; c: MNode[] } | { t: 'id' | 'num' | 'op' | 'text'; v: string }
  | { t: 'frac'; n: MNode; d: MNode } | { t: 'sqrt'; x: MNode; deg?: MNode }
  | { t: 'sup'; b: MNode; s: MNode } | { t: 'sub'; b: MNode; s: MNode } | { t: 'subsup'; b: MNode; sb: MNode; sp: MNode }
  | { t: 'nary'; op: string; sb?: MNode; sp?: MNode; x: MNode }
  | { t: 'delim'; o: string; c: string; x: MNode }
  | { t: 'matrix'; rows: MNode[][]; o: string; c: string }
  | { t: 'acc'; ch: string; x: MNode } | { t: 'func'; v: string };

export const GREEK: Record<string, string> = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω' };
const OPS: Record<string, string> = { pm: '±', mp: '∓', times: '×', cdot: '·', div: '÷', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', equiv: '≡', to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftrightarrow: '⇔', infty: '∞', partial: '∂', nabla: '∇', in: '∈', notin: '∉', subset: '⊂', cup: '∪', cap: '∩', forall: '∀', exists: '∃', ldots: '…', cdots: '⋯', sim: '∼', propto: '∝', angle: '∠', degree: '°', prime: '′' };
const NARY: Record<string, string> = { sum: '∑', prod: '∏', int: '∫', iint: '∬', oint: '∮', bigcup: '⋃', bigcap: '⋂', coprod: '∐' };
const FUNCS = ['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'log', 'ln', 'lg', 'exp', 'lim', 'max', 'min', 'det', 'sup', 'inf', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh'];
const ACC: Record<string, string> = { hat: '^', bar: '¯', vec: '→', tilde: '~', dot: '˙' };
export const MATH_SYMBOLS = [...Object.entries(GREEK).map(([k, v]) => ({ tex: `\\${k}`, ch: v })), ...Object.entries(OPS).map(([k, v]) => ({ tex: `\\${k}`, ch: v }))];

class P {
  i = 0;
  constructor(public s: string) {}
  ws() { while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++; }
  group(): MNode {
    this.ws();
    if (this.s[this.i] === '{') { this.i++; const r = this.row('}'); if (this.s[this.i] === '}') this.i++; return r; }
    return this.atom() || { t: 'row', c: [] };
  }
  row(end?: string): MNode {
    const c: MNode[] = [];
    for (;;) {
      this.ws();
      if (this.i >= this.s.length) break;
      const ch = this.s[this.i];
      if (end && ch === end) break;
      if (ch === '&' || (ch === '\\' && this.s[this.i + 1] === '\\') || (ch === '\\' && this.s.startsWith('\\end', this.i)) || (ch === '\\' && this.s.startsWith('\\right', this.i))) break;
      const a = this.scripted();
      if (a) c.push(a); else break;
    }
    return c.length === 1 ? c[0] : { t: 'row', c };
  }
  scripted(): MNode | null {
    let b = this.atom(); if (!b) return null;
    let sb: MNode | undefined, sp: MNode | undefined;
    for (;;) {
      this.ws();
      const ch = this.s[this.i];
      if (ch === '^') { this.i++; sp = this.group(); } else if (ch === '_') { this.i++; sb = this.group(); } else break;
    }
    if (b.t === 'nary') { b = { ...b, sb, sp }; this.ws(); if (this.i < this.s.length && !'})&'.includes(this.s[this.i]) && !this.s.startsWith('\\right', this.i) && !this.s.startsWith('\\end', this.i)) b = { ...b, x: this.scripted() || { t: 'row', c: [] } }; return b; }
    if (sb && sp) return { t: 'subsup', b, sb, sp };
    if (sp) return { t: 'sup', b, s: sp };
    if (sb) return { t: 'sub', b, s: sb };
    return b;
  }
  atom(): MNode | null {
    this.ws();
    const ch = this.s[this.i];
    if (ch === undefined) return null;
    if (ch === '{') return this.group();
    if (ch === '\\') {
      this.i++;
      let name = '';
      while (/[a-zA-Z]/.test(this.s[this.i] || '')) name += this.s[this.i++];
      if (!name) { const c = this.s[this.i++] || ''; return { t: 'op', v: c }; }
      if (name === 'frac') { const n = this.group(); const d = this.group(); return { t: 'frac', n, d }; }
      if (name === 'sqrt') { this.ws(); let deg: MNode | undefined; if (this.s[this.i] === '[') { this.i++; const st = this.i; while (this.s[this.i] !== ']' && this.i < this.s.length) this.i++; deg = new P(this.s.slice(st, this.i)).row(); this.i++; } return { t: 'sqrt', x: this.group(), deg }; }
      if (name === 'text') { this.ws(); const st = this.i + 1; let e = st; while (this.s[e] !== '}' && e < this.s.length) e++; this.i = e + 1; return { t: 'text', v: this.s.slice(st, e) }; }
      if (name === 'left') { this.ws(); const o = this.s[this.i++]; const x = this.row(); let c = ''; if (this.s.startsWith('\\right', this.i)) { this.i += 6; this.ws(); c = this.s[this.i++] || ''; } return { t: 'delim', o: o === '.' ? '' : o, c: c === '.' ? '' : c, x }; }
      if (name === 'begin') { const e = this.s.indexOf('}', this.i); const env = this.s.slice(this.i + 1, e); this.i = e + 1; const rows: MNode[][] = [[]]; for (;;) { const cell = this.row(); rows[rows.length - 1].push(cell); this.ws(); if (this.s[this.i] === '&') { this.i++; continue; } if (this.s.startsWith('\\\\', this.i)) { this.i += 2; rows.push([]); continue; } break; } if (this.s.startsWith('\\end', this.i)) { const e2 = this.s.indexOf('}', this.i); this.i = e2 + 1; } if (rows.length > 1 && rows[rows.length - 1].length === 1 && (rows[rows.length - 1][0] as any).c?.length === 0) rows.pop(); const br: Record<string, [string, string]> = { pmatrix: ['(', ')'], bmatrix: ['[', ']'], vmatrix: ['|', '|'], Bmatrix: ['{', '}'], matrix: ['', ''] }; const [o, c] = br[env] || ['', '']; return { t: 'matrix', rows, o, c }; }
      if (ACC[name]) return { t: 'acc', ch: ACC[name], x: this.group() };
      if (NARY[name]) return { t: 'nary', op: NARY[name], x: { t: 'row', c: [] } };
      if (FUNCS.includes(name)) return { t: 'func', v: name };
      if (GREEK[name]) return { t: 'id', v: GREEK[name] };
      if (OPS[name]) return { t: 'op', v: OPS[name] };
      return { t: 'text', v: name };
    }
    this.i++;
    if (/[0-9.]/.test(ch)) { let v = ch; while (/[0-9.]/.test(this.s[this.i] || '')) v += this.s[this.i++]; return { t: 'num', v }; }
    if (/[\p{L}]/u.test(ch)) return { t: 'id', v: ch };
    if (ch === '(' || ch === '[') { const close = ch === '(' ? ')' : ']'; const save = this.i; const x = this.row(close); if (this.s[this.i] === close) { this.i++; return { t: 'delim', o: ch, c: close, x }; } this.i = save; return { t: 'op', v: ch }; }
    return { t: 'op', v: ch };
  }
}
export function parseLatex(src: string): MNode { const p = new P(src); const r = p.row(); return r; }

export function toMathML(n: MNode): string {
  const m = (x: MNode): string => toMathML(x);
  switch (n.t) {
    case 'row': return `<mrow>${n.c.map(m).join('')}</mrow>`;
    case 'id': return `<mi>${esc(n.v)}</mi>`;
    case 'num': return `<mn>${n.v}</mn>`;
    case 'op': return `<mo>${esc(n.v)}</mo>`;
    case 'text': return `<mtext>${esc(n.v)}</mtext>`;
    case 'func': return `<mi mathvariant="normal">${n.v}</mi><mo>&#x2061;</mo>`;
    case 'frac': return `<mfrac>${m(n.n)}${m(n.d)}</mfrac>`;
    case 'sqrt': return n.deg ? `<mroot>${m(n.x)}${m(n.deg)}</mroot>` : `<msqrt>${m(n.x)}</msqrt>`;
    case 'sup': return `<msup>${m(n.b)}${m(n.s)}</msup>`;
    case 'sub': return `<msub>${m(n.b)}${m(n.s)}</msub>`;
    case 'subsup': return `<msubsup>${m(n.b)}${m(n.sb)}${m(n.sp)}</msubsup>`;
    case 'nary': { const op = `<mo largeop="true" movablelimits="true">${n.op}</mo>`; const lim = n.sb && n.sp ? `<munderover>${op}${m(n.sb)}${m(n.sp)}</munderover>` : n.sb ? `<munder>${op}${m(n.sb)}</munder>` : n.sp ? `<mover>${op}${m(n.sp)}</mover>` : op; return `<mrow>${lim}${m(n.x)}</mrow>`; }
    case 'delim': return `<mrow>${n.o ? `<mo>${esc(n.o)}</mo>` : ''}${m(n.x)}${n.c ? `<mo>${esc(n.c)}</mo>` : ''}</mrow>`;
    case 'matrix': return `<mrow>${n.o ? `<mo>${n.o}</mo>` : ''}<mtable>${n.rows.map((r) => `<mtr>${r.map((c) => `<mtd>${m(c)}</mtd>`).join('')}</mtr>`).join('')}</mtable>${n.c ? `<mo>${n.c}</mo>` : ''}</mrow>`;
    case 'acc': return `<mover accent="true">${m(n.x)}<mo>${n.ch}</mo></mover>`;
  }
}
export function latexToMathML(src: string): string { return `<math xmlns="http://www.w3.org/1998/Math/MathML" display="inline">${toMathML(parseLatex(src))}</math>`; }

const mr = (t: string, plain = false) => `<m:r>${plain ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : ''}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">${esc(t)}</m:t></m:r>`;
export function toOMML(n: MNode): string {
  const o = (x: MNode | undefined): string => (x ? toOMML(x) : '');
  switch (n.t) {
    case 'row': return n.c.map(toOMML).join('');
    case 'id': case 'num': case 'op': return mr(n.v);
    case 'text': return mr(n.v, true);
    case 'func': return mr(n.v, true);
    case 'frac': return `<m:f><m:num>${o(n.n)}</m:num><m:den>${o(n.d)}</m:den></m:f>`;
    case 'sqrt': return `<m:rad><m:radPr>${n.deg ? '' : '<m:degHide m:val="1"/>'}</m:radPr><m:deg>${o(n.deg)}</m:deg><m:e>${o(n.x)}</m:e></m:rad>`;
    case 'sup': return `<m:sSup><m:e>${o(n.b)}</m:e><m:sup>${o(n.s)}</m:sup></m:sSup>`;
    case 'sub': return `<m:sSub><m:e>${o(n.b)}</m:e><m:sub>${o(n.s)}</m:sub></m:sSub>`;
    case 'subsup': return `<m:sSubSup><m:e>${o(n.b)}</m:e><m:sub>${o(n.sb)}</m:sub><m:sup>${o(n.sp)}</m:sup></m:sSubSup>`;
    case 'nary': return `<m:nary><m:naryPr><m:chr m:val="${n.op}"/>${n.sb ? '' : '<m:subHide m:val="1"/>'}${n.sp ? '' : '<m:supHide m:val="1"/>'}</m:naryPr><m:sub>${o(n.sb)}</m:sub><m:sup>${o(n.sp)}</m:sup><m:e>${o(n.x)}</m:e></m:nary>`;
    case 'delim': return `<m:d><m:dPr><m:begChr m:val="${esc(n.o)}"/><m:endChr m:val="${esc(n.c)}"/></m:dPr><m:e>${o(n.x)}</m:e></m:d>`;
    case 'matrix': { const mm = `<m:m>${n.rows.map((r) => `<m:mr>${r.map((c) => `<m:e>${o(c)}</m:e>`).join('')}</m:mr>`).join('')}</m:m>`; return n.o || n.c ? `<m:d><m:dPr><m:begChr m:val="${esc(n.o)}"/><m:endChr m:val="${esc(n.c)}"/></m:dPr><m:e>${mm}</m:e></m:d>` : mm; }
    case 'acc': return `<m:acc><m:accPr><m:chr m:val="${n.ch}"/></m:accPr><m:e>${o(n.x)}</m:e></m:acc>`;
  }
}

const ln = (e: Element) => e.localName;
const kids = (e: Element, name: string) => Array.from(e.children).filter((c) => ln(c) === name);
const val = (e: Element | undefined, name: string) => { const c = e && kids(e, name)[0]; return c ? c.getAttribute('m:val') ?? c.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/math', 'val') : null; };
const rev: Record<string, string> = {};
Object.entries(GREEK).forEach(([k, v]) => (rev[v] = `\\${k} `));
Object.entries(OPS).forEach(([k, v]) => (rev[v] = `\\${k} `));
const revN: Record<string, string> = { '∑': '\\sum', '∏': '\\prod', '∫': '\\int', '∬': '\\iint', '∮': '\\oint', '⋃': '\\bigcup', '⋂': '\\bigcap', '∐': '\\coprod' };
export function ommlToLatex(e: Element): string {
  const g = (name: string, p: Element) => { const c = kids(p, name)[0]; return c ? ommlToLatex(c) : ''; };
  const body = (el: Element) => Array.from(el.children).map(ommlToLatex).join('');
  switch (ln(e)) {
    case 'r': return Array.from(e.getElementsByTagNameNS('*', 't')).map((t) => Array.from(t.textContent || '').map((c) => rev[c] || c).join('')).join('');
    case 'f': return `\\frac{${g('num', e)}}{${g('den', e)}}`;
    case 'rad': { const deg = g('deg', e); return deg ? `\\sqrt[${deg}]{${g('e', e)}}` : `\\sqrt{${g('e', e)}}`; }
    case 'sSup': return `{${g('e', e)}}^{${g('sup', e)}}`;
    case 'sSub': return `{${g('e', e)}}_{${g('sub', e)}}`;
    case 'sSubSup': return `{${g('e', e)}}_{${g('sub', e)}}^{${g('sup', e)}}`;
    case 'nary': { const chr = val(kids(e, 'naryPr')[0], 'chr') || '∫'; const s = g('sub', e), p = g('sup', e); return `${revN[chr] || '\\int'}${s ? `_{${s}}` : ''}${p ? `^{${p}}` : ''}{${g('e', e)}}`; }
    case 'd': { const pr = kids(e, 'dPr')[0]; const o = val(pr, 'begChr') ?? '('; const c = val(pr, 'endChr') ?? ')'; const inner = kids(e, 'e').map(ommlToLatex).join(','); const mm = kids(kids(e, 'e')[0] || e, 'm')[0]; if (mm) { const env = o === '(' ? 'pmatrix' : o === '[' ? 'bmatrix' : o === '|' ? 'vmatrix' : o === '{' ? 'Bmatrix' : 'matrix'; return ommlToLatex(mm).replace(/^\\begin\{matrix\}/, `\\begin{${env}}`).replace(/\\end\{matrix\}$/, `\\end{${env}}`); } return `\\left${o || '.'}${inner}\\right${c || '.'}`; }
    case 'm': return `\\begin{matrix}${kids(e, 'mr').map((r) => kids(r, 'e').map(ommlToLatex).join(' & ')).join(' \\\\ ')}\\end{matrix}`;
    case 'acc': { const chr = val(kids(e, 'accPr')[0], 'chr') || '^'; const k = Object.entries(ACC).find(([, v]) => v === chr)?.[0] || 'hat'; return `\\${k}{${g('e', e)}}`; }
    case 'func': return `${g('fName', e)} ${g('e', e)}`;
    case 'oMath': case 'oMathPara': case 'num': case 'den': case 'e': case 'sub': case 'sup': case 'deg': case 'fName': return body(e);
    default: return body(e);
  }
}
export const EQ_TEMPLATES: { name: string; tex: string; group: string }[] = [
  { group: 'Fractions', name: 'Fraction', tex: '\\frac{a}{b}' }, { group: 'Fractions', name: 'Small fraction', tex: '\\frac{x+1}{x-1}' },
  { group: 'Scripts', name: 'Superscript', tex: 'x^{2}' }, { group: 'Scripts', name: 'Subscript', tex: 'x_{i}' }, { group: 'Scripts', name: 'Sub-superscript', tex: 'x_{i}^{2}' },
  { group: 'Radicals', name: 'Square root', tex: '\\sqrt{x}' }, { group: 'Radicals', name: 'Nth root', tex: '\\sqrt[n]{x}' }, { group: 'Radicals', name: 'Quadratic formula', tex: 'x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}' },
  { group: 'Integrals', name: 'Integral', tex: '\\int_{a}^{b}f(x)dx' }, { group: 'Integrals', name: 'Double integral', tex: '\\iint_{D}f(x,y)dA' },
  { group: 'Large Operators', name: 'Summation', tex: '\\sum_{i=1}^{n}i^{2}' }, { group: 'Large Operators', name: 'Product', tex: '\\prod_{i=1}^{n}a_{i}' },
  { group: 'Brackets', name: 'Parentheses', tex: '\\left(x+y\\right)' }, { group: 'Brackets', name: 'Braces', tex: '\\left\\{a\\right\\}' },
  { group: 'Functions', name: 'Sine', tex: '\\sin\\theta' }, { group: 'Functions', name: 'Cosine law', tex: 'c^{2}=a^{2}+b^{2}-2ab\\cos\\gamma' },
  { group: 'Accents', name: 'Hat', tex: '\\hat{x}' }, { group: 'Accents', name: 'Vector', tex: '\\vec{v}' },
  { group: 'Limits and Logs', name: 'Limit', tex: '\\lim_{x\\to\\infty}\\frac{1}{x}' }, { group: 'Limits and Logs', name: 'Natural log', tex: '\\ln x' },
  { group: 'Matrices', name: '2×2 matrix', tex: '\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}' }, { group: 'Matrices', name: '3×3 identity', tex: '\\begin{bmatrix}1 & 0 & 0 \\\\ 0 & 1 & 0 \\\\ 0 & 0 & 1\\end{bmatrix}' },
  { group: 'Operators', name: 'Euler identity', tex: 'e^{i\\pi}+1=0' }, { group: 'Operators', name: 'Pythagoras', tex: 'a^{2}+b^{2}=c^{2}' },
];
