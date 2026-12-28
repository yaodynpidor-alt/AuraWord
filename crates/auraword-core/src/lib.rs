//! AuraWord core (Rust). Responsibilities implemented here:
//!  * safe opening of untrusted OPC/DOCX packages (Zip Slip, Zip Bomb, entry-count and size limits)
//!  * structural report: what the package contains and which parts are preserved / need attention
//!
//! The editor model itself is still the TypeScript/DOM model (see docs/AURAWORD_ARCHITECTURE.md, "Migration status").
pub mod fileio;
use serde::Serialize;
use std::io::{Cursor, Read};

pub const MAX_ENTRIES: usize = 20_000;
pub const MAX_TOTAL_UNCOMPRESSED: u64 = 1 << 30; // 1 GiB
pub const MAX_ENTRY_UNCOMPRESSED: u64 = 256 << 20; // 256 MiB
pub const MAX_RATIO: u64 = 300; // uncompressed / compressed

#[derive(Debug, Serialize, PartialEq, Eq)]
pub enum CoreError {
    NotAZip(String),
    ZipSlip(String),
    ZipBomb(String),
    TooManyEntries(usize),
    MissingPart(&'static str),
}
impl std::fmt::Display for CoreError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            CoreError::NotAZip(e) => write!(f, "Файл не является пакетом DOCX (ZIP): {e}"),
            CoreError::ZipSlip(n) => write!(f, "Небезопасный путь внутри архива отклонён: {n}"),
            CoreError::ZipBomb(n) => write!(f, "Подозрение на ZIP-бомбу ({n}): файл отклонён"),
            CoreError::TooManyEntries(n) => write!(f, "Слишком много частей в пакете: {n}"),
            CoreError::MissingPart(p) => write!(f, "В пакете отсутствует обязательная часть {p}"),
        }
    }
}
impl std::error::Error for CoreError {}

#[derive(Debug, Default, Serialize)]
pub struct Report {
    pub parts: usize,
    pub uncompressed_bytes: u64,
    pub paragraphs: usize,
    pub tables: usize,
    pub shapes: usize,
    pub groups: usize,
    pub smartart: usize,
    pub equations: usize,
    pub charts: usize,
    pub images: usize,
    pub sections: usize,
    pub comments: bool,
    pub tracked_changes: usize,
    pub alt_chunks: usize,
    pub has_macros: bool,
    pub external_links: usize,
    pub warnings: Vec<String>,
}

/// A name is safe when it is relative, has no `..` component, no backslash, no drive letter and no NUL.
pub fn is_safe_entry_name(name: &str) -> bool {
    if name.is_empty() || name.starts_with('/') || name.contains('\\') || name.contains('\0') {
        return false;
    }
    let b = name.as_bytes();
    if b.len() > 1 && b[1] == b':' {
        return false;
    }
    !name.split('/').any(|c| c == "..")
}

fn count(hay: &str, needle: &str) -> usize {
    hay.matches(needle).count()
}

pub fn inspect_docx(bytes: &[u8]) -> Result<Report, CoreError> {
    let mut zip =
        zip::ZipArchive::new(Cursor::new(bytes)).map_err(|e| CoreError::NotAZip(e.to_string()))?;
    if zip.len() > MAX_ENTRIES {
        return Err(CoreError::TooManyEntries(zip.len()));
    }
    let mut r = Report {
        parts: zip.len(),
        ..Default::default()
    };
    let (mut has_ct, mut has_rels, mut has_doc) = (false, false, false);
    let mut total: u64 = 0;
    for i in 0..zip.len() {
        let mut f = zip
            .by_index(i)
            .map_err(|e| CoreError::NotAZip(e.to_string()))?;
        let name = f.name().to_string();
        if !is_safe_entry_name(&name) {
            return Err(CoreError::ZipSlip(name));
        }
        let (size, csize) = (f.size(), f.compressed_size().max(1));
        if size > MAX_ENTRY_UNCOMPRESSED || (size > 1 << 20 && size / csize > MAX_RATIO) {
            return Err(CoreError::ZipBomb(name));
        }
        total = total.saturating_add(size);
        if total > MAX_TOTAL_UNCOMPRESSED {
            return Err(CoreError::ZipBomb("общий размер".into()));
        }
        match name.as_str() {
            "[Content_Types].xml" => has_ct = true,
            "_rels/.rels" => has_rels = true,
            "word/document.xml" => has_doc = true,
            _ => {}
        }
        let lower = name.to_ascii_lowercase();
        if lower.contains("vbaproject") {
            r.has_macros = true;
        }
        if lower.starts_with("word/media/") {
            r.images += 1;
        }
        if lower.starts_with("word/charts/chart") && lower.ends_with(".xml") {
            r.charts += 1;
        }
        if lower.starts_with("word/diagrams/data") {
            r.smartart += 1;
        }
        if lower == "word/comments.xml" {
            r.comments = true;
        }
        if lower == "word/document.xml" || lower.ends_with(".rels") {
            // bounded read: never trust the declared size
            let mut s = String::new();
            f.by_ref()
                .take(MAX_ENTRY_UNCOMPRESSED)
                .read_to_string(&mut s)
                .ok();
            if lower == "word/document.xml" {
                r.paragraphs = count(&s, "<w:p>") + count(&s, "<w:p ") + count(&s, "<w:p/>");
                r.tables = count(&s, "<w:tbl>");
                r.shapes = count(&s, "<wps:wsp>") + count(&s, "<wps:wsp ");
                r.groups = count(&s, "<wpg:wgp");
                r.equations = count(&s, "<m:oMath>") + count(&s, "<m:oMath ");
                r.sections = count(&s, "<w:sectPr");
                r.tracked_changes = count(&s, "<w:ins ") + count(&s, "<w:del ");
                r.alt_chunks = count(&s, "<w:altChunk");
            } else {
                r.external_links += count(&s, "TargetMode=\"External\"");
            }
        }
    }
    if !has_ct {
        return Err(CoreError::MissingPart("[Content_Types].xml"));
    }
    if !has_rels {
        return Err(CoreError::MissingPart("_rels/.rels"));
    }
    if !has_doc {
        return Err(CoreError::MissingPart("word/document.xml"));
    }
    r.uncompressed_bytes = total;
    if r.has_macros {
        r.warnings.push("Документ содержит макросы (VBA). AuraWord никогда не выполняет макросы; часть vbaProject.bin сохраняется без изменений только в режиме «сохранить как есть».".into());
    }
    if r.alt_chunks > 0 {
        r.warnings.push("Документ содержит altChunk (встроенный HTML/MHT): содержимое будет импортировано приближённо.".into());
    }
    if r.external_links > 0 {
        r.warnings.push(format!(
            "Внешних ссылок: {} — AuraWord не загружает внешние ресурсы автоматически.",
            r.external_links
        ));
    }
    Ok(r)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    fn make(entries: &[(&str, &[u8])]) -> Vec<u8> {
        let mut w = zip::ZipWriter::new(Cursor::new(Vec::new()));
        let o = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);
        for (n, d) in entries {
            w.start_file(*n, o).unwrap();
            w.write_all(d).unwrap();
        }
        w.finish().unwrap().into_inner()
    }
    const DOC: &[u8] = br#"<w:document><w:body><w:p/><w:p><w:r><w:drawing><wp:anchor><a:graphic><a:graphicData><wps:wsp></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r><m:oMath></m:oMath></w:p><w:sectPr/></w:body></w:document>"#;
    fn good() -> Vec<u8> {
        make(&[
            ("[Content_Types].xml", b"<Types/>"),
            ("_rels/.rels", b"<Relationships/>"),
            ("word/document.xml", DOC),
            ("word/diagrams/data1.xml", b"x"),
            ("word/media/image1.png", b"png"),
        ])
    }
    #[test]
    fn reads_structure() {
        let r = inspect_docx(&good()).unwrap();
        assert_eq!(
            (r.shapes, r.equations, r.smartart, r.images, r.sections),
            (1, 1, 1, 1, 1)
        );
        assert!(r.paragraphs >= 2);
    }
    #[test]
    fn rejects_zip_slip() {
        let z = make(&[("[Content_Types].xml", b"x"), ("../evil.txt", b"x")]);
        assert!(matches!(inspect_docx(&z), Err(CoreError::ZipSlip(_))));
    }
    #[test]
    fn rejects_absolute_and_backslash() {
        assert!(!is_safe_entry_name("/etc/passwd"));
        assert!(!is_safe_entry_name("a\\b"));
        assert!(!is_safe_entry_name("C:/x"));
        assert!(is_safe_entry_name("word/media/a.png"));
    }
    #[test]
    fn rejects_zip_bomb() {
        let big = vec![0u8; 8 << 20];
        let z = make(&[("[Content_Types].xml", b"x"), ("word/bomb.bin", &big)]);
        assert!(matches!(inspect_docx(&z), Err(CoreError::ZipBomb(_))));
    }
    #[test]
    fn requires_parts() {
        let z = make(&[("[Content_Types].xml", b"x")]);
        assert_eq!(
            inspect_docx(&z).unwrap_err(),
            CoreError::MissingPart("_rels/.rels")
        );
    }
    #[test]
    fn not_a_zip() {
        assert!(matches!(inspect_docx(b"hello"), Err(CoreError::NotAZip(_))));
    }
    #[test]
    fn macros_warn_not_execute() {
        let z = make(&[
            ("[Content_Types].xml", b"x"),
            ("_rels/.rels", b"x"),
            ("word/document.xml", DOC),
            ("word/vbaProject.bin", b"x"),
        ]);
        let r = inspect_docx(&z).unwrap();
        assert!(r.has_macros && !r.warnings.is_empty());
    }
}
