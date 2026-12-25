import assert from "node:assert/strict";
import { test } from "node:test";
import { buildChartSvg, buildDiagramHtml, parseChartData } from "../../src/lib/chart";
import { linearToHtml } from "../../src/lib/equation";
import { mergeTemplate, parseCsv } from "../../src/lib/mailmerge";

test("parseCsv: semicolon delimiter with quoted field", () => {
  const { headers, rows } = parseCsv('Имя;Город\n"Иван; П";Москва\nАнна;Казань\n');
  assert.deepEqual(headers, ["Имя", "Город"]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0]["Имя"], "Иван; П");
  assert.equal(rows[1].Город, "Казань");
});

test("parseCsv: comma delimiter", () => {
  const { headers, rows } = parseCsv("Name,City\nAnn,NYC\n");
  assert.deepEqual(headers, ["Name", "City"]);
  assert.equal(rows[0].City, "NYC");
});

test("mergeTemplate: substitutes {{}} and «» and escapes HTML", () => {
  const out = mergeTemplate("<p>{{Имя}} из «Город»</p>", { "Имя": "<b>Ann</b>", "Город": "A&B" });
  assert.equal(out, "<p>&lt;b&gt;Ann&lt;/b&gt; из A&amp;B</p>");
});

test("linearToHtml: superscript, subscript, fraction, root", () => {
  const sup = linearToHtml("a^2 + b_1 = c^2");
  assert.ok(sup.includes('class="eq-sup"') && sup.includes(">2<"));
  assert.ok(sup.includes('class="eq-sub"') && sup.includes(">1<"));
  const frac = linearToHtml("x/y");
  assert.ok(frac.includes("eq-frac") && frac.includes("eq-num") && frac.includes(">x<") && frac.includes(">y<"));
  const root = linearToHtml("√(a+b)");
  assert.ok(root.includes("eq-root") && root.includes("(a+b)"));
  const nested = linearToHtml("x_{max}");
  assert.ok(nested.includes("eq-sub") && nested.includes("max"));
});

test("parseChartData + buildChartSvg", () => {
  const data = parseChartData("Январь: 12\nФевраль; 19\nМарт, 7\n");
  assert.deepEqual(data.labels, ["Январь", "Февраль", "Март"]);
  assert.deepEqual(data.values, [12, 19, 7]);
  const bar = buildChartSvg(data, "bar");
  assert.ok(bar.includes("Январь") && bar.includes(">19<"));
  const pie = buildChartSvg(data, "pie");
  assert.ok(pie.includes("<path") && pie.includes("Февраль"));
  const line = buildChartSvg(data, "line");
  assert.ok(line.includes("<polyline"));
});

test("buildDiagramHtml: process and org layouts", () => {
  const proc = buildDiagramHtml("process", ["Шаг 1", "Шаг 2"]);
  assert.ok(proc.includes("aw-diagram") && proc.includes("→") && proc.includes("Шаг 2"));
  const org = buildDiagramHtml("org", ["Руководитель", "Отдел 1"]);
  assert.ok(org.includes("background:#2f5496;color:#fff") && org.includes("Руководитель"));
});
