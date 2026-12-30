import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><body></body>");
(globalThis as any).DOMParser = dom.window.DOMParser;
const { sanitizeExternal, sanitizeInternal, safeUrl, sanitizeClipboardHtml, linkHref } = await import("../src/sanitize");
let fail = 0;
const t = (name: string, ok: boolean, info = "") => { console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "  " + info)); if (!ok) fail++; };
const ext = sanitizeExternal, int = sanitizeInternal;
const bad: [string, string][] = [
  ["script", '<p>a</p><script>alert(1)</script>'],
  ["onerror", '<img src="x" onerror="alert(1)">'],
  ["onclick", '<p onclick="alert(1)">x</p>'],
  ["js href", '<a href="javascript:alert(1)">x</a>'],
  ["js href obfuscated", '<a href="  jav&#x09;ascript:alert(1)">x</a>'],
  ["vbscript", '<a href="vbscript:x">x</a>'],
  ["data html href", '<a href="data:text/html,<script>alert(1)</script>">x</a>'],
  ["iframe", '<iframe src="https://evil"></iframe>'],
  ["iframe srcdoc", '<iframe srcdoc="<script>1</script>"></iframe>'],
  ["object", '<object data="x"></object><embed src="x">'],
  ["svg onload", '<svg onload="alert(1)"><circle/></svg>'],
  ["svg script", '<svg><script>alert(1)</script></svg>'],
  ["svg foreignObject", '<svg><foreignObject><img src=x onerror=alert(1)></foreignObject></svg>'],
  ["math xss", '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(1)&gt;">'],
  ["css expression", '<p style="width:expression(alert(1))">x</p>'],
  ["css url", '<p style="background:url(javascript:alert(1))">x</p>'],
  ["css import", '<p style="background-image:url(https://evil/x.png)">x</p>'],
  ["style tag", '<style>body{background:url(//evil)}</style><p>x</p>'],
  ["form", '<form action="https://evil"><input name=a><button>go</button></form>'],
  ["meta refresh", '<meta http-equiv="refresh" content="0;url=https://evil">'],
  ["link", '<link rel="stylesheet" href="https://evil/x.css">'],
  ["base", '<base href="https://evil/">'],
  ["comment/cdata", '<!--[if IE]><script>1</script><![endif]-->'],
  ["img data svg (external)", '<img src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=">'],
  ["video", '<video src="x" onerror="alert(1)"></video>'],
];
for (const [n, h] of bad) {
  for (const [mn, fn] of [["external", ext], ["internal", int]] as const) {
    const o = fn(h);
    const dirty = /<script|onerror|onload|onclick|javascript:|vbscript:|<iframe|<object|<embed|expression\(|<style|<form|<meta|<link|<base|foreignobject|srcdoc|https:\/\/evil|<video|<!--/i.test(o) || (mn === "external" && /data:image\/svg/.test(o));
    t(`${mn}: ${n}`, !dirty && (mn === "internal" || true), o);
  }
}
// legit content must survive
const keep = '<p style="text-align:center;color:#c00;font-size:14pt"><b>bold</b> <i>it</i> <u>u</u> <a href="https://example.com/x?y=1">link</a></p><table><tbody><tr><td colspan="2" style="border:1px solid #000">c</td></tr></tbody></table><ul><li>a</li></ul><img src="data:image/png;base64,iVBORw0KGgo=" alt="pic" width="10">';
const k = ext(keep);
t("external keeps formatting", /text-align:center/.test(k) && /<b>bold<\/b>/.test(k) && /href="https:\/\/example.com/.test(k) && /colspan="2"/.test(k) && /<img[^>]*src="data:image\/png/.test(k) && /<li>a<\/li>/.test(k), k);
t("external strips class/data/id", !/class=|data-x|id=/.test(ext('<p class="a" id="b" data-x="1" contenteditable="true">x</p>')));
const internal = '<div class="smartart" contenteditable="false" data-sa="{&quot;a&quot;:1}" style="width:10px"><svg class="sa-svg" viewBox="0 0 1 1"><g class="sa-shp" data-nid="3"><rect x="0" y="0" fill="url(#g1)"/></g></svg></div><span class="aw-math" data-fmt="latex" data-src="x^2"><math><mfrac><mi>a</mi><mi>b</mi></mfrac></math></span><span data-field="page">1</span><ins class="tc">i</ins>';
const ii = int(internal);
t("internal keeps SmartArt/svg/math/fields", /class="smartart"/.test(ii) && /data-sa=/.test(ii) && /<svg/.test(ii) && /<rect/.test(ii) && /<mfrac>/.test(ii) && /data-field="page"/.test(ii) && /<ins class="tc">/.test(ii) && /fill="url\(#g1\)"/.test(ii), ii);
t("internal rejects unknown data-field", !/data-field="evil"/.test(int('<span data-field="evil">1</span>')));
t("safeUrl matrix", safeUrl("https://a.b", "href", false) && safeUrl("#x", "href", false) && safeUrl("mailto:a@b.c", "href", false) && !safeUrl("javascript:1", "href", true) && !safeUrl("file:///c:/x", "href", true) && !safeUrl("//evil/x", "img", true));
t("empty input", ext("") === "");
/* SEC-001: the context-menu paste path used a denylist cleaner (it removed only script/style/meta/link/title/iframe/object/xml, on* attributes and javascript: hrefs; <embed>, <form>/<input>, <svg>, <math>, data: hrefs and CSS url() survived). It now uses the same allowlist as Ctrl+V. */
const cb = (h: string, m = false) => sanitizeClipboardHtml(`<html><body><!--StartFragment-->${h}<!--EndFragment--></body></html>`, m);
t("clipboard: svg onload removed", !/svg|onload/i.test(cb('<svg onload="alert(1)"><circle/></svg><p>a</p>')));
t("clipboard: form/input removed", !/<form|<input|autofocus|onfocus/i.test(cb('<form><input autofocus onfocus="alert(1)"></form><p>a</p>')));
t("clipboard: data:text/html href removed", !/data:text/i.test(cb('<a href="data:text/html;base64,AAAA">x</a>')));
t("clipboard: CF_HTML markers and wrapper stripped, text kept", cb("<p>keep</p>") === "<p>keep</p>");
t("clipboard: mXSS style/math payload", !/onerror|<style|<math|<img[^>]*title="--/i.test(cb('<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(1)&gt;">')));
t("clipboard merge: colours/fonts/sizes dropped, structure kept", (() => { const r = cb('<p style="color:red"><font face="Comic" color="red"><span style="font-size:30pt"><b>x</b></span></font></p><ul><li>i</li></ul>', true); return !/style=|font|color|<span/i.test(r) && /<b>x<\/b>/.test(r) && /<ul><li>i<\/li><\/ul>/.test(r); })());
// SEC-004: addresses typed into hyperlink dialogs (Ctrl+K, Ribbon, context menu) must go through linkHref
t("linkHref: refuses script/data/file/vbscript schemes", ["javascript:alert(1)", " JaVa\tScript:alert(1)", "data:text/html,<b>x</b>", "vbscript:x", "file:///C:/Windows/win.ini", "blob:https://x/1", "ftp://x"].every((u) => linkHref(u) === null));
t("linkHref: refuses empty / schemeless-host-less input", linkHref("") === null && linkHref("   ") === null && linkHref("https://") === null && linkHref("http:///") === null);
t("linkHref: accepts http(s), mailto, tel, #anchors", linkHref("https://a.b/c?d=1") === "https://a.b/c?d=1" && linkHref("http://a.b") === "http://a.b" && linkHref("mailto:a@b.c") === "mailto:a@b.c" && linkHref("tel:+4912345") === "tel:+4912345" && linkHref("#bookmark") === "#bookmark");
t("linkHref: bare domains get https://", linkHref("www.example.com") === "https://www.example.com" && linkHref("example.org/x") === "https://example.org/x");
{ // lint: no dialog may build an <a href> straight from user input again
  const fs = await import("node:fs");
  const offenders = ["App.tsx", "Ribbon.tsx", "ContextMenu.tsx"].filter((f) => /href=\\?"\$\{esc\(r\.u\)\}/.test(fs.readFileSync("src/" + f, "utf8")));
  t("lint: no insertHTML of <a href=esc(r.u)> bypassing linkHref", offenders.length === 0, offenders.join(","));
}
{ // SmartArt SVG filters: all styles and custom effects must survive internal sanitization without empty/unknown primitives
  const { defaultModel, SA_STYLES } = await import("../src/smartart/model");
  const { sampleNodes, layoutById } = await import("../src/smartart/layouts");
  const { saHTML } = await import("../src/smartart/dom");
  let filterOk = true;
  let filterInfo = "";
  for (const st of SA_STYLES) {
    const m = defaultModel("process1", sampleNodes(layoutById("process1")), "accent1_2", st.id);
    m.nodes[0].fill = "#e97132";
    m.nodes[0].fx = { shadow: "outer", shadowBlur: 4, shadowDist: 5, shadowAngle: 30, shadowColor: "#ff0000", shadowAlpha: 0.6, depth: 8, rotX: 15, rotY: 20 };
    m.nodes[1].fx = { soft: 5 };
    m.nodes[2].fx = { glow: "#00ff00", glowSize: 6, glowAlpha: 0.8 };
    const clean = int(saHTML(m));
    const doc = new dom.window.DOMParser().parseFromString(clean, "text/html");
    const filters = Array.from(doc.querySelectorAll("filter"));
    const empty = filters.filter((f) => f.children.length === 0);
    const unknown = filters.filter((f) => Array.from(f.querySelectorAll("*")).some((el) => el.localName === "fedropshadow"));
    if (empty.length || unknown.length || filters.length < 3 || !/e97132/i.test(clean)) {
      filterOk = false;
      filterInfo = `style=${st.id} filters=${filters.length} empty=${empty.length} unknown=${unknown.length}`;
      break;
    }
  }
  t("internal keeps all SmartArt filter primitives and fills (all styles + custom fx)", filterOk, filterInfo);
  // Regression: extruded/beveled SmartArt surfaces must use smooth rounded gradients and avoid crushing sides to pure black
  let surfOk = true;
  let surfInfo = "";
  for (const sid of ["intense", "polished", "inset", "cartoon", "brick", "metal", "sunset", "birds"]) {
    const m = defaultModel("process1", sampleNodes(layoutById("process1")), "dark2f", sid);
    const clean = int(saHTML(m));
    if (/offset="0\.5" stop-color="#ffffff"\/><stop offset="0\.5" stop-color="#000000"\/>/i.test(clean)) {
      surfOk = false; surfInfo = `hard 50/50 bevel step in ${sid}`; break;
    }
    if (/fill="#000000"/.test(clean) && ["brick", "metal", "sunset", "birds"].includes(sid)) {
      surfOk = false; surfInfo = `crushed black extrusion in ${sid}`; break;
    }
    if (/stroke-width="[68]"/.test(clean) && !/stroke-linejoin="round"/.test(clean)) {
      surfOk = false; surfInfo = `missing round stroke-linejoin in ${sid}`; break;
    }
  }
  t("SmartArt 3D surfaces use smooth rounded bevels and lit non-black extrusions", surfOk, surfInfo);
  const legacy = int('<svg xmlns="http://www.w3.org/2000/svg"><defs><filter id="lf"><feDropShadow dx="1" dy="2" stdDeviation="2"/></filter></defs></svg>');
  t("internal preserves legacy feDropShadow tag when present", /<filter id="lf"><fedropshadow/i.test(legacy), legacy);
}
console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED");
process.exit(fail ? 1 : 0);
