// Dumps geometry of every ribbon control per tab (x/y relative to the ribbon box) -> docs/verification/current-geometry.json
import { chromium } from "playwright";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
const FD = path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts");
const fontCss = ["Segoe UI", "Segoe UI Variable Text"].map((n) => `@font-face{font-family:"${n}";font-weight:300 800;font-stretch:75% 100%;src:url(data:font/ttf;base64,${fs.readFileSync(path.join(FD, "OpenSans-var.ttf")).toString("base64")})} `).join("") + "body,button,input,select{font-stretch:96%}";
const out = process.argv[2] || "docs/verification/current-geometry.json";
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1919, height: 1079 }, deviceScaleFactor: 1, locale: "ru-RU" })).newPage();
await p.goto(process.env.URL || "http://localhost:4173/");
await p.addStyleTag({ content: fontCss }); await p.evaluate(() => document.fonts.ready);
await p.waitForSelector(".ribbon");
const tabs = ["Главная", "Вставка", "Макет", "Ссылки", "Рецензирование", "Вид", "Справка"];
const res = {};
for (const t of tabs) {
  await p.click(`.tab:text-is("${t}")`); await p.waitForTimeout(150);
  res[t] = await p.evaluate(() => {
    const rb = document.querySelector(".ribbon").getBoundingClientRect();
    const R = (e) => { const r = e.getBoundingClientRect(); return { x: +(r.left - rb.left).toFixed(1), y: +(r.top - rb.top).toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
    const groups = [...document.querySelectorAll(".ribbon-body .rb-group")].map((g) => {
      const label = g.querySelector(".rb-group-label")?.textContent.trim() ?? "";
      const controls = [...g.querySelectorAll("button, input, select")].filter((e) => !e.closest(".rb-group-label") || e.classList.contains("rb-launcher")).map((e) => {
        const ic = e.querySelector("svg[data-icon]");
        return { tag: e.tagName.toLowerCase(), cls: e.className.toString().split(" ").slice(0, 3).join(" "), text: (e.textContent || e.value || "").trim().replace(/\s+/g, " "), title: e.getAttribute("title") || "", icon: ic?.dataset.icon || "", iconBox: ic ? R(ic) : null, box: R(e), disabled: e.disabled || e.classList.contains("disabled") || e.getAttribute("aria-disabled") === "true", active: e.classList.contains("is-active") || e.classList.contains("active") || e.getAttribute("aria-pressed") === "true" };
      });
      return { label, box: R(g), controls };
    });
    return { ribbon: R(document.querySelector(".ribbon")), groups };
  });
}
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(res, null, 1));
for (const t of tabs) console.log(t, res[t].groups.length, "groups", res[t].groups.reduce((a, g) => a + g.controls.length, 0), "controls");
await b.close();
