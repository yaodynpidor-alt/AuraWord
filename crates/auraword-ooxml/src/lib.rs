//! Office Open XML (DOCX) import/export for AuraWord.
//!
//! The importer maps WordprocessingML into the structured
//! [`auraword_model::Document`]; native objects (charts, SmartArt diagrams,
//! OMML equations, pictures) keep their raw XML so they round-trip exactly.
//! Parts the model does not semantically rebuild (theme, font table,
//! numbering, embedded objects, custom XML, ...) are preserved byte-for-byte
//! in `Document::preserved_parts` together with their relationships and
//! content types — nothing is silently dropped on save.

pub mod xml;
pub mod zip;

mod read;
mod write;

pub use read::read_docx;
pub use write::write_docx;

use std::fmt;

#[derive(Debug)]
pub enum OoxmlError {
    Zip(zip::ZipError),
    Xml(String),
    MissingPart(String),
    Invalid(String),
}

impl fmt::Display for OoxmlError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            OoxmlError::Zip(e) => write!(f, "zip: {}", e),
            OoxmlError::Xml(m) => write!(f, "xml: {}", m),
            OoxmlError::MissingPart(p) => write!(f, "missing part: {}", p),
            OoxmlError::Invalid(m) => write!(f, "invalid docx: {}", m),
        }
    }
}

impl std::error::Error for OoxmlError {}

impl From<zip::ZipError> for OoxmlError {
    fn from(e: zip::ZipError) -> OoxmlError {
        OoxmlError::Zip(e)
    }
}

impl From<xml::XmlError> for OoxmlError {
    fn from(e: xml::XmlError) -> OoxmlError {
        OoxmlError::Xml(e.to_string())
    }
}

/// Namespace URIs emitted on generated parts.
pub const NS_W: &str = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
pub const NS_R: &str = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
pub const NS_REL: &str = "http://schemas.openxmlformats.org/package/2006/relationships";
pub const NS_CT: &str = "http://schemas.openxmlformats.org/package/2006/content-types";
pub const NS_M: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/math";
pub const NS_A: &str = "http://schemas.openxmlformats.org/drawingml/2006/main";
pub const NS_WP: &str =
    "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
pub const NS_PIC: &str = "http://schemas.openxmlformats.org/drawingml/2006/picture";
pub const NS_C: &str = "http://schemas.openxmlformats.org/drawingml/2006/chart";
pub const NS_DGM: &str = "http://schemas.openxmlformats.org/drawingml/2006/diagram";

/// Relationship type URIs.
pub const REL_OFFICE_DOCUMENT: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument";
pub const REL_STYLES: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles";
pub const REL_SETTINGS: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings";
pub const REL_COMMENTS: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments";
pub const REL_FOOTNOTES: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes";
pub const REL_ENDNOTES: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/endnotes";
pub const REL_HEADER: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/header";
pub const REL_FOOTER: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer";
pub const REL_CHART: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart";
pub const REL_DIAGRAM_DATA: &str =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagramData";
pub const REL_CORE_PROPS: &str =
    "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties";

/// Content types for generated parts.
pub const CT_DOCUMENT: &str =
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml";
pub const CT_STYLES: &str =
    "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml";
pub const CT_SETTINGS: &str =
    "application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml";
pub const CT_COMMENTS: &str =
    "application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml";
pub const CT_FOOTNOTES: &str =
    "application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml";
pub const CT_ENDNOTES: &str =
    "application/vnd.openxmlformats-officedocument.wordprocessingml.endnotes+xml";
pub const CT_HEADER: &str =
    "application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml";
pub const CT_FOOTER: &str =
    "application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml";
pub const CT_CHART: &str =
    "application/vnd.openxmlformats-officedocument.drawingml.chart+xml";
pub const CT_DIAGRAM_DATA: &str =
    "application/vnd.openxmlformats-officedocument.drawingml.diagramData+xml";
pub const CT_CORE_PROPS: &str =
    "application/vnd.openxmlformats-officedocument.metadata.core-properties+xml";

/// Wrap a root element into a full XML part with declaration.
pub fn part_bytes(root: &xml::Element) -> Vec<u8> {
    let mut s = String::from("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n");
    s.push_str(&root.serialize());
    s.into_bytes()
}

/// Parse an XML fragment (zero or more top-level nodes) by wrapping it.
pub fn parse_fragment(fragment: &str) -> Result<Vec<xml::Node>, OoxmlError> {
    if fragment.trim().is_empty() {
        return Ok(Vec::new());
    }
    let wrapped = format!("<__aw_root__>{}</__aw_root__>", fragment);
    let root = xml::parse(&wrapped)?;
    Ok(root.children)
}

/// `w:val` attribute shorthand.
pub fn val_attr(el: &xml::Element) -> Option<&str> {
    el.attr("w:val").or_else(|| el.attr("val"))
}

/// Resolve a relationship target against the source part name.
/// Handles absolute (`/word/...`) and relative targets with `.`/`..`.
pub fn resolve_target(source_part: &str, target: &str) -> String {
    if target.starts_with('/') {
        return target.trim_start_matches('/').to_string();
    }
    if target.contains("://") {
        return target.to_string();
    }
    let base_dir = match source_part.rfind('/') {
        Some(i) => &source_part[..i + 1],
        None => "",
    };
    let joined = format!("{}{}", base_dir, target);
    let mut segs: Vec<&str> = Vec::new();
    for seg in joined.split('/') {
        match seg {
            "" | "." => {}
            ".." => {
                segs.pop();
            }
            s => segs.push(s),
        }
    }
    segs.join("/")
}

/// Find a descendant element by local name (depth-first).
pub fn find_descendant<'a>(el: &'a xml::Element, local: &str) -> Option<&'a xml::Element> {
    for child in el.element_children() {
        if child.local() == local {
            return Some(child);
        }
        if let Some(found) = find_descendant(child, local) {
            return Some(found);
        }
    }
    None
}

/// Collect all descendant elements with a local name.
pub fn find_all_descendants<'a>(
    el: &'a xml::Element,
    local: &str,
    out: &mut Vec<&'a xml::Element>,
) {
    for child in el.element_children() {
        if child.local() == local {
            out.push(child);
        }
        find_all_descendants(child, local, out);
    }
}
