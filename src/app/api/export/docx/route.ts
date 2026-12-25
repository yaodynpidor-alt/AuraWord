import HTMLtoDOCX from "html-to-docx";
import { augmentDocx, stripDocxTokens, type DocxMeta } from "@/lib/docxAugment";

export const runtime = "nodejs";

const SIZES: Record<string, [number, number]> = {
  A4: [11906, 16838],
  A3: [16838, 23811],
  Letter: [12240, 15840],
  Legal: [12240, 20160],
};

type ExportMeta = DocxMeta;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      title?: string;
      html: string;
      page?: {
        size: string;
        orientation: "portrait" | "landscape";
        margins: { top: number; bottom: number; left: number; right: number };
        columns?: number;
        header?: string;
        footer?: string;
        pageNumbers?: boolean;
      };
      meta?: ExportMeta;
    };
    if (typeof body.html !== "string") {
      return Response.json({ error: "html is required" }, { status: 400 });
    }
    const p = body.page;
    const cm = (v: number) => Math.round(v * 566.929);
    const [w, h] = SIZES[p?.size ?? "A4"] ?? SIZES.A4;
    const buf = await HTMLtoDOCX(
      `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${body.html}</body></html>`,
      p?.header ? `<p>${p.header}</p>` : null,
      {
        title: body.title ?? "Document",
        creator: "AuraWord",
        orientation: p?.orientation ?? "portrait",
        pageSize: { width: w, height: h },
        margins: p
          ? {
              top: cm(p.margins.top),
              bottom: cm(p.margins.bottom),
              left: cm(p.margins.left),
              right: cm(p.margins.right),
            }
          : undefined,
        footer: !!p?.footer || !!p?.pageNumbers,
        pageNumber: !!p?.pageNumbers,
        table: { row: { cantSplit: true } },
      },
      p?.footer ? `<p>${p.footer}</p>` : undefined,
    );
    let data: Buffer | Uint8Array = buf instanceof Buffer ? buf : Buffer.from(await (buf as Blob).arrayBuffer());
    const meta = body.meta;
    const warnings: string[] = [];
    if (meta && (meta.comments?.length || meta.notes?.length || meta.revisions?.length || meta.toc || meta.trackChanges)) {
      try {
        data = await augmentDocx(data, meta);
      } catch (e) {
        warnings.push(`Не удалось записать комментарии/сноски/исправления в DOCX: ${(e as Error).message}`);
        try {
          data = await stripDocxTokens(data);
        } catch {
          /* plain DOCX without editor tokens on a best-effort basis */
        }
      }
    }
    const name = encodeURIComponent((body.title || "Document") + ".docx");
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
        ...(warnings.length ? { "X-AuraWord-Warnings": encodeURIComponent(warnings.join(" | ")) } : {}),
      },
    });
  } catch (e) {
    return Response.json({ error: "DOCX export failed: " + (e as Error).message }, { status: 500 });
  }
}
