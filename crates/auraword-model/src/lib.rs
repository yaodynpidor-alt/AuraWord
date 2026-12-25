//! Structured document model for AuraWord.
//!
//! This crate is the single source of truth for document content. It knows
//! nothing about HTML, the DOM, widgets, or OOXML. Native objects (charts,
//! SmartArt diagrams, OMML equations) are stored as typed nodes whose raw
//! OOXML payload is preserved verbatim so round-tripping never loses data.

use std::collections::BTreeMap;
use std::fmt;

/// A stable identifier for a story (main text, header, footer, footnote ...).
pub type NodeId = u32;

/// Paragraph alignment.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Alignment {
    Left,
    Center,
    Right,
    #[default]
    Justify,
}

/// Text run formatting.
#[derive(Debug, Clone, PartialEq)]
pub struct CharProps {
    pub bold: bool,
    pub italic: bool,
    pub underline: bool,
    pub strike: bool,
    pub superscript: bool,
    pub subscript: bool,
    pub font: String,
    pub size_pt: f32,
    pub color: Option<String>,
}

impl Default for CharProps {
    fn default() -> Self {
        CharProps {
            bold: false,
            italic: false,
            underline: false,
            strike: false,
            superscript: false,
            subscript: false,
            font: "Calibri".to_string(),
            size_pt: 11.0,
            color: None,
        }
    }
}

/// Paragraph formatting.
#[derive(Debug, Clone, PartialEq)]
pub struct ParaProps {
    pub style_id: String,
    pub alignment: Alignment,
    pub line_spacing: f32,
    pub space_before_pt: f32,
    pub space_after_pt: f32,
    pub keep_with_next: bool,
}

impl Default for ParaProps {
    fn default() -> Self {
        ParaProps {
            style_id: "Normal".to_string(),
            alignment: Alignment::Justify,
            line_spacing: 1.15,
            space_before_pt: 0.0,
            space_after_pt: 6.0,
            keep_with_next: false,
        }
    }
}

/// A revision (Track Changes) attached to a run.
#[derive(Debug, Clone, PartialEq)]
pub struct Revision {
    pub author: String,
    pub date: String,
    pub inserted: bool,
}

/// Types of field in a document.
#[derive(Debug, Clone, PartialEq)]
pub enum FieldKind {
    Page,
    NumPages,
    TableOfContents,
    Hyperlink { url: String },
    Custom(String),
}

/// Inline content of a paragraph.
#[derive(Debug, Clone, PartialEq)]
pub enum Inline {
    /// Plain text with formatting.
    Text { text: String, props: CharProps },
    /// A field (page number, TOC, hyperlink, ...).
    Field { kind: FieldKind, placeholder: String },
    /// A native chart object. `raw_xml` is the preserved DrawingML chart part
    /// fragment; `data` is the editable series data.
    Chart(ChartData),
    /// A SmartArt diagram (DrawingML diagram). Raw XML preserved.
    Diagram(DiagramData),
    /// An OMML equation. Raw `<m:oMath>` XML preserved verbatim.
    Equation { raw_xml: String, linear: String },
    /// Line break inside a paragraph.
    Break,
    Tab,
    /// Reference to a footnote/endnote body stored in `Document::notes`.
    FootnoteRef(u32),
    EndnoteRef(u32),
    /// Comment range marker (start attached to following text run).
    CommentMark(u32),
    /// Hyperlink with target URL and editable display text.
    Hyperlink {
        url: String,
        text: String,
        props: CharProps,
    },
    /// Embedded picture. `drawing_xml` is the verbatim `<wp:inline>`/
    /// `<wp:anchor>` fragment; the image bytes live in
    /// `Document::preserved_parts[part_name]` and its relationship is kept
    /// in `Document::preserved_rels`, so the picture round-trips exactly.
    Image {
        drawing_xml: String,
        part_name: String,
        alt: String,
    },
}

impl Inline {
    /// Visible/editable text of this inline (empty for native objects).
    pub fn text(&self) -> &str {
        match self {
            Inline::Text { text, .. } => text,
            Inline::Field { placeholder, .. } => placeholder,
            Inline::Break | Inline::Tab => "",
            Inline::FootnoteRef(_) | Inline::EndnoteRef(_) | Inline::CommentMark(_) => "",
            Inline::Hyperlink { text, .. } => text,
            Inline::Chart(_) | Inline::Diagram(_) | Inline::Equation { .. } => "",
            Inline::Image { .. } => "",
        }
    }

    pub fn is_object(&self) -> bool {
        matches!(
            self,
            Inline::Chart(_)
                | Inline::Diagram(_)
                | Inline::Equation { .. }
                | Inline::Image { .. }
        )
    }
}

/// Editable chart data (mirrored to DrawingML on export).
#[derive(Debug, Clone, PartialEq)]
pub struct ChartData {
    pub chart_type: String,
    pub title: String,
    pub categories: Vec<String>,
    pub series: Vec<ChartSeries>,
    /// Preserved `<c:chartSpace>` fragment from import (exact round-trip).
    pub raw_xml: String,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ChartSeries {
    pub name: String,
    pub values: Vec<f64>,
}

/// Editable SmartArt diagram data.
#[derive(Debug, Clone, PartialEq)]
pub struct DiagramData {
    pub kind: String,
    pub nodes: Vec<String>,
    /// Preserved `<dgm:t>`/`<dgm:pt>` XML from import.
    pub raw_xml: String,
}

/// A table cell.
#[derive(Debug, Clone, PartialEq)]
pub struct TableCell {
    pub paragraphs: Vec<Paragraph>,
    pub width_twips: u32,
    pub vertical_align: String,
    pub grid_span: u32,
    pub v_merge: Option<bool>,
}

impl TableCell {
    pub fn text(&self) -> String {
        self.paragraphs
            .iter()
            .map(|p| p.plain_text())
            .collect::<Vec<_>>()
            .join("\n")
    }
}

/// Table properties.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct TableProps {
    pub style_id: String,
    pub borders: bool,
    pub width_twips: u32,
}

/// A block-level element.
#[derive(Debug, Clone, PartialEq)]
pub enum Block {
    Paragraph(Paragraph),
    Table { props: TableProps, rows: Vec<Vec<TableCell>> },
}

/// A paragraph: the unit of editing for selection/revision purposes.
#[derive(Debug, Clone, PartialEq)]
pub struct Paragraph {
    pub id: NodeId,
    pub props: ParaProps,
    pub inlines: Vec<Inline>,
    /// Track Changes state for this paragraph.
    pub revision: Option<Revision>,
    pub bookmark: Option<String>,
}

impl Paragraph {
    pub fn new(id: NodeId) -> Paragraph {
        Paragraph {
            id,
            props: ParaProps::default(),
            inlines: Vec::new(),
            revision: None,
            bookmark: None,
        }
    }

    pub fn plain_text(&self) -> String {
        let mut s = String::new();
        for inline in &self.inlines {
            match inline {
                Inline::Break => s.push('\n'),
                Inline::Tab => s.push('\t'),
                _ => s.push_str(inline.text()),
            }
        }
        s
    }

    pub fn char_len(&self) -> usize {
        self.inlines.iter().map(|i| i.text().chars().count()).sum()
    }
}

/// Page setup (twips: 1/1440 inch = 20 pt).
#[derive(Debug, Clone, PartialEq)]
pub struct PageSetup {
    pub width_twips: u32,
    pub height_twips: u32,
    pub margin_top_twips: u32,
    pub margin_bottom_twips: u32,
    pub margin_left_twips: u32,
    pub margin_right_twips: u32,
    pub header_distance_twips: u32,
    pub footer_distance_twips: u32,
    pub orientation: String,
    pub columns: u32,
    pub line_numbers: bool,
}

impl Default for PageSetup {
    fn default() -> Self {
        // A4.
        PageSetup {
            width_twips: 11906,
            height_twips: 16838,
            margin_top_twips: 1440,
            margin_bottom_twips: 1440,
            margin_left_twips: 1718,
            margin_right_twips: 1718,
            header_distance_twips: 708,
            footer_distance_twips: 708,
            orientation: "portrait".to_string(),
            columns: 1,
            line_numbers: false,
        }
    }
}

impl PageSetup {
    pub fn content_width_twips(&self) -> u32 {
        self.width_twips
            .saturating_sub(self.margin_left_twips + self.margin_right_twips)
    }
    pub fn content_height_twips(&self) -> u32 {
        self.height_twips
            .saturating_sub(self.margin_top_twips + self.margin_bottom_twips)
    }
}

/// A document section (w:sectPr).
#[derive(Debug, Clone, PartialEq)]
pub struct Section {
    pub page: PageSetup,
    pub header: String,
    pub footer: String,
    pub header_story: Option<Vec<Block>>,
    pub footer_story: Option<Vec<Block>>,
    /// Paragraph id at whose end this section terminates (section break).
    /// `None` for the final section, whose `sectPr` ends the body.
    pub ends_at_paragraph: Option<NodeId>,
}

/// A named style.
#[derive(Debug, Clone, PartialEq)]
pub struct StyleDef {
    pub style_id: String,
    pub name: String,
    pub based_on: Option<String>,
    pub next: Option<String>,
    pub font: String,
    pub size_pt: f32,
    pub color: Option<String>,
    pub bold: bool,
    pub italic: bool,
    pub outline_level: u8,
    pub hidden: bool,
    pub locked: bool,
    /// OOXML style type: "paragraph" (default), "character", "table", "numbering".
    pub style_type: String,
    /// Verbatim style XML (without the `<w:style>` wrapper) for round-trip.
    pub raw_body: String,
}

impl Default for StyleDef {
    fn default() -> Self {
        StyleDef {
            style_id: "Normal".to_string(),
            name: "Normal".to_string(),
            based_on: None,
            next: None,
            font: "Calibri".to_string(),
            size_pt: 11.0,
            color: None,
            bold: false,
            italic: false,
            outline_level: 9,
            hidden: false,
            locked: false,
            style_type: "paragraph".to_string(),
            raw_body: String::new(),
        }
    }
}

/// A comment anchored in the document.
#[derive(Debug, Clone, PartialEq)]
pub struct Comment {
    pub id: u32,
    pub author: String,
    pub date: String,
    pub text: String,
    pub resolved: bool,
}

/// A footnote or endnote.
#[derive(Debug, Clone, PartialEq)]
pub struct Note {
    pub id: u32,
    pub kind: NoteKind,
    pub body: Vec<Block>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NoteKind {
    Footnote,
    Endnote,
}

/// A story: a sequence of blocks (main, header, footer, footnote body).
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Story {
    pub blocks: Vec<Block>,
}

/// The document: root of the structured model. This — not HTML — is truth.
#[derive(Debug, Clone, PartialEq)]
pub struct Document {
    /// Metadata.
    pub title: String,
    pub author: String,
    /// Ordered sections; each owns its page setup and header/footer stories.
    pub sections: Vec<Section>,
    /// Main story blocks.
    pub body: Story,
    /// Styles by id.
    pub styles: BTreeMap<String, StyleDef>,
    /// Comments keyed by id.
    pub comments: BTreeMap<u32, Comment>,
    /// Footnotes/endnotes keyed by id.
    pub notes: BTreeMap<u32, Note>,
    /// Track Changes mode.
    pub track_changes: bool,
    /// Document theme name (app-level).
    pub theme: String,
    /// Core properties preserved from package (dc:title etc.).
    pub core_props: BTreeMap<String, String>,
    /// Untouched package parts (partname -> bytes) preserved verbatim so
    /// unknown/custom parts survive a round trip. Never dropped silently.
    pub preserved_parts: BTreeMap<String, Vec<u8>>,
    /// Raw `<w:document>` attributes / unknown document-level elements.
    pub document_attrs: String,
    /// Content-Type overrides for preserved parts (partname -> content type),
    /// so unknown parts keep their declarations on save.
    pub content_types: BTreeMap<String, String>,
    /// Relationships (id -> (type, target)) belonging to preserved parts,
    /// kept verbatim so unknown parts and pictures stay reachable.
    pub preserved_rels: BTreeMap<String, (String, String)>,
}

impl Default for Document {
    fn default() -> Self {
        Document {
            title: String::new(),
            author: String::new(),
            sections: vec![Section {
                page: PageSetup::default(),
                header: String::new(),
                footer: String::new(),
                header_story: None,
                footer_story: None,
                ends_at_paragraph: None,
            }],
            body: Story::default(),
            styles: BTreeMap::new(),
            comments: BTreeMap::new(),
            notes: BTreeMap::new(),
            track_changes: false,
            theme: "office".to_string(),
            core_props: BTreeMap::new(),
            preserved_parts: BTreeMap::new(),
            document_attrs: String::new(),
            content_types: BTreeMap::new(),
            preserved_rels: BTreeMap::new(),
        }
    }
}

impl Document {
    /// A blank document with one empty paragraph.
    pub fn blank(title: &str) -> Document {
        let mut doc = Document::default();
        doc.title = title.to_string();
        doc.body.blocks.push(Block::Paragraph(Paragraph::new(1)));
        doc
    }

    /// All main-story paragraphs in reading order (including table cells'
    /// paragraphs, flattened).
    pub fn paragraphs(&self) -> Vec<&Paragraph> {
        let mut out = Vec::new();
        collect_paragraphs(&self.body.blocks, &mut out);
        out
    }

    pub fn paragraph_mut(&mut self, id: NodeId) -> Option<&mut Paragraph> {
        find_paragraph_mut(&mut self.body.blocks, id)
    }

    pub fn plain_text(&self) -> String {
        self.body
            .blocks
            .iter()
            .map(|b| match b {
                Block::Paragraph(p) => p.plain_text(),
                Block::Table { rows, .. } => rows
                    .iter()
                    .flat_map(|r| r.iter().map(|c| c.text()))
                    .collect::<Vec<_>>()
                    .join("\t"),
            })
            .collect::<Vec<_>>()
            .join("\n")
    }

    /// Insert a paragraph after the given one (model-level primitive).
    pub fn insert_paragraph_after(&mut self, after: NodeId, new_para: Paragraph) {
        fn ins(blocks: &mut [Block], after: NodeId, para: &Paragraph) -> bool {
            for i in 0..blocks.len() {
                match &mut blocks[i] {
                    Block::Paragraph(p) if p.id == after => {
                        blocks.insert(i + 1, Block::Paragraph(para.clone()));
                        return true;
                    }
                    Block::Table { rows, .. } => {
                        for row in rows.iter_mut() {
                            for cell in row.iter_mut() {
                                if ins(&mut cell.paragraphs, after, para) {
                                    return true;
                                }
                            }
                        }
                    }
                    _ => {}
                }
            }
            false
        }
        let p = new_para.clone();
        if !ins(&mut self.body.blocks, after, &p) {
            self.body.blocks.push(Block::Paragraph(new_para));
        }
    }
}

fn collect_paragraphs<'a>(blocks: &'a [Block], out: &mut Vec<&'a Paragraph>) {
    for b in blocks {
        match b {
            Block::Paragraph(p) => out.push(p),
            Block::Table { rows, .. } => {
                for row in rows {
                    for cell in row {
                        collect_paragraphs(&cell.paragraphs, out);
                    }
                }
            }
        }
    }
}

fn find_paragraph_mut<'a>(blocks: &'a mut [Block], id: NodeId) -> Option<&'a mut Paragraph> {
    for b in blocks.iter_mut() {
        match b {
            Block::Paragraph(p) if p.id == id => return Some(p),
            Block::Table { rows, .. } => {
                for row in rows.iter_mut() {
                    for cell in row.iter_mut() {
                        if let Some(found) = find_paragraph_mut(&mut cell.paragraphs, id) {
                            return Some(found);
                        }
                    }
                }
            }
            _ => {}
        }
    }
    None
}

/// Errors from the model layer.
#[derive(Debug)]
pub enum ModelError {
    ParagraphNotFound(NodeId),
    InvalidRange(String),
}

impl fmt::Display for ModelError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ModelError::ParagraphNotFound(id) => {
                write!(f, "paragraph {} not found", id)
            }
            ModelError::InvalidRange(m) => write!(f, "invalid range: {}", m),
        }
    }
}

impl std::error::Error for ModelError {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blank_has_one_paragraph() {
        let doc = Document::blank("T");
        assert_eq!(doc.paragraphs().len(), 1);
        assert_eq!(doc.title, "T");
    }

    #[test]
    fn paragraph_plain_text_joins_inlines() {
        let mut p = Paragraph::new(1);
        p.inlines.push(Inline::Text {
            text: "Hello".to_string(),
            props: CharProps::default(),
        });
        p.inlines.push(Inline::Break);
        p.inlines.push(Inline::Text {
            text: "world".to_string(),
            props: CharProps::default(),
        });
        assert_eq!(p.plain_text(), "Hello\nworld");
        assert_eq!(p.char_len(), 10);
    }

    #[test]
    fn page_setup_a4_content_width() {
        let ps = PageSetup::default();
        assert_eq!(ps.content_width_twips(), 11906 - 1718 - 1718);
    }
}
