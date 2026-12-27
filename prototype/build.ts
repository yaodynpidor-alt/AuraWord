// Generates prototype/index.html (isolated: no React, no src/ app code - only the read-only base icon path table).
// run: npx tsx prototype/build.ts
import fs from "node:fs";
import { ICON_PATHS } from "../src/icons.tsx";
import { ICON_LAYERS, type Layer } from "./icon-layers.ts";

const strokeFor = (s: number) => (s >= 22 ? 1.3 : 1.1);
const DOT = /^M[\d.]+ [\d.]+h\.01$/;
function svg(name: string, size: number, color?: string): string {
  const layers: Layer[] = ICON_LAYERS[name] ?? [{ d: ICON_PATHS[name], c: color }];
  const w = strokeFor(size);
  const body = layers.map((l) => l.d.split(/(?=M)/).filter(Boolean).map((p) => {
    const t = p.trim();
    const sw = DOT.test(t) ? Math.max(2, w * 1.9) : w * (l.sw ?? 1);
    return `<path d="${t}" vector-effect="non-scaling-stroke" stroke="${l.c ?? color ?? "currentColor"}" stroke-width="${sw}" fill="${l.f ?? "none"}"/>`;
  }).join("")).join("");
  return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke-linecap="round" stroke-linejoin="round" data-icon="${name}" style="flex:none">${body}</svg>`;
}
const item = (label: string, icon: string, o: { hint?: string; dis?: boolean; split?: boolean; y: number; color?: string }) =>
  `<div class="ctx-item${o.dis ? " disabled" : ""}${o.split ? " split" : ""}" data-y="${o.y}"><span class="ci">${svg(icon, 16, o.color ?? "#424242")}</span><span class="cl">${label}</span>${o.hint ? `<span class="ch">${o.hint}</span>` : ""}${o.split ? `<span class="cc">${svg("chevR", 12, "#616161")}</span>` : ""}</div>`;
const sep = `<div class="ctx-sep"></div>`;
const mt = (id: string, inner: string, cls = "") => `<button class="mt-b ${cls}" data-m="${id}">${inner}</button>`;
const chev = (id: string) => `<button class="mt-b chev" data-m="${id}">${svg("chevD", 10, "#424242")}</button>`;
const bar = (col: string) => `<span class="mt-bar" style="background:${col}"></span>`;

const menu = [
  item("Вырезать", "cut", { hint: "Ctrl+X", dis: true, y: 74, color: "#5b7fa6" }),
  item("Копировать", "copy", { hint: "Ctrl+C", dis: true, y: 106 }),
  item("Copy as Markdown", "copyMd", { dis: true, y: 138 }),
  item("Вставить", "paste", { hint: "Ctrl+V", y: 170, color: "#c27a2c" }),
  item("Вставить только текст", "pasteText", { y: 202 }),
  item("Вставить с объединением форматир…", "pasteMerge", { y: 234 }),
  item("Вставить из Markdown", "pasteMd", { y: 266 }),
  sep,
  item("Перевод", "translateC", { split: true, y: 309 }),
  sep,
  item("Задать язык проверки правописания", "spellLang", { y: 352 }),
  item("Параметры абзаца", "paraOpts", { y: 384 }),
  sep,
  item("Ссылка", "link", { split: true, y: 427 }),
  item("Создать примечание", "commentPlus", { y: 459 }),
].join("");

const mini = `<div class="mini-tb" style="left:3px;top:10px">
 <div class="mt-combo mt-font" data-m="font"><span>Aptos (…</span>${svg("chevD", 10, "#424242")}</div><div class="mt-combo mt-size" data-m="size"><span>12</span>${svg("chevD", 10, "#424242")}</div>
 ${mt("bold", '<span class="mt-bold">Ж</span>')}${mt("italic", '<span class="mt-it">К</span>')}${mt("underline", '<span class="mt-ul">Ч</span>')}
 ${mt("fontColor", svg("fontColor", 16, "#242424") + bar("#ff0000"))}${chev("fontColorChev")}
 ${mt("highlight", svg("highlight", 16, "#242424") + bar("#ffff00"))}${chev("highlightChev")}
 ${mt("painter", svg("painter", 16))}
 <span class="mt-sep" style="margin:0 4.5px 0 7px"></span>
 ${mt("bullets", svg("bullets", 16, "#242424"))}${chev("bulletsChev")}
 <span class="mt-sep" style="margin:0 1.5px 0 2px"></span>
 ${mt("styles", svg("styleA", 16))}${chev("stylesChev")}
 <span class="mt-sep" style="margin:0 1.5px 0 3px"></span>
 ${mt("comment", svg("commentPlus", 16))}
</div>`;

const newIcons = [...Object.keys(ICON_LAYERS)];
const sheet = newIcons.map((n) => `<figure><div class="big">${svg(n, 24, "#242424")}</div><div class="sm">${svg(n, 16, "#242424")}</div><figcaption>${n}</figcaption></figure>`).join("");

const css = fs.readFileSync("prototype/context.css", "utf8");
const html = (title: string, body: string, extra = "") => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${title}</title><style>
html,body{margin:0;background:#fff;font-family:"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif}
${css}${extra}</style></head><body>${body}</body></html>`;

fs.writeFileSync("prototype/context.html", html("Prototype: context formatting", `${mini}<div class="ctx-menu" style="left:4px;top:52px">${menu}</div>`));
fs.writeFileSync("prototype/icons.html", html("Prototype: icon sheet", `<div class="sheet">${sheet}</div>`, `.sheet{display:grid;grid-template-columns:repeat(8,96px);gap:8px;padding:12px}figure{margin:0;border:1px solid #e0e0e0;padding:8px;text-align:center;border-radius:4px}figure .big{height:32px;display:grid;place-items:center}figure .sm{height:24px;display:grid;place-items:center}figcaption{font-size:11px;color:#616161}`));
console.log("prototype html written; icons:", newIcons.length);
