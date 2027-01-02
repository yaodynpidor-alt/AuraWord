import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isRtlLang, UI_LANG_OPTIONS, tr } from "../src/i18n.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function main() {
  // 1. RTL detection
  assert.equal(isRtlLang("ar"), true, "ar must be detected as RTL");
  assert.equal(isRtlLang("ru"), false, "ru must be LTR");
  assert.equal(isRtlLang("en"), false, "en must be LTR");
  assert.equal(UI_LANG_OPTIONS.length, 14, "Expected 14 supported locales");

  // 2. Non-Russian translations for Stage 2 fixed keys
  const requiredKeys = [
    "Копировать как Markdown",
    "Aptos (основной текст)",
    "Aptos Display (заголовки)",
    "Обычный",
    "Без интервала",
    "Заголовок 1",
    "Размер бумаги",
    "Источник и нумерация",
    "Верхнее (см)",
    "Нижнее (см)",
    "Левое (см)",
    "Правое (см)",
    "Переплёт (см)",
    "Применить к:",
    "всему документу",
    "Руководитель (Manager)",
    "База гиперссылок",
    "Описание",
    "Пользовательские свойства (custom.xml)",
  ];
  const nonRuLocales = UI_LANG_OPTIONS.map((l) => l.code).filter((c) => c !== "ru");
  for (const loc of nonRuLocales) {
    for (const key of requiredKeys) {
      const translated = tr(loc, key);
      if (loc !== "uk") {
        assert.notEqual(translated, key, `Missing translation for "${key}" in locale "${loc}"`);
        assert.equal(/[А-Яа-яЁё]{2,}/.test(translated), false, `Cyrillic leftover in "${loc}" for "${key}": "${translated}"`);
      } else {
        assert.ok(translated.length > 0, `Empty translation for "${key}" in locale "uk"`);
      }
    }
  }
  // Arabic Left indent label must remain compact
  assert.equal(tr("ar", "Слева:"), "يسار:", "Arabic Left indent label must stay compact");

  // 3. CSS invariants
  const css = read("src/index.css");
  for (const needle of [
    "--border:",
    "--muted:",
    "--font:",
    ".fld",
    ".sel",
    ".ib",
    "min-height: 13px",
    ".rb-spin-label { font-size: 12px; min-width: 44px; width: auto;",
    '[dir="rtl"] .canvas .editor[dir="rtl"] [dir="ltr"] { text-align: left; }',
    '[dir="rtl"] .rb-scroll-btn.left',
  ]) {
    assert.ok(css.includes(needle), `Missing expected CSS rule/token in index.css: ${needle}`);
  }
  assert.ok(/\.modal-h\s*\{[^}]*display:\s*flex[^}]*justify-content:\s*space-between/s.test(css), ".modal-h must use flex space-between");
  assert.ok(/\.ctx-menu\.ref\s*\{[^}]*min-width:\s*302px/s.test(css), ".ctx-menu.ref must expand via min-width instead of clipping at 302px");

  // 4. App.tsx invariants
  const app = read("src/App.tsx");
  assert.equal(app.includes('document.documentElement.dir = "ltr"'), false, "App.tsx must not hardcode dir = 'ltr'");
  assert.ok(app.includes('document.documentElement.dir = isRtlLang(uiLang) ? "rtl" : "ltr"'), "App.tsx must set dynamic RTL/LTR dir");
  assert.ok(app.includes('document.documentElement.dir === "rtl"'), "syncRbScroll must handle RTL scrollLeft");
  assert.ok(app.includes("b.top >= 92 ? b.top - 84"), "Floating mini-toolbar must keep clearance above selected text");

  // 5. ContextMenu.tsx invariants
  const ctx = read("src/ContextMenu.tsx");
  assert.equal(ctx.includes('"Copy as Markdown"'), false, "ContextMenu.tsx must not contain raw English 'Copy as Markdown'");
  assert.ok(ctx.includes('"Копировать как Markdown"'), "ContextMenu.tsx must use translatable Russian source key");
  assert.ok(ctx.includes("isRtlLang"), "ContextMenu.tsx must handle RTL layout/submenus");

  // 6. Ribbon.tsx invariants
  const rb = read("src/Ribbon.tsx");
  assert.equal(rb.includes('.replace("основной текст", "основно...")'), false, "Ribbon.tsx must not break i18n lookup by mutating font label");
  assert.ok(rb.includes("minWidth: 184"), "Review markup select must preserve wider minWidth");

  // 7. OFFICE_ICONS integrity
  const obj = read("src/modals/ObjectsModals.tsx");
  const iconMatches = obj.match(/\{\s*name:\s*"[^"]+"\s*,\s*d:\s*"M[^"]{5,}"\s*\}/g) ?? [];
  assert.equal(iconMatches.length, 24, `Expected 24 OFFICE_ICONS SVG entries, found ${iconMatches.length}`);

  // 8. Stage 3 root-cause visual invariants
  assert.ok(css.includes(".rb-split.narrow .rb-chev { width: 13px; }"), "Narrow ribbon chevron must fit its 13px SVG icon");
  assert.ok(css.includes(".rb-spin-head { font-size: 12px; height: 15px; display: flex; align-items: center; margin: 3px 0 2px 2px; }"), "Layout spin header must leave room above group label");
  assert.ok(css.includes(".rb-spin-row { display: flex; align-items: center; height: 24px; gap: 4px; }"), "Layout spin rows must stay 24px tall");
  assert.ok(css.includes(".rb-row-lbl {"), "Missing .rb-row-lbl truncation class");
  assert.ok(css.includes(".btn.primary:hover:not(:disabled)"), "Disabled primary button must not react to hover");
  assert.ok(css.includes(".btn.primary:active:not(:disabled)"), "Disabled primary button must not react to active press");
  assert.ok(css.includes(".ctx-swatches .color-cell {"), "Context-menu 16px color-cell must be scoped to .ctx-swatches");
  assert.ok(css.includes(".aw-swatch-color {"), "FontModal custom color input must use .aw-swatch-color reset");
  assert.ok(css.includes(".modal-h .x {"), ".modal-h must define close button styling");
  assert.ok(css.includes(".bs-subtabs {"), "Backstage Info sub-tabs must use underline .bs-subtabs styling");
  assert.ok(css.includes(".rb-bigsplit-main { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; height: 50px; padding: 1px 4px 0; border: 0; border-radius: 4px 4px 0 0;"), ".rb-bigsplit-main radius must match 4px system");
  assert.equal(css.includes("border-radius: 5px; font-size: 11.5px;"), false, ".aw-hint-banner must use 4px radius");
  const idx1260 = css.indexOf("@media (max-width: 1260px)");
  const idx1180 = css.indexOf("@media (max-width: 1180px)");
  const idx1080 = css.indexOf("@media (max-width: 1080px)");
  assert.ok(idx1260 > 0 && idx1260 < idx1180 && idx1180 < idx1080, "Responsive media queries must cascade 1260px -> 1180px -> 1080px");

  const ui = read("src/ui.tsx");
  assert.ok(ui.includes('name="spinUp" size={10}'), "Spin up icon must be size={10} to fit 11px half-button");
  assert.ok(ui.includes('name="spinDown" size={10}'), "Spin down icon must be size={10} to fit 11px half-button");
  assert.ok(ui.includes("width: 205"), "ColorGrid popup must be wide enough for 12x13px swatches + padding");

  const sym = read("src/modals/SymbolModal.tsx");
  assert.ok(sym.includes("aw-inp flex-1 min-w-0"), "SymbolModal fieldset flex inputs must set min-w-0");
  assert.ok(sym.includes("64px minmax(0, 1fr) minmax(0, 1.25fr)"), "SymbolModal bottom fieldset must use minmax(0, ...) columns");

  const fontModal = read("src/modals/FontModal.tsx");
  assert.ok(fontModal.includes('className="aw-swatch aw-swatch-color"'), "FontModal 11th color input must use aw-swatch aw-swatch-color");

  const shapeUi = read("src/shapes/ShapeUI.tsx");
  assert.ok(shapeUi.includes('<div className="modal-bg" onMouseDown={onCancel}>'), "EquationDialog must use .modal-bg with click-outside cancel");
  assert.ok(shapeUi.includes('aria-label="Закрыть"><Icon name="close" size={16} />'), "EquationDialog must include close button");

  const bs = read("src/modals/FileBackstageModal.tsx");
  assert.ok(bs.includes('className="bs-subtabs"'), "FileBackstageModal info tabs must use .bs-subtabs");

  console.log(`visual-ui-regression-test: PASS (${UI_LANG_OPTIONS.length} locales, ${requiredKeys.length} keys, CSS/App/ContextMenu/Ribbon/OFFICE_ICONS/Stage3)`);
}

main();
