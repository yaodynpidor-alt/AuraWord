import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--disable-gpu", "--no-zygote", "--single-process"] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto("file:///home/user/sandbox/dist/index.html");
await p.waitForTimeout(800);
const tabs = await p.$$eval(".tabs button, [role=tab]", (els) => els.map((e) => e.textContent));
console.log(tabs.slice(0, 12).join(" | "));
const rep = [];
for (const tab of ["Главная","Вставка","Макет","Ссылки","Рецензирование","Вид","Справка"]) {
  await p.locator("button, [role=tab]", { hasText: new RegExp("^" + tab + "$") }).first().click();
  await p.waitForTimeout(200);
  const r = await p.$$eval(".rb-big, .rb-bigsplit", (els) => els.map((e) => {
    const bb = e.getBoundingClientRect(); const cx = bb.left + bb.width / 2;
    const ic = e.querySelector(".rb-big-ic, .rb-bigsplit-main .rb-big-ic"); const lines = [...e.querySelectorAll(".rb-big-line")];
    const icb = ic?.getBoundingClientRect();
    const lm = lines.map((l) => { const rg = document.createRange(); rg.selectNodeContents(l); const q = rg.getBoundingClientRect(); return +(q.left + q.width / 2 - cx).toFixed(2); });
    return { label: (e.textContent || "").trim().slice(0, 24), w: +bb.width.toFixed(1), icon: icb ? +(icb.left + icb.width / 2 - cx).toFixed(2) : null, lines: lm };
  }));
  rep.push([tab, r]);
}
for (const [t, r] of rep) { console.log("== " + t); for (const x of r) { const bad = Math.abs(x.icon ?? 0) > 0.6 || x.lines.some((v) => Math.abs(v) > 0.6); if (bad) console.log("OFF", JSON.stringify(x)); } console.log(r.length, "big buttons"); }
await b.close();
