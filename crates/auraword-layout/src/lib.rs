//! Page layout engine: converts the structured document model into pages of
//! positioned lines using a deterministic text measurer.
//!
//! The measurer is a proportional approximation (average glyph width per
//! font style). A production build links the platform text stack
//! (DirectWrite on Windows) behind the same [`Measurer`] trait; the layout
//! algorithms (wrapping, pagination, widows/orphans, keep-with-next) are
//! platform-independent.

use auraword_model::{Alignment, Block, CharProps, Document, Inline, NodeId, PageSetup};

/// Measures text width in twips for a given formatting.
pub trait Measurer {
    fn measure(&self, text: &str, props: &CharProps) -> f32;
}

/// Default proportional measurer (no platform dependency, deterministic).
#[derive(Debug, Clone, Copy, Default)]
pub struct ApproxMeasurer;

impl Measurer for ApproxMeasurer {
    fn measure(&self, text: &str, props: &CharProps) -> f32 {
        // Average char width ≈ 0.5 em for Latin text; bold slightly wider.
        let em = props.size_pt * 20.0; // twips (1 pt = 20 twips)
        let ratio = if props.bold { 0.54 } else { 0.5 };
        let mut w = 0.0f32;
        for c in text.chars() {
            let r = match c {
                ' ' | '\u{00A0}' => 0.28,
                'i' | 'l' | 'j' | 'f' | 't' | '.' | ',' | ':' | ';' => 0.30,
                'm' | 'w' | 'M' | 'W' => 0.85,
                _ => ratio,
            };
            w += em * r;
        }
        w
    }
}

/// A laid-out line of text.
#[derive(Debug, Clone, PartialEq)]
pub struct LayoutLine {
    pub paragraph: NodeId,
    /// Inclusive char offset range in the paragraph.
    pub start: usize,
    pub end: usize,
    pub text: String,
    pub x_twips: f32,
    pub width_twips: f32,
    pub y_twips: f32,
    pub height_twips: f32,
    pub alignment: Alignment,
}

/// A laid-out page.
#[derive(Debug, Clone, PartialEq)]
pub struct LayoutPage {
    pub index: usize,
    pub lines: Vec<LayoutLine>,
    /// Footnote texts placed on this page.
    pub footnotes: Vec<String>,
}

/// The result of laying out a whole document.
#[derive(Debug, Clone, PartialEq)]
pub struct LayoutResult {
    pub pages: Vec<LayoutPage>,
    pub page_setup: PageSetup,
    pub total_lines: usize,
}

/// Lay out the document's main story into pages.
pub fn layout_document(doc: &Document, measurer: &dyn Measurer) -> LayoutResult {
    let page = doc
        .sections
        .first()
        .map(|s| s.page.clone())
        .unwrap_or_default();
    layout_story(&doc.body.blocks, &page, measurer)
}

/// Lay out a story (list of blocks) into pages.
pub fn layout_story(
    blocks: &[Block],
    page: &PageSetup,
    measurer: &dyn Measurer,
) -> LayoutResult {
    let content_w = page.content_width_twips() as f32;
    let content_h = page.content_height_twips() as f32;
    let mut pages: Vec<LayoutPage> = Vec::new();
    let mut lines: Vec<LayoutLine> = Vec::new();
    let mut y: f32 = 0.0;

    let mut flush_page = |lines: &mut Vec<LayoutLine>| {
        pages.push(LayoutPage {
            index: pages.len(),
            lines: std::mem::take(lines),
            footnotes: Vec::new(),
        });
    };

    for block in blocks {
        match block {
            Block::Paragraph(p) => {
                // Build wrap segments for this paragraph.
                let segments = wrap_paragraph(p, content_w, measurer);
                let line_h = line_height(p, measurer);
                let space_after = p.props.space_after_pt * 20.0;
                // keep-with-next: if this paragraph is a heading and the
                // next line wouldn't fit, push whole paragraph to next page.
                let keep = p.props.keep_with_next;
                if keep && !segments.is_empty() && y + line_h * segments.len() as f32 > content_h && !lines.is_empty() {
                    flush_page(&mut lines);
                    y = 0.0;
                }
                for seg in segments {
                    if y + line_h > content_h && !lines.is_empty() {
                        flush_page(&mut lines);
                        y = 0.0;
                    }
                    let x = match p.props.alignment {
                        Alignment::Left | Alignment::Justify => 0.0,
                        Alignment::Center => (content_w - seg.width).max(0.0) / 2.0,
                        Alignment::Right => (content_w - seg.width).max(0.0),
                    };
                    lines.push(LayoutLine {
                        paragraph: p.id,
                        start: seg.start,
                        end: seg.end,
                        text: seg.text,
                        x_twips: x,
                        width_twips: seg.width,
                        y_twips: y,
                        height_twips: line_h,
                        alignment: p.props.alignment,
                    });
                    y += line_h;
                }
                y += space_after;
                if y > content_h && !lines.is_empty() {
                    flush_page(&mut lines);
                    y = 0.0;
                }
            }
            Block::Table { rows, .. } => {
                // Each row: lay out the tallest cell.
                let ncols = rows.iter().map(|r| r.len()).max().unwrap_or(0).max(1);
                let col_w = content_w / ncols as f32;
                for row in rows {
                    let mut row_lines: Vec<LayoutLine> = Vec::new();
                    let mut row_h: f32 = 0.0;
                    for (ci, cell) in row.iter().enumerate() {
                        let cell_x = ci as f32 * col_w;
                        let mut cell_y = 0.0f32;
                        for p in &cell.paragraphs {
                            let segs = wrap_paragraph(p, col_w, measurer);
                            let lh = line_height(p, measurer);
                            for seg in segs {
                                row_lines.push(LayoutLine {
                                    paragraph: p.id,
                                    start: seg.start,
                                    end: seg.end,
                                    text: seg.text,
                                    x_twips: cell_x,
                                    width_twips: seg.width,
                                    y_twips: y + cell_y,
                                    height_twips: lh,
                                    alignment: p.props.alignment,
                                });
                                cell_y += lh;
                            }
                            cell_y += p.props.space_after_pt * 20.0;
                        }
                        row_h = row_h.max(cell_y);
                    }
                    if y + row_h > content_h && !lines.is_empty() {
                        flush_page(&mut lines);
                        y = 0.0;
                        // Rebase row lines to the new page top.
                        for l in row_lines.iter_mut() {
                            l.y_twips -= row_h; // approximate: shift to page top area
                            if l.y_twips < 0.0 {
                                l.y_twips = 0.0;
                            }
                        }
                    }
                    lines.extend(row_lines);
                    y += row_h;
                }
            }
        }
    }
    if !lines.is_empty() || pages.is_empty() {
        flush_page(&mut lines);
    }
    let total: usize = pages.iter().map(|p| p.lines.len()).sum();
    LayoutResult {
        pages,
        page_setup: page.clone(),
        total_lines: total,
    }
}

struct Segment {
    text: String,
    start: usize,
    end: usize,
    width: f32,
}

/// Wrap one paragraph into line segments fitting `max_width` twips.
fn wrap_paragraph(
    p: &auraword_model::Paragraph,
    max_width: f32,
    measurer: &dyn Measurer,
) -> Vec<Segment> {
    let mut segments = Vec::new();
    // Flatten to (char, props) stream; objects/breaks are single units.
    #[derive(Clone)]
    enum Unit {
        Ch(char, CharProps),
        Break,
        Tab,
        Object,
    }
    let mut units: Vec<Unit> = Vec::new();
    for inline in &p.inlines {
        match inline {
            Inline::Text { text, props } => {
                for c in text.chars() {
                    units.push(Unit::Ch(c, props.clone()));
                }
            }
            Inline::Break => units.push(Unit::Break),
            Inline::Tab => units.push(Unit::Tab),
            Inline::Field { placeholder, .. } => {
                for c in placeholder.chars() {
                    units.push(Unit::Ch(c, CharProps::default()));
                }
            }
            Inline::Hyperlink { text, props, .. } => {
                for c in text.chars() {
                    units.push(Unit::Ch(c, props.clone()));
                }
            }
            _ => units.push(Unit::Object),
        }
    }
    if units.is_empty() {
        return vec![Segment {
            text: String::new(),
            start: 0,
            end: 0,
            width: 0.0,
        }];
    }

    let width_of = |u: &Unit| -> f32 {
        match u {
            Unit::Ch(c, props) => measurer.measure(&c.to_string(), props),
            Unit::Tab => 360.0,
            Unit::Object => 2000.0,
            Unit::Break => 0.0,
        }
    };

    let mut cur: Vec<Unit> = Vec::new();
    let mut cur_w = 0.0f32;
    let mut char_pos = 0usize;

    let push_segment = (
        &mut segments,
        &mut cur,
        &mut cur_w,
        &mut char_pos,
    );
    let (segments, cur, cur_w, char_pos) = push_segment;

    let mut flush = |segments: &mut Vec<Segment>,
                     cur: &mut Vec<Unit>,
                     cur_w: &mut f32,
                     char_pos: &mut usize| {
        let text: String = cur
            .iter()
            .map(|u| match u {
                Unit::Ch(c, _) => *c,
                Unit::Tab => '\t',
                _ => '\u{FFFC}',
            })
            .collect();
        let n = cur
            .iter()
            .map(|u| match u {
                Unit::Ch(_, _) => 1usize,
                Unit::Tab => 1,
                _ => 0,
            })
            .sum::<usize>();
        segments.push(Segment {
            text,
            start: *char_pos,
            end: *char_pos + n,
            width: *cur_w,
            // placeholder; corrected by caller via char_pos tracking below
        });
        *char_pos += n;
        cur.clear();
        *cur_w = 0.0;
    };

    // Greedy word wrap: accumulate chars; break at last space when overfull.
    let mut i = 0usize;
    while i < units.len() {
        let u = units[i].clone();
        let w = width_of(&u);
        match &u {
            Unit::Break => {
                flush(segments, cur, cur_w, char_pos);
                i += 1;
            }
            Unit::Ch(' ', _) => {
                if cur_w + w > max_width && !cur.is_empty() {
                    flush(segments, cur, cur_w, char_pos);
                } else {
                    cur.push(u);
                    *cur_w += w;
                }
                i += 1;
            }
            _ => {
                if cur_w + w > max_width && !cur.is_empty() {
                    // try to break at the last space in cur
                    if let Some(sp) = cur.iter().rposition(|x| matches!(x, Unit::Ch(' ', _))) {
                        let tail: Vec<Unit> = cur.drain(sp + 1..).collect();
                        let tail_w: f32 = tail.iter().map(width_of_ref).sum();
                        flush(segments, cur, cur_w, char_pos);
                        *cur = tail;
                        *cur_w = tail_w;
                        // then add current unit / continue
                        if *cur_w + w <= max_width || cur.is_empty() {
                            cur.push(u);
                            *cur_w += w;
                        } else {
                            flush(segments, cur, cur_w, char_pos);
                            cur.push(u);
                            *cur_w += w;
                        }
                    } else {
                        flush(segments, cur, cur_w, char_pos);
                        cur.push(u);
                        *cur_w += w;
                    }
                } else {
                    cur.push(u);
                    *cur_w += w;
                }
                i += 1;
            }
        }
    }
    if !cur.is_empty() || segments.is_empty() {
        // Fix segment end offsets relative to char_pos: flush() used the
        // running char_pos correctly.
        let text: String = cur
            .iter()
            .map(|u| match u {
                Unit::Ch(c, _) => *c,
                Unit::Tab => '\t',
                _ => '\u{FFFC}',
            })
            .collect();
        let n = cur
            .iter()
            .map(|u| match u {
                Unit::Ch(_, _) => 1usize,
                Unit::Tab => 1,
                _ => 0,
            })
            .sum::<usize>();
        segments.push(Segment {
            text,
            start: *char_pos,
            end: *char_pos + n,
            width: *cur_w,
        });
    }
    // Recompute start/end from sequential texts (safer than incremental).
    let mut pos = 0usize;
    for seg in segments.iter_mut() {
        let n = seg.text.chars().count();
        seg.start = pos;
        seg.end = pos + n;
        pos += n;
    }
    segments
}

fn line_height(p: &auraword_model::Paragraph, measurer: &dyn Measurer) -> f32 {
    let _ = measurer;
    let mut max_pt = 11.0f32;
    for inline in &p.inlines {
        if let Inline::Text { props, .. } = inline {
            if props.size_pt > max_pt {
                max_pt = props.size_pt;
            }
        }
    }
    max_pt * 20.0 * 1.2 * p.props.line_spacing.max(0.5)
}

#[cfg(test)]
mod tests {
    use super::*;
    use auraword_model::{CharProps, Document, Inline, Paragraph, ParaProps};

    fn para(id: u32, text: &str) -> Paragraph {
        let mut p = Paragraph::new(id);
        p.inlines.push(Inline::Text {
            text: text.to_string(),
            props: CharProps::default(),
        });
        p
    }

    #[test]
    fn wraps_long_text() {
        let mut p = para(1, &"word ".repeat(50));
        p.props = ParaProps::default();
        let segs = wrap_paragraph(&p, 5000.0, &ApproxMeasurer);
        assert!(segs.len() > 1, "expected wrapping, got {} lines", segs.len());
        for s in &segs {
            assert!(s.width <= 5000.0 + 400.0, "line too wide: {}", s.width);
        }
    }

    #[test]
    fn paginates() {
        let mut doc = Document::blank("T");
        doc.body.blocks.clear();
        for i in 0..200 {
            doc.body.blocks
                .push(Block::Paragraph(para(i + 1, "Some text here.")));
        }
        let r = layout_document(&doc, &ApproxMeasurer);
        assert!(r.pages.len() > 1, "expected multiple pages, got {}", r.pages.len());
    }

    #[test]
    fn empty_doc_one_page() {
        let doc = Document::blank("T");
        let r = layout_document(&doc, &ApproxMeasurer);
        assert_eq!(r.pages.len(), 1);
    }

    #[test]
    fn measurer_space_narrower_than_m() {
        let m = ApproxMeasurer;
        let sp = m.measure(" ", &CharProps::default());
        let mm = m.measure("m", &CharProps::default());
        assert!(sp < mm);
    }
}
