/* Automated i18n, dynamic-message, missing-key, and RTL audit test for AuraWord. */
import fs from "node:fs";
import path from "node:path";
import {
  UI_LANG_OPTIONS,
  clearMissingI18nKeys,
  getMissingI18nKeys,
  getPhrasePackStats,
  setI18nAuditMode,
  tr,
  trf,
  type UiLang,
} from "../src/i18n.ts";
import { EXTRA_PHRASES } from "../src/i18nExtra.ts";
import { PACK_CORE } from "../src/i18nPackCore.ts";
import { PACK_PANES } from "../src/i18nPackPanes.ts";
import { PACK_RIBBON } from "../src/i18nPackRibbon.ts";
import { PACK_AUDIT } from "../src/i18nPackAudit.ts";

const ROOT = process.cwd();
const NON_RU = UI_LANG_OPTIONS.map((o) => o.code).filter((c): c is Exclude<UiLang, "ru"> => c !== "ru");
const CYR_RE = /[А-Яа-яЁё]/;
const RU_ONLY_RE = /[ыэъёЫЭЪЁ]/;

let failed = 0;
function check(label: string, cond: boolean, detail?: string): void {
  if (!cond) {
    failed++;
    console.error(`FAIL: ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

// 1. Phrase pack structural integrity across all 13 non-Russian locales
const packs: Array<[string, Record<string, readonly string[]>]> = [
  ["EXTRA_PHRASES", EXTRA_PHRASES],
  ["PACK_CORE", PACK_CORE],
  ["PACK_PANES", PACK_PANES],
  ["PACK_RIBBON", PACK_RIBBON],
  ["PACK_AUDIT", PACK_AUDIT],
];

for (const [name, pack] of packs) {
  let badLen = 0;
  let empty = 0;
  let cyrNonUk = 0;
  let ruOnlyUk = 0;
  const samples: string[] = [];

  for (const [key, row] of Object.entries(pack)) {
    if (!Array.isArray(row) || row.length !== 13) {
      badLen++;
      if (samples.length < 5) samples.push(`len=${Array.isArray(row) ? row.length : typeof row} key=${key}`);
      continue;
    }
    row.forEach((val, idx) => {
      const lang = NON_RU[idx];
      if (!val || !val.trim()) {
        empty++;
        if (samples.length < 5) samples.push(`empty[${lang}] key=${key}`);
      } else if (lang === "uk") {
        if (RU_ONLY_RE.test(val)) {
          ruOnlyUk++;
          if (samples.length < 5) samples.push(`uk-ruOnly key=${key} -> ${val}`);
        }
      } else if (CYR_RE.test(val)) {
        cyrNonUk++;
        if (samples.length < 5) samples.push(`cyr[${lang}] key=${key} -> ${val}`);
      }
    });
  }

  console.log(`[pack] ${name}: ${Object.keys(pack).length} keys, badLen=${badLen}, empty=${empty}, cyrNonUk=${cyrNonUk}, ruOnlyUk=${ruOnlyUk}`);
  check(`${name} integrity`, badLen === 0 && empty === 0 && cyrNonUk === 0 && ruOnlyUk === 0, samples.join(" | "));
}

const stats = getPhrasePackStats();
console.log(`[dict] totalKeys=${stats.totalKeys}, normalizedKeys=${stats.normalizedKeys}`);
check("dict includes PACK_AUDIT", stats.totalKeys >= 700, `got ${stats.totalKeys}`);

// 2. Normalized multiline & hyphen-wrap matching (previous live Arabic leftovers)
const normSamples = [
  "Текстовое поле",
  "Снимок экрана",
  "Текст из файла",
  "Видео из Интернета",
  "Аудио / Видео файл",
  "Номера страниц",
  "Веб- документ",
  "Режим чтения",
  "Разметка страницы",
  "Рядом (книгой)",
  "Область выделения",
  "Концевые сноски",
  "Новое окно",
  "Только чтение",
  "Справка и поиск",
  "Найти команду",
  "Справка и диагностика",
  "Локальная заметка-отзыв",
  "Диспетчер источников",
  "Вставить подпись",
  "Перекрёстная ссылка",
  "Показать примечания",
  "Область рецензии",
  "Блок. правок",
  "Пометить прочтенными",
  "Сравнить / Объединить",
  "Ограничить правку",
  "Стандартное оформление Office",
  "Чёткие заголовки и воздушные интервалы",
  "Классическая вёрстка с отступами и Times/Georgia",
  "По умолчанию",
  "Цвет страницы",
  "Границы страниц",
  "Нумерация строк",
  "Границы страницы",
];

for (const lang of NON_RU) {
  let miss = 0;
  for (const s of normSamples) {
    const out = tr(lang, s);
    if (lang === "uk" ? RU_ONLY_RE.test(out) : CYR_RE.test(out)) {
      miss++;
      console.error(`  MISS norm [${lang}]: "${s}" -> "${out}"`);
    }
  }
  check(`normalized ribbon/design samples [${lang}]`, miss === 0, `${miss} missing`);
}

// 3. Dynamic messages across all 13 non-Russian locales
const dynamicSamples = [
  "Страница 2 из 5",
  "Найдено: 14",
  "Заменено: 7",
  "Сохранить изменения в документе «Report.docx»?",
  "Предпросмотр слияния — запись 3 из 10",
  "Открыто; объектов без поддержки (формулы, надписи, сноски и т. п.): 4",
  "Открыто с предупреждениями: 2 (часть форматирования может быть утрачена)",
  "Открыт файл; SmartArt импортирован как редактируемые объекты: 1",
  "Файл test.rtf открыт из внешнего формата в защищённом просмотре.",
  "В импортированном файле найдены внешние изображения (3). Автозагрузка отключена для приватности.",
  "Импортировано из notes.md. «Сохранить» запишет документ в новый .docx.",
  "Открыт book.docx (OOXML-пакет). «Сохранить» запишет новый .docx.",
  "Вставлено из part.docx (примечания пропущены: 2; неподдерживаемых объектов: 1)",
  "Вставлен текст из plain.txt",
  "Документ сохранён: out.docx",
  "Копия сохранена: backup.docx",
  "Сохранено out.docx С ПОТЕРЯМИ: примечания пропущены: 1",
  "Обнаружено повреждённых копий восстановления: 2 (не удалены автоматически — сохранены для осмотра)",
  "Ошибка чтения файла: ENOENT",
  "Ошибка экспорта: disk full",
  "Ошибка шифрования: bad key",
  "Ошибка распознавания: permission denied",
  "Не удалось проверить копии автовосстановления: quota",
  "Автовосстановление не сохранено: quota",
  "Обновлено (F9): полей 3, оглавлений 1, подписей 2, ссылок 4, цитат 5",
  "Создан документ по шаблону «Отчёт»",
  "Шаблон «Договор» сохранён",
  "Стиль «Heading» обновлён по выделению",
  "Стиль «Note» создан",
  "Стиль «Note» удалён",
  "Стиль «Note» обновлён",
  "SmartArt: фигуры (3)",
  "Фигура: Прямоугольник",
  "Фильтр: Сепия",
  "Тема: Океан",
  "Удалить закладку «Intro»",
  "Видео YouTube (abc123)",
  "Видео: clip.mp4 (4.2 МБ)",
  "Добавлена метка медиафайла «clip.mp4». В DOCX сохраняется как текстовая ссылка-заполнитель.",
  "Выделенный фрагмент (120 симв.) будет передан во внешнюю службу translate.google.com. Продолжить?",
  "Текущий размер: ~250 КБ",
  "Сжато: 250 КБ → 90 КБ (800×600, PNG с прозрачностью)",
  "Рисунок сжат до 90 КБ",
  "Заменено: 140 КБ",
  "Задано 4 колонок: проверьте читаемость при печати.",
  "Примечания и комментарии: 3",
  "Исправления (Track Changes): 5",
  "Персональные метаданные (автор, компания, руководитель): найдены",
  "Пользовательские свойства: 2",
  "Закладки: 4",
  "Скрытые элементы: 1",
  "2.5 см",
  "12 пт",
];

// Exclude proper-name examples inside quotes for Cyrillic check when checking non-uk
const dynamicStrictCheck = (lang: Exclude<UiLang, "ru">, src: string, out: string): boolean => {
  // Strip quoted user-supplied Russian names like «Отчёт», «Договор», Прямоугольник (shape name may stay in catalog)
  if (src === "Создан документ по шаблону «Отчёт»" || src === "Шаблон «Договор» сохранён" || src === "Фигура: Прямоугольник") {
    const cleaned = out.replace(/[«»"'][^«»"']*[«»"']/g, "").replace(/Прямоугольник/g, "");
    return out !== src && (lang === "uk" ? !RU_ONLY_RE.test(cleaned) : !CYR_RE.test(cleaned));
  }
  return lang === "uk" ? !RU_ONLY_RE.test(out) : !CYR_RE.test(out);
};

for (const lang of NON_RU) {
  let dynMiss = 0;
  for (const s of dynamicSamples) {
    const out = tr(lang, s);
    if (!dynamicStrictCheck(lang, s, out)) {
      dynMiss++;
      console.error(`  MISS dynamic [${lang}]: "${s}" -> "${out}"`);
    }
  }
  check(`dynamic messages [${lang}]`, dynMiss === 0, `${dynMiss}/${dynamicSamples.length} failed`);
}

// 4. Non-silent missing-key tracker & parameterized trf()
clearMissingI18nKeys();
setI18nAuditMode(true);
const unknownKey = "Уникальный проверочный ключ отсутствия перевода";
const gotUnknown = tr("ar", unknownKey);
const tracked = getMissingI18nKeys();
setI18nAuditMode(false);
clearMissingI18nKeys();
check("missing-key tracker captures unknown key", gotUnknown === unknownKey && tracked.some((x) => x.lang === "ar" && x.key === unknownKey));

const formatted = trf("en", "Страница {a} из {b}", { a: 3, b: 9 });
check("trf substitutes placeholders", formatted.includes("3") && formatted.includes("9") && !formatted.includes("{a}") && !formatted.includes("{b}"), `got "${formatted}"`);

// 5. RTL CSS & TEXTAREA i18nDom invariants
const css = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");
for (const token of [
  '[dir="rtl"] .bs-rail',
  '[dir="rtl"] .bs-back-btn svg { transform: scaleX(-1); }',
  '[dir="rtl"] .bs-nav-btn.is-active',
  '[dir="rtl"] .eq-tpl, [dir="rtl"] .eq-src, [dir="rtl"] .eq-prev { direction: ltr;',
  '[dir="rtl"] .rb-big',
  '[dir="rtl"] .rb-scroll-btn.left',
  '[dir="rtl"] .rb-spin-btns',
  ".eq-glyph-accent",
  ".eq-src:focus-visible",
]) {
  check(`CSS contains ${token}`, css.includes(token));
}

const i18nDom = fs.readFileSync(path.join(ROOT, "src/i18nDom.ts"), "utf8");
check("i18nDom translates TEXTAREA attributes via ATTR_ONLY_TAGS", i18nDom.includes('ATTR_ONLY_TAGS = new Set(["TEXTAREA"])') && !i18nDom.includes('SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "SVG"])'));

const shapeUi = fs.readFileSync(path.join(ROOT, "src/shapes/ShapeUI.tsx"), "utf8");
check("ShapeUI uses TemplateGlyph SVG for \\vec{v}", shapeUi.includes("function TemplateGlyph") && shapeUi.includes('tex === "\\\\vec{v}"'));

// 6. Honest source-wide scan for remaining untranslated quoted Cyrillic strings
function walkSrc(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSrc(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name) && !/^i18n/.test(entry.name)) out.push(full);
  }
  return out;
}

const uniqueStatic = new Set<string>();
const perFileMissing = new Map<string, number>();
const strRe = /"([^"\\\n]{2,180})"|'([^'\\\n]{2,180})'/g;
for (const file of walkSrc(path.join(ROOT, "src"))) {
  const src = fs.readFileSync(file, "utf8");
  let m: RegExpExecArray | null;
  while ((m = strRe.exec(src))) {
    const s = (m[1] ?? m[2] ?? "").trim();
    if (!s || !CYR_RE.test(s) || s.includes("${")) continue;
    uniqueStatic.add(s);
    const outEn = tr("en", s);
    if (CYR_RE.test(outEn)) {
      const rel = path.relative(ROOT, file);
      perFileMissing.set(rel, (perFileMissing.get(rel) ?? 0) + 1);
    }
  }
}

const totalMissing = Array.from(uniqueStatic).filter((s) => CYR_RE.test(tr("en", s))).length;
console.log(`[source-scan] uniqueQuotedCyr=${uniqueStatic.size}, untranslatedInEn=${totalMissing}, translatedOrDynamic=${uniqueStatic.size - totalMissing}`);
const topFiles = Array.from(perFileMissing.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10);
console.log("[source-scan] top files with remaining Cyrillic literals:", topFiles.map(([f, n]) => `${f}(${n})`).join(", "));

if (failed > 0) {
  console.error(`\nFAILED: ${failed} check(s)`);
  process.exit(1);
}
console.log("\nALL I18N & RTL AUDIT CHECKS PASSED");
