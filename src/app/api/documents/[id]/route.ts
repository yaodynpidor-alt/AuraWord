import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { documentVersions, documents } from "@/db/schema";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function parseId(id: string) {
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(_req: Request, ctx: Ctx) {
  const id = parseId((await ctx.params).id);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const [row] = await db.select().from(documents).where(eq(documents.id, id));
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(row);
}

export async function PUT(req: Request, ctx: Ctx) {
  const id = parseId((await ctx.params).id);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    const body = (await req.json()) as {
      title?: string;
      html?: string;
      page?: unknown;
      comments?: unknown;
      language?: string;
      pinned?: number;
      snapshot?: boolean;
    };
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body.title === "string") patch.title = body.title.slice(0, 200) || "Document1";
    if (typeof body.html === "string") patch.html = body.html;
    if (body.page) patch.page = body.page;
    if (Array.isArray(body.comments)) patch.comments = body.comments;
    if (typeof body.language === "string") patch.language = body.language;
    if (typeof body.pinned === "number") patch.pinned = body.pinned ? 1 : 0;
    const [row] = await db.update(documents).set(patch).where(eq(documents.id, id)).returning();
    if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (body.snapshot) {
      await db.insert(documentVersions).values({ documentId: id, title: row.title, html: row.html });
    }
    return NextResponse.json({ ok: true, updatedAt: row.updatedAt });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const id = parseId((await ctx.params).id);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  await db.delete(documentVersions).where(eq(documentVersions.documentId, id));
  await db.delete(documents).where(eq(documents.id, id));
  return NextResponse.json({ ok: true });
}
