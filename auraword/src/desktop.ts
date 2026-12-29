/* Desktop (Tauri 2) bridge. In a plain browser everything falls back to File System Access API (Chromium) / <input type=file> / download. */
export const isDesktop = (): boolean => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
const DOCX_FILTER = [{ name: "Документ Word", extensions: ["docx"] }];
const OPEN_FILTER = [{ name: "Документы", extensions: ["docx", "html", "htm", "txt", "md"] }];

async function core() { return (await import("@tauri-apps/api/core")).invoke; }
const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;

/** read a file by path; DOCX packages are checked by the Rust core (Zip Slip / Zip Bomb / structure) before the UI parses them */
export async function desktopReadPath(path: string, notify: (m: string) => void): Promise<File> {
  const invoke = await core();
  const buf = new Uint8Array(await invoke<ArrayBuffer>("read_file", { path }));
  const name = baseName(path);
  if (/\.docx$/i.test(name)) {
    const rep = await invoke<{ warnings: string[] }>("inspect_docx", { bytes: Array.from(buf) });
    rep.warnings.forEach(notify);
  }
  return new File([buf], name);
}
/** system "Open" dialog → path or null */
export async function desktopPickOpen(): Promise<string | null> {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const path = await open({ multiple: false, filters: OPEN_FILTER });
  return !path || Array.isArray(path) ? null : String(path);
}
/** system "Save as" dialog only (nothing is written) */
export async function desktopPickSave(name: string, filters = DOCX_FILTER): Promise<string | null> {
  const { save } = await import("@tauri-apps/plugin-dialog");
  const p = await save({ defaultPath: name, filters });
  return p ? String(p) : null;
}
/** atomic write in Rust (unique temp file, fsync, mandatory backup, replace with retries). Throws a readable error. */
export async function desktopWrite(path: string, data: Uint8Array): Promise<void> {
  const invoke = await core();
  await invoke("write_file", { path, data: Array.from(data) });
}
export async function desktopExists(path: string): Promise<boolean> {
  try { return await (await core())<boolean>("file_exists", { path }); } catch { return false; }
}
/** path passed on the command line (double click on an associated .docx) */
export async function desktopInitialFile(): Promise<string | null> {
  try { return (await (await core())<string | null>("initial_file")) ?? null; } catch { return null; }
}
/** intercept the window close button; the handler decides (async) whether the window may close */
export async function desktopOnClose(handler: () => Promise<boolean>): Promise<() => void> {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const w = getCurrentWindow();
  return w.onCloseRequested(async (ev) => {
    ev.preventDefault();
    if (await handler()) await w.destroy();
  });
}

/* ---- Native window control (frameless shell: decorations=false in tauri.conf.json, own title bar). Every call goes to the real Tauri window API. ---- */
async function win() { return (await import("@tauri-apps/api/window")).getCurrentWindow(); }
export const windowMinimize = async () => (await win()).minimize();
export const windowToggleMaximize = async () => (await win()).toggleMaximize();
/** goes through onCloseRequested, so the "save changes?" guard (desktopOnClose) runs exactly like Alt+F4 */
export const windowClose = async () => (await win()).close();
export const windowIsMaximized = async () => (await win()).isMaximized();
/** subscribe to maximize/restore changes (fires on every resize); returns the unsubscribe function */
export async function windowOnState(cb: (maximized: boolean) => void): Promise<() => void> {
  const w = await win();
  const push = async () => cb(await w.isMaximized());
  void push();
  return w.onResized(() => { void push(); });
}

/* ---- AutoRecover storage (desktop = %APPDATA%\app.auraword.desktop\recovery via Rust; browser = localStorage) ---- */
export interface RecoveryMeta { id: string; title: string; path: string | null; saved_at: number }
export async function recoveryWrite(id: string, title: string, path: string | null, payload: string): Promise<void> {
  if (isDesktop()) { await (await core())("recovery_write", { id, title, path, data: Array.from(new TextEncoder().encode(payload)) }); return; }
  localStorage.setItem("auraword.rec." + id, JSON.stringify({ meta: { id, title, path, saved_at: Math.floor(Date.now() / 1000) }, payload }));
}
export async function recoveryList(): Promise<{ entries: RecoveryMeta[]; corrupt: string[] }> {
  if (isDesktop()) return (await core())("recovery_list");
  const entries: RecoveryMeta[] = [], corrupt: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k?.startsWith("auraword.rec.")) continue;
    try { const o = JSON.parse(localStorage.getItem(k) || ""); if (o?.meta?.id && typeof o.payload === "string") entries.push(o.meta); else corrupt.push(k); } catch { corrupt.push(k); }
  }
  return { entries: entries.sort((a, b) => b.saved_at - a.saved_at), corrupt };
}
export async function recoveryRead(id: string): Promise<string> {
  if (isDesktop()) return new TextDecoder().decode(new Uint8Array(await (await core())<ArrayBuffer>("recovery_read", { id })));
  const o = JSON.parse(localStorage.getItem("auraword.rec." + id) || "null");
  if (!o || typeof o.payload !== "string") throw new Error("Копия восстановления повреждена или удалена");
  return o.payload;
}
export async function recoveryRemove(id: string): Promise<void> {
  if (isDesktop()) { await (await core())("recovery_remove", { id }); return; }
  localStorage.removeItem("auraword.rec." + id);
}
export async function recoveryRemoveCorrupt(name: string): Promise<void> {
  if (isDesktop()) { await (await core())("recovery_remove_corrupt", { name }); return; }
  localStorage.removeItem(name.startsWith("auraword.rec.") ? name : "auraword.rec." + name);
}
/** synchronous removal for the browser's pagehide event (cannot await there) */
export const recoveryRemoveSync = (id: string) => { if (!isDesktop()) localStorage.removeItem("auraword.rec." + id); };

/* ---- Rust core pagination IPC (desktop uses auraword-core::layout; plain browser falls back to TS paginateEditorDOM) ---- */
export async function desktopPaginateDocument(doc: import("./pagination").RustDocumentPayload): Promise<{ pageCount: number; sectionPageCounts: number[] } | null> {
  if (!isDesktop()) return null;
  try {
    const res = await (await core())<{ page_count: number; section_page_counts: number[] }>("paginate_document", { doc });
    if (res && typeof res.page_count === "number" && Array.isArray(res.section_page_counts)) {
      return { pageCount: Math.max(1, res.page_count), sectionPageCounts: res.section_page_counts };
    }
    return null;
  } catch {
    return null;
  }
}

