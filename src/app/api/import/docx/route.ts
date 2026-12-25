import mammoth from "mammoth";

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
    const result = await mammoth.convertToHtml(
      { buffer },
      {
        styleMap: [
          "p[style-name='Title'] => h1.title:fresh",
          "p[style-name='Subtitle'] => p.subtitle:fresh",
          "p[style-name='Quote'] => blockquote:fresh",
          "u => u",
          "strike => s",
        ],
      },
    );
    return Response.json({
      title: file.name.replace(/\.docx$/i, ""),
      html: result.value || "<p><br></p>",
      warnings: result.messages.map((m) => `${m.type}: ${m.message}`),
    });
  } catch (e) {
    return Response.json({ error: "DOCX import failed: " + (e as Error).message }, { status: 422 });
  }
}
