//! AuraWord core (Rust). Responsibilities implemented here:
//!  * safe opening of untrusted OPC/DOCX packages (Zip Slip, Zip Bomb, duplicate entries, entry-count and size limits)
//!  * namespace-aware XML structural analysis of `[Content_Types].xml`, `.rels`, and `word/document.xml`
//!  * structural report: what the package contains and which parts are preserved / need attention
//!
//! The editor DOM synchronizes with the canonical Rust model (`model.rs`) and pagination engine (`layout.rs`).
pub mod fileio;
pub mod layout;
pub mod model;
use quick_xml::events::{BytesStart, Event};
use quick_xml::name::ResolveResult;
use quick_xml::reader::NsReader;
use quick_xml::XmlVersion;
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::io::{Cursor, Read};

pub const MAX_ENTRIES: usize = 20_000;
pub const MAX_TOTAL_UNCOMPRESSED: u64 = 1 << 30; // 1 GiB
pub const MAX_ENTRY_UNCOMPRESSED: u64 = 256 << 20; // 256 MiB
pub const MAX_RATIO: u64 = 300; // uncompressed / compressed

const NS_W: &str = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const NS_W_STRICT: &str = "http://purl.oclc.org/ooxml/wordprocessingml/main";
const NS_WPS: &str = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape";
const NS_WPG: &str = "http://schemas.microsoft.com/office/word/2010/wordprocessingGroup";
const NS_M: &str = "http://schemas.openxmlformats.org/officeDocument/2006/math";
const NS_M_STRICT: &str = "http://purl.oclc.org/ooxml/officeDocument/math";
const NS_RELS: &str = "http://schemas.openxmlformats.org/package/2006/relationships";
const NS_CT: &str = "http://schemas.openxmlformats.org/package/2006/content-types";
const REL_OFFICE_DOC: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument";
const REL_OFFICE_DOC_STRICT: &str =
    "http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument";

#[derive(Debug, Serialize, PartialEq, Eq)]
pub enum CoreError {
    NotAZip(String),
    ZipSlip(String),
    ZipBomb(String),
    TooManyEntries(usize),
    DuplicateEntry(String),
    MissingPart(&'static str),
    InvalidUtf8(String),
    MalformedXml(String),
    InvalidRelationship(String),
    MissingRelationshipTarget(String),
    InvalidContentTypes(String),
    MissingContentType(String),
}
impl std::fmt::Display for CoreError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            CoreError::NotAZip(e) => write!(f, "Файл не является пакетом DOCX (ZIP): {e}"),
            CoreError::ZipSlip(n) => write!(f, "Небезопасный путь внутри архива отклонён: {n}"),
            CoreError::ZipBomb(n) => write!(f, "Подозрение на ZIP-бомбу ({n}): файл отклонён"),
            CoreError::TooManyEntries(n) => write!(f, "Слишком много частей в пакете: {n}"),
            CoreError::DuplicateEntry(n) => write!(f, "Дублирующееся имя части в пакете: {n}"),
            CoreError::MissingPart(p) => write!(f, "В пакете отсутствует обязательная часть {p}"),
            CoreError::InvalidUtf8(p) => write!(f, "Недопустимая кодировка UTF-8 в XML-части: {p}"),
            CoreError::MalformedXml(e) => write!(f, "Повреждённый XML в пакете DOCX: {e}"),
            CoreError::InvalidRelationship(e) => {
                write!(f, "Некорректная связь (relationship): {e}")
            }
            CoreError::MissingRelationshipTarget(e) => {
                write!(f, "Отсутствует целевая часть для связи: {e}")
            }
            CoreError::InvalidContentTypes(e) => {
                write!(f, "Некорректный [Content_Types].xml: {e}")
            }
            CoreError::MissingContentType(p) => {
                write!(f, "Отсутствует Content-Type для части: {p}")
            }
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

/// Exact ratio check without integer-division truncation.
fn exceeds_compression_ratio(uncompressed: u64, compressed: u64) -> bool {
    if uncompressed <= (1 << 20) {
        return false;
    }
    let c = compressed.max(1) as u128;
    (uncompressed as u128) > c.saturating_mul(MAX_RATIO as u128)
}

fn is_w_ns(ns: &str) -> bool {
    ns == NS_W || ns == NS_W_STRICT
}

fn is_m_ns(ns: &str) -> bool {
    ns == NS_M || ns == NS_M_STRICT
}

fn read_part_utf8<R: Read>(part: &str, reader: R, max_bytes: u64) -> Result<String, CoreError> {
    let mut raw = Vec::new();
    reader
        .take(max_bytes.saturating_add(1))
        .read_to_end(&mut raw)
        .map_err(|e| CoreError::NotAZip(format!("{part}: {e}")))?;
    if raw.len() as u64 > max_bytes {
        return Err(CoreError::ZipBomb(part.to_string()));
    }
    String::from_utf8(raw).map_err(|_| CoreError::InvalidUtf8(part.to_string()))
}

fn get_attr(e: &BytesStart<'_>, wanted: &str, part: &str) -> Result<Option<String>, CoreError> {
    for attr_res in e.attributes() {
        let attr = attr_res.map_err(|err| CoreError::MalformedXml(format!("{part}: {err}")))?;
        if attr.key.local_name().as_ref() == wanted {
            let val = attr
                .normalized_value(XmlVersion::Implicit1_0)
                .map_err(|err| CoreError::MalformedXml(format!("{part}: {err}")))?;
            return Ok(Some(val.into_owned()));
        }
    }
    Ok(None)
}

/// Owner directory of an OPC relationships part (e.g. `word/_rels/document.xml.rels` -> `word/`, `_rels/.rels` -> ``).
fn rels_owner_dir(rels_part: &str) -> &str {
    if rels_part == "_rels/.rels" {
        return "";
    }
    if let Some(idx) = rels_part.rfind("/_rels/") {
        return &rels_part[..idx];
    }
    ""
}

/// Resolve an internal OPC relationship Target relative to its owning part directory, rejecting traversal above root.
fn resolve_opc_target(rels_part: &str, target: &str) -> Result<String, CoreError> {
    if target.is_empty() || target.contains('\\') || target.contains('\0') {
        return Err(CoreError::ZipSlip(format!("{rels_part} -> {target}")));
    }
    let clean = target.split('#').next().unwrap_or("");
    if clean.is_empty() {
        return Err(CoreError::InvalidRelationship(format!(
            "{rels_part}: пустой Target «{target}»"
        )));
    }
    let b = clean.as_bytes();
    if b.len() > 1 && b[1] == b':' {
        return Err(CoreError::ZipSlip(format!("{rels_part} -> {target}")));
    }
    let mut stack: Vec<&str> = Vec::new();
    if !clean.starts_with('/') {
        let base = rels_owner_dir(rels_part);
        if !base.is_empty() {
            for seg in base.split('/') {
                if !seg.is_empty() {
                    stack.push(seg);
                }
            }
        }
    }
    for seg in clean.split('/') {
        if seg.is_empty() || seg == "." {
            continue;
        }
        if seg == ".." {
            if stack.pop().is_none() {
                return Err(CoreError::ZipSlip(format!("{rels_part} -> {target}")));
            }
        } else {
            stack.push(seg);
        }
    }
    if stack.is_empty() {
        return Err(CoreError::InvalidRelationship(format!(
            "{rels_part}: Target указывает на корень пакета"
        )));
    }
    Ok(stack.join("/"))
}

struct ContentTypes {
    defaults: HashMap<String, String>,
    overrides: HashMap<String, String>,
}

impl ContentTypes {
    fn has_type_for(&self, part: &str) -> bool {
        let normalized = part.trim_start_matches('/');
        if self.overrides.contains_key(normalized) {
            return true;
        }
        if let Some(dot) = normalized.rfind('.') {
            let ext = normalized[dot + 1..].to_ascii_lowercase();
            if self.defaults.contains_key(&ext) {
                return true;
            }
        }
        false
    }
}

fn parse_content_types(xml: &str) -> Result<ContentTypes, CoreError> {
    let mut reader = NsReader::from_str(xml);
    let mut defaults = HashMap::new();
    let mut overrides = HashMap::new();
    let mut saw_root = false;

    loop {
        match reader.read_resolved_event() {
            Ok((ns, Event::Start(e))) | Ok((ns, Event::Empty(e))) => {
                let ns_uri = match ns {
                    ResolveResult::Bound(n) => n.as_ref().to_string(),
                    _ => String::new(),
                };
                if ns_uri != NS_CT {
                    continue;
                }
                match e.local_name().as_ref() {
                    "Types" => saw_root = true,
                    "Default" => {
                        let ext = get_attr(&e, "Extension", "[Content_Types].xml")?.ok_or_else(
                            || {
                                CoreError::InvalidContentTypes(
                                    "элемент Default без атрибута Extension".into(),
                                )
                            },
                        )?;
                        let ct = get_attr(&e, "ContentType", "[Content_Types].xml")?.ok_or_else(
                            || {
                                CoreError::InvalidContentTypes(
                                    "элемент Default без атрибута ContentType".into(),
                                )
                            },
                        )?;
                        if ext.is_empty() || ct.is_empty() {
                            return Err(CoreError::InvalidContentTypes(
                                "пустой Extension или ContentType в Default".into(),
                            ));
                        }
                        defaults.insert(ext.to_ascii_lowercase(), ct);
                    }
                    "Override" => {
                        let pn = get_attr(&e, "PartName", "[Content_Types].xml")?.ok_or_else(
                            || {
                                CoreError::InvalidContentTypes(
                                    "элемент Override без атрибута PartName".into(),
                                )
                            },
                        )?;
                        let ct = get_attr(&e, "ContentType", "[Content_Types].xml")?.ok_or_else(
                            || {
                                CoreError::InvalidContentTypes(
                                    "элемент Override без атрибута ContentType".into(),
                                )
                            },
                        )?;
                        let norm = pn.trim_start_matches('/');
                        if norm.is_empty() || !is_safe_entry_name(norm) || ct.is_empty() {
                            return Err(CoreError::InvalidContentTypes(format!(
                                "некорректный Override PartName=«{pn}»"
                            )));
                        }
                        overrides.insert(norm.to_string(), ct);
                    }
                    _ => {}
                }
            }
            Ok((_, Event::Eof)) => break,
            Err(e) => return Err(CoreError::MalformedXml(format!("[Content_Types].xml: {e}"))),
            _ => {}
        }
    }

    if !saw_root {
        return Err(CoreError::InvalidContentTypes(
            "отсутствует корневой элемент Types в пространстве имён content-types".into(),
        ));
    }
    Ok(ContentTypes {
        defaults,
        overrides,
    })
}

struct RelSummary {
    external_links: usize,
    has_office_doc: bool,
    internal_targets: Vec<String>,
}

fn parse_relationships(part: &str, xml: &str) -> Result<RelSummary, CoreError> {
    let mut reader = NsReader::from_str(xml);
    let mut saw_root = false;
    let mut external_links = 0usize;
    let mut has_office_doc = false;
    let mut internal_targets = Vec::new();

    loop {
        match reader.read_resolved_event() {
            Ok((ns, Event::Start(e))) | Ok((ns, Event::Empty(e))) => {
                let ns_uri = match ns {
                    ResolveResult::Bound(n) => n.as_ref().to_string(),
                    _ => String::new(),
                };
                if ns_uri != NS_RELS {
                    continue;
                }
                match e.local_name().as_ref() {
                    "Relationships" => saw_root = true,
                    "Relationship" => {
                        let id = get_attr(&e, "Id", part)?.ok_or_else(|| {
                            CoreError::InvalidRelationship(format!(
                                "{part}: отсутствует атрибут Id"
                            ))
                        })?;
                        if id.is_empty() {
                            return Err(CoreError::InvalidRelationship(format!(
                                "{part}: пустой атрибут Id"
                            )));
                        }
                        let rtype = get_attr(&e, "Type", part)?.ok_or_else(|| {
                            CoreError::InvalidRelationship(format!(
                                "{part}: отсутствует атрибут Type (Id={id})"
                            ))
                        })?;
                        let target = get_attr(&e, "Target", part)?.ok_or_else(|| {
                            CoreError::InvalidRelationship(format!(
                                "{part}: отсутствует атрибут Target (Id={id})"
                            ))
                        })?;
                        let mode = get_attr(&e, "TargetMode", part)?;
                        let is_external = match mode.as_deref() {
                            None | Some("Internal") => false,
                            Some("External") => true,
                            Some(other) => {
                                return Err(CoreError::InvalidRelationship(format!(
                                    "{part}: неизвестный TargetMode=«{other}» (Id={id})"
                                )));
                            }
                        };
                        if rtype == REL_OFFICE_DOC || rtype == REL_OFFICE_DOC_STRICT {
                            has_office_doc = true;
                        }
                        if is_external {
                            external_links += 1;
                        } else {
                            let resolved = resolve_opc_target(part, &target)?;
                            internal_targets.push(resolved);
                        }
                    }
                    _ => {}
                }
            }
            Ok((_, Event::Eof)) => break,
            Err(e) => return Err(CoreError::MalformedXml(format!("{part}: {e}"))),
            _ => {}
        }
    }

    if !saw_root {
        return Err(CoreError::InvalidRelationship(format!(
            "{part}: отсутствует корневой элемент Relationships в пространстве имён OPC"
        )));
    }
    Ok(RelSummary {
        external_links,
        has_office_doc,
        internal_targets,
    })
}

fn parse_document_xml(xml: &str, report: &mut Report) -> Result<(), CoreError> {
    let mut reader = NsReader::from_str(xml);
    let mut saw_root = false;

    loop {
        match reader.read_resolved_event() {
            Ok((ns, Event::Start(e))) | Ok((ns, Event::Empty(e))) => {
                let ns_uri = match ns {
                    ResolveResult::Bound(n) => n.as_ref().to_string(),
                    _ => String::new(),
                };
                let local = e.local_name();
                match local.as_ref() {
                    "document" if is_w_ns(&ns_uri) => saw_root = true,
                    "p" if is_w_ns(&ns_uri) => report.paragraphs += 1,
                    "tbl" if is_w_ns(&ns_uri) => report.tables += 1,
                    "sectPr" if is_w_ns(&ns_uri) => report.sections += 1,
                    "ins" | "del" if is_w_ns(&ns_uri) => report.tracked_changes += 1,
                    "altChunk" if is_w_ns(&ns_uri) => report.alt_chunks += 1,
                    "wsp" if ns_uri == NS_WPS => report.shapes += 1,
                    "wgp" if ns_uri == NS_WPG => report.groups += 1,
                    "oMath" if is_m_ns(&ns_uri) => report.equations += 1,
                    _ => {}
                }
            }
            Ok((_, Event::Eof)) => break,
            Err(e) => return Err(CoreError::MalformedXml(format!("word/document.xml: {e}"))),
            _ => {}
        }
    }

    if !saw_root {
        return Err(CoreError::MalformedXml(
            "word/document.xml: отсутствует корневой элемент document в пространстве имён WordprocessingML".into(),
        ));
    }
    Ok(())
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
    let mut seen_names: HashSet<String> = HashSet::with_capacity(zip.len());
    let mut ct_xml: Option<String> = None;
    let mut root_rels_xml: Option<String> = None;
    let mut doc_xml: Option<String> = None;
    let mut other_rels: Vec<(String, String)> = Vec::new();
    let mut total: u64 = 0;

    for i in 0..zip.len() {
        let mut f = zip
            .by_index(i)
            .map_err(|e| CoreError::NotAZip(e.to_string()))?;
        let name = f.name().to_string();
        if !is_safe_entry_name(&name) {
            return Err(CoreError::ZipSlip(name));
        }
        if !seen_names.insert(name.clone()) {
            return Err(CoreError::DuplicateEntry(name));
        }
        let (size, csize) = (f.size(), f.compressed_size());
        if size > MAX_ENTRY_UNCOMPRESSED || exceeds_compression_ratio(size, csize) {
            return Err(CoreError::ZipBomb(name));
        }
        total = total.saturating_add(size);
        if total > MAX_TOTAL_UNCOMPRESSED {
            return Err(CoreError::ZipBomb("общий размер".into()));
        }

        let lower = name.to_ascii_lowercase();
        if lower.contains("vbaproject") {
            r.has_macros = true;
        }
        if lower.starts_with("word/media/") && !lower.ends_with('/') {
            r.images += 1;
        }
        if lower.starts_with("word/charts/chart") && lower.ends_with(".xml") {
            r.charts += 1;
        }
        if lower.starts_with("word/diagrams/data") && lower.ends_with(".xml") {
            r.smartart += 1;
        }
        if lower == "word/comments.xml" {
            r.comments = true;
        }

        if name == "[Content_Types].xml" {
            ct_xml = Some(read_part_utf8(&name, f.by_ref(), MAX_ENTRY_UNCOMPRESSED)?);
        } else if name == "_rels/.rels" {
            root_rels_xml = Some(read_part_utf8(&name, f.by_ref(), MAX_ENTRY_UNCOMPRESSED)?);
        } else if name == "word/document.xml" {
            doc_xml = Some(read_part_utf8(&name, f.by_ref(), MAX_ENTRY_UNCOMPRESSED)?);
        } else if lower.ends_with(".rels") {
            let xml = read_part_utf8(&name, f.by_ref(), MAX_ENTRY_UNCOMPRESSED)?;
            other_rels.push((name, xml));
        }
    }

    let ct_raw = ct_xml.ok_or(CoreError::MissingPart("[Content_Types].xml"))?;
    let root_rels_raw = root_rels_xml.ok_or(CoreError::MissingPart("_rels/.rels"))?;
    let doc_raw = doc_xml.ok_or(CoreError::MissingPart("word/document.xml"))?;

    let ct = parse_content_types(&ct_raw)?;
    if !ct.has_type_for("word/document.xml") {
        return Err(CoreError::MissingContentType("word/document.xml".into()));
    }
    if !ct.has_type_for("_rels/.rels") {
        return Err(CoreError::MissingContentType("_rels/.rels".into()));
    }
    for (part, _) in &other_rels {
        if !ct.has_type_for(part) {
            return Err(CoreError::MissingContentType(part.clone()));
        }
    }
    for override_part in ct.overrides.keys() {
        if !seen_names.contains(override_part) {
            r.warnings.push(format!(
                "[Content_Types].xml Override указывает на отсутствующую часть: {override_part}"
            ));
        }
    }

    let root_rels = parse_relationships("_rels/.rels", &root_rels_raw)?;
    if !root_rels.has_office_doc {
        return Err(CoreError::InvalidRelationship(
            "_rels/.rels: отсутствует обязательная связь officeDocument".into(),
        ));
    }
    r.external_links += root_rels.external_links;
    for tgt in root_rels.internal_targets {
        if !seen_names.contains(&tgt) {
            return Err(CoreError::MissingRelationshipTarget(format!(
                "_rels/.rels -> {tgt}"
            )));
        }
    }
    for (part, xml) in &other_rels {
        let summary = parse_relationships(part, xml)?;
        r.external_links += summary.external_links;
        for tgt in summary.internal_targets {
            if !seen_names.contains(&tgt) {
                return Err(CoreError::MissingRelationshipTarget(format!(
                    "{part} -> {tgt}"
                )));
            }
        }
    }

    parse_document_xml(&doc_raw, &mut r)?;
    r.uncompressed_bytes = total;

    if r.has_macros {
        r.warnings.push(
            "Документ содержит макросы (VBA). AuraWord никогда не выполняет макросы; часть vbaProject.bin сохраняется без изменений только в режиме «сохранить как есть».".into(),
        );
    }
    if r.alt_chunks > 0 {
        r.warnings.push(
            "Документ содержит altChunk (встроенный HTML/MHT): содержимое будет импортировано приближённо.".into(),
        );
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
    const CT: &[u8] = br#"<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>"#;
    const ROOT_RELS: &[u8] = br#"<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>"#;
    const DOC: &[u8] = br#"<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><w:body><w:p/><w:p><w:r><w:drawing><wp:anchor><a:graphic><a:graphicData><wps:wsp/></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r><m:oMath/></w:p><w:tbl><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl><w:sectPr/></w:body></w:document>"#;
    fn good() -> Vec<u8> {
        make(&[
            ("[Content_Types].xml", CT),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", DOC),
            ("word/diagrams/data1.xml", b"<dgm/>"),
            ("word/media/image1.png", b"png"),
        ])
    }
    #[test]
    fn reads_structure() {
        let r = inspect_docx(&good()).unwrap();
        assert_eq!(
            (r.shapes, r.equations, r.smartart, r.images, r.sections, r.tables),
            (1, 1, 1, 1, 1, 1)
        );
        assert_eq!(r.paragraphs, 3);
    }
    #[test]
    fn parses_alternative_xml_prefixes() {
        let alt_doc = br#"<x:document xmlns:x="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mathx="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:sh="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:gr="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup"><x:body><x:p/><x:tbl><x:tr><x:tc><x:p/></x:tc></x:tr></x:tbl><x:ins x:id="1"/><x:del x:id="2"/><x:altChunk r:id="r1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><sh:wsp/><gr:wgp/><mathx:oMath/><x:sectPr/></x:body></x:document>"#;
        let z = make(&[
            ("[Content_Types].xml", CT),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", alt_doc),
        ]);
        let r = inspect_docx(&z).unwrap();
        assert_eq!(
            (
                r.paragraphs,
                r.tables,
                r.shapes,
                r.groups,
                r.equations,
                r.sections,
                r.tracked_changes,
                r.alt_chunks
            ),
            (2, 1, 1, 1, 1, 1, 2, 1)
        );
    }
    #[test]
    fn parses_default_namespace_and_ignores_wrong_namespace() {
        let doc = br#"<document xmlns="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><body><p/><p xmlns="http://example.com/fake"/><tbl/></body></document>"#;
        let z = make(&[
            ("[Content_Types].xml", CT),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", doc),
        ]);
        let r = inspect_docx(&z).unwrap();
        assert_eq!((r.paragraphs, r.tables), (1, 1));
    }
    #[test]
    fn rejects_malformed_xml() {
        let bad = br#"<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p></w:body></w:document>"#;
        let z = make(&[
            ("[Content_Types].xml", CT),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", bad),
        ]);
        assert!(matches!(inspect_docx(&z), Err(CoreError::MalformedXml(_))));
    }
    #[test]
    fn rejects_invalid_utf8_in_xml() {
        let z = make(&[
            ("[Content_Types].xml", CT),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", &[0xff, 0xfe, 0xfd]),
        ]);
        assert!(matches!(inspect_docx(&z), Err(CoreError::InvalidUtf8(_))));
    }
    #[test]
    fn handles_external_relationship_without_requiring_local_target() {
        let doc_rels = br#"<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.org/" TargetMode="External"/></Relationships>"#;
        let z = make(&[
            ("[Content_Types].xml", CT),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", DOC),
            ("word/_rels/document.xml.rels", doc_rels),
        ]);
        let r = inspect_docx(&z).unwrap();
        assert_eq!(r.external_links, 1);
    }
    #[test]
    fn rejects_missing_relationship_target() {
        let doc_rels = br#"<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>"#;
        let z = make(&[
            ("[Content_Types].xml", CT),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", DOC),
            ("word/_rels/document.xml.rels", doc_rels),
        ]);
        assert!(matches!(
            inspect_docx(&z),
            Err(CoreError::MissingRelationshipTarget(_))
        ));
    }
    #[test]
    fn rejects_relationship_target_escaping_root() {
        let doc_rels = br#"<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../../etc/passwd"/></Relationships>"#;
        let z = make(&[
            ("[Content_Types].xml", CT),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", DOC),
            ("word/_rels/document.xml.rels", doc_rels),
        ]);
        assert!(matches!(inspect_docx(&z), Err(CoreError::ZipSlip(_))));
    }
    #[test]
    fn rejects_missing_content_type() {
        let ct_missing_doc = br#"<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/></Types>"#;
        let z = make(&[
            ("[Content_Types].xml", ct_missing_doc),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", DOC),
        ]);
        assert!(matches!(
            inspect_docx(&z),
            Err(CoreError::MissingContentType(_))
        ));
    }
    #[test]
    fn rejects_duplicate_zip_entries() {
        let z = make(&[
            ("[Content_Types].xml", CT),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", DOC),
            ("word/document.xml", DOC),
        ]);
        assert!(matches!(inspect_docx(&z), Err(CoreError::DuplicateEntry(_))));
    }
    #[test]
    fn ratio_boundary_uses_exact_arithmetic() {
        let c = 10_000u64;
        assert!(!exceeds_compression_ratio(MAX_RATIO * c, c));
        assert!(exceeds_compression_ratio(MAX_RATIO * c + 1, c));
    }
    #[test]
    fn rejects_oversized_entry() {
        let z = make(&[
            ("[Content_Types].xml", CT),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", DOC),
        ]);
        let mut cursor = Cursor::new(z);
        let mut archive = zip::ZipArchive::new(&mut cursor).unwrap();
        let f = archive.by_name("word/document.xml").unwrap();
        assert!(matches!(
            read_part_utf8("word/document.xml", f, 8),
            Err(CoreError::ZipBomb(_))
        ));
    }
    #[test]
    fn rejects_zip_slip() {
        let z = make(&[("[Content_Types].xml", CT), ("../evil.txt", b"x")]);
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
        let z = make(&[("[Content_Types].xml", CT), ("word/bomb.bin", &big)]);
        assert!(matches!(inspect_docx(&z), Err(CoreError::ZipBomb(_))));
    }
    #[test]
    fn requires_parts() {
        let z = make(&[("[Content_Types].xml", CT)]);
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
            ("[Content_Types].xml", CT),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", DOC),
            ("word/vbaProject.bin", b"x"),
        ]);
        let r = inspect_docx(&z).unwrap();
        assert!(r.has_macros && !r.warnings.is_empty());
    }
}
