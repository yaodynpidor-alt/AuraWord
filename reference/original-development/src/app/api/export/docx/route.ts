import HTMLtoDOCX from "html-to-docx";

export const runtime = "nodejs";

const SIZES: Record<string, [number, number]> = {
  A4: [11906, 16838],
  A3: [16838, 23811],
  Letter: [12240, 15840],
  Legal: [12240, 20160],
};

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
    const data = buf instanceof Buffer ? buf : Buffer.from(await (buf as Blob).arrayBuffer());
    const name = encodeURIComponent((body.title || "Document") + ".docx");
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
      },
    });
  } catch (e) {
    return Response.json({ error: "DOCX export failed: " + (e as Error).message }, { status: 500 });
  }
}
