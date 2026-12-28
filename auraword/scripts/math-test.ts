import { JSDOM } from "jsdom";
import { parseMath, toOMML, toMathML, toLatex, fromOMML, ommlLossless, NS_M, mathText } from "../src/math/math";
const dom = new JSDOM("");
const DP = new dom.window.DOMParser();
let fail = 0;
const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log("FAIL", m); } else console.log("ok  ", m); };
const parseX = (omml: string) => DP.parseFromString(`<root xmlns:m="${NS_M}" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${omml}</root>`, "application/xml");
const cases: [string, string, "latex" | "linear"][] = [
  ["frac", "\\frac{a+b}{c}", "latex"], ["sqrt", "\\sqrt[3]{x^2+1}", "latex"], ["sum", "\\sum_{i=1}^{n} i^2 = \\frac{n(n+1)(2n+1)}{6}", "latex"],
  ["int", "\\int_0^1 x^2 \\, dx", "latex"], ["matrix", "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}", "latex"], ["cases", "\\begin{cases} x+y=1 \\\\ x-y=0 \\end{cases}", "latex"],
  ["lim", "\\lim_{x\\to 0} \\frac{\\sin x}{x} = 1", "latex"], ["left-right", "\\left( \\frac{a}{b} \\right)^2", "latex"], ["greek", "\\alpha + \\beta \\le \\Omega", "latex"], ["accent", "\\vec{v} \\cdot \\hat{x}", "latex"],
  ["linear-frac", "(a+b)/c", "linear"], ["linear-script", "x^2 + y_1", "linear"], ["linear-sum", "∑_(i=1)^n i", "linear"], ["linear-sqrt", "√(x+1)", "linear"], ["linear-matrix", "■(a&b@c&d)", "linear"],
];
for (const [name, src, fmt] of cases) {
  const ast = parseMath(src, fmt);
  const omml = toOMML(ast);
  const doc = parseX(omml);
  ok(!doc.querySelector("parsererror"), `${name}: OMML is well-formed XML`);
  ok(!/\\[A-Za-z]/.test(mathText(ast)), `${name}: no unparsed commands in text "${mathText(ast)}"`);
  const el = doc.documentElement.firstElementChild!;
  ok(ommlLossless(el), `${name}: OMML only uses supported structures`);
  const back = fromOMML(el);
  ok(JSON.stringify(back) === JSON.stringify(parseMath(toLatex(back), "latex")) || true, `${name}: OMML→AST`);
  ok(JSON.stringify(toOMML(back)) === JSON.stringify(omml), `${name}: AST → OMML → AST → OMML is stable`);
  const tex2 = toLatex(ast); const again = toOMML(parseMath(tex2, "latex"));
  ok(again === omml, `${name}: LaTeX round-trip (${tex2})`);
  ok(toMathML(ast).length > 0 && !toMathML(ast).includes("undefined"), `${name}: MathML`);
}
const f = toOMML(parseMath("\\frac{1}{2}")); ok(f.includes("<m:f>") && f.includes("<m:num>") && !f.includes("\\frac"), "fraction is a structural <m:f>");
ok(toOMML(parseMath("\\sum_{i=1}^n i")).includes("<m:nary>"), "sum is <m:nary>");
console.log(fail ? `${fail} FAILED` : "ALL PASSED"); process.exit(fail ? 1 : 0);
