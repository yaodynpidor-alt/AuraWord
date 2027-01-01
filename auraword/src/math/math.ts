/* AuraWord math core: one structural AST for equations.
 *   LaTeX / UnicodeMath-linear  →  AST  →  MathML (editor preview) | OMML (DOCX, <m:oMath>) | LaTeX
 *   OMML (imported from Word)   →  AST
 * The AST describes mathematical structure (fraction, radical, n-ary operator, delimiters, matrix …), never a flat string. */

export type MNode =
  | { t: "r"; s: string; nor?: boolean; plain?: boolean }
  | { t: "seq"; c: MNode[] }
  | { t: "frac"; n: MNode; d: MNode; bar?: boolean }
  | { t: "sup"; e: MNode; a: MNode }
  | { t: "sub"; e: MNode; a: MNode }
  | { t: "subsup"; e: MNode; b: MNode; a: MNode }
  | { t: "rad"; e: MNode; deg?: MNode }
  | { t: "nary"; chr: string; sub?: MNode; sup?: MNode; e: MNode; lim: boolean }
  | { t: "d"; beg: string; end: string; sep?: string; c: MNode[] }
  | { t: "m"; rows: MNode[][] }
  | { t: "fn"; name: MNode; e: MNode }
  | { t: "lim"; e: MNode; a: MNode; up?: boolean }
  | { t: "acc"; chr: string; e: MNode }
  | { t: "eqarr"; rows: MNode[] };

const R = (s: string, nor = false): MNode => ({ t: "r", s, nor: nor || undefined });
const SEQ = (c: MNode[]): MNode => ({ t: "seq", c });
const EMPTY: MNode = SEQ([]);

/* ------------------------------------------------------------------ symbol tables */
export const SYMBOLS: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", omicron: "ο", pi: "π", varpi: "ϖ", rho: "ρ", varrho: "ϱ", sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ", phi: "ϕ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  pm: "±", mp: "∓", times: "×", div: "÷", cdot: "⋅", ast: "∗", star: "⋆", circ: "∘", bullet: "∙", oplus: "⊕", ominus: "⊖", otimes: "⊗", odot: "⊙",
  leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠", approx: "≈", equiv: "≡", sim: "∼", simeq: "≃", cong: "≅", propto: "∝", ll: "≪", gg: "≫", doteq: "≐",
  infty: "∞", partial: "∂", nabla: "∇", hbar: "ℏ", ell: "ℓ", Re: "ℜ", Im: "ℑ", aleph: "ℵ", emptyset: "∅", varnothing: "∅", degree: "°", prime: "′", angle: "∠", perp: "⊥", parallel: "∥",
  in: "∈", notin: "∉", ni: "∋", subset: "⊂", supset: "⊃", subseteq: "⊆", supseteq: "⊇", cup: "∪", cap: "∩", setminus: "∖", forall: "∀", exists: "∃", nexists: "∄", neg: "¬", land: "∧", wedge: "∧", lor: "∨", vee: "∨", therefore: "∴", because: "∵",
  to: "→", rightarrow: "→", leftarrow: "←", gets: "←", leftrightarrow: "↔", Rightarrow: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔", implies: "⇒", iff: "⇔", mapsto: "↦", uparrow: "↑", downarrow: "↓",
  ldots: "…", dots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱", langle: "⟨", rangle: "⟩", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉", lbrace: "{", rbrace: "}", vert: "|", Vert: "‖", mid: "∣",
  quad: "\u2003", qquad: "\u2003\u2003", ",": "\u2009", ";": "\u2005", ":": "\u2005", " ": " ", "!": "", "{": "{", "}": "}", "|": "‖", "%": "%", "&": "&", "#": "#", _: "_", $: "$",
};
const NARY: Record<string, string> = { sum: "∑", prod: "∏", coprod: "∐", int: "∫", iint: "∬", iiint: "∭", oint: "∮", bigcup: "⋃", bigcap: "⋂", bigvee: "⋁", bigwedge: "⋀", bigoplus: "⨁", bigotimes: "⨂" };
const NARY_REV = Object.fromEntries(Object.entries(NARY).map(([k, v]) => [v, k]));
const INTEGRALS = new Set(["∫", "∬", "∭", "∮"]);
const FUNCS = new Set(["sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "coth", "log", "ln", "lg", "exp", "det", "dim", "ker", "max", "min", "sup", "inf", "lim", "gcd", "mod", "arg", "deg", "Pr", "hom", "limsup", "liminf"]);
const LIMFN = new Set(["lim", "max", "min", "sup", "inf", "limsup", "liminf"]);
const ACCENTS: Record<string, string> = { hat: "\u0302", widehat: "\u0302", bar: "\u0304", overline: "\u0305", vec: "\u20d7", dot: "\u0307", ddot: "\u0308", tilde: "\u0303", widetilde: "\u0303", check: "\u030c", acute: "\u0301", grave: "\u0300", breve: "\u0306" };
const ACC_REV = Object.fromEntries(Object.entries(ACCENTS).map(([k, v]) => [v, k]));
const ENVS: Record<string, [string, string]> = { matrix: ["", ""], pmatrix: ["(", ")"], bmatrix: ["[", "]"], Bmatrix: ["{", "}"], vmatrix: ["|", "|"], Vmatrix: ["‖", "‖"], smallmatrix: ["", ""] };
const CLOSER: Record<string, string> = { "(": ")", "[": "]", "{": "}", "⟨": "⟩", "⌊": "⌋", "⌈": "⌉", "|": "|", "‖": "‖" };

/* ------------------------------------------------------------------ LaTeX parser */
class LatexParser {
  i = 0;
  constructor(public s: string) {}
  peek() { return this.s[this.i]; }
  ws() { while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++; }
  cmdAt(): string | null { // reads \name without consuming
    if (this.s[this.i] !== "\\") return null;
    const m = /^\\([A-Za-z]+|.)/.exec(this.s.slice(this.i));
    return m ? m[1] : null;
  }
  eatCmd(): string { const c = this.cmdAt() ?? ""; this.i += c.length + 1; return c; }
  /** { group } or single atom → node */
  arg(): MNode {
    this.ws();
    if (this.peek() === "{") { this.i++; const n = this.seq(); this.ws(); if (this.peek() === "}") this.i++; return n; }
    return this.atom() ?? EMPTY; // a single token, scripts belong to the outer atom (x_0^1)
  }
  rawGroup(): string { // text of {...} with nested braces
    this.ws(); if (this.peek() !== "{") { const ch = this.s[this.i++] ?? ""; return ch; }
    let d = 0, out = ""; this.i++;
    while (this.i < this.s.length) { const ch = this.s[this.i++]; if (ch === "{") d++; if (ch === "}") { if (d === 0) break; d--; } out += ch; }
    return out;
  }
  atEnd(stopAmp: boolean): boolean {
    this.ws();
    const ch = this.peek();
    if (ch === undefined || ch === "}") return true;
    if (stopAmp && ch === "&") return true;
    const c = this.cmdAt();
    return c === "right" || c === "end" || c === "middle" || (stopAmp && c === "\\");
  }
  seq(stopAmp = false): MNode {
    const items: MNode[] = [];
    while (!this.atEnd(stopAmp)) {
      const n = this.atomWithScripts();
      if (n) items.push(n); else break;
    }
    return merge(items);
  }
  /** operand of an n-ary operator / function: atoms up to the next relation/binary operator or closing bracket */
  term(): MNode {
    const items: MNode[] = [];
    while (!this.atEnd(true)) {
      this.ws();
      const ch = this.peek();
      if (ch && "+-=<>,;)]".includes(ch) && items.length) break;
      const n = this.atomWithScripts(); if (!n) break; items.push(n);
    }
    return merge(items);
  }
  atomWithScripts(): MNode | null {
    this.ws();
    let base = this.atom();
    if (!base) return null;
    if (base.t === "nary" || (base.t === "fn")) return base;
    for (;;) {
      this.ws();
      const ch = this.peek();
      let sub: MNode | undefined, sup: MNode | undefined;
      let seen = false;
      for (let k = 0; k < 2; k++) {
        this.ws();
        const c2 = this.peek();
        if (c2 === "^" && !sup) { this.i++; sup = this.arg(); seen = true; }
        else if (c2 === "_" && !sub) { this.i++; sub = this.arg(); seen = true; }
        else if (c2 === "'" && !sup) { this.i++; sup = R("′"); seen = true; }
      }
      if (!seen) break;
      void ch;
      base = sub && sup ? { t: "subsup", e: base, b: sub, a: sup } : sup ? { t: "sup", e: base, a: sup } : { t: "sub", e: base, a: sub! };
    }
    return base;
  }
  atom(): MNode | null {
    this.ws();
    const ch = this.peek();
    if (ch === undefined) return null;
    if (ch === "{") { this.i++; const n = this.seq(); this.ws(); if (this.peek() === "}") this.i++; return n; }
    if (ch === "}" || ch === "^" || ch === "_") { this.i++; return null; }
    if (ch === "\\") return this.command();
    this.i++;
    if (ch === "&") return null;
    return R(ch);
  }
  scripts(): { sub?: MNode; sup?: MNode } {
    const o: { sub?: MNode; sup?: MNode } = {};
    for (let k = 0; k < 2; k++) {
      this.ws();
      const c = this.peek();
      if (c === "_" && !o.sub) { this.i++; o.sub = this.arg(); } else if (c === "^" && !o.sup) { this.i++; o.sup = this.arg(); }
    }
    return o;
  }
  command(): MNode | null {
    const name = this.eatCmd();
    switch (name) {
      case "frac": case "dfrac": case "tfrac": { const n = this.arg(), d = this.arg(); return { t: "frac", n, d }; }
      case "binom": { const n = this.arg(), d = this.arg(); return { t: "d", beg: "(", end: ")", c: [{ t: "frac", n, d, bar: false }] }; }
      case "sqrt": {
        this.ws(); let deg: MNode | undefined;
        if (this.peek() === "[") { this.i++; let raw = ""; while (this.i < this.s.length && this.s[this.i] !== "]") raw += this.s[this.i++]; this.i++; deg = new LatexParser(raw).seq(); }
        return { t: "rad", e: this.arg(), deg };
      }
      case "left": {
        this.ws(); const beg = this.delim(); const items: MNode[] = []; let cur: MNode[] = [];
        let sep: string | undefined;
        for (;;) {
          while (!this.atEnd(false)) { const n = this.atomWithScripts(); if (!n) break; cur.push(n); }
          this.ws();
          if (this.cmdAt() === "middle") { this.eatCmd(); sep = this.delim(); items.push(merge(cur)); cur = []; continue; }
          break;
        }
        items.push(merge(cur));
        let end = "";
        if (this.cmdAt() === "right") { this.eatCmd(); this.ws(); end = this.delim(); }
        return { t: "d", beg, end, sep, c: items };
      }
      case "begin": return this.env(this.rawGroup().trim());
      case "text": case "mathrm": case "textrm": case "operatorname": case "mbox": return R(this.rawGroup(), true);
      case "mathbf": case "boldsymbol": case "bm": case "mathit": case "mathcal": case "mathbb": case "mathsf": case "displaystyle": case "textstyle": return name === "displaystyle" || name === "textstyle" ? null : this.arg();
      case "underline": return this.arg();
      case "\\": return null;
    }
    if (name in NARY) {
      const chr = NARY[name]; const sc = this.scripts();
      const e = this.term();
      return { t: "nary", chr, sub: sc.sub, sup: sc.sup, e, lim: !INTEGRALS.has(chr) };
    }
    if (FUNCS.has(name)) {
      let nm: MNode = R(name, true);
      if (LIMFN.has(name)) { const sc = this.scripts(); if (sc.sub) nm = { t: "lim", e: nm, a: sc.sub }; else if (sc.sup) nm = { t: "lim", e: nm, a: sc.sup, up: true }; }
      return { t: "fn", name: nm, e: this.term() };
    }
    if (name in ACCENTS) return { t: "acc", chr: ACCENTS[name], e: this.arg() };
    if (name === "overbrace" || name === "underbrace") return this.arg();
    if (name in SYMBOLS) return R(SYMBOLS[name]);
    if (name === "{" || name === "}") return R(name);
    return R(name.length === 1 ? name : "\\" + name, name.length > 1);
  }
  delim(): string {
    this.ws();
    if (this.s[this.i] === "\\") { const c = this.eatCmd(); return SYMBOLS[c] ?? (c === "." ? "" : c); }
    const ch = this.s[this.i++] ?? "";
    return ch === "." ? "" : ch;
  }
  env(name: string): MNode {
    const rows: MNode[][] = [];
    let row: MNode[] = [];
    for (;;) {
      row.push(this.seq(true));
      this.ws();
      if (this.peek() === "&") { this.i++; continue; }
      if (this.cmdAt() === "\\") { this.eatCmd(); rows.push(row); row = []; continue; }
      break;
    }
    if (this.cmdAt() === "end") { this.eatCmd(); this.rawGroup(); }
    if (row.length > 1 || (row.length === 1 && !isEmptySeq(row[0])) || !rows.length) rows.push(row);
    if (name in ENVS) { const [b, e] = ENVS[name]; const m: MNode = { t: "m", rows }; return b || e ? { t: "d", beg: b, end: e, c: [m] } : m; }
    const eq: MNode = { t: "eqarr", rows: rows.map((r) => (r.length > 1 ? SEQ(r.flatMap((x, k) => (k ? [R("&"), x] : [x]))) : r[0])) };
    return name === "cases" ? { t: "d", beg: "{", end: "", c: [eq] } : eq;
  }
}
const isEmptySeq = (n: MNode) => n.t === "seq" && n.c.length === 0;
/** collapse neighbouring plain runs, flatten nested sequences */
function merge(items: MNode[]): MNode {
  const out: MNode[] = [];
  for (const n of items) {
    const parts = n.t === "seq" ? n.c : [n];
    for (const p of parts) {
      const last = out[out.length - 1];
      if (p.t === "r" && last && last.t === "r" && !!last.nor === !!p.nor && !p.nor) out[out.length - 1] = R(last.s + p.s);
      else out.push(p);
    }
  }
  return out.length === 1 ? out[0] : SEQ(out);
}

/* ------------------------------------------------------------------ UnicodeMath-style linear parser (subset) */
class LinearParser {
  i = 0;
  constructor(public s: string) {}
  ws() { while (this.i < this.s.length && /[ \t\n]/.test(this.s[this.i])) this.i++; }
  seq(stops = ""): MNode {
    const items: MNode[] = [];
    for (;;) {
      this.ws();
      const ch = this.s[this.i];
      if (ch === undefined || stops.includes(ch)) break;
      if (ch === "/") {
        this.i++;
        const num = items.pop() ?? EMPTY; this.ws();
        const den = this.operand();
        items.push({ t: "frac", n: strip(num), d: strip(den) });
        continue;
      }
      items.push(this.operandWithScripts());
    }
    return merge(items);
  }
  operandWithScripts(): MNode {
    let base = this.operand();
    for (;;) {
      const ch = this.s[this.i];
      if (base.t === "nary") return base;
      if (ch !== "^" && ch !== "_") return base;
      this.i++; const a1 = strip(this.operand(true));
      const ch2 = this.s[this.i];
      if ((ch2 === "^" || ch2 === "_") && ch2 !== ch) { this.i++; const a2 = strip(this.operand(true)); base = { t: "subsup", e: base, b: ch === "_" ? a1 : a2, a: ch === "^" ? a1 : a2 }; }
      else base = ch === "^" ? { t: "sup", e: base, a: a1 } : { t: "sub", e: base, a: a1 };
    }
  }
  operand(script = false): MNode {
    this.ws();
    const ch = this.s[this.i];
    if (ch === undefined) return EMPTY;
    if (ch === "(" || ch === "[" || ch === "{") {
      this.i++; const inner = this.seq(")]}"); const closer = this.s[this.i]; if (closer) this.i++;
      if (script) return { t: "d", beg: "", end: "", c: [inner] };
      return { t: "d", beg: ch, end: closer ?? "", c: [inner] };
    }
    if (ch === "√") { this.i++; return { t: "rad", e: strip(this.operand()) }; }
    if (ch === "∛") { this.i++; return { t: "rad", deg: R("3"), e: strip(this.operand()) }; }
    if (ch === "■") { this.i++; this.ws(); if (this.s[this.i] === "(") { this.i++; return this.matrix(); } }
    if (NARY_REV[ch]) {
      this.i++; let sub: MNode | undefined, sup: MNode | undefined;
      for (let k = 0; k < 2; k++) { const c = this.s[this.i]; if (c === "_" && !sub) { this.i++; sub = strip(this.operand(true)); } else if (c === "^" && !sup) { this.i++; sup = strip(this.operand(true)); } }
      return { t: "nary", chr: ch, sub, sup, e: this.operand(), lim: !INTEGRALS.has(ch) };
    }
    if (ch === "\\") {
      const m = /^\\([A-Za-z]+)/.exec(this.s.slice(this.i));
      if (m) {
        const nm = m[1]; this.i += m[0].length;
        if (nm in NARY) { this.s = this.s.slice(0, this.i - m[0].length) + NARY[nm] + this.s.slice(this.i); this.i -= m[0].length; return this.operand(); }
        if (nm === "sqrt") return { t: "rad", e: strip(this.operand()) };
        if (nm in SYMBOLS) return R(SYMBOLS[nm]);
        if (FUNCS.has(nm)) { this.ws(); return { t: "fn", name: R(nm, true), e: this.operand() }; }
        if (nm in ACCENTS) return { t: "acc", chr: ACCENTS[nm], e: strip(this.operand()) };
        return R(nm, true);
      }
    }
    if (/[0-9]/.test(ch)) { let k = this.i; while (/[0-9.]/.test(this.s[k] ?? "")) k++; const r = R(this.s.slice(this.i, k)); this.i = k; return r; }
    if (/[A-Za-z\u0370-\u03ff\u0400-\u04ff]/.test(ch)) {
      let k = this.i; while (/[A-Za-z\u0370-\u03ff\u0400-\u04ff]/.test(this.s[k] ?? "")) k++;
      const word = this.s.slice(this.i, k);
      if (k - this.i > 1 && FUNCS.has(word)) { this.i = k; this.ws(); return { t: "fn", name: R(word, true), e: this.operand() }; }
      this.i++; return R(ch);
    }
    this.i++; return R(ch);
  }
  matrix(): MNode {
    const rows: MNode[][] = []; let row: MNode[] = [];
    for (;;) {
      row.push(this.seq("&@)"));
      const c = this.s[this.i++];
      if (c === "&") continue;
      if (c === "@") { rows.push(row); row = []; continue; }
      break;
    }
    rows.push(row);
    return { t: "m", rows };
  }
}
/** a/b: parentheses around operands are dropped, as in Word's "build up" */
function strip(n: MNode): MNode {
  if (n.t === "d" && !n.beg && !n.end && n.c.length === 1) return n.c[0];
  if (n.t === "d" && n.beg === "(" && n.end === ")" && n.c.length === 1) return n.c[0];
  return n;
}

export type MathFormat = "latex" | "linear";
export function parseMath(src: string, fmt: MathFormat = "latex"): MNode {
  const s = src.trim();
  if (fmt === "latex") { const p = new LatexParser(s); const out: MNode[] = []; while (p.i < s.length) { const n = p.seq(); out.push(n); if (p.i < s.length) { p.i++; } } return merge(out); }
  return new LinearParser(s).seq();
}
/** auto-detect: anything with a backslash command, braces or ^_ → LaTeX, otherwise UnicodeMath-linear */
export const guessFormat = (s: string): MathFormat => (/\\[A-Za-z]|[{}]/.test(s) ? "latex" : "linear");

/* ------------------------------------------------------------------ escaping */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ------------------------------------------------------------------ AST → MathML */
const ml = (tag: string, inner: string, attr = "") => `<${tag}${attr}>${inner}</${tag}>`;
function runML(s: string, nor?: boolean): string {
  if (nor) return ml("mtext", esc(s));
  let out = ""; const re = /[0-9]+(?:\.[0-9]+)?|[A-Za-z\u0370-\u03ff\u0400-\u04ff\u2100-\u214f]|\s+|./gsu;
  for (const m of s.matchAll(re)) { const t = m[0]; if (/^[0-9]/.test(t)) out += ml("mn", t); else if (/^[A-Za-z\u0370-\u03ff\u0400-\u04ff\u2100-\u214f]$/.test(t)) out += ml("mi", t); else if (/^\s+$/.test(t)) continue; else out += ml("mo", esc(t)); }
  return out;
}
export function toMathML(n: MNode): string {
  const g = (x: MNode) => { const s = toMathML(x); return x.t === "seq" ? ml("mrow", s) : s; };
  switch (n.t) {
    case "r": return runML(n.s, n.nor);
    case "seq": return n.c.map(toMathML).join("");
    case "frac": return ml("mfrac", g(n.n) + g(n.d), n.bar === false ? ' linethickness="0"' : "");
    case "sup": return ml("msup", g(n.e) + g(n.a));
    case "sub": return ml("msub", g(n.e) + g(n.a));
    case "subsup": return ml("msubsup", g(n.e) + g(n.b) + g(n.a));
    case "rad": return n.deg && !isEmptySeq(n.deg) ? ml("mroot", g(n.e) + g(n.deg)) : ml("msqrt", toMathML(n.e));
    case "nary": {
      const op = ml("mo", esc(n.chr), ' largeop="true"');
      const sub = n.sub ?? EMPTY, sup = n.sup ?? EMPTY, hs = !isEmptySeq(sub), hp = !isEmptySeq(sup);
      let head = op;
      if (hs && hp) head = n.lim ? ml("munderover", op + g(sub) + g(sup)) : ml("msubsup", op + g(sub) + g(sup));
      else if (hs) head = n.lim ? ml("munder", op + g(sub)) : ml("msub", op + g(sub));
      else if (hp) head = n.lim ? ml("mover", op + g(sup)) : ml("msup", op + g(sup));
      return ml("mrow", head + toMathML(n.e));
    }
    case "d": {
      const parts = n.c.map((c, i) => (i ? (n.sep ? ml("mo", esc(n.sep), ' separator="true"') : ml("mo", ",", ' separator="true"')) : "") + toMathML(c)).join("");
      return ml("mrow", (n.beg ? ml("mo", esc(n.beg), ' fence="true" stretchy="true"') : "") + parts + (n.end ? ml("mo", esc(n.end), ' fence="true" stretchy="true"') : ""));
    }
    case "m": return ml("mtable", n.rows.map((r) => ml("mtr", r.map((c) => ml("mtd", toMathML(c))).join(""))).join(""));
    case "fn": return ml("mrow", toMathML(n.name).replace(/<mtext>/g, "<mi mathvariant=\"normal\">").replace(/<\/mtext>/g, "</mi>") + ml("mo", "&#x2061;") + toMathML(n.e));
    case "lim": return n.up ? ml("mover", g(n.e) + g(n.a)) : ml("munder", g(n.e) + g(n.a));
    case "acc": return ml("mover", g(n.e) + ml("mo", esc(n.chr.replace(/^\u0305$/, "‾").replace(/^\u0302$/, "^").replace(/^\u0303$/, "~").replace(/^\u0304$/, "¯").replace(/^\u20d7$/, "→").replace(/^\u0307$/, "˙"))), ' accent="true"');
    case "eqarr": return ml("mtable", n.rows.map((r) => ml("mtr", ml("mtd", toMathML(r)))).join(""), ' columnalign="left"');
  }
}
export const mathMLDoc = (n: MNode, display = false) => `<math xmlns="http://www.w3.org/1998/Math/MathML"${display ? ' display="block"' : ""}>${toMathML(n)}</math>`;

/* ------------------------------------------------------------------ AST → OMML */
export const NS_M = "http://schemas.openxmlformats.org/officeDocument/2006/math";
const RPR = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>';
const mv = (tag: string, val: string) => `<m:${tag} m:val="${esc(val)}"/>`;
function ommlRun(s: string, nor?: boolean, plain?: boolean): string {
  if (!s) return "";
  const pr = nor ? "<m:rPr><m:nor/></m:rPr>" : plain ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : "";
  return `<m:r>${pr}${RPR}<m:t xml:space="preserve">${esc(s)}</m:t></m:r>`;
}
const arg = (tag: string, n: MNode | undefined) => `<m:${tag}>${n ? ommlBody(n) : ""}</m:${tag}>`;
function ommlBody(n: MNode): string {
  switch (n.t) {
    case "r": return ommlRun(n.s, n.nor, n.plain);
    case "seq": return n.c.map(ommlBody).join("");
    case "frac": return `<m:f>${n.bar === false ? `<m:fPr>${mv("type", "noBar")}</m:fPr>` : ""}${arg("num", n.n)}${arg("den", n.d)}</m:f>`;
    case "sup": return `<m:sSup>${arg("e", n.e)}${arg("sup", n.a)}</m:sSup>`;
    case "sub": return `<m:sSub>${arg("e", n.e)}${arg("sub", n.a)}</m:sSub>`;
    case "subsup": return `<m:sSubSup>${arg("e", n.e)}${arg("sub", n.b)}${arg("sup", n.a)}</m:sSubSup>`;
    case "rad": { const hide = !n.deg || isEmptySeq(n.deg); return `<m:rad>${hide ? `<m:radPr>${mv("degHide", "1")}</m:radPr>` : ""}${arg("deg", n.deg)}${arg("e", n.e)}</m:rad>`; }
    case "nary": {
      const hs = !n.sub || isEmptySeq(n.sub), hp = !n.sup || isEmptySeq(n.sup);
      return `<m:nary><m:naryPr>${mv("chr", n.chr)}${mv("limLoc", n.lim ? "undOvr" : "subSup")}${hs ? mv("subHide", "1") : ""}${hp ? mv("supHide", "1") : ""}</m:naryPr>${arg("sub", n.sub)}${arg("sup", n.sup)}${arg("e", n.e)}</m:nary>`;
    }
    case "d": return `<m:d><m:dPr>${mv("begChr", n.beg)}${n.c.length > 1 ? mv("sepChr", n.sep ?? ",") : ""}${mv("endChr", n.end)}</m:dPr>${n.c.map((c) => arg("e", c)).join("")}</m:d>`;
    case "m": return `<m:m>${n.rows.map((r) => `<m:mr>${r.map((c) => arg("e", c)).join("")}</m:mr>`).join("")}</m:m>`;
    case "fn": { const pl = (x: MNode): MNode => (x.t === "r" ? { ...x, nor: undefined, plain: true } : x.t === "lim" ? { ...x, e: pl(x.e) } : x); return `<m:func><m:fName>${ommlBody(pl(n.name))}</m:fName>${arg("e", n.e)}</m:func>`; }
    case "lim": return n.up ? `<m:limUpp>${arg("e", n.e)}${arg("lim", n.a)}</m:limUpp>` : `<m:limLow>${arg("e", n.e)}${arg("lim", n.a)}</m:limLow>`;
    case "acc": return `<m:acc><m:accPr>${mv("chr", n.chr)}</m:accPr>${arg("e", n.e)}</m:acc>`;
    case "eqarr": return `<m:eqArr>${n.rows.map((r) => arg("e", r)).join("")}</m:eqArr>`;
  }
}
/** a complete <m:oMath> (inline) or <m:oMathPara> (display) element */
export const toOMML = (n: MNode, display = false) => (display ? `<m:oMathPara><m:oMath>${ommlBody(n)}</m:oMath></m:oMathPara>` : `<m:oMath>${ommlBody(n)}</m:oMath>`);

/* ------------------------------------------------------------------ OMML → AST */
const loc = (e: Element) => e.localName;
const kids = (e: Element, name: string) => Array.from(e.children).find((c) => loc(c) === name);
const valOf = (e: Element | undefined | null, name: string): string | undefined => { const c = e ? kids(e, name) : undefined; return c ? (c.getAttribute("m:val") ?? c.getAttributeNS(NS_M, "val") ?? undefined) ?? undefined : undefined; };
function ommlSeq(e: Element | undefined): MNode { return e ? merge(Array.from(e.children).map(ommlNode).filter((x): x is MNode => !!x)) : EMPTY; }
function ommlNode(e: Element): MNode | null {
  switch (loc(e)) {
    case "r": { const t = Array.from(e.children).filter((c) => loc(c) === "t").map((c) => c.textContent ?? "").join(""); const pr = kids(e, "rPr"); return t ? R(t, !!(pr && (kids(pr, "nor") || valOf(pr, "sty") === "p"))) : null; }
    case "f": return { t: "frac", n: ommlSeq(kids(e, "num")), d: ommlSeq(kids(e, "den")), bar: valOf(kids(e, "fPr"), "type") === "noBar" ? false : undefined };
    case "sSup": return { t: "sup", e: ommlSeq(kids(e, "e")), a: ommlSeq(kids(e, "sup")) };
    case "sSub": return { t: "sub", e: ommlSeq(kids(e, "e")), a: ommlSeq(kids(e, "sub")) };
    case "sSubSup": return { t: "subsup", e: ommlSeq(kids(e, "e")), b: ommlSeq(kids(e, "sub")), a: ommlSeq(kids(e, "sup")) };
    case "rad": { const hide = valOf(kids(e, "radPr"), "degHide"); return { t: "rad", e: ommlSeq(kids(e, "e")), deg: hide === "1" || hide === "true" ? undefined : ommlSeq(kids(e, "deg")) }; }
    case "nary": {
      const pr = kids(e, "naryPr");
      const chr = valOf(pr, "chr") ?? "∫";
      const loc2 = valOf(pr, "limLoc") ?? (INTEGRALS.has(chr) ? "subSup" : "undOvr");
      const subH = valOf(pr, "subHide");
      const supH = valOf(pr, "supHide");
      return {
        t: "nary",
        chr,
        sub: subH === "1" || subH === "true" ? EMPTY : ommlSeq(kids(e, "sub")),
        sup: supH === "1" || supH === "true" ? EMPTY : ommlSeq(kids(e, "sup")),
        e: ommlSeq(kids(e, "e")),
        lim: loc2 === "undOvr",
      };
    }
    case "d": { const pr = kids(e, "dPr"); const beg = pr && kids(pr, "begChr") ? valOf(pr, "begChr") ?? "" : "("; const end = pr && kids(pr, "endChr") ? valOf(pr, "endChr") ?? "" : ")"; return { t: "d", beg, end, sep: valOf(pr, "sepChr"), c: Array.from(e.children).filter((c) => loc(c) === "e").map(ommlSeq) }; }
    case "m": return { t: "m", rows: Array.from(e.children).filter((c) => loc(c) === "mr").map((r) => Array.from(r.children).filter((c) => loc(c) === "e").map(ommlSeq)) };
    case "func": return { t: "fn", name: ommlSeq(kids(e, "fName")), e: ommlSeq(kids(e, "e")) };
    case "limLow": return { t: "lim", e: ommlSeq(kids(e, "e")), a: ommlSeq(kids(e, "lim")) };
    case "limUpp": return { t: "lim", e: ommlSeq(kids(e, "e")), a: ommlSeq(kids(e, "lim")), up: true };
    case "acc": return { t: "acc", chr: valOf(kids(e, "accPr"), "chr") ?? "\u0302", e: ommlSeq(kids(e, "e")) };
    case "bar": return { t: "acc", chr: "\u0305", e: ommlSeq(kids(e, "e")) };
    case "eqArr": return { t: "eqarr", rows: Array.from(e.children).filter((c) => loc(c) === "e").map(ommlSeq) };
    case "box": case "borderBox": case "phant": case "groupChr": case "sPre": case "oMath": return ommlSeq(kids(e, "e") ?? e);
    default: return null;
  }
}
export function fromOMML(el: Element): MNode { return ommlSeq(el); }
/** true when every element of an OMML tree maps onto the AST without loss */
export function ommlLossless(el: Element): boolean {
  const known = new Set(["oMath", "oMathPara", "r", "t", "rPr", "rFonts", "f", "num", "den", "fPr", "sSup", "sSub", "sSubSup", "e", "sup", "sub", "rad", "radPr", "deg", "degHide", "nary", "naryPr", "chr", "limLoc", "subHide", "supHide", "d", "dPr", "begChr", "endChr", "sepChr", "m", "mr", "mPr", "func", "fName", "limLow", "limUpp", "lim", "acc", "accPr", "eqArr", "nor", "sty", "type", "ctrlPr", "lit", "scr", "mcs", "mc", "mcPr", "count", "mcJc", "grow", "shp", "eqArrPr", "maxDist", "objDist", "baseJc", "rSp", "rSpRule", "ins", "del", "rPrChange"]);
  const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const isW = (e: Element) => e.namespaceURI === W_NS || e.prefix === "w";
  const w = (e: Element): boolean => {
    if (e.namespaceURI === NS_M || e.prefix === "m") {
      if (!known.has(loc(e))) return false;
    } else if (loc(e) !== "rPr" && !isW(e)) return false;
    return Array.from(e.children).every((c) => (isW(c) ? true : w(c)));
  };
  return w(el);
}

/* ------------------------------------------------------------------ AST → LaTeX */
const SYM_REV: Record<string, string> = {}; for (const [k, v] of Object.entries(SYMBOLS)) if (/^[A-Za-z]+$/.test(k) && v.length === 1 && !(v in SYM_REV)) SYM_REV[v] = k;
function runTeX(s: string): string { let o = ""; for (const ch of s) o += ch === "\u2009" ? "\\," : ch === "\u2003" ? "\\quad " : SYM_REV[ch] ? `\\${SYM_REV[ch]} ` : ch === "{" ? "\\{" : ch === "}" ? "\\}" : ch; return o; }
const br = (s: string) => (s.length === 1 || /^\\[A-Za-z]+ ?$/.test(s) ? s : `{${s}}`);
export function toLatex(n: MNode): string {
  const g = (x: MNode) => toLatex(x);
  switch (n.t) {
    case "r": return n.nor ? `\\text{${n.s}}` : runTeX(n.s);
    case "seq": return n.c.map(g).join("");
    case "frac": return n.bar === false ? `\\binom{${g(n.n)}}{${g(n.d)}}` : `\\frac{${g(n.n)}}{${g(n.d)}}`;
    case "sup": return `${wrapBase(n.e)}^${br(g(n.a))}`;
    case "sub": return `${wrapBase(n.e)}_${br(g(n.a))}`;
    case "subsup": return `${wrapBase(n.e)}_${br(g(n.b))}^${br(g(n.a))}`;
    case "rad": return n.deg && !isEmptySeq(n.deg) ? `\\sqrt[${g(n.deg)}]{${g(n.e)}}` : `\\sqrt{${g(n.e)}}`;
    case "nary": return `\\${NARY_REV[n.chr] ?? "sum"}${n.sub && !isEmptySeq(n.sub) ? `_${br(g(n.sub))}` : ""}${n.sup && !isEmptySeq(n.sup) ? `^${br(g(n.sup))}` : ""} ${g(n.e)}`;
    case "d": {
      if (n.beg === "{" && !n.end && n.c.length === 1 && n.c[0].t === "eqarr") return `\\begin{cases}${n.c[0].rows.map((r) => g(r)).join(" \\\\ ")}\\end{cases}`;
      const mapEnv: Record<string, string> = { "(": "pmatrix", "[": "bmatrix", "{": "Bmatrix", "|": "vmatrix", "‖": "Vmatrix" };
      if (n.c.length === 1 && n.c[0].t === "m" && n.beg in mapEnv && CLOSER[n.beg] === n.end) return texMatrix(n.c[0], mapEnv[n.beg], g);
      const L = n.beg ? (n.beg === "{" ? "\\{" : n.beg) : ".", Rr = n.end ? (n.end === "}" ? "\\}" : n.end) : ".";
      return `\\left${L}${n.c.map(g).join(` \\middle${n.sep && n.sep !== "," ? n.sep : ","} `)}\\right${Rr}`;
    }
    case "m": return texMatrix(n, "matrix", g);
    case "fn": return n.name.t === "r" && FUNCS.has(n.name.s) ? `\\${n.name.s} ${g(n.e)}` : `${g(n.name)} ${g(n.e)}`;
    case "lim": return n.e.t === "r" && FUNCS.has(n.e.s) ? `\\${n.e.s}${n.up ? "^" : "_"}${br(g(n.a))}` : `\\overset{${g(n.a)}}{${g(n.e)}}`;
    case "acc": return `\\${ACC_REV[n.chr] ?? "hat"}{${g(n.e)}}`;
    case "eqarr": return `\\begin{aligned}${n.rows.map(g).join(" \\\\ ")}\\end{aligned}`;
  }
}
const wrapBase = (e: MNode) => (e.t === "seq" || e.t === "frac" ? `{${toLatex(e)}}` : e.t === "r" && e.s.length > 1 ? `{${toLatex(e)}}` : toLatex(e));
const texMatrix = (m: Extract<MNode, { t: "m" }>, env: string, g: (x: MNode) => string) => `\\begin{${env}}${m.rows.map((r) => r.map(g).join(" & ")).join(" \\\\ ")}\\end{${env}}`;

/** plain text of an equation (for search, status-bar word count, accessibility) */
export function mathText(n: MNode): string {
  switch (n.t) {
    case "r": return n.s;
    case "seq": return n.c.map(mathText).join("");
    case "frac": return `(${mathText(n.n)})/(${mathText(n.d)})`;
    case "sup": return `${mathText(n.e)}^${mathText(n.a)}`;
    case "sub": return `${mathText(n.e)}_${mathText(n.a)}`;
    case "subsup": return `${mathText(n.e)}_${mathText(n.b)}^${mathText(n.a)}`;
    case "rad": return `√(${mathText(n.e)})`;
    case "nary": return `${n.chr}${n.sub ? "_" + mathText(n.sub) : ""}${n.sup ? "^" + mathText(n.sup) : ""}${mathText(n.e)}`;
    case "d": return n.beg + n.c.map(mathText).join(n.sep ?? ",") + n.end;
    case "m": return "[" + n.rows.map((r) => r.map(mathText).join(" ")).join("; ") + "]";
    case "fn": return `${mathText(n.name)} ${mathText(n.e)}`;
    case "lim": return `${mathText(n.e)}_${mathText(n.a)}`;
    case "acc": return mathText(n.e) + n.chr;
    case "eqarr": return n.rows.map(mathText).join("; ");
  }
}

/** palette of structure templates for the equation dialog (LaTeX source with ▢ placeholders) */
export const TEMPLATES: { name: string; tex: string; show: string }[] = [
  { name: "Дробь", tex: "\\frac{a}{b}", show: "a⁄b" }, { name: "Степень", tex: "x^{2}", show: "x²" }, { name: "Индекс", tex: "x_{i}", show: "xᵢ" }, { name: "Индекс и степень", tex: "x_{i}^{2}", show: "xᵢ²" },
  { name: "Квадратный корень", tex: "\\sqrt{x}", show: "√x" }, { name: "Корень n-й степени", tex: "\\sqrt[n]{x}", show: "ⁿ√x" },
  { name: "Интеграл", tex: "\\int_{a}^{b} f(x)\\,dx", show: "∫" }, { name: "Двойной интеграл", tex: "\\iint_{D} f\\,dA", show: "∬" }, { name: "Сумма", tex: "\\sum_{i=1}^{n} i", show: "∑" }, { name: "Произведение", tex: "\\prod_{i=1}^{n} i", show: "∏" },
  { name: "Предел", tex: "\\lim_{x\\to 0} f(x)", show: "lim" }, { name: "Скобки", tex: "\\left( x \\right)", show: "( )" }, { name: "Квадратные скобки", tex: "\\left[ x \\right]", show: "[ ]" }, { name: "Фигурные скобки", tex: "\\left\\{ x \\right\\}", show: "{ }" },
  { name: "Модуль", tex: "\\left| x \\right|", show: "| |" }, { name: "Матрица 2×2", tex: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}", show: "▦" }, { name: "Матрица 3×3", tex: "\\begin{bmatrix} a & b & c \\\\ d & e & f \\\\ g & h & i \\end{bmatrix}", show: "▦₃" },
  { name: "Система уравнений", tex: "\\begin{cases} x + y = 1 \\\\ x - y = 0 \\end{cases}", show: "{⎨" }, { name: "Биномиальный коэффициент", tex: "\\binom{n}{k}", show: "C" }, { name: "Вектор", tex: "\\vec{v}", show: "v⃗" }, { name: "Крышка", tex: "\\hat{x}", show: "x̂" }, { name: "Черта", tex: "\\overline{x}", show: "x̅" },
];
