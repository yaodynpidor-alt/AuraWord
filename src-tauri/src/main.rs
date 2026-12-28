#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::{fs, path::PathBuf};
use tauri::{ipc::Response, Manager};

/// Inspect an untrusted DOCX (Zip Slip / Zip Bomb protection + structural report) before the UI parses it.
#[tauri::command]
fn inspect_docx(bytes: Vec<u8>) -> Result<auraword_core::Report, String> { auraword_core::inspect_docx(&bytes).map_err(|e| e.to_string()) }

#[tauri::command]
fn read_file(path: String) -> Result<Response, String> {
    let p = PathBuf::from(&path);
    let meta = fs::metadata(&p).map_err(|e| format!("Нет доступа к файлу «{path}»: {e}"))?;
    if meta.len() > 512 << 20 { return Err("Файл больше 512 МБ".into()); }
    fs::read(&p).map(Response::new).map_err(|e| format!("Не удалось прочитать «{path}»: {e}"))
}

/// Atomic save: write to a temp file next to the target, keep the previous version as .bak, then rename.
#[tauri::command]
fn write_file(path: String, data: Vec<u8>) -> Result<(), String> {
    let p = PathBuf::from(&path);
    let tmp = p.with_extension("aw-tmp");
    fs::write(&tmp, &data).map_err(|e| format!("Не удалось записать «{path}»: {e}"))?;
    if p.exists() { let _ = fs::copy(&p, p.with_extension("docx.bak")); }
    fs::rename(&tmp, &p).map_err(|e| { let _ = fs::remove_file(&tmp); format!("Не удалось заменить «{path}»: {e}") })
}

/// Crash-recovery copy in the per-user app data directory
#[tauri::command]
fn autosave(app: tauri::AppHandle, name: String, data: Vec<u8>) -> Result<String, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("autosave");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let safe: String = name.chars().map(|c| if c.is_alphanumeric() || c == '-' || c == '_' || c == '.' || c == ' ' { c } else { '_' }).collect();
    let f = dir.join(format!("{safe}.autosave.docx"));
    fs::write(&f, data).map_err(|e| e.to_string())?;
    Ok(f.to_string_lossy().into_owned())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![inspect_docx, read_file, write_file, autosave])
        .run(tauri::generate_context!())
        .expect("ошибка запуска AuraWord");
}
