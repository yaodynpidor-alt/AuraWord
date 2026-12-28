/* Desktop (Tauri 2) bridge. In a plain browser everything falls back to <input type=file> / download. */
export const isDesktop = (): boolean => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
const FILTERS = [{ name: "Документ Word", extensions: ["docx"] }];

/** system "Open" dialog → File; the package is checked by the Rust core (Zip Slip / Zip Bomb / structure) before the UI parses it */
export async function desktopOpen(notify: (m: string) => void): Promise<File | null> {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const { invoke } = await import("@tauri-apps/api/core");
  const path = await open({ multiple: false, filters: [{ name: "Документы", extensions: ["docx", "html", "htm", "txt", "md"] }] });
  if (!path || Array.isArray(path)) return null;
  const buf = new Uint8Array(await invoke<ArrayBuffer>("read_file", { path }));
  const name = String(path).split(/[\\/]/).pop() ?? "document.docx";
  if (/\.docx$/i.test(name)) {
    const rep = await invoke<{ warnings: string[] }>("inspect_docx", { bytes: Array.from(buf) }); // throws a readable error for unsafe packages
    rep.warnings.forEach(notify);
  }
  return new File([buf], name);
}
/** system "Save as" dialog + atomic write (previous version is kept as .bak). Returns the path or null when cancelled. */
export async function desktopSave(name: string, data: Uint8Array): Promise<string | null> {
  const { save } = await import("@tauri-apps/plugin-dialog");
  const { invoke } = await import("@tauri-apps/api/core");
  const path = await save({ defaultPath: name, filters: FILTERS });
  if (!path) return null;
  await invoke("write_file", { path, data: Array.from(data) });
  return path;
}
