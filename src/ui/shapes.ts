export const SHAPES: { id: string; name: string; svg: (c: string) => string }[] = [
  { id: 'rect', name: 'Прямоугольник', svg: (c) => `<rect x="2" y="2" width="196" height="116" fill="${c}" stroke="#1f3864" stroke-width="2"/>` },
  { id: 'round', name: 'Скруглённый прямоугольник', svg: (c) => `<rect x="2" y="2" width="196" height="116" rx="24" fill="${c}" stroke="#1f3864" stroke-width="2"/>` },
  { id: 'ellipse', name: 'Овал', svg: (c) => `<ellipse cx="100" cy="60" rx="98" ry="58" fill="${c}" stroke="#1f3864" stroke-width="2"/>` },
  { id: 'tri', name: 'Треугольник', svg: (c) => `<polygon points="100,3 197,117 3,117" fill="${c}" stroke="#1f3864" stroke-width="2"/>` },
  { id: 'arrow', name: 'Стрелка вправо', svg: (c) => `<polygon points="3,40 120,40 120,6 197,60 120,114 120,80 3,80" fill="${c}" stroke="#1f3864" stroke-width="2"/>` },
  { id: 'star', name: 'Звезда', svg: (c) => `<polygon points="100,4 124,46 172,50 136,82 148,116 100,94 52,116 64,82 28,50 76,46" fill="${c}" stroke="#1f3864" stroke-width="2"/>` },
  { id: 'line', name: 'Линия', svg: () => `<line x1="2" y1="60" x2="198" y2="60" stroke="#1f3864" stroke-width="3"/>` },
  { id: 'diamond', name: 'Ромб', svg: (c) => `<polygon points="100,2 198,60 100,118 2,60" fill="${c}" stroke="#1f3864" stroke-width="2"/>` },
];

export function shapeDataUrl(id: string, color = '#6fa8dc'): string {
  const s = SHAPES.find((x) => x.id === id) ?? SHAPES[0];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120">${s.svg(color)}</svg>`;
  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

export const SYMBOLS = '© ® ™ § ¶ † ‡ • ‣ … ‰ ′ ″ « » „ “ ” ‘ ’ – — ° ± × ÷ ≠ ≈ ≤ ≥ ∞ √ ∑ ∏ ∫ ∂ ∆ ∇ ∈ ∉ ∩ ∪ ⊂ ⊃ ⊆ ⊇ ∧ ∨ ¬ ⇒ ⇔ ∀ ∃ ∅ ← ↑ → ↓ ↔ ↕ ⇐ ⇑ ⇒ ⇓ α β γ δ ε ζ η θ ι κ λ μ ν ξ ο π ρ σ τ υ φ χ ψ ω Α Β Γ Δ Ε Ζ Η Θ Λ Ξ Π Σ Φ Ψ Ω € £ ¥ ¢ ₽ ₴ ₸ ½ ⅓ ¼ ¾ ² ³ ¹ № ★ ☆ ♠ ♣ ♥ ♦ ✓ ✗ ☐ ☑'.split(' ');

export const EMOJI = '😀 😁 😂 🤣 😊 😍 😎 🤔 😢 😭 😡 👍 👎 👏 🙏 💪 🎉 ❤️ 🔥 ⭐ ✅ ❌ ⚠️ 💡 📌 📎 📅 📧 📞 🏠 🚀 ☀️ 🌙 🍎 ☕ 🎁 🏆 🔒 🔑 💻 📱 📷 🎵'.split(' ');

export const EQUATIONS: { name: string; text: string }[] = [
  { name: 'Квадратное уравнение', text: 'x = (−b ± √(b² − 4ac)) / 2a' },
  { name: 'Теорема Пифагора', text: 'a² + b² = c²' },
  { name: 'Эквивалентность массы и энергии', text: 'E = mc²' },
  { name: 'Площадь круга', text: 'S = πr²' },
  { name: 'Формула Эйлера', text: 'e^(iπ) + 1 = 0' },
  { name: 'Сумма ряда', text: '∑ᵢ₌₁ⁿ i = n(n + 1) / 2' },
  { name: 'Определённый интеграл', text: '∫ₐᵇ f(x) dx = F(b) − F(a)' },
  { name: 'Предел', text: 'lim(x→0) sin x / x = 1' },
  { name: 'Биномиальная теорема', text: '(a + b)ⁿ = ∑ₖ C(n,k) aⁿ⁻ᵏ bᵏ' },
];
