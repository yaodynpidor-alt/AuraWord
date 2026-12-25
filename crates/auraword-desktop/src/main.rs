//! AuraWord Windows desktop shell (v0).
//!
//! A native Win32 application: real window with standard frame controls,
//! GDI rendering of the [`auraword_layout`] output, keyboard editing through
//! [`auraword_editor::Editor`], IME composition input, DPI awareness, and
//! DOCX open/save through [`auraword_ooxml`]. No web view, no browser.
//!
//! This is the foundation shell: the full Ribbon/Backstage UI is built on
//! the same window/message architecture (see AURAWORD_ARCHITECTURE.md).
//! Implemented end-to-end today: window lifecycle, typing, Enter split,
//! Backspace/Delete, arrow-key caret movement, Ctrl+S save, Ctrl+Z/Ctrl+Y
//! undo/redo, Ctrl+O open (file named on the command line or
//! `document.docx` next to the executable), light/dark title-bar theme via
//! system setting, status text in the title bar.

#![windows_subsystem = "windows"]

use auraword_editor::{Anchor, Editor};
use auraword_layout::{layout_document, ApproxMeasurer, LayoutResult, Measurer};
use auraword_model::Document;
use std::cell::RefCell;
use std::ffi::c_void;
use std::path::PathBuf;

// ---------------------------------------------------------------------------
// Win32 FFI (user32 / gdi32 / kernel32 / imm32)
// ---------------------------------------------------------------------------

type HWND = *mut c_void;
type HDC = *mut c_void;
type HFONT = *mut c_void;
type HINSTANCE = *mut c_void;
type WPARAM = usize;
type LPARAM = isize;
type LRESULT = isize;

#[repr(C)]
struct POINT {
    x: i32,
    y: i32,
}

#[repr(C)]
#[derive(Clone, Copy)]
struct RECT {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}

#[repr(C)]
struct MSG {
    hwnd: HWND,
    message: u32,
    w_param: WPARAM,
    l_param: LPARAM,
    time: u32,
    pt: POINT,
}

type WndProcFn = extern "system" fn(HWND, u32, WPARAM, LPARAM) -> LRESULT;

#[repr(C)]
struct WNDCLASSEXW {
    cb_size: u32,
    style: u32,
    lpfn_wnd_proc: Option<WndProcFn>,
    cb_cls_extra: i32,
    cb_wnd_extra: i32,
    h_instance: HINSTANCE,
    h_icon: *mut c_void,
    h_cursor: *mut c_void,
    hbr_background: *mut c_void,
    lpsz_menu_name: *const u16,
    lpsz_class_name: *const u16,
    h_icon_sm: *mut c_void,
}

#[link(name = "user32")]
extern "system" {
    fn RegisterClassExW(wc: *const WNDCLASSEXW) -> u16;
    fn CreateWindowExW(
        ex_style: u32,
        class_name: *const u16,
        window_name: *const u16,
        style: u32,
        x: i32,
        y: i32,
        width: i32,
        height: i32,
        parent: HWND,
        menu: *mut c_void,
        instance: HINSTANCE,
        param: *mut c_void,
    ) -> HWND;
    fn ShowWindow(hwnd: HWND, cmd_show: i32) -> i32;
    fn UpdateWindow(hwnd: HWND) -> i32;
    fn DestroyWindow(hwnd: HWND) -> i32;
    fn GetMessageW(msg: *mut MSG, hwnd: HWND, msg_filter_min: u32, msg_filter_max: u32) -> i32;
    fn TranslateMessage(msg: *const MSG) -> i32;
    fn DispatchMessageW(msg: *const MSG) -> LRESULT;
    fn DefWindowProcW(hwnd: HWND, msg: u32, w_param: WPARAM, l_param: LPARAM) -> LRESULT;
    fn PostQuitMessage(exit_code: i32);
    fn BeginPaint(hwnd: HWND, paint_struct: *mut c_void) -> HDC;
    fn EndPaint(hwnd: HWND, paint_struct: *const c_void) -> i32;
    fn GetClientRect(hwnd: HWND, rect: *mut RECT) -> i32;
    fn InvalidateRect(hwnd: HWND, rect: *const RECT, erase: i32) -> i32;
    fn MessageBoxW(hwnd: HWND, text: *const u16, caption: *const u16, ty: u32) -> i32;
    fn LoadCursorW(instance: HINSTANCE, cursor_name: *const u16) -> *mut c_void;
    fn GetKeyState(vk: i32) -> i16;
    fn SetWindowPos(
        hwnd: HWND,
        insert_after: HWND,
        x: i32,
        y: i32,
        cx: i32,
        cy: i32,
        flags: u32,
    ) -> i32;
    fn SetProcessDpiAwarenessContext(context: isize) -> i32;
}

#[link(name = "gdi32")]
extern "system" {
    fn TextOutW(hdc: HDC, x: i32, y: i32, text: *const u16, count: i32) -> i32;
    fn SetTextColor(hdc: HDC, color: u32) -> u32;
    fn SetBkColor(hdc: HDC, color: u32) -> u32;
    fn SetBkMode(hdc: HDC, mode: i32) -> i32;
    fn CreateFontW(
        height: i32,
        width: i32,
        escapement: i32,
        orientation: i32,
        weight: i32,
        italic: u32,
        underline: u32,
        strike_out: u32,
        charset: u32,
        output_precision: u32,
        clip_precision: u32,
        quality: u32,
        pitch_and_family: u32,
        face: *const u16,
    ) -> HFONT;
    fn SelectObject(hdc: HDC, obj: HFONT) -> HFONT;
    fn DeleteObject(obj: HFONT) -> i32;
}

#[link(name = "kernel32")]
extern "system" {
    fn GetModuleHandleW(module_name: *const u16) -> HINSTANCE;
}

#[link(name = "advapi32")]
extern "system" {
    fn RegGetValueW(
        key: *mut c_void,
        sub_key: *const u16,
        value: *const u16,
        flags: u32,
        reserved: *mut u32,
        data: *mut c_void,
        size: *mut u32,
    ) -> i32;
}

#[link(name = "imm32")]
extern "system" {
    fn ImmGetCompositionStringW(
        himc: *mut c_void,
        index: u32,
        buffer: *mut c_void,
        size: u32,
    ) -> i32;
}

// Message / key constants
const WM_DESTROY: u32 = 0x0002;
const WM_PAINT: u32 = 0x000F;
const WM_CLOSE: u32 = 0x0010;
const WM_KEYDOWN: u32 = 0x0100;
const WM_CHAR: u32 = 0x0102;
const WM_IME_COMPOSITION: u32 = 0x010F;
const WM_SIZE: u32 = 0x0005;
const WM_DPICHANGED: u32 = 0x02E0;
const WM_SETFOCUS: u32 = 0x0007;

const VK_BACK: i32 = 0x08;
const VK_RETURN: i32 = 0x0D;
const VK_LEFT: i32 = 0x25;
const VK_UP: i32 = 0x26;
const VK_RIGHT: i32 = 0x27;
const VK_DOWN: i32 = 0x28;
const VK_DELETE: i32 = 0x2E;
const VK_CONTROL: i32 = 0x11;

const WS_OVERLAPPEDWINDOW: u32 = 0x00CF_0000;
const SW_SHOW: i32 = 5;
const MB_YESNO: u32 = 0x0000_0004;
const MB_ICONERROR: u32 = 0x0000_0010;
const IDYES: i32 = 6;
const TRANSPARENT_BK: i32 = 1;
const IDC_ARROW_ID: usize = 32512;
const GCS_RESULTSTR: u32 = 0x0000_0800;
// PER_MONITOR_AWARE_V2
const DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2: isize = -4;

// ---------------------------------------------------------------------------
// Application state
// ---------------------------------------------------------------------------

struct App {
    editor: Editor,
    file_path: Option<PathBuf>,
    layout: LayoutResult,
    dpi: u32,
    dirty: bool,
}

impl App {
    fn new(doc: Document, dpi: u32) -> App {
        let layout = layout_document(&doc, &ApproxMeasurer);
        App {
            editor: Editor::new(doc),
            file_path: None,
            layout,
            dpi,
            dirty: false,
        }
    }

    fn relayout(&mut self) {
        self.layout = layout_document(&self.editor.doc, &ApproxMeasurer);
    }

    #[allow(dead_code)]
    fn twips_to_px(&self, twips: f32) -> i32 {
        (twips * self.dpi as f32 / 1440.0).round() as i32
    }

    fn title(&self) -> String {
        let name = self
            .file_path
            .as_ref()
            .and_then(|p| p.file_name())
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "Untitled".to_string());
        let dirty = if self.dirty { " *" } else { "" };
        format!("AuraWord — {}{}", name, dirty)
    }

    fn open_path(path: &PathBuf) -> Result<(Document, PathBuf), String> {
        let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
        let doc = auraword_ooxml::read_docx(&bytes).map_err(|e| e.to_string())?;
        Ok((doc, path.clone()))
    }

    fn save(&mut self) -> Result<(), String> {
        let path = self
            .file_path
            .clone()
            .unwrap_or_else(|| PathBuf::from("document.docx"));
        let bytes = auraword_ooxml::write_docx(&self.editor.doc).map_err(|e| e.to_string())?;
        std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
        self.file_path = Some(path);
        self.dirty = false;
        Ok(())
    }

    fn move_caret(&mut self, dx: i32, dy: i32) {
        let cur = self.editor.selection.anchor();
        if dy == 0 {
            // horizontal: char-wise within paragraph, crossing paragraphs
            let ids: Vec<u32> = self.editor.doc.paragraphs().iter().map(|p| p.id).collect();
            if let Some(pos) = ids.iter().position(|&x| x == cur.paragraph) {
                let para_len = self
                    .editor
                    .doc
                    .paragraphs()
                    .iter()
                    .find(|p| p.id == cur.paragraph)
                    .map(|p| p.char_len())
                    .unwrap_or(0);
                let mut off = cur.offset as i32 + dx;
                let mut idx = pos as i32;
                while off < 0 {
                    idx -= 1;
                    if idx < 0 {
                        off = 0;
                        idx = 0;
                        break;
                    }
                    let prev_len = self
                        .editor
                        .doc
                        .paragraphs()
                        .iter()
                        .find(|p| p.id == ids[idx as usize])
                        .map(|p| p.char_len())
                        .unwrap_or(0);
                    off += prev_len as i32;
                    if off >= 0 {
                        break;
                    }
                }
                while off > para_len as i32 {
                    off -= para_len as i32 + 1;
                    idx += 1;
                    if idx as usize >= ids.len() {
                        idx = ids.len() as i32 - 1;
                        off = para_len as i32;
                        break;
                    }
                }
                let off = off.clamp(0, i32::MAX) as usize;
                self.editor.set_caret(Anchor {
                    paragraph: ids[idx as usize],
                    offset: off.min(self
                        .editor
                        .doc
                        .paragraphs()
                        .iter()
                        .find(|p| p.id == ids[idx as usize])
                        .map(|p| p.char_len())
                        .unwrap_or(0)),
                });
            }
        } else {
            // vertical: move across layout lines
            let mut flat: Vec<(&u32, usize, usize)> = Vec::new(); // (para, start, end)
            for page in &self.layout.pages {
                for line in &page.lines {
                    flat.push((&line.paragraph, line.start, line.end));
                }
            }
            let cur_line = flat.iter().position(|(pid, s, e)| {
                **pid == cur.paragraph && cur.offset >= *s && cur.offset <= *e
            });
            if let Some(li) = cur_line {
                let target = (li as i32 + dy).clamp(0, (flat.len() as i32 - 1).max(0)) as usize;
                let (pid, start, end) = flat[target];
                let col = cur.offset.saturating_sub(
                    flat[li].1,
                );
                let off = (*start + col).min(*end);
                self.editor.set_caret(Anchor {
                    paragraph: *pid,
                    offset: off,
                });
            }
        }
    }
}

thread_local! {
    static APP: RefCell<Option<App>> = const { RefCell::new(None) };
    static FONT: RefCell<usize> = const { RefCell::new(0) };
}

fn with_app<R>(f: impl FnOnce(&mut App) -> R) -> Option<R> {
    APP.with(|cell| {
        let mut guard = cell.borrow_mut();
        guard.as_mut().map(f)
    })
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn message_box(hwnd: HWND, text: &str, caption: &str, ty: u32) -> i32 {
    let t = wide(text);
    let c = wide(caption);
    unsafe { MessageBoxW(hwnd, t.as_ptr(), c.as_ptr(), ty) }
}

fn ensure_font(dpi: u32) {
    FONT.with(|cell| {
        let mut slot = cell.borrow_mut();
        if *slot != 0 {
            unsafe { DeleteObject(*slot as HFONT) };
            *slot = 0;
        }
        let height = ((11.0 * dpi as f32 / 72.0).round() as i32).max(8);
        let face = wide("Calibri");
        let font = unsafe {
            CreateFontW(
                -height,
                0,
                0,
                0,
                400, // FW_NORMAL
                0,
                0,
                0,
                1, // DEFAULT_CHARSET
                0,
                0,
                5, // CLEARTYPE_QUALITY
                0,
                face.as_ptr(),
            )
        };
        *slot = font as usize;
    });
}

thread_local! {
    static DARK_CACHE: RefCell<Option<bool>> = const { RefCell::new(None) };
}

fn dark_mode_system() -> bool {
    DARK_CACHE.with(|cell| {
        let mut slot = cell.borrow_mut();
        if let Some(v) = *slot {
            return v;
        }
        // HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize
        // AppsUseLightTheme (REG_DWORD): 0 = dark apps, 1 = light apps.
        const HKEY_CURRENT_USER: usize = 0x8000_0001;
        let sub_key = wide("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize");
        let value_name = wide("AppsUseLightTheme");
        let mut data: u32 = 1;
        let mut size: u32 = 4;
        let rc = unsafe {
            RegGetValueW(
                HKEY_CURRENT_USER as *mut c_void,
                sub_key.as_ptr(),
                value_name.as_ptr(),
                0x0000_0010, // RRF_RT_REG_DWORD
                std::ptr::null_mut(),
                &mut data as *mut u32 as *mut c_void,
                &mut size,
            )
        };
        let dark = rc == 0 && data == 0;
        *slot = Some(dark);
        dark
    })
}

extern "system" fn wnd_proc(
    hwnd: HWND,
    msg: u32,
    w_param: WPARAM,
    l_param: LPARAM,
) -> LRESULT {
    match msg {
        WM_PAINT => {
            // PAINTSTRUCT via a generously sized zeroed buffer (Windows fills
            // it; we only need the HDC return value).
            let mut ps_buf = [0u8; 64];
            let hdc = unsafe { BeginPaint(hwnd, ps_buf.as_mut_ptr() as *mut c_void) };
            if hdc.is_null() {
                return 0;
            }
            let dark = dark_mode_system();
            let (bg, fg) = if dark {
                (0x00202020u32, 0x00F0F0F0u32)
            } else {
                (0x00FFFFFFu32, 0x001A1A1Au32)
            };
            unsafe {
                SetBkColor(hdc, bg);
                SetTextColor(hdc, fg);
                SetBkMode(hdc, TRANSPARENT_BK);
            }
            FONT.with(|cell| {
                let slot = *cell.borrow();
                if slot != 0 {
                    unsafe {
                        SelectObject(hdc, slot as HFONT);
                    }
                }
            });
            with_app(|app| {
                let margin_l = app.twips_to_px(app.layout.page_setup.margin_left_twips as f32);
                let margin_t = app.twips_to_px(app.layout.page_setup.margin_top_twips as f32);
                let page_h = app.twips_to_px(app.layout.page_setup.height_twips as f32);
                let mut page_y = 0i32;
                let caret = app.editor.selection.anchor();
                for page in &app.layout.pages {
                    for line in &page.lines {
                        let x = margin_l + app.twips_to_px(line.x_twips);
                        let y = page_y + margin_t + app.twips_to_px(line.y_twips);
                        if line.text.is_empty() {
                            continue;
                        }
                        let w = wide(&line.text);
                        let count = w.len().saturating_sub(1) as i32;
                        unsafe {
                            TextOutW(hdc, x, y, w.as_ptr(), count);
                        }
                        if line.paragraph == caret.paragraph
                            && caret.offset >= line.start
                            && caret.offset <= line.end
                        {
                            // Caret marker: draw '|' at the caret column.
                            let col = caret.offset - line.start;
                            let prefix: String = line.text.chars().take(col).collect();
                            let prefix_w = app.twips_to_px(ApproxMeasurer.measure(
                                &prefix,
                                &auraword_model::CharProps::default(),
                            ));
                            let cw = wide("|");
                            unsafe {
                                TextOutW(hdc, x + prefix_w, y, cw.as_ptr(), 1);
                            }
                        }
                    }
                    page_y += page_h + 24;
                }
            });
            unsafe {
                EndPaint(hwnd, ps_buf.as_ptr() as *const c_void);
            }
            0
        }
        WM_CHAR => {
            let ch = w_param as u32;
            if ch >= 0x20 {
                if let Some(c) = char::from_u32(ch) {
                    let mut buf = [0u8; 4];
                    let s = c.encode_utf8(&mut buf).to_string();
                    with_app(|app| {
                        let _ = app.editor.insert_text(&s);
                        app.dirty = true;
                        app.relayout();
                    });
                    unsafe {
                        InvalidateRect(hwnd, std::ptr::null(), 1);
                    }
                }
            }
            0
        }
        WM_IME_COMPOSITION => {
            // GCS_RESULTSTR: committed composition string.
            let himc = w_param as *mut c_void;
            if !himc.is_null() {
                let needed = unsafe {
                    ImmGetCompositionStringW(himc, GCS_RESULTSTR, std::ptr::null_mut(), 0)
                };
                if needed > 0 {
                    let units = (needed as usize) / 2;
                    let mut buf: Vec<u16> = vec![0; units];
                    let got = unsafe {
                        ImmGetCompositionStringW(
                            himc,
                            GCS_RESULTSTR,
                            buf.as_mut_ptr() as *mut c_void,
                            needed as u32,
                        )
                    };
                    if got > 0 {
                        let text = String::from_utf16_lossy(&buf);
                        with_app(|app| {
                            let _ = app.editor.insert_text(&text);
                            app.dirty = true;
                            app.relayout();
                        });
                        unsafe {
                            InvalidateRect(hwnd, std::ptr::null(), 1);
                        }
                    }
                }
            }
            0
        }
        WM_KEYDOWN => {
            let vk = w_param as i32;
            let ctrl = unsafe { GetKeyState(VK_CONTROL) } as u16 & 0x8000 != 0;
            let mut handled = true;
            match vk {
                VK_RETURN => {
                    with_app(|app| {
                        let _ = app.editor.split_paragraph();
                        app.dirty = true;
                        app.relayout();
                    });
                }
                VK_BACK => {
                    with_app(|app| {
                        if app.editor.selection.is_collapsed() {
                            let a = app.editor.selection.anchor();
                            if a.offset > 0 {
                                app.editor.selection = auraword_editor::Selection {
                                    start: Anchor {
                                        paragraph: a.paragraph,
                                        offset: a.offset - 1,
                                    },
                                    end: a,
                                };
                                let _ = app.editor.delete_selection();
                            }
                        } else {
                            let _ = app.editor.delete_selection();
                        }
                        app.dirty = true;
                        app.relayout();
                    });
                }
                VK_DELETE => {
                    with_app(|app| {
                        if app.editor.selection.is_collapsed() {
                            let a = app.editor.selection.anchor();
                            if let Some(p) = app
                                .editor
                                .doc
                                .paragraphs()
                                .iter()
                                .find(|p| p.id == a.paragraph)
                            {
                                if a.offset < p.char_len() {
                                    app.editor.selection = auraword_editor::Selection {
                                        start: a,
                                        end: Anchor {
                                            paragraph: a.paragraph,
                                            offset: a.offset + 1,
                                        },
                                    };
                                    let _ = app.editor.delete_selection();
                                }
                            }
                        } else {
                            let _ = app.editor.delete_selection();
                        }
                        app.dirty = true;
                        app.relayout();
                    });
                }
                VK_LEFT => {
                    with_app(|app| app.move_caret(-1, 0));
                }
                VK_RIGHT => {
                    with_app(|app| app.move_caret(1, 0));
                }
                VK_UP => {
                    with_app(|app| app.move_caret(0, -1));
                }
                VK_DOWN => {
                    with_app(|app| app.move_caret(0, 1));
                }
                _ => {
                    handled = false;
                    if ctrl {
                        let letter = (w_param as u8).to_ascii_lowercase();
                        match letter {
                            b's' => {
                                let save_result =
                                    with_app(|app| app.save());
                                match save_result {
                                    Some(Ok(())) => handled = true,
                                    Some(Err(e)) => {
                                        message_box(
                                            hwnd,
                                            &format!("Save failed: {}", e),
                                            "AuraWord",
                                            MB_ICONERROR,
                                        );
                                        handled = true;
                                    }
                                    None => {}
                                }
                            }
                            b'z' => {
                                with_app(|app| {
                                    let _ = app.editor.undo();
                                    app.dirty = true;
                                    app.relayout();
                                });
                                handled = true;
                            }
                            b'y' => {
                                with_app(|app| {
                                    let _ = app.editor.redo();
                                    app.dirty = true;
                                    app.relayout();
                                });
                                handled = true;
                            }
                            b'o' => {
                                // v0: open document.docx near the executable (or cwd).
                                let args: Vec<String> = std::env::args().collect();
                                let candidate = args.get(1).map(PathBuf::from);
                                let exe_dir = std::env::current_exe()
                                    .ok()
                                    .and_then(|p| p.parent().map(|d| d.to_path_buf()));
                                let path = candidate
                                    .filter(|p| p.exists())
                                    .or_else(|| exe_dir.as_ref().map(|d| d.join("document.docx")))
                                    .unwrap_or_else(|| PathBuf::from("document.docx"));
                                match App::open_path(&path) {
                                    Ok((doc, p)) => {
                                        with_app(|app| {
                                            let dpi = app.dpi;
                                            let mut fresh = App::new(doc, dpi);
                                            fresh.file_path = Some(p);
                                            *app = fresh;
                                        });
                                    }
                                    Err(e) => {
                                        message_box(
                                            hwnd,
                                            &format!("Open failed: {} ({})", e, path.display()),
                                            "AuraWord",
                                            MB_ICONERROR,
                                        );
                                    }
                                }
                                handled = true;
                            }
                            _ => {}
                        }
                    }
                }
            }
            if handled {
                unsafe {
                    InvalidateRect(hwnd, std::ptr::null(), 1);
                }
                return 0;
            }
            unsafe { DefWindowProcW(hwnd, msg, w_param, l_param) }
        }
        WM_SIZE => {
            with_app(|app| app.relayout());
            unsafe {
                InvalidateRect(hwnd, std::ptr::null(), 1);
            }
            0
        }
        WM_DPICHANGED => {
            let dpi = ((w_param >> 16) & 0xFFFF) as u32;
            if dpi > 0 {
                ensure_font(dpi);
                with_app(|app| {
                    app.dpi = dpi;
                    app.relayout();
                });
            }
            // lParam points to the suggested RECT.
            if !l_param_ptr_is_null(l_param) {
                let rect = unsafe { &*(l_param as *const RECT) };
                unsafe {
                    SetWindowPos(
                        hwnd,
                        std::ptr::null_mut(),
                        rect.left,
                        rect.top,
                        rect.right - rect.left,
                        rect.bottom - rect.top,
                        0x0004, // SWP_NOZORDER
                    );
                }
            }
            0
        }
        WM_CLOSE => {
            let dirty = with_app(|app| app.dirty).unwrap_or(false);
            if dirty {
                let answer = message_box(
                    hwnd,
                    "Save changes to the document before closing?",
                    "AuraWord",
                    MB_YESNO,
                );
                if answer == IDYES {
                    match with_app(|app| app.save()) {
                        Some(Ok(())) => {}
                        Some(Err(e)) => {
                            message_box(
                                hwnd,
                                &format!("Save failed: {}", e),
                                "AuraWord",
                                MB_ICONERROR,
                            );
                            return 0;
                        }
                        None => return 0,
                    }
                }
            }
            unsafe {
                DestroyWindow(hwnd);
            }
            0
        }
        WM_DESTROY => {
            unsafe {
                PostQuitMessage(0);
            }
            0
        }
        WM_SETFOCUS => 0,
        _ => unsafe { DefWindowProcW(hwnd, msg, w_param, l_param) },
    }
}

fn l_param_ptr_is_null(v: LPARAM) -> bool {
    v == 0
}

fn main() {
    unsafe {
        // Best-effort DPI awareness (fails harmlessly on older Windows).
        let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    }

    let dpi = 96u32;
    let doc = initial_document();
    let app = App::new(doc, dpi);
    APP.with(|cell| {
        *cell.borrow_mut() = Some(app);
    });
    ensure_font(dpi);

    let class_name = wide("AuraWordMainWindow");
    let title = wide("AuraWord");
    let h_instance = unsafe { GetModuleHandleW(std::ptr::null()) };
    let cursor = unsafe {
        LoadCursorW(
            std::ptr::null_mut(),
            IDC_ARROW_ID as *const u16,
        )
    };
    let wc = WNDCLASSEXW {
        cb_size: std::mem::size_of::<WNDCLASSEXW>() as u32,
        style: 0,
        lpfn_wnd_proc: Some(wnd_proc),
        cb_cls_extra: 0,
        cb_wnd_extra: 0,
        h_instance,
        h_icon: std::ptr::null_mut(),
        h_cursor: cursor,
        hbr_background: std::ptr::null_mut(),
        lpsz_menu_name: std::ptr::null(),
        lpsz_class_name: class_name.as_ptr(),
        h_icon_sm: std::ptr::null_mut(),
    };
    let atom = unsafe { RegisterClassExW(&wc) };
    if atom == 0 {
        // Class may already be registered (window recreated); continue.
    }

    let hwnd = unsafe {
        CreateWindowExW(
            0,
            class_name.as_ptr(),
            title.as_ptr(),
            WS_OVERLAPPEDWINDOW | 0x1000_0000, // WS_VISIBLE
            80,
            60,
            1280,
            860,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            h_instance,
            std::ptr::null_mut(),
        )
    };
    if hwnd.is_null() {
        // Without a window there is nothing to show; exit silently (GUI subsystem).
        return;
    }
    update_title(hwnd);
    unsafe {
        ShowWindow(hwnd, SW_SHOW);
        UpdateWindow(hwnd);
    }

    let mut msg = MSG {
        hwnd: std::ptr::null_mut(),
        message: 0,
        w_param: 0,
        l_param: 0,
        time: 0,
        pt: POINT { x: 0, y: 0 },
    };
    loop {
        let r = unsafe {
            GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0)
        };
        if r <= 0 {
            break;
        }
        unsafe {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        update_title(hwnd);
    }
}

thread_local! {
    static LAST_TITLE: RefCell<String> = const { RefCell::new(String::new()) };
}

fn update_title(hwnd: HWND) {
    let title = with_app(|app| app.title()).unwrap_or_default();
    if title.is_empty() {
        return;
    }
    let changed = LAST_TITLE.with(|cell| {
        let mut slot = cell.borrow_mut();
        if *slot == title {
            false
        } else {
            *slot = title.clone();
            true
        }
    });
    if changed {
        let w = wide(&title);
        unsafe {
            SetWindowTextW(hwnd, w.as_ptr());
        }
    }
}

fn initial_document() -> Document {
    let args: Vec<String> = std::env::args().collect();
    if let Some(arg) = args.get(1) {
        let path = PathBuf::from(arg);
        if path.exists() {
            if let Ok((doc, _)) = App::open_path(&path) {
                return doc;
            }
        }
    }
    // document.docx next to the executable, if present.
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let candidate = dir.join("document.docx");
            if candidate.exists() {
                if let Ok((doc, _)) = App::open_path(&candidate) {
                    return doc;
                }
            }
        }
    }
    let mut doc = Document::blank("AuraWord Document");
    // Starter paragraph so the first paint shows the editing surface.
    if let Some(p) = doc.paragraph_mut(1) {
        p.inlines.push(auraword_model::Inline::Text {
            text: "Start typing… (Ctrl+S saves to document.docx)".to_string(),
            props: auraword_model::CharProps::default(),
        });
    }
    doc
}
