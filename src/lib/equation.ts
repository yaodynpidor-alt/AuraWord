import { escapeHtmlText } from "./mailmerge";

/**
 * Tiny linear equation parser: typed input such as
 * `a^2 + b_{1} = c^2`, `x/y`, `√(a+b)` is rendered to styled HTML
 * (superscripts, subscripts, stacked fractions, roots) that can be
 * inserted into the document. Not a full OMML editor — it is a
 * pragmatic subset, intentionally pure and unit-tested.
 */

type Node =
  | { t: "text"; s: string }
  | { t: "sup"; kids: Node[] }
  | { t: "sub"; kids: Node[] }
  | { t: "frac"; num: Node[]; den: Node[] }
  | { t: "root"; kids: Node[] }
  | { t: "group"; kids: Node[] };

class Parser {
  private pos = 0;
  constructor(private readonly src: string) {}

  parse(): Node[] {
    return this.parseSeq("");
  }

  private peek(): string {
    return this.src[this.pos] ?? "";
  }

  private parseSeq(endChars: string): Node[] {
    const nodes: Node[] = [];
    while (this.pos < this.src.length) {
      const c = this.peek();
      if (endChars.includes(c)) break;
      if (c === " " || c === "\t") { this.pos++; continue; }
      // Fraction: atom / atom (single atoms, optionally scripted inside parens)
      const leftAtomStart = this.pos;
      const left = this.parseTerm();
      if (this.peek() === "/" && left.length) {
        this.pos++;
        const right = this.parseAtomWithScripts();
        nodes.push({ t: "frac", num: left, den: right });
        continue;
      }
      void leftAtomStart;
      nodes.push(...left);
    }
    return nodes;
  }

  private parseTerm(): Node[] {
    const atom = this.parseAtomWithScripts();
    return atom;
  }

  private parseAtomWithScripts(): Node[] {
    const base = this.parseAtom();
    if (!base.length) return base;
    const out: Node[] = [...base];
    for (;;) {
      const c = this.peek();
      if (c === "^") {
        this.pos++;
        out.push({ t: "sup", kids: this.parseScriptBody() });
      } else if (c === "_") {
        this.pos++;
        out.push({ t: "sub", kids: this.parseScriptBody() });
      } else break;
    }
    return out;
  }

  private parseScriptBody(): Node[] {
    const c = this.peek();
    if (c === "(") {
      this.pos++;
      const kids = this.parseSeq(")");
      if (this.peek() === ")") this.pos++;
      return kids;
    }
    if (c === "{") {
      this.pos++;
      const kids = this.parseSeq("}");
      if (this.peek() === "}") this.pos++;
      return kids;
    }
    return this.parseAtom();
  }

  private parseAtom(): Node[] {
    const c = this.peek();
    if (!c) return [];
    if (c === "(") {
      this.pos++;
      const kids = this.parseSeq(")");
      if (this.peek() === ")") this.pos++;
      return [{ t: "group", kids: [{ t: "text", s: "(" }, ...kids, { t: "text", s: ")" }] }];
    }
    if (c === "{") {
      this.pos++;
      const kids = this.parseSeq("}");
      if (this.peek() === "}") this.pos++;
      return [{ t: "group", kids }];
    }
    if (c === "√" || this.src.startsWith("sqrt", this.pos)) {
      if (c === "√") this.pos++;
      else this.pos += 4;
      const kids = this.parseAtomWithScripts();
      return [{ t: "root", kids }];
    }
    if (/[A-Za-z]/.test(c)) {
      let s = "";
      while (this.pos < this.src.length && /[A-Za-z]/.test(this.peek())) s += this.src[this.pos++];
      return [{ t: "text", s }];
    }
    if (/[0-9]/.test(c)) {
      let s = "";
      while (this.pos < this.src.length && /[0-9]/.test(this.peek())) s += this.src[this.pos++];
      return [{ t: "text", s }];
    }
    if ("+-*=<>≤≥≠·.,:;!?%∞πΔλμΩαβγθ".includes(c)) {
      this.pos++;
      return [{ t: "text", s: c === "*" ? "·" : c }];
    }
    if (c === "/") return []; // handled by caller (fraction)
    this.pos++;
    return [{ t: "text", s: c }];
  }
}

function render(nodes: Node[]): string {
  return nodes.map((n) => {
    switch (n.t) {
      case "text": return escapeHtmlText(n.s);
      case "sup": return `<span class="eq-sup">${render(n.kids)}</span>`;
      case "sub": return `<span class="eq-sub">${render(n.kids)}</span>`;
      case "frac": return `<span class="eq-frac"><span class="eq-num">${render(n.num)}</span><span class="eq-den">${render(n.den)}</span></span>`;
      case "root": return `<span class="eq-root">√<span class="eq-rad">${render(n.kids)}</span></span>`;
      case "group": return render(n.kids);
    }
  }).join("");
}

export function linearToHtml(input: string): string {
  const src = input.trim();
  if (!src) return "";
  return render(new Parser(src).parse());
}

export function linearToText(input: string): string {
  // Plain-text fallback used in DOCX export (sup/sub restored linearly).
  return input
    .replace(/\^\{([^}]*)\}/g, "^$1")
    .replace(/_\{([^}]*)\}/g, "_$1");
}
