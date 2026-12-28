/* DOM representation of an equation inside the editor:
 *   <span class="aw-math" contenteditable="false" data-fmt="latex|linear" data-src="…" [data-display="1"] [data-omml="…raw OMML of an imported equation Word can express but the AST cannot"]><math>…</math></span>
 * data-src is the editable source; the <math> child is a rendering. DOCX export writes <m:oMath> built from the structure. */
import { parseMath, mathMLDoc, toLatex, type MathFormat, type MNode, guessFormat } from "./math";

const escA = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function eqSpanFromAst(ast: MNode, o: { fmt?: MathFormat; src?: string; display?: boolean; omml?: string }): string {
  const fmt = o.fmt ?? "latex";
  const src = o.src ?? toLatex(ast);
  return `<span class="aw-math" contenteditable="false" data-fmt="${fmt}" data-src="${escA(src)}"${o.display ? ' data-display="1"' : ""}${o.omml ? ` data-omml="${escA(o.omml)}"` : ""}>${mathMLDoc(ast, !!o.display)}</span>`;
}
export function eqSpan(src: string, fmt: MathFormat | "auto" = "auto", display = false): string {
  const f = fmt === "auto" ? guessFormat(src) : fmt;
  return eqSpanFromAst(parseMath(src, f), { fmt: f, src, display });
}
/** rewrite the rendering of an existing equation element after its source changed (drops stale raw OMML) */
export function updateEq(el: HTMLElement, src: string, fmt: MathFormat | "auto", display: boolean) {
  const f = fmt === "auto" ? guessFormat(src) : fmt;
  el.setAttribute("data-src", src); el.setAttribute("data-fmt", f); el.removeAttribute("data-omml");
  if (display) el.setAttribute("data-display", "1"); else el.removeAttribute("data-display");
  el.innerHTML = mathMLDoc(parseMath(src, f), display);
}
export const PRESETS: { name: string; tex: string }[] = [
  { name: "Теорема Пифагора", tex: "a^2 + b^2 = c^2" },
  { name: "Квадратное уравнение", tex: "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}" },
  { name: "Формула Эйлера", tex: "e^{i\\pi} + 1 = 0" },
  { name: "Площадь круга", tex: "A = \\pi r^2" },
  { name: "Ряд Тейлора", tex: "f(x) = \\sum_{n=0}^{\\infty} \\frac{f^{(n)}(a)}{n!}(x-a)^n" },
  { name: "Бином Ньютона", tex: "(x+a)^n = \\sum_{k=0}^{n} \\binom{n}{k} x^k a^{n-k}" },
  { name: "Интеграл Гаусса", tex: "\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}" },
  { name: "Преобразование Фурье", tex: "F(\\omega) = \\int_{-\\infty}^{\\infty} f(t)\\, e^{-i\\omega t}\\,dt" },
];
