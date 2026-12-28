import fs from "node:fs";
import path from "node:path";
import Link from "next/link";

export const dynamic = "force-dynamic";

const DOCS_DIR = path.join(process.cwd(), "auraword", "docs");
const REQUIRED = [
  ["AURAWORD_FULL_WORD_AUDIT.md", "Каталог функций Word Desktop"],
  ["AURAWORD_WORD_FEATURE_MATRIX.md", "Матрица Word ⇄ AuraWord"],
  ["AURAWORD_ARCHITECTURE_AUDIT.md", "Архитектурный аудит"],
  ["AURAWORD_IMPLEMENTATION_PLAN.md", "План реализации"],
  ["AURAWORD_TEST_MATRIX.md", "Матрица тестирования"],
  ["AURAWORD_SMARTART_FULL_AUDIT.md", "Аудит SmartArt"],
  ["AURAWORD_DOCX_COMPATIBILITY_AUDIT.md", "Аудит совместимости DOCX"],
] as const;

function statusCounts(): { name: string; n: number }[] {
  try {
    const t = fs.readFileSync(path.join(DOCS_DIR, "AURAWORD_WORD_FEATURE_MATRIX.md"), "utf8");
    const out: { name: string; n: number }[] = [];
    for (const m of t.matchAll(/^\| ([A-Z ]+|\*\*Всего функций в матрице\*\*) \| \**(\d+)\** \|$/gm)) out.push({ name: m[1].replace(/\*/g, ""), n: Number(m[2]) });
    return out;
  } catch {
    return [];
  }
}

export default function HomePage() {
  const files = REQUIRED.map(([f, title]) => {
    const p = path.join(DOCS_DIR, f);
    const ok = fs.existsSync(p);
    return { f, title, ok, size: ok ? fs.statSync(p).size : 0 };
  });
  const counts = statusCounts();
  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <h1 className="text-3xl font-semibold">AuraWord — аудит и восстановление контроля</h1>
      <p className="mt-3 text-slate-700">
        Рабочая копия проекта (Tauri 2 + Rust + React/TS) лежит в <code>auraword/</code>; изменения сессии — в <code>auraword/SESSION.patch</code>. Эта страница лишь показывает документы аудита; сам AuraWord — десктопное приложение
        для Windows и здесь не запускается.
      </p>

      <h2 className="mt-8 text-xl font-semibold">Обязательные документы (физически существуют: {files.filter((x) => x.ok && x.size > 0).length} из {files.length})</h2>
      <ul className="mt-3 divide-y rounded-xl bg-white shadow">
        {files.map((x) => (
          <li key={x.f} className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              {x.ok ? (
                <Link className="font-medium text-blue-700 underline" href={`/docs/${x.f}`}>{x.f}</Link>
              ) : (
                <span className="font-medium text-red-700">{x.f} — НЕ НАЙДЕН</span>
              )}
              <div className="text-sm text-slate-600">{x.title}</div>
            </div>
            <span className="text-sm tabular-nums text-slate-500">{x.size.toLocaleString("ru-RU")} байт</span>
          </li>
        ))}
      </ul>

      <h2 className="mt-8 text-xl font-semibold">Итоговая матрица функций (из документа)</h2>
      <table className="mt-3 w-full rounded-xl bg-white text-sm shadow">
        <tbody>
          {counts.map((c) => (
            <tr key={c.name} className="border-b last:border-0">
              <td className="px-4 py-2">{c.name}</td>
              <td className="px-4 py-2 text-right tabular-nums">{c.n}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="mt-8 text-xl font-semibold">Что проверено, а что нет</h2>
      <ul className="mt-3 list-disc space-y-1 pl-6 text-slate-800">
        <li>Выполнены и зелёные: tsc, vite build, 13 TS-наборов (в т.ч. 3 новых), cargo fmt/clippy/test для auraword-core (15 тестов).</li>
        <li>НЕ выполнены: сборка Tauri/EXE/установщика (нет GTK/Windows), Playwright E2E (нет libnspr4), XSD-валидация, любая проверка в Microsoft Word Desktop — статус UNVERIFIED.</li>
        <li>Исправлено: SEC-001 (вставка), DOCX-001 (неизвестные части), DOCX-002 (комментарии), DOCX-005 (колонки/цвет/границы/нумерация строк/закладки).</li>
        <li>Остальное — в плане реализации (88 задач), включая перенос документного движка в Rust (не начат).</li>
      </ul>
    </main>
  );
}
