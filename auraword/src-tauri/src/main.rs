#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use auraword_core::fileio::{self, RecoveryList, RecoveryStore};
use auraword_core::layout::{self, LayoutResult};
use auraword_core::model::{self, Document, ValidationReport};
use std::path::PathBuf;
use tauri::{ipc::Response, Manager};

/// Inspect an untrusted DOCX (Zip Slip / Zip Bomb protection + structural report) before the UI parses it.
#[tauri::command]
fn inspect_docx(bytes: Vec<u8>) -> Result<auraword_core::Report, String> {
    auraword_core::inspect_docx(&bytes).map_err(|e| e.to_string())
}

#[tauri::command]
fn read_file(path: String) -> Result<Response, String> {
    fileio::read_limited(&PathBuf::from(path))
        .map(Response::new)
        .map_err(|e| e.to_string())
}

/// Atomic save (unique temp file, fsync, mandatory backup of the previous version, replace with retries). Returns the written byte count.
#[tauri::command]
fn write_file(path: String, data: Vec<u8>) -> Result<u64, String> {
    fileio::atomic_write(&PathBuf::from(path), &data)
        .map(|r| r.bytes)
        .map_err(|e| e.to_string())
}

/// Path passed on the command line (Windows "Open with" / double-click on an associated .docx), if any.
#[tauri::command]
fn initial_file() -> Option<String> {
    std::env::args()
        .skip(1)
        .find(|a| !a.starts_with('-') && PathBuf::from(a).is_file())
}

#[tauri::command]
fn file_exists(path: String) -> bool {
    PathBuf::from(path).is_file()
}

fn store(app: &tauri::AppHandle) -> Result<RecoveryStore, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("recovery");
    RecoveryStore::new(dir).map_err(|e| e.to_string())
}

/// AutoRecover: one checksummed recovery file per open document (payload = serialized document state, not just HTML)
#[tauri::command]
fn recovery_write(
    app: tauri::AppHandle,
    id: String,
    title: String,
    path: Option<String>,
    data: Vec<u8>,
) -> Result<(), String> {
    store(&app)?
        .write(&id, &title, path.as_deref(), &data)
        .map_err(|e| e.to_string())
}
#[tauri::command]
fn recovery_list(app: tauri::AppHandle) -> Result<RecoveryList, String> {
    let s = store(&app)?;
    let _ = s.cleanup(30 * 24 * 3600, 20); // stale (30 days) and excess VALID copies are removed; corrupt files are retained
    s.list().map_err(|e| e.to_string())
}
#[tauri::command]
fn recovery_read(app: tauri::AppHandle, id: String) -> Result<Response, String> {
    store(&app)?
        .read(&id)
        .map(|(_, p)| Response::new(p))
        .map_err(|e| e.to_string())
}
#[tauri::command]
fn recovery_remove(app: tauri::AppHandle, id: String) -> Result<(), String> {
    store(&app)?.remove(&id).map_err(|e| e.to_string())
}
#[tauri::command]
fn recovery_remove_corrupt(app: tauri::AppHandle, name: String) -> Result<(), String> {
    store(&app)?.remove_corrupt(&name).map_err(|e| e.to_string())
}

#[tauri::command]
fn validate_document_model(doc: Document) -> ValidationReport {
    model::validate_document(&doc)
}

#[tauri::command]
fn paginate_document(doc: Document) -> LayoutResult {
    layout::paginate_document(&doc)
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            if let Ok(dir) = app.path().app_local_data_dir() {
                let _ = fileio::cleanup_stale_app_temp(&dir.join("Temp"), 7 * 24 * 3600);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            inspect_docx,
            read_file,
            write_file,
            initial_file,
            file_exists,
            recovery_write,
            recovery_list,
            recovery_read,
            recovery_remove,
            recovery_remove_corrupt,
            validate_document_model,
            paginate_document
        ])
        .run(tauri::generate_context!())
        .expect("ошибка запуска AuraWord");
}
