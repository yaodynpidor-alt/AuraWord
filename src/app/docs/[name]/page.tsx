import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function DocPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  // allowlist: only the audit documents, no path traversal
  if (!/^AURAWORD_[A-Z_]+\.md$/.test(name)) notFound();
  const file = path.join(process.cwd(), "auraword", "docs", name);
  if (!fs.existsSync(file)) notFound();
  const text = fs.readFileSync(file, "utf8");
  return (
    <main className="mx-auto max-w-[1400px] px-4 py-8">
      <Link href="/" className="text-blue-700 underline">← К списку документов</Link>
      <h1 className="mt-3 text-xl font-semibold">{name}</h1>
      <pre className="mt-4 overflow-x-auto whitespace-pre-wrap break-words rounded-xl bg-white p-5 text-[12.5px] leading-relaxed shadow">{text}</pre>
    </main>
  );
}
