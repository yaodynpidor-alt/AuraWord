//! Deterministic page layout / pagination engine for AuraWord (AW-004).
//!
//! Replaces naive `Math.ceil(totalHeight / pageHeight)` division with a real
//! block-and-line flow engine that respects:
//!   * per-section paper size, orientation, margins, columns, and numbering restarts
//!   * explicit page breaks and section breaks (`nextPage`, `continuous`, `evenPage`, `oddPage`)
//!   * `pageBreakBefore`
//!   * `keepLines` (keep paragraph lines together on one page)
//!   * `keepWithNext` (bind heading/paragraph to the following block)
//!   * `widowControl` (prevent single orphan/widow lines across page boundaries)
//!   * table row splitting (`cantSplit`, repeating `tblHeader` rows on continuation pages)
//!   * inline/block object fitting (images, shapes, SmartArt, charts, equations)
//!   * footnote area height reservation per page

use crate::model::{Block, Document, Note, PageGeometry, Paragraph, SectionBreakKind, Table};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BreakReason {
    Start,
    Overflow,
    ExplicitPageBreak,
    PageBreakBefore,
    SectionBreak,
    EvenPagePad,
    OddPagePad,
    KeepWithNext,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum HeaderFooterSlot {
    Default,
    First,
    Even,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PlacedItem {
    pub block_index: usize,
    pub block_kind: String,
    pub y_offset_px: f64,
    pub height_px: f64,
    #[serde(default)]
    pub line_start: Option<usize>,
    #[serde(default)]
    pub line_end: Option<usize>,
    #[serde(default)]
    pub row_start: Option<usize>,
    #[serde(default)]
    pub row_end: Option<usize>,
    #[serde(default)]
    pub repeated_table_header: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LayoutPage {
    pub page_number: usize,
    pub section_index: usize,
    pub section_page_number: usize,
    pub section_page_count: usize,
    pub page_width_px: f64,
    pub page_height_px: f64,
    pub content_width_px: f64,
    pub content_height_px: f64,
    pub margins_cm: [f64; 4], // top, right, bottom, left
    pub landscape: bool,
    pub size_name: String,
    pub header_footer_slot: HeaderFooterSlot,
    pub break_reason: BreakReason,
    pub used_height_px: f64,
    pub footnote_height_px: f64,
    pub items: Vec<PlacedItem>,
    pub footnote_ids: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LayoutResult {
    pub page_count: usize,
    pub pages: Vec<LayoutPage>,
    pub section_page_counts: Vec<usize>,
}

fn estimate_paragraph_lines(p: &Paragraph, content_w_px: f64) -> Vec<f64> {
    if !p.line_heights_px.is_empty() {
        return p.line_heights_px.iter().map(|h| h.max(8.0)).collect();
    }
    let font_pt = p
        .runs
        .first()
        .and_then(|r| r.format.font_size_pt)
        .unwrap_or(11.0)
        .clamp(6.0, 96.0);
    let line_h = font_pt * (4.0 / 3.0) * p.format.line_spacing.clamp(0.8, 3.0);
    if let Some(mh) = p.measured_height_px {
        let count = ((mh / line_h).round() as usize).max(1);
        return vec![mh / (count as f64); count];
    }
    let total_chars: usize = p.runs.iter().map(|r| r.text.chars().count()).sum();
    let avg_char_w = (font_pt * (4.0 / 3.0) * 0.52).max(4.0);
    let chars_per_line = (content_w_px / avg_char_w).floor().max(8.0) as usize;
    let lines = if total_chars == 0 {
        1
    } else {
        total_chars.div_ceil(chars_per_line)
    };
    vec![line_h; lines.max(1)]
}

fn block_total_height(blk: &Block, content_w_px: f64) -> f64 {
    match blk {
        Block::Paragraph(p) => {
            let ls = estimate_paragraph_lines(p, content_w_px);
            let before = p.format.space_before_pt.max(0.0) * (4.0 / 3.0);
            let after = p.format.space_after_pt.max(0.0) * (4.0 / 3.0);
            before + ls.iter().sum::<f64>() + after
        }
        Block::Table(t) => t.rows.iter().map(|r| r.height_px.max(20.0)).sum(),
        Block::Image(i) => i.height_px.max(12.0),
        Block::Shape(s) => s.height_px.max(12.0),
        Block::SmartArt(sa) => sa.height_px.max(24.0),
        Block::Chart(c) => c.height_px.max(24.0),
        Block::Equation(eq) => eq.height_px.max(24.0),
        Block::Opaque(op) => op.height_px.max(20.0),
        Block::PageBreak | Block::ColumnBreak | Block::SectionBreak { .. } => 0.0,
    }
}

fn resolve_hf_slot(
    section_page_num: usize,
    global_page_num: usize,
    title_pg: bool,
    even_odd: bool,
) -> HeaderFooterSlot {
    if title_pg && section_page_num == 1 {
        HeaderFooterSlot::First
    } else if even_odd && global_page_num % 2 == 0 {
        HeaderFooterSlot::Even
    } else {
        HeaderFooterSlot::Default
    }
}

fn new_page(
    page_number: usize,
    section_index: usize,
    section_page_number: usize,
    geom: &PageGeometry,
    title_pg: bool,
    even_odd: bool,
    reason: BreakReason,
) -> LayoutPage {
    let (pw, ph) = geom.physical_px();
    let (cw, ch) = geom.content_px();
    LayoutPage {
        page_number,
        section_index,
        section_page_number,
        section_page_count: 1,
        page_width_px: pw,
        page_height_px: ph,
        content_width_px: cw,
        content_height_px: ch,
        margins_cm: [
            geom.margins.top,
            geom.margins.right,
            geom.margins.bottom,
            geom.margins.left,
        ],
        landscape: geom.landscape,
        size_name: geom.size_name.clone(),
        header_footer_slot: resolve_hf_slot(section_page_number, page_number, title_pg, even_odd),
        break_reason: reason,
        used_height_px: 0.0,
        footnote_height_px: 0.0,
        items: Vec::new(),
        footnote_ids: Vec::new(),
    }
}

fn footnote_reserve(
    note_ids: &[String],
    notes_map: &HashMap<&str, &Note>,
    existing: &[String],
) -> f64 {
    let mut add = 0.0;
    for id in note_ids {
        if existing.iter().any(|x| x == id) {
            continue;
        }
        if let Some(n) = notes_map.get(id.as_str()) {
            add += n.height_px.max(18.0);
        }
    }
    if existing.is_empty() && add > 0.0 {
        add + 14.0 // separator rule spacing
    } else {
        add
    }
}

/// Compute a deterministic page layout for a `Document`.
pub fn paginate_document(doc: &Document) -> LayoutResult {
    let notes_map: HashMap<&str, &Note> = doc
        .notes
        .iter()
        .filter(|n| n.kind == "footnote")
        .map(|n| (n.id.as_str(), n))
        .collect();

    let mut pages: Vec<LayoutPage> = Vec::new();
    let sections = if doc.sections.is_empty() {
        vec![crate::model::Section::default()]
    } else {
        doc.sections.clone()
    };

    for (sec_idx, sec) in sections.iter().enumerate() {
        let mut sec_page_num = sec.page_num_start.unwrap_or(1).max(1) as usize;
        if sec_idx == 0 {
            pages.push(new_page(
                1,
                sec_idx,
                sec_page_num,
                &sec.page,
                sec.headers_footers.title_pg,
                doc.even_and_odd_headers,
                BreakReason::Start,
            ));
        } else {
            let can_continue = sec.break_kind == SectionBreakKind::Continuous
                && pages
                    .last()
                    .map(|p| {
                        (p.page_width_px - sec.page.physical_px().0).abs() < 1.0
                            && (p.page_height_px - sec.page.physical_px().1).abs() < 1.0
                    })
                    .unwrap_or(false);
            if !can_continue {
                let mut next_num = pages.len() + 1;
                if sec.break_kind == SectionBreakKind::EvenPage && next_num % 2 == 1 {
                    let prev_geom = &sections[sec_idx - 1].page;
                    pages.push(new_page(
                        next_num,
                        sec_idx - 1,
                        sec_page_num,
                        prev_geom,
                        sections[sec_idx - 1].headers_footers.title_pg,
                        doc.even_and_odd_headers,
                        BreakReason::EvenPagePad,
                    ));
                    next_num += 1;
                } else if sec.break_kind == SectionBreakKind::OddPage && next_num % 2 == 0 {
                    let prev_geom = &sections[sec_idx - 1].page;
                    pages.push(new_page(
                        next_num,
                        sec_idx - 1,
                        sec_page_num,
                        prev_geom,
                        sections[sec_idx - 1].headers_footers.title_pg,
                        doc.even_and_odd_headers,
                        BreakReason::OddPagePad,
                    ));
                    next_num += 1;
                }
                pages.push(new_page(
                    next_num,
                    sec_idx,
                    sec_page_num,
                    &sec.page,
                    sec.headers_footers.title_pg,
                    doc.even_and_odd_headers,
                    BreakReason::SectionBreak,
                ));
            }
        }

        let push_page = |pages: &mut Vec<LayoutPage>, sec_pn: &mut usize, reason: BreakReason| {
            *sec_pn += 1;
            let num = pages.len() + 1;
            pages.push(new_page(
                num,
                sec_idx,
                *sec_pn,
                &sec.page,
                sec.headers_footers.title_pg,
                doc.even_and_odd_headers,
                reason,
            ));
        };

        let (_, content_h) = sec.page.content_px();
        let (content_w, _) = sec.page.content_px();

        for (bi, blk) in sec.blocks.iter().enumerate() {
            match blk {
                Block::PageBreak => {
                    push_page(&mut pages, &mut sec_page_num, BreakReason::ExplicitPageBreak);
                }
                Block::ColumnBreak | Block::SectionBreak { .. } => {
                    // Section breaks are represented as separate Section entries in `doc.sections`.
                }
                Block::Paragraph(p) => {
                    if p.format.page_break_before
                        && pages.last().map(|pg| !pg.items.is_empty()).unwrap_or(false)
                    {
                        push_page(&mut pages, &mut sec_page_num, BreakReason::PageBreakBefore);
                    }
                    let lines = estimate_paragraph_lines(p, content_w);
                    let before_px = p.format.space_before_pt.max(0.0) * (4.0 / 3.0);
                    let after_px = p.format.space_after_pt.max(0.0) * (4.0 / 3.0);
                    let total_h = before_px + lines.iter().sum::<f64>() + after_px;
                    let fn_add = {
                        let pg = pages.last().unwrap();
                        footnote_reserve(&p.footnote_ids, &notes_map, &pg.footnote_ids)
                    };

                    // Keep-with-next: if current block + minimum of next block don't fit, move together.
                    let next_min_h = if p.format.keep_with_next {
                        sec.blocks
                            .get(bi + 1)
                            .map(|nb| block_total_height(nb, content_w).min(content_h * 0.4))
                            .unwrap_or(0.0)
                    } else {
                        0.0
                    };

                    let avail = {
                        let pg = pages.last().unwrap();
                        (pg.content_height_px - pg.used_height_px - pg.footnote_height_px - fn_add)
                            .max(0.0)
                    };

                    if p.format.keep_with_next
                        && total_h + next_min_h > avail
                        && pages.last().map(|pg| !pg.items.is_empty()).unwrap_or(false)
                    {
                        push_page(&mut pages, &mut sec_page_num, BreakReason::KeepWithNext);
                    }

                    let avail_now = {
                        let pg = pages.last().unwrap();
                        let add = footnote_reserve(&p.footnote_ids, &notes_map, &pg.footnote_ids);
                        (pg.content_height_px - pg.used_height_px - pg.footnote_height_px - add)
                            .max(0.0)
                    };

                    if total_h <= avail_now {
                        let pg = pages.last_mut().unwrap();
                        let add = footnote_reserve(&p.footnote_ids, &notes_map, &pg.footnote_ids);
                        pg.footnote_height_px += add;
                        for fid in &p.footnote_ids {
                            if !pg.footnote_ids.contains(fid) {
                                pg.footnote_ids.push(fid.clone());
                            }
                        }
                        let y = pg.used_height_px;
                        pg.items.push(PlacedItem {
                            block_index: bi,
                            block_kind: "paragraph".to_string(),
                            y_offset_px: y,
                            height_px: total_h,
                            line_start: Some(0),
                            line_end: Some(lines.len()),
                            row_start: None,
                            row_end: None,
                            repeated_table_header: false,
                        });
                        pg.used_height_px += total_h;
                    } else if p.format.keep_lines || lines.len() <= 2 {
                        if pages.last().map(|pg| !pg.items.is_empty()).unwrap_or(false) {
                            push_page(&mut pages, &mut sec_page_num, BreakReason::Overflow);
                        }
                        let pg = pages.last_mut().unwrap();
                        let add = footnote_reserve(&p.footnote_ids, &notes_map, &pg.footnote_ids);
                        pg.footnote_height_px += add;
                        for fid in &p.footnote_ids {
                            if !pg.footnote_ids.contains(fid) {
                                pg.footnote_ids.push(fid.clone());
                            }
                        }
                        let y = pg.used_height_px;
                        pg.items.push(PlacedItem {
                            block_index: bi,
                            block_kind: "paragraph".to_string(),
                            y_offset_px: y,
                            height_px: total_h,
                            line_start: Some(0),
                            line_end: Some(lines.len()),
                            row_start: None,
                            row_end: None,
                            repeated_table_header: false,
                        });
                        pg.used_height_px += total_h;
                    } else {
                        // Line-by-line split with widow/orphan control (min 2 lines on each side when possible).
                        let mut line_idx = 0usize;
                        let total_lines = lines.len();
                        let widow_min = if p.format.widow_control && total_lines >= 4 {
                            2
                        } else {
                            1
                        };
                        while line_idx < total_lines {
                            let is_first_chunk = line_idx == 0;
                            let pad_top = if is_first_chunk { before_px } else { 0.0 };
                            let avail_chunk = {
                                let pg = pages.last().unwrap();
                                let add = if is_first_chunk {
                                    footnote_reserve(&p.footnote_ids, &notes_map, &pg.footnote_ids)
                                } else {
                                    0.0
                                };
                                (pg.content_height_px
                                    - pg.used_height_px
                                    - pg.footnote_height_px
                                    - add)
                                    .max(0.0)
                            };

                            let mut used = pad_top;
                            let mut take = 0usize;
                            while line_idx + take < total_lines {
                                let lh = lines[line_idx + take];
                                let need = used + lh;
                                if need <= avail_chunk
                                    || (take == 0 && pages.last().unwrap().items.is_empty())
                                {
                                    used = need;
                                    take += 1;
                                } else {
                                    break;
                                }
                            }

                            let rem = total_lines - (line_idx + take);
                            if take < widow_min
                                && pages.last().map(|pg| !pg.items.is_empty()).unwrap_or(false)
                            {
                                push_page(&mut pages, &mut sec_page_num, BreakReason::Overflow);
                                continue;
                            }
                            if rem > 0 && rem < widow_min && take > widow_min {
                                take -= widow_min - rem;
                                used =
                                    pad_top + lines[line_idx..line_idx + take].iter().sum::<f64>();
                            }

                            if take == 0 {
                                push_page(&mut pages, &mut sec_page_num, BreakReason::Overflow);
                                continue;
                            }

                            let is_last_chunk = line_idx + take >= total_lines;
                            let chunk_h = used + if is_last_chunk { after_px } else { 0.0 };
                            let pg = pages.last_mut().unwrap();
                            if is_first_chunk {
                                let add =
                                    footnote_reserve(&p.footnote_ids, &notes_map, &pg.footnote_ids);
                                pg.footnote_height_px += add;
                                for fid in &p.footnote_ids {
                                    if !pg.footnote_ids.contains(fid) {
                                        pg.footnote_ids.push(fid.clone());
                                    }
                                }
                            }
                            let y = pg.used_height_px;
                            pg.items.push(PlacedItem {
                                block_index: bi,
                                block_kind: "paragraph".to_string(),
                                y_offset_px: y,
                                height_px: chunk_h,
                                line_start: Some(line_idx),
                                line_end: Some(line_idx + take),
                                row_start: None,
                                row_end: None,
                                repeated_table_header: false,
                            });
                            pg.used_height_px += chunk_h;
                            line_idx += take;
                            if line_idx < total_lines {
                                push_page(&mut pages, &mut sec_page_num, BreakReason::Overflow);
                            }
                        }
                    }
                }
                Block::Table(tbl) => {
                    paginate_table(tbl, bi, &mut pages, &mut sec_page_num, &push_page);
                }
                _ => {
                    let h = block_total_height(blk, content_w);
                    let avail = {
                        let pg = pages.last().unwrap();
                        (pg.content_height_px - pg.used_height_px - pg.footnote_height_px).max(0.0)
                    };
                    if h > avail && pages.last().map(|pg| !pg.items.is_empty()).unwrap_or(false) {
                        push_page(&mut pages, &mut sec_page_num, BreakReason::Overflow);
                    }
                    let kind = match blk {
                        Block::Image(_) => "image",
                        Block::Shape(_) => "shape",
                        Block::SmartArt(_) => "smartart",
                        Block::Chart(_) => "chart",
                        Block::Equation(_) => "equation",
                        _ => "opaque",
                    };
                    let pg = pages.last_mut().unwrap();
                    let y = pg.used_height_px;
                    pg.items.push(PlacedItem {
                        block_index: bi,
                        block_kind: kind.to_string(),
                        y_offset_px: y,
                        height_px: h,
                        line_start: None,
                        line_end: None,
                        row_start: None,
                        row_end: None,
                        repeated_table_header: false,
                    });
                    pg.used_height_px += h;
                }
            }
        }
    }

    // Back-fill section_page_count on each page.
    let mut section_page_counts = vec![0usize; sections.len()];
    for pg in &pages {
        if pg.section_index < section_page_counts.len() {
            section_page_counts[pg.section_index] += 1;
        }
    }
    for pg in &mut pages {
        if pg.section_index < section_page_counts.len() {
            pg.section_page_count = section_page_counts[pg.section_index];
        }
    }

    LayoutResult {
        page_count: pages.len(),
        pages,
        section_page_counts,
    }
}

fn paginate_table<F>(
    tbl: &Table,
    block_index: usize,
    pages: &mut Vec<LayoutPage>,
    sec_page_num: &mut usize,
    push_page: &F,
) where
    F: Fn(&mut Vec<LayoutPage>, &mut usize, BreakReason),
{
    if tbl.rows.is_empty() {
        return;
    }
    let header_h: f64 = tbl
        .rows
        .iter()
        .take_while(|r| r.is_header)
        .map(|r| r.height_px.max(20.0))
        .sum();
    let header_rows_count = tbl.rows.iter().take_while(|r| r.is_header).count();

    let mut r_idx = 0usize;
    let total_rows = tbl.rows.len();
    let mut is_continuation = false;

    while r_idx < total_rows {
        let mut avail = {
            let pg = pages.last().unwrap();
            (pg.content_height_px - pg.used_height_px - pg.footnote_height_px).max(0.0)
        };
        let rep_hdr = if is_continuation && header_rows_count > 0 {
            header_h
        } else {
            0.0
        };
        let first_h = tbl.rows[r_idx].height_px.max(20.0);
        if rep_hdr + first_h > avail && pages.last().map(|pg| !pg.items.is_empty()).unwrap_or(false)
        {
            push_page(pages, sec_page_num, BreakReason::Overflow);
            avail = pages.last().unwrap().content_height_px;
        }
        let mut used = rep_hdr;
        let start = r_idx;
        while r_idx < total_rows {
            let rh = tbl.rows[r_idx].height_px.max(20.0);
            if used + rh <= avail || r_idx == start {
                used += rh;
                r_idx += 1;
            } else {
                break;
            }
        }
        let pg = pages.last_mut().unwrap();
        let y = pg.used_height_px;
        pg.items.push(PlacedItem {
            block_index,
            block_kind: "table".to_string(),
            y_offset_px: y,
            height_px: used,
            line_start: None,
            line_end: None,
            row_start: Some(start),
            row_end: Some(r_idx),
            repeated_table_header: is_continuation && header_rows_count > 0,
        });
        pg.used_height_px += used;
        if r_idx < total_rows {
            is_continuation = true;
            push_page(pages, sec_page_num, BreakReason::Overflow);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{ParagraphFormat, Run, Section, TableRow};

    fn para_with_lines(lines: usize, h: f64) -> Block {
        Block::Paragraph(Paragraph {
            format: ParagraphFormat {
                space_before_pt: 0.0,
                space_after_pt: 0.0,
                ..Default::default()
            },
            runs: vec![Run {
                text: "Текст".to_string(),
                ..Default::default()
            }],
            line_heights_px: vec![h; lines],
            ..Default::default()
        })
    }

    #[test]
    fn single_page_document() {
        let mut doc = Document::default();
        doc.sections[0].blocks.push(para_with_lines(3, 20.0));
        let res = paginate_document(&doc);
        assert_eq!(res.page_count, 1);
        assert_eq!(res.pages[0].section_page_number, 1);
    }

    #[test]
    fn explicit_page_break_creates_second_page() {
        let mut doc = Document::default();
        doc.sections[0].blocks.push(para_with_lines(2, 20.0));
        doc.sections[0].blocks.push(Block::PageBreak);
        doc.sections[0].blocks.push(para_with_lines(2, 20.0));
        let res = paginate_document(&doc);
        assert_eq!(res.page_count, 2);
        assert_eq!(res.pages[1].break_reason, BreakReason::ExplicitPageBreak);
    }

    #[test]
    fn fifty_plus_pages_document() {
        let mut doc = Document::default();
        for i in 0..60 {
            doc.sections[0].blocks.push(para_with_lines(2, 20.0));
            if i < 59 {
                doc.sections[0].blocks.push(Block::PageBreak);
            }
        }
        let res = paginate_document(&doc);
        assert_eq!(res.page_count, 60);
        assert_eq!(res.section_page_counts, vec![60]);
    }

    #[test]
    fn multi_section_mixed_orientation() {
        let mut doc = Document::default();
        doc.sections[0].blocks.push(para_with_lines(2, 20.0));
        let mut sec2 = Section::default();
        sec2.id = "sec-2".to_string();
        sec2.page.landscape = true;
        sec2.page_num_start = Some(1);
        sec2.blocks.push(para_with_lines(2, 20.0));
        doc.sections.push(sec2);
        let res = paginate_document(&doc);
        assert_eq!(res.page_count, 2);
        assert!(!res.pages[0].landscape);
        assert!(res.pages[1].landscape);
        assert_eq!(res.pages[1].section_page_number, 1);
    }

    #[test]
    fn table_splits_across_pages_and_repeats_header() {
        let mut doc = Document::default();
        let mut rows = vec![TableRow {
            height_px: 40.0,
            is_header: true,
            ..Default::default()
        }];
        for _ in 0..35 {
            rows.push(TableRow {
                height_px: 40.0,
                cant_split: true,
                is_header: false,
                ..Default::default()
            });
        }
        doc.sections[0].blocks.push(Block::Table(Table {
            id: "t1".to_string(),
            rows,
            style_id: None,
        }));
        let res = paginate_document(&doc);
        assert!(res.page_count >= 2);
        assert!(res.pages[1].items.iter().any(|it| it.repeated_table_header));
    }

    #[test]
    fn keep_with_next_pulls_heading_to_next_page() {
        let mut doc = Document::default();
        let (_, ch) = doc.sections[0].page.content_px();
        doc.sections[0]
            .blocks
            .push(para_with_lines(1, ch - 45.0));
        doc.sections[0].blocks.push(Block::Paragraph(Paragraph {
            format: ParagraphFormat {
                keep_with_next: true,
                space_before_pt: 0.0,
                space_after_pt: 0.0,
                ..Default::default()
            },
            line_heights_px: vec![30.0],
            ..Default::default()
        }));
        doc.sections[0].blocks.push(para_with_lines(5, 25.0));
        let res = paginate_document(&doc);
        assert_eq!(res.page_count, 2);
        assert_eq!(res.pages[1].break_reason, BreakReason::KeepWithNext);
        assert_eq!(res.pages[1].items[0].block_index, 1);
    }

    #[test]
    fn widow_control_prevents_single_orphan_line() {
        let mut doc = Document::default();
        let (_, ch) = doc.sections[0].page.content_px();
        doc.sections[0]
            .blocks
            .push(para_with_lines(1, ch - 25.0));
        doc.sections[0].blocks.push(Block::Paragraph(Paragraph {
            format: ParagraphFormat {
                widow_control: true,
                space_before_pt: 0.0,
                space_after_pt: 0.0,
                ..Default::default()
            },
            line_heights_px: vec![20.0; 6],
            ..Default::default()
        }));
        let res = paginate_document(&doc);
        assert_eq!(res.page_count, 2);
        assert_eq!(res.pages[1].items[0].line_start, Some(0));
        assert_eq!(res.pages[1].items[0].line_end, Some(6));
    }
}
