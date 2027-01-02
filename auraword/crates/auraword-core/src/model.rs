//! Structured Rust Document Core model for AuraWord (AW-004).
//!
//! Defines the canonical serializable representation of a WordprocessingML-compatible
//! document (sections, pages, paragraphs, runs, styles, numbering, tables, images,
//! shapes, text boxes, SmartArt, charts, equations, hyperlinks, fields, headers/footers,
//! footnotes/endnotes, breaks, comments, and tracked revisions).
//!
//! Architecture boundary:
//!   * `auraword-core::model` is the single source of truth for Rust-side validation,
//!     transaction checks, deterministic signatures, and pagination (`layout.rs`).
//!   * During the incremental migration from the WebView contentEditable DOM, the
//!     TypeScript bridge (`src/pagination.ts`) builds a `Document` payload from the live
//!     editor state and invokes `validate_document_model` / `paginate_document` via Tauri IPC.

use serde::{Deserialize, Serialize};

pub const MODEL_SCHEMA_VERSION: u32 = 1;

/// Standard paper sizes in centimetres (portrait orientation).
pub fn preset_page_cm(name: &str) -> Option<(f64, f64)> {
    match name {
        "A4" => Some((21.0, 29.7)),
        "A3" => Some((29.7, 42.0)),
        "A5" => Some((14.8, 21.0)),
        "Letter" => Some((21.59, 27.94)),
        "Legal" => Some((21.59, 35.56)),
        _ => None,
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Document {
    #[serde(default = "default_schema_version")]
    pub schema_version: u32,
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub properties: DocProperties,
    #[serde(default)]
    pub styles: Vec<StyleDef>,
    #[serde(default)]
    pub numbering: Vec<NumberingDef>,
    #[serde(default)]
    pub sections: Vec<Section>,
    #[serde(default)]
    pub notes: Vec<Note>,
    #[serde(default)]
    pub comments: Vec<Comment>,
    #[serde(default)]
    pub revisions: Vec<RevisionMeta>,
    #[serde(default)]
    pub even_and_odd_headers: bool,
}

fn default_schema_version() -> u32 {
    MODEL_SCHEMA_VERSION
}

impl Default for Document {
    fn default() -> Self {
        Self {
            schema_version: MODEL_SCHEMA_VERSION,
            id: String::new(),
            title: "Новый документ".to_string(),
            properties: DocProperties::default(),
            styles: Vec::new(),
            numbering: Vec::new(),
            sections: vec![Section::default()],
            notes: Vec::new(),
            comments: Vec::new(),
            revisions: Vec::new(),
            even_and_odd_headers: false,
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct DocProperties {
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub subject: String,
    #[serde(default)]
    pub keywords: String,
    #[serde(default)]
    pub comments: String,
    #[serde(default)]
    pub category: String,
    #[serde(default)]
    pub company: String,
    #[serde(default)]
    pub created: Option<String>,
    #[serde(default)]
    pub modified: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum SectionBreakKind {
    #[default]
    NextPage,
    Continuous,
    EvenPage,
    OddPage,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Margins {
    /// Centimetres
    pub top: f64,
    pub right: f64,
    pub bottom: f64,
    pub left: f64,
    #[serde(default = "default_hf_cm")]
    pub header: f64,
    #[serde(default = "default_hf_cm")]
    pub footer: f64,
    #[serde(default)]
    pub gutter: f64,
}

fn default_hf_cm() -> f64 {
    1.25
}

impl Default for Margins {
    fn default() -> Self {
        Self {
            top: 2.0,
            right: 1.5,
            bottom: 2.0,
            left: 3.0,
            header: 1.25,
            footer: 1.25,
            gutter: 0.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PageGeometry {
    #[serde(default = "default_page_name")]
    pub size_name: String,
    /// Portrait width in cm (swapped with `height_cm` when `landscape == true`).
    pub width_cm: f64,
    /// Portrait height in cm.
    pub height_cm: f64,
    #[serde(default)]
    pub landscape: bool,
    #[serde(default)]
    pub margins: Margins,
    #[serde(default = "default_columns")]
    pub columns: u8,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub borders: bool,
    #[serde(default)]
    pub line_numbers: bool,
}

fn default_page_name() -> String {
    "A4".to_string()
}

fn default_columns() -> u8 {
    1
}

impl Default for PageGeometry {
    fn default() -> Self {
        Self {
            size_name: "A4".to_string(),
            width_cm: 21.0,
            height_cm: 29.7,
            landscape: false,
            margins: Margins::default(),
            columns: 1,
            color: None,
            borders: false,
            line_numbers: false,
        }
    }
}

impl PageGeometry {
    /// Physical width and height in CSS pixels (96 dpi = 96 / 2.54 px/cm), respecting orientation.
    pub fn physical_px(&self) -> (f64, f64) {
        const CM_TO_PX: f64 = 96.0 / 2.54;
        let w = self.width_cm.max(2.0);
        let h = self.height_cm.max(2.0);
        if self.landscape {
            (h * CM_TO_PX, w * CM_TO_PX)
        } else {
            (w * CM_TO_PX, h * CM_TO_PX)
        }
    }

    /// Usable body box `(width_px, height_px)` after subtracting margins and gutter.
    pub fn content_px(&self) -> (f64, f64) {
        const CM_TO_PX: f64 = 96.0 / 2.54;
        let (pw, ph) = self.physical_px();
        let cw = (pw
            - (self.margins.left.max(0.0)
                + self.margins.right.max(0.0)
                + self.margins.gutter.max(0.0))
                * CM_TO_PX)
            .max(24.0);
        let ch =
            (ph - (self.margins.top.max(0.0) + self.margins.bottom.max(0.0)) * CM_TO_PX).max(24.0);
        (cw, ch)
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct HeaderFooterSet {
    #[serde(default)]
    pub default_header: String,
    #[serde(default)]
    pub default_footer: String,
    #[serde(default)]
    pub first_header: Option<String>,
    #[serde(default)]
    pub first_footer: Option<String>,
    #[serde(default)]
    pub even_header: Option<String>,
    #[serde(default)]
    pub even_footer: Option<String>,
    #[serde(default)]
    pub title_pg: bool,
    #[serde(default = "default_true")]
    pub link_to_previous: bool,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Section {
    #[serde(default = "default_section_id")]
    pub id: String,
    #[serde(default)]
    pub break_kind: SectionBreakKind,
    #[serde(default)]
    pub page: PageGeometry,
    #[serde(default)]
    pub headers_footers: HeaderFooterSet,
    #[serde(default)]
    pub page_num_start: Option<u32>,
    #[serde(default)]
    pub blocks: Vec<Block>,
}

fn default_section_id() -> String {
    "sec-1".to_string()
}

impl Default for Section {
    fn default() -> Self {
        Self {
            id: default_section_id(),
            break_kind: SectionBreakKind::NextPage,
            page: PageGeometry::default(),
            headers_footers: HeaderFooterSet::default(),
            page_num_start: None,
            blocks: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Block {
    Paragraph(Paragraph),
    Table(Table),
    PageBreak,
    ColumnBreak,
    SectionBreak {
        #[serde(default)]
        break_kind: SectionBreakKind,
    },
    Image(ImageBlock),
    Shape(ShapeBlock),
    SmartArt(SmartArtBlock),
    Chart(ChartBlock),
    Equation(EquationBlock),
    Opaque(OpaqueBlock),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Paragraph {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub style_id: Option<String>,
    #[serde(default)]
    pub format: ParagraphFormat,
    #[serde(default)]
    pub runs: Vec<Run>,
    #[serde(default)]
    pub footnote_ids: Vec<String>,
    #[serde(default)]
    pub measured_height_px: Option<f64>,
    #[serde(default)]
    pub line_heights_px: Vec<f64>,
}

impl Default for Paragraph {
    fn default() -> Self {
        Self {
            id: String::new(),
            style_id: None,
            format: ParagraphFormat::default(),
            runs: Vec::new(),
            footnote_ids: Vec::new(),
            measured_height_px: None,
            line_heights_px: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ParagraphFormat {
    #[serde(default = "default_align")]
    pub align: String,
    #[serde(default = "default_true")]
    pub widow_control: bool,
    #[serde(default)]
    pub keep_with_next: bool,
    #[serde(default)]
    pub keep_lines: bool,
    #[serde(default)]
    pub page_break_before: bool,
    #[serde(default)]
    pub space_before_pt: f64,
    #[serde(default)]
    pub space_after_pt: f64,
    #[serde(default = "default_line_spacing")]
    pub line_spacing: f64,
    #[serde(default)]
    pub indent_left_cm: f64,
    #[serde(default)]
    pub indent_right_cm: f64,
    #[serde(default)]
    pub first_line_cm: f64,
    #[serde(default)]
    pub numbering: Option<NumberingRef>,
    #[serde(default)]
    pub heading_level: Option<u8>,
}

fn default_align() -> String {
    "left".to_string()
}

fn default_line_spacing() -> f64 {
    1.15
}

impl Default for ParagraphFormat {
    fn default() -> Self {
        Self {
            align: default_align(),
            widow_control: true,
            keep_with_next: false,
            keep_lines: false,
            page_break_before: false,
            space_before_pt: 0.0,
            space_after_pt: 8.0,
            line_spacing: 1.15,
            indent_left_cm: 0.0,
            indent_right_cm: 0.0,
            first_line_cm: 0.0,
            numbering: None,
            heading_level: None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NumberingRef {
    pub num_id: u32,
    pub level: u8,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Run {
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub format: RunFormat,
    #[serde(default)]
    pub hyperlink: Option<String>,
    #[serde(default)]
    pub field: Option<FieldRef>,
    #[serde(default)]
    pub comment_ids: Vec<String>,
    #[serde(default)]
    pub revision_id: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct RunFormat {
    #[serde(default)]
    pub bold: bool,
    #[serde(default)]
    pub italic: bool,
    #[serde(default)]
    pub underline: Option<String>,
    #[serde(default)]
    pub strike: bool,
    #[serde(default)]
    pub superscript: bool,
    #[serde(default)]
    pub subscript: bool,
    #[serde(default)]
    pub font_family: Option<String>,
    #[serde(default)]
    pub font_size_pt: Option<f64>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub highlight: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FieldRef {
    pub kind: String,
    #[serde(default)]
    pub switch: Option<String>,
    #[serde(default)]
    pub cached: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Table {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub rows: Vec<TableRow>,
    #[serde(default)]
    pub style_id: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct TableRow {
    #[serde(default)]
    pub height_px: f64,
    #[serde(default)]
    pub cant_split: bool,
    #[serde(default)]
    pub is_header: bool,
    #[serde(default)]
    pub cells: Vec<TableCell>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct TableCell {
    #[serde(default = "default_span")]
    pub col_span: u32,
    #[serde(default = "default_span")]
    pub row_span: u32,
    #[serde(default)]
    pub width_px: Option<f64>,
    #[serde(default)]
    pub text: String,
}

fn default_span() -> u32 {
    1
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct ImageBlock {
    #[serde(default)]
    pub id: String,
    pub width_px: f64,
    pub height_px: f64,
    #[serde(default)]
    pub alt: String,
    #[serde(default)]
    pub wrap: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct ShapeBlock {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub preset: String,
    pub width_px: f64,
    pub height_px: f64,
    #[serde(default)]
    pub is_textbox: bool,
    #[serde(default)]
    pub text: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct SmartArtBlock {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub layout_id: String,
    pub width_px: f64,
    pub height_px: f64,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct ChartBlock {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub chart_type: String,
    pub width_px: f64,
    pub height_px: f64,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct EquationBlock {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub display: bool,
    #[serde(default)]
    pub height_px: f64,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct OpaqueBlock {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub part_kind: String,
    #[serde(default)]
    pub height_px: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Note {
    pub id: String,
    /// `"footnote"` or `"endnote"`
    pub kind: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub height_px: f64,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Comment {
    pub id: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub resolved: bool,
    #[serde(default)]
    pub iso_date: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct RevisionMeta {
    pub id: String,
    /// `"ins"`, `"del"`, or `"fmt"`
    pub kind: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub iso_date: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct StyleDef {
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub kind: String,
    #[serde(default)]
    pub based_on: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct NumberingDef {
    pub num_id: u32,
    #[serde(default)]
    pub format: String,
    #[serde(default = "default_span")]
    pub start: u32,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct ValidationReport {
    pub valid: bool,
    pub section_count: usize,
    pub block_count: usize,
    pub paragraph_count: usize,
    pub table_count: usize,
    pub errors: Vec<String>,
    pub warnings: Vec<String>,
}

/// Validate structural invariants of a `Document` before layout or serialization.
pub fn validate_document(doc: &Document) -> ValidationReport {
    let mut rep = ValidationReport {
        valid: true,
        section_count: doc.sections.len(),
        ..Default::default()
    };

    if doc.schema_version == 0 || doc.schema_version > MODEL_SCHEMA_VERSION {
        rep.errors.push(format!(
            "Неподдерживаемая версия схемы документа: {}",
            doc.schema_version
        ));
    }
    if doc.sections.is_empty() {
        rep.errors
            .push("Документ должен содержать хотя бы один раздел".to_string());
    }
    if doc.sections.len() > 10_000 {
        rep.errors
            .push(format!("Слишком много разделов: {}", doc.sections.len()));
    }

    for (si, sec) in doc.sections.iter().enumerate() {
        if !sec.page.width_cm.is_finite()
            || !sec.page.height_cm.is_finite()
            || sec.page.width_cm < 2.0
            || sec.page.height_cm < 2.0
            || sec.page.width_cm > 200.0
            || sec.page.height_cm > 200.0
        {
            rep.errors.push(format!(
                "Раздел {}: недопустимый размер страницы ({} × {} см)",
                si + 1,
                sec.page.width_cm,
                sec.page.height_cm
            ));
        }
        let (pw, ph) = sec.page.physical_px();
        const CM_TO_PX: f64 = 96.0 / 2.54;
        if (sec.page.margins.left + sec.page.margins.right + sec.page.margins.gutter.max(0.0))
            * CM_TO_PX
            >= pw - 16.0
        {
            rep.warnings.push(format!(
                "Раздел {}: суммарные боковые поля почти равны или превышают ширину страницы",
                si + 1
            ));
        }
        if (sec.page.margins.top + sec.page.margins.bottom) * CM_TO_PX >= ph - 16.0 {
            rep.warnings.push(format!(
                "Раздел {}: суммарные верхнее и нижнее поля почти равны или превышают высоту страницы",
                si + 1
            ));
        }
        if sec.page.columns == 0 || sec.page.columns > 3 {
            rep.warnings.push(format!(
                "Раздел {}: число столбцов {} вне диапазона 1..=3",
                si + 1,
                sec.page.columns
            ));
        }
        rep.block_count += sec.blocks.len();
        for blk in &sec.blocks {
            match blk {
                Block::Paragraph(_) => rep.paragraph_count += 1,
                Block::Table(_) => rep.table_count += 1,
                _ => {}
            }
        }
    }

    rep.valid = rep.errors.is_empty();
    rep
}

/// Simple transactional wrapper ensuring failed mutations can be rolled back cleanly.
#[derive(Debug, Clone)]
pub struct DocumentTransaction {
    snapshot: Document,
    active: bool,
}

impl DocumentTransaction {
    pub fn begin(doc: &Document) -> Self {
        Self {
            snapshot: doc.clone(),
            active: true,
        }
    }

    pub fn commit(&mut self) {
        self.active = false;
    }

    pub fn rollback(self, doc: &mut Document) {
        if self.active {
            *doc = self.snapshot;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_document_is_valid() {
        let doc = Document::default();
        let rep = validate_document(&doc);
        assert!(rep.valid);
        assert_eq!(rep.section_count, 1);
    }

    #[test]
    fn rejects_invalid_page_dimensions() {
        let mut doc = Document::default();
        doc.sections[0].page.width_cm = 0.0;
        let rep = validate_document(&doc);
        assert!(!rep.valid);
        assert!(!rep.errors.is_empty());
    }

    #[test]
    fn transaction_rollback_restores_previous_state() {
        let mut doc = Document::default();
        doc.title = "Исходный".to_string();
        let tx = DocumentTransaction::begin(&doc);
        doc.title = "Изменённый".to_string();
        tx.rollback(&mut doc);
        assert_eq!(doc.title, "Исходный");
    }

    #[test]
    fn page_geometry_swaps_for_landscape() {
        let mut pg = PageGeometry::default();
        let (pw, ph) = pg.physical_px();
        pg.landscape = true;
        let (lw, lh) = pg.physical_px();
        assert!((lw - ph).abs() < 0.01);
        assert!((lh - pw).abs() < 0.01);
    }

    #[test]
    fn page_geometry_matches_exact_sizes_and_gutter() {
        const PX_CM: f64 = 96.0 / 2.54;
        for (name, w_cm, h_cm) in [
            ("A4", 21.0, 29.7),
            ("Letter", 21.59, 27.94),
            ("Legal", 21.59, 35.56),
            ("B5", 17.6, 25.0),
        ] {
            let (ew, eh) = preset_page_cm(name).unwrap_or((w_cm, h_cm));
            let pg = PageGeometry {
                size_name: name.to_string(),
                width_cm: ew,
                height_cm: eh,
                margins: Margins {
                    top: 2.0,
                    right: 1.5,
                    bottom: 2.0,
                    left: 3.0,
                    header: 1.25,
                    footer: 1.25,
                    gutter: 1.0,
                },
                ..Default::default()
            };
            let (pw, ph) = pg.physical_px();
            assert!((pw - w_cm * PX_CM).abs() < 1e-6);
            assert!((ph - h_cm * PX_CM).abs() < 1e-6);
            let (cw, ch) = pg.content_px();
            assert!((cw - (w_cm - 5.5) * PX_CM).abs() < 1e-6);
            assert!((ch - (h_cm - 4.0) * PX_CM).abs() < 1e-6);
        }
    }
}
