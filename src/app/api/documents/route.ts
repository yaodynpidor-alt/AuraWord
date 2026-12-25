import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { documents } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await db
    .select({
      id: documents.id,
      title: documents.title,
      pinned: documents.pinned,
      updatedAt: documents.updatedAt,
    })
    .from(documents)
    .orderBy(desc(documents.updatedAt))
    .limit(100);
  return NextResponse.json(rows);
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      title?: string;
      html?: string;
      page?: unknown;
      comments?: unknown;
      language?: string;
    };
    const [row] = await db
      .insert(documents)
      .values({
        title: (body.title ?? "Document1").slice(0, 200) || "Document1",
        html: body.html ?? "<p><br></p>",
        page: (body.page as never) ?? null,
        comments: (body.comments as never) ?? null,
        language: body.language ?? "ru-RU",
      })
      .returning();
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
