import JSZip from "jszip";
import mammoth from "mammoth";
import { IMPORT_STYLE_MAP, postProcessHtml, prepareParts } from "@/lib/docxPrepare";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "file is required" }, { status: 400 });
    if (!file.name.toLowerCase().endsWith(".docx")) {
      return Response.json({ error: "Only .docx files are supported" }, { status: 415 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    let page: ReturnType<typeof prepareParts>["page"] = {};
    let extraWarnings: string[] = [];
    let prepared: ReturnType<typeof prepareParts> | null = null;
    let mammothBuffer: Buffer = buffer;
    try {
      const zip = await JSZip.loadAsync(buffer);
      const parts = new Map<string, string>();
      for (const name of Object.keys(zip.files)) {
        if (/^word\/(document|styles|comments|footnotes|endnotes)\.xml$/.test(name) || /^word\/(header|footer)\d*\.xml$/.test(name)) {
          parts.set(name, await zip.file(name)!.async("string"));
        }
      }
      if (parts.has("word/document.xml")) {
        prepared = prepareParts(parts);
        page = prepared.page;
        extraWarnings = prepared.warnings;
        zip.file("word/document.xml", prepared.documentXml);
        zip.file("word/styles.xml", prepared.stylesXml);
        mammothBuffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
      }
    } catch (e) {
      extraWarnings = [...extraWarnings, `Предобработка DOCX не удалась (${(e as Error).message}); импорт выполнен базовым конвертером`];
      prepared = null;
    }
    const result = await mammoth.convertToHtml(
      { buffer: mammothBuffer },
      {
        styleMap: [
          ...IMPORT_STYLE_MAP,
        ],
      },
    );
    let html = result.value || "<p><br></p>";
    let comments: unknown[] = [];
    let notes: unknown[] = [];
    if (prepared) {
      const post = postProcessHtml(html, prepared);
      html = post.html || "<p><br></p>";
      comments = post.comments;
      notes = post.notes;
    }
    return Response.json({
      title: file.name.replace(/\.docx$/i, ""),
      html,
      warnings: [...extraWarnings, ...result.messages.map((m) => `${m.type}: ${m.message}`)],
      page,
      comments,
      notes,
    });
  } catch (e) {
    return Response.json({ error: "DOCX import failed: " + (e as Error).message }, { status: 422 });
  }
}
