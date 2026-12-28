/* External images → embedded data URLs.
 * A DOCX must be self-contained: a Word file that points at http(s)/blob: URLs shows red crosses on any other machine, and the desktop CSP
 * (img-src 'self' data: blob:) does not even display them. Images are therefore fetched once and stored inline in the document. */
const OK = /^image\/(png|jpeg|gif|webp|bmp)$/;
const MAX = 25 << 20;
export interface EmbedResult { embedded: number; failed: string[] }

async function toDataUrl(src: string): Promise<string> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(src, { signal: ctl.signal, referrerPolicy: "no-referrer", credentials: "omit" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const b = await r.blob();
    const type = b.type.split(";")[0].trim().toLowerCase();
    if (!OK.test(type)) throw new Error("неподдерживаемый тип " + (type || "?"));
    if (b.size > MAX) throw new Error("файл больше 25 МБ");
    return await new Promise<string>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); });
  } finally { clearTimeout(timer); }
}

export async function embedExternalImages(root: ParentNode): Promise<EmbedResult> {
  const out: EmbedResult = { embedded: 0, failed: [] };
  const imgs = Array.from(root.querySelectorAll<HTMLImageElement>("img")).filter((i) => /^(https?:|blob:)/i.test(i.getAttribute("src") ?? ""));
  const cache = new Map<string, Promise<string>>();
  await Promise.all(imgs.map(async (img) => {
    const src = img.getAttribute("src")!;
    try {
      if (!cache.has(src)) cache.set(src, toDataUrl(src));
      img.setAttribute("src", await cache.get(src)!);
      out.embedded++;
    } catch (e) { out.failed.push(`${src.slice(0, 80)} — ${e instanceof Error ? e.message : String(e)}`); }
  }));
  return out;
}
