//! DOCX -> structured [`Document`] importer.

use super::{find_all_descendants, find_descendant, resolve_target, val_attr, OoxmlError};
use super::{zip, REL_OFFICE_DOCUMENT};
use crate::xml::{Element, Node};
use auraword_model::{
    Alignment, Block, CharProps, ChartData, ChartSeries, Comment, DiagramData, Document,
    FieldKind, Inline, Note, NoteKind, PageSetup, ParaProps, Paragraph, Revision, Section,
    StyleDef, TableCell, TableProps,
};
use std::collections::{BTreeMap, HashSet};

type RelMap = BTreeMap<String, (String, String)>; // id -> (type, target)

struct Ctx {
    parts: BTreeMap<String, Vec<u8>>,
    doc_rels: RelMap,
    doc_part: String,
    next_para_id: u32,
    consumed: HashSet<String>,
    chart_cache: BTreeMap<String, ChartData>,
    diagram_cache: BTreeMap<String, DiagramData>,
}

impl Ctx {
    fn fresh_id(&mut self) -> u32 {
        let id = self.next_para_id;
        self.next_para_id += 1;
        id
    }
    fn part_text(&self, name: &str) -> Result<String, OoxmlError> {
        match self.parts.get(name) {
            Some(b) => Ok(String::from_utf8_lossy(b).to_string()),
            None => Err(OoxmlError::MissingPart(name.to_string())),
        }
    }
    fn rel_target_part(&self, rel_id: &str) -> Option<String> {
        self.doc_rels
            .get(rel_id)
            .map(|(_, t)| resolve_target(&self.doc_part, t))
    }
    fn find_rel_by_type(&self, type_suffix: &str) -> Option<String> {
        for (id, (ty, _)) in &self.doc_rels {
            if ty.ends_with(type_suffix) {
                return Some(id.clone());
            }
        }
        None
    }
}

pub fn read_docx(data: &[u8]) -> Result<Document, OoxmlError> {
    let entries = zip::unzip(data)?;
    let mut parts: BTreeMap<String, Vec<u8>> = BTreeMap::new();
    for (name, bytes) in entries {
        if name.ends_with('/') {
            continue; // directory entry
        }
        parts.insert(name, bytes);
    }

    let mut doc = Document::default();
    let mut consumed: HashSet<String> = HashSet::new();

    // --- Content types -----------------------------------------------------
    if let Some(ct_bytes) = parts.get("[Content_Types].xml") {
        consumed.insert("[Content_Types].xml".to_string());
        let root = crate::xml::parse(&String::from_utf8_lossy(ct_bytes))?;
        for ov in root.children_named("Override") {
            if let (Some(pn), Some(ct)) = (ov.attr("PartName"), ov.attr("ContentType")) {
                let key = pn.trim_start_matches('/').to_string();
                doc.content_types.insert(key, ct.to_string());
            }
        }
    }

    // --- Root rels: locate main document part ------------------------------
    let root_rels = parse_rels(&parts, "_rels/.rels");
    consumed.insert("_rels/.rels".to_string());
    let mut doc_part = "word/document.xml".to_string();
    for (_id, (ty, target)) in &root_rels {
        if ty == REL_OFFICE_DOCUMENT {
            doc_part = target.trim_start_matches('/').to_string();
        }
    }

    // --- Document rels ------------------------------------------------------
    let doc_dir = match doc_part.rfind('/') {
        Some(i) => &doc_part[..i + 1],
        None => "",
    };
    let doc_file = match doc_part.rfind('/') {
        Some(i) => &doc_part[i + 1..],
        None => &doc_part,
    };
    let doc_rels_part = format!("{}_rels/{}.rels", doc_dir, doc_file);
    let doc_rels = parse_rels(&parts, &doc_rels_part);
    consumed.insert(doc_rels_part.clone());

    let mut ctx = Ctx {
        parts,
        doc_rels,
        doc_part: doc_part.clone(),
        next_para_id: 1,
        consumed,
        chart_cache: BTreeMap::new(),
        diagram_cache: BTreeMap::new(),
    };

    // --- Core properties ----------------------------------------------------
    for (_id, (ty, target)) in &root_rels {
        if ty.ends_with("core-properties") {
            let part = resolve_target("", target);
            if let Ok(text) = ctx.part_text(&part) {
                if let Ok(root) = crate::xml::parse(&text) {
                    for child in root.element_children() {
                        let key = child.name.clone();
                        doc.core_props
                            .insert(key, child.text_content().trim().to_string());
                    }
                }
                ctx.consumed.insert(part);
            }
        }
    }
    if let Some(t) = doc.core_props.get("dc:title") {
        doc.title = t.clone();
    }
    if let Some(a) = doc.core_props.get("dc:creator") {
        doc.author = a.clone();
    }

    // --- Settings (trackRevisions) ------------------------------------------
    if let Some(rid) = ctx.find_rel_by_type("/settings") {
        if let Some(part) = ctx.rel_target_part(&rid) {
            if let Ok(text) = ctx.part_text(&part) {
                if let Ok(root) = crate::xml::parse(&text) {
                    if find_descendant(&root, "trackRevisions").is_some() {
                        doc.track_changes = true;
                    }
                }
            }
            ctx.consumed.insert(part);
        }
    }

    // --- Styles --------------------------------------------------------------
    if let Some(rid) = ctx.find_rel_by_type("/styles") {
        if let Some(part) = ctx.rel_target_part(&rid) {
            if let Ok(text) = ctx.part_text(&part) {
                parse_styles(&text, &mut doc);
            }
            ctx.consumed.insert(part);
        }
    }

    // --- Comments / notes -----------------------------------------------------
    if let Some(rid) = ctx.find_rel_by_type("/comments") {
        if let Some(part) = ctx.rel_target_part(&rid) {
            if let Ok(text) = ctx.part_text(&part) {
                parse_comments(&text, &mut doc);
            }
            ctx.consumed.insert(part);
        }
    }
    if let Some(rid) = ctx.find_rel_by_type("/footnotes") {
        if let Some(part) = ctx.rel_target_part(&rid) {
            if let Ok(text) = ctx.part_text(&part) {
                parse_notes(&mut ctx, &text, NoteKind::Footnote, &mut doc)?;
            }
            ctx.consumed.insert(part);
        }
    }
    if let Some(rid) = ctx.find_rel_by_type("/endnotes") {
        if let Some(part) = ctx.rel_target_part(&rid) {
            if let Ok(text) = ctx.part_text(&part) {
                parse_notes(&mut ctx, &text, NoteKind::Endnote, &mut doc)?;
            }
            ctx.consumed.insert(part);
        }
    }

    // --- Main document ---------------------------------------------------------
    let doc_text = ctx.part_text(&doc_part)?;
    ctx.consumed.insert(doc_part.clone());
    let root = crate::xml::parse(&doc_text)?;
    let body = root
        .child("body")
        .ok_or_else(|| OoxmlError::Invalid("w:document has no w:body".into()))?;

    let mut sections_end: Vec<(Option<u32>, Element)> = Vec::new(); // (ends_at_para, sectPr)
    let mut blocks: Vec<Block> = Vec::new();
    for child in body.element_children() {
        match child.local() {
            "p" => {
                let para = parse_paragraph(&mut ctx, child);
                // section break inside pPr?
                let sect = child
                    .child("pPr")
                    .and_then(|ppr| ppr.child("sectPr").cloned());
                if let Some(sect_pr) = sect {
                    sections_end.push((Some(para.id), sect_pr));
                }
                blocks.push(Block::Paragraph(para));
            }
            "tbl" => {
                blocks.push(Block::Table {
                    props: parse_table_props(child),
                    rows: parse_table_rows(&mut ctx, child),
                });
            }
            "sectPr" => {
                sections_end.push((None, child.clone()));
            }
            _ => {
                // Unknown body-level elements (e.g. w:bookmarkStart) are
                // ignored structurally; their content is not document text.
            }
        }
    }
    doc.body.blocks = blocks;

    // Sections: all but the last (which has no ends_at) come from paragraph
    // sectPr breaks; the final section is the body-level sectPr.
    let mut sections: Vec<Section> = Vec::new();
    for (ends_at, sect_pr) in &sections_end {
        sections.push(parse_section(&mut ctx, sect_pr, *ends_at));
    }
    if sections.is_empty() {
        sections.push(Section {
            page: PageSetup::default(),
            header: String::new(),
            footer: String::new(),
            header_story: None,
            footer_story: None,
            ends_at_paragraph: None,
        });
    }
    doc.sections = sections;
    ctx.consumed.insert(doc_part);

    // --- Preserved parts & rels ------------------------------------------------
    let preserved_names: HashSet<String> = ctx
        .parts
        .keys()
        .filter(|n| !ctx.consumed.contains(*n))
        .cloned()
        .collect();
    for name in &preserved_names {
        if let Some(bytes) = ctx.parts.get(name) {
            doc.preserved_parts.insert(name.clone(), bytes.clone());
        }
    }
    for (id, (ty, target)) in &ctx.doc_rels {
        let resolved = resolve_target(&doc_part, target);
        if preserved_names.contains(&resolved) {
            doc.preserved_rels.insert(id.clone(), (ty.clone(), target.clone()));
        }
    }

    Ok(doc)
}

fn parse_rels(parts: &BTreeMap<String, Vec<u8>>, part: &str) -> RelMap {
    let mut map = RelMap::new();
    if let Some(bytes) = parts.get(part) {
        if let Ok(root) = crate::xml::parse(&String::from_utf8_lossy(bytes)) {
            for rel in root.children_named("Relationship") {
                if let (Some(id), Some(ty), Some(t)) = (
                    rel.attr("Id"),
                    rel.attr("Type"),
                    rel.attr("Target"),
                ) {
                    map.insert(id.to_string(), (ty.to_string(), t.to_string()));
                }
            }
        }
    }
    map
}

// ---------------------------------------------------------------------------
// Styles / comments / notes
// ---------------------------------------------------------------------------

fn parse_styles(text: &str, doc: &mut Document) {
    let root = match crate::xml::parse(text) {
        Ok(r) => r,
        Err(_) => return,
    };
    for st in root.children_named("style") {
        let style_id = st.attr("w:styleId").unwrap_or("").to_string();
        if style_id.is_empty() {
            continue;
        }
        let style_type = st
            .attr("w:type")
            .unwrap_or("paragraph")
            .to_string();
        let mut def = StyleDef {
            style_id: style_id.clone(),
            style_type,
            ..StyleDef::default()
        };
        def.style_id = style_id;
        if let Some(n) = st.child("name") {
            def.name = val_attr(n).unwrap_or("").to_string();
        }
        if let Some(b) = st.child("basedOn") {
            def.based_on = val_attr(b).map(|s| s.to_string());
        }
        if let Some(n) = st.child("next") {
            def.next = val_attr(n).map(|s| s.to_string());
        }
        if let Some(rpr) = st.child("rPr") {
            let p = parse_rpr(rpr);
            def.font = p.font;
            def.size_pt = p.size_pt;
            def.color = p.color;
            def.bold = p.bold;
            def.italic = p.italic;
        }
        if let Some(ppr) = st.child("pPr") {
            if let Some(ol) = ppr.child("outlineLvl") {
                def.outline_level = val_attr(ol)
                    .and_then(|v| v.parse().ok())
                    .unwrap_or(9);
            }
        }
        if st.child("hidden").is_some() {
            def.hidden = true;
        }
        if st.child("locked").is_some() {
            def.locked = true;
        }
        // Verbatim children for exact round trip.
        let mut raw = String::new();
        for c in &st.children {
            match c {
                Node::Element(e) => raw.push_str(&e.serialize()),
                Node::Text(t) => raw.push_str(t),
            }
        }
        def.raw_body = raw;
        doc.styles.insert(def.style_id.clone(), def);
    }
}

fn parse_comments(text: &str, doc: &mut Document) {
    let root = match crate::xml::parse(text) {
        Ok(r) => r,
        Err(_) => return,
    };
    for c in root.children_named("comment") {
        let id: u32 = c.attr("w:id").and_then(|v| v.parse().ok()).unwrap_or(0);
        let mut paras: Vec<String> = Vec::new();
        for p in c.children_named("p") {
            let mut t = String::new();
            let mut texts: Vec<&Element> = Vec::new();
            find_all_descendants(p, "t", &mut texts);
            for te in texts {
                t.push_str(&te.text_content());
            }
            paras.push(t);
        }
        doc.comments.insert(
            id,
            Comment {
                id,
                author: c.attr("w:author").unwrap_or("").to_string(),
                date: c.attr("w:date").unwrap_or("").to_string(),
                text: paras.join("\n"),
                resolved: false,
            },
        );
    }
}

fn parse_notes(
    ctx: &mut Ctx,
    text: &str,
    kind: NoteKind,
    doc: &mut Document,
) -> Result<(), OoxmlError> {
    let root = crate::xml::parse(text)?;
    let item_name = match kind {
        NoteKind::Footnote => "footnote",
        NoteKind::Endnote => "endnote",
    };
    for item in root.children_named(item_name) {
        if let Some(ty) = item.attr("w:type") {
            if ty == "separator" || ty == "continuationSeparator" || ty == "continuationNotice" {
                continue;
            }
        }
        let id: u32 = item
            .attr("w:id")
            .and_then(|v| v.parse().ok())
            .unwrap_or(0);
        let mut blocks: Vec<Block> = Vec::new();
        for child in item.element_children() {
            match child.local() {
                "p" => blocks.push(Block::Paragraph(parse_paragraph(ctx, child))),
                "tbl" => blocks.push(Block::Table {
                    props: parse_table_props(child),
                    rows: parse_table_rows(ctx, child),
                }),
                _ => {}
            }
        }
        doc.notes.insert(
            id,
            Note {
                id,
                kind,
                body: blocks,
            },
        );
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

fn parse_section(ctx: &mut Ctx, sect_pr: &Element, ends_at: Option<u32>) -> Section {
    let mut page = PageSetup::default();
    if let Some(sz) = sect_pr.child("pgSz") {
        if let Some(w) = sz.attr("w:w").and_then(|v| v.parse().ok()) {
            page.width_twips = w;
        }
        if let Some(h) = sz.attr("w:h").and_then(|v| v.parse().ok()) {
            page.height_twips = h;
        }
        if let Some(o) = sz.attr("w:orient") {
            page.orientation = o.to_string();
        }
    }
    if let Some(mar) = sect_pr.child("pgMar") {
        let get = |attr: &str, cur: u32| mar.attr(attr).and_then(|v| v.parse().ok()).unwrap_or(cur);
        page.margin_top_twips = get("w:top", page.margin_top_twips);
        page.margin_bottom_twips = get("w:bottom", page.margin_bottom_twips);
        page.margin_left_twips = get("w:left", page.margin_left_twips);
        page.margin_right_twips = get("w:right", page.margin_right_twips);
        page.header_distance_twips = get("w:header", page.header_distance_twips);
        page.footer_distance_twips = get("w:footer", page.footer_distance_twips);
    }
    if let Some(cols) = sect_pr.child("cols") {
        page.columns = cols
            .attr("w:num")
            .and_then(|v| v.parse().ok())
            .unwrap_or(1);
    }
    if sect_pr.child("lnNumType").is_some() {
        page.line_numbers = true;
    }

    // Header/footer stories; prefer the "default" reference.
    let mut header_story = None;
    let mut footer_story = None;
    for rf in sect_pr.children_named("headerReference") {
        let rid = rf.attr("r:id").unwrap_or("");
        let ty = rf.attr("w:type").unwrap_or("default");
        if ty == "default" || header_story.is_none() {
            if let Some(part) = ctx.rel_target_part(rid) {
                if let Ok(text) = ctx.part_text(&part) {
                    if let Ok(root) = crate::xml::parse(&text) {
                        header_story = Some(parse_story_blocks(ctx, &root));
                        ctx.consumed.insert(part);
                    }
                }
            }
        }
    }
    for rf in sect_pr.children_named("footerReference") {
        let rid = rf.attr("r:id").unwrap_or("");
        let ty = rf.attr("w:type").unwrap_or("default");
        if ty == "default" || footer_story.is_none() {
            if let Some(part) = ctx.rel_target_part(rid) {
                if let Ok(text) = ctx.part_text(&part) {
                    if let Ok(root) = crate::xml::parse(&text) {
                        footer_story = Some(parse_story_blocks(ctx, &root));
                        ctx.consumed.insert(part);
                    }
                }
            }
        }
    }

    Section {
        page,
        header: String::new(),
        footer: String::new(),
        header_story,
        footer_story,
        ends_at_paragraph: ends_at,
    }
}

fn parse_story_blocks(ctx: &mut Ctx, root: &Element) -> Vec<Block> {
    let mut blocks = Vec::new();
    for child in root.element_children() {
        match child.local() {
            "p" => blocks.push(Block::Paragraph(parse_paragraph(ctx, child))),
            "tbl" => blocks.push(Block::Table {
                props: parse_table_props(child),
                rows: parse_table_rows(ctx, child),
            }),
            _ => {}
        }
    }
    blocks
}

// ---------------------------------------------------------------------------
// Paragraphs and runs
// ---------------------------------------------------------------------------

#[derive(Default)]
enum FieldState {
    #[default]
    Idle,
    Instr(String),
    Placeholder { instr: String, text: String },
}

fn parse_paragraph(ctx: &mut Ctx, p_el: &Element) -> Paragraph {
    let id = ctx.fresh_id();
    let mut para = Paragraph::new(id);
    para.props = ParaProps::default();
    let mut revision: Option<Revision> = None;
    let mut field = FieldState::Idle;

    // w:pPr
    if let Some(ppr) = p_el.child("pPr") {
        apply_ppr(&mut para.props, ppr);
    }

    for child in p_el.element_children() {
        match child.local() {
            "pPr" | "proofErr" | "bookmarkEnd" | "commentRangeEnd" | "rsid" => {}
            "bookmarkStart" => {
                if para.bookmark.is_none() {
                    para.bookmark = val_attr(child).map(|s| s.to_string());
                }
            }
            "r" => {
                parse_run_into(ctx, child, None, None, &mut para, &mut field);
            }
            "ins" => {
                let rev = Revision {
                    author: child.attr("w:author").unwrap_or("").to_string(),
                    date: child.attr("w:date").unwrap_or("").to_string(),
                    inserted: true,
                };
                if revision.is_none() {
                    revision = Some(rev.clone());
                }
                for r in child.children_named("r") {
                    parse_run_into(ctx, r, Some(rev.clone()), None, &mut para, &mut field);
                }
            }
            "del" => {
                let rev = Revision {
                    author: child.attr("w:author").unwrap_or("").to_string(),
                    date: child.attr("w:date").unwrap_or("").to_string(),
                    inserted: false,
                };
                if revision.is_none() {
                    revision = Some(rev.clone());
                }
                for r in child.children_named("r") {
                    parse_run_into(ctx, r, Some(rev.clone()), None, &mut para, &mut field);
                }
            }
            "hyperlink" => {
                let url = child
                    .attr("r:id")
                    .and_then(|rid| ctx.doc_rels.get(rid))
                    .map(|(_, t)| t.clone())
                    .or_else(|| child.attr("w:anchor").map(|a| format!("#{}", a)))
                    .unwrap_or_default();
                for r in child.children_named("r") {
                    parse_run_into(ctx, r, None, Some(url.clone()), &mut para, &mut field);
                }
            }
            "commentRangeStart" => {
                let cid: u32 = child.attr("w:id").and_then(|v| v.parse().ok()).unwrap_or(0);
                para.inlines.push(Inline::CommentMark(cid));
            }
            "fldSimple" => {
                let instr = child.attr("w:instr").unwrap_or("").trim().to_string();
                let placeholder: String = {
                    let mut texts: Vec<&Element> = Vec::new();
                    find_all_descendants(child, "t", &mut texts);
                    texts.iter().map(|e| e.text_content()).collect::<Vec<_>>().join("")
                };
                para.inlines.push(make_field(&instr, &placeholder));
            }
            "smartTag" | "sdt" | "sdtContent" => {
                collect_runs(ctx, child, &mut para, &mut field);
            }
            "oMath" => {
                para.inlines.push(Inline::Equation {
                    raw_xml: child.serialize(),
                    linear: child.text_content(),
                });
            }
            "oMathPara" => {
                if let Some(m) = find_descendant(child, "oMath") {
                    para.inlines.push(Inline::Equation {
                        raw_xml: m.serialize(),
                        linear: m.text_content(),
                    });
                }
            }
            _ => {
                // Unknown paragraph-level elements are skipped; text-bearing
                // wrappers we did not classify get a recursive run scan.
                collect_runs(ctx, child, &mut para, &mut field);
            }
        }
    }

    para.revision = revision;
    merge_text_inlines(&mut para.inlines);
    para
}

fn collect_runs(
    ctx: &mut Ctx,
    el: &Element,
    para: &mut Paragraph,
    field: &mut FieldState,
) {
    for child in el.element_children() {
        match child.local() {
            "r" => parse_run_into(ctx, child, None, None, para, field),
            "oMath" => {
                para.inlines.push(Inline::Equation {
                    raw_xml: child.serialize(),
                    linear: child.text_content(),
                });
            }
            _ => collect_runs(ctx, child, para, field),
        }
    }
}

fn apply_ppr(props: &mut ParaProps, ppr: &Element) {
    if let Some(st) = ppr.child("pStyle") {
        if let Some(v) = val_attr(st) {
            props.style_id = v.to_string();
        }
    }
    if let Some(jc) = ppr.child("jc") {
        props.alignment = match val_attr(jc) {
            Some("center") => Alignment::Center,
            Some("right") => Alignment::Right,
            Some("both") | Some("distribute") => Alignment::Justify,
            _ => Alignment::Left,
        };
    }
    if let Some(sp) = ppr.child("spacing") {
        if let Some(a) = sp.attr("w:after").and_then(|v| v.parse::<f32>().ok()) {
            props.space_after_pt = a / 20.0;
        }
        if let Some(b) = sp.attr("w:before").and_then(|v| v.parse::<f32>().ok()) {
            props.space_before_pt = b / 20.0;
        }
        if let Some(l) = sp.attr("w:line").and_then(|v| v.parse::<f32>().ok()) {
            props.line_spacing = (l / 240.0).max(0.1);
        }
    }
    if ppr.child("keepNext").is_some() {
        props.keep_with_next = true;
    }
}

fn parse_rpr(rpr: &Element) -> CharProps {
    let mut p = CharProps::default();
    let on = |name: &str| -> bool {
        match rpr.child(name) {
            None => false,
            Some(el) => match val_attr(el) {
                Some("0") | Some("false") | Some("off") => false,
                _ => true,
            },
        }
    };
    p.bold = on("b");
    p.italic = on("i");
    if let Some(u) = rpr.child("u") {
        p.underline = val_attr(u) != Some("none");
    }
    p.strike = on("strike");
    if let Some(sz) = rpr.child("sz") {
        if let Some(v) = val_attr(sz).and_then(|v| v.parse::<f32>().ok()) {
            p.size_pt = v / 2.0;
        }
    }
    if let Some(c) = rpr.child("color") {
        if let Some(v) = val_attr(c) {
            if v != "auto" {
                p.color = Some(v.to_string());
            }
        }
    }
    if let Some(f) = rpr.child("rFonts") {
        if let Some(v) = f.attr("w:ascii").or_else(|| f.attr("w:hAnsi")) {
            p.font = v.to_string();
        }
    }
    if let Some(va) = rpr.child("vertAlign") {
        match val_attr(va) {
            Some("superscript") => p.superscript = true,
            Some("subscript") => p.subscript = true,
            _ => {}
        }
    }
    p
}

fn make_field(instr: &str, placeholder: &str) -> Inline {
    let upper = instr.to_uppercase();
    let kind = if upper.starts_with("PAGE") && !upper.starts_with("PAGEREF") {
        FieldKind::Page
    } else if upper.starts_with("NUMPAGES") {
        FieldKind::NumPages
    } else if upper.starts_with("TOC") {
        FieldKind::TableOfContents
    } else if upper.starts_with("HYPERLINK") {
        let url = instr
            .split('"')
            .nth(1)
            .unwrap_or("")
            .to_string();
        FieldKind::Hyperlink { url }
    } else {
        FieldKind::Custom(instr.to_string())
    };
    Inline::Field {
        kind,
        placeholder: placeholder.to_string(),
    }
}

fn parse_run_into(
    ctx: &mut Ctx,
    r_el: &Element,
    _rev: Option<Revision>,
    hyperlink: Option<String>,
    para: &mut Paragraph,
    field: &mut FieldState,
) {
    let props = r_el
        .child("rPr")
        .map(parse_rpr)
        .unwrap_or_default();
    let mut props = props;
    if hyperlink.is_some() {
        // Hyperlink runs render underlined/blue unless rPr says otherwise.
        if r_el.child("rPr").is_none() {
            props.underline = true;
            if props.color.is_none() {
                props.color = Some("0563C1".to_string());
            }
        }
    }

    for child in r_el.element_children() {
        match child.local() {
            "rPr" => {}
            "t" | "delText" => {
                let text = child.text_content();
                match field {
                    FieldState::Instr(_) => {}
                    FieldState::Placeholder { text: acc, .. } => acc.push_str(&text),
                    FieldState::Idle => {
                        if let Some(url) = &hyperlink {
                            para.inlines.push(Inline::Hyperlink {
                                url: url.clone(),
                                text,
                                props: props.clone(),
                            });
                        } else {
                            para.inlines.push(Inline::Text {
                                text,
                                props: props.clone(),
                            });
                        }
                    }
                }
            }
            "instrText" => {
                if let FieldState::Instr(acc) = field {
                    acc.push_str(&child.text_content());
                }
            }
            "fldChar" => {
                match val_attr(child) {
                    Some("begin") => *field = FieldState::Instr(String::new()),
                    Some("separate") => {
                        let instr = match std::mem::replace(field, FieldState::Idle) {
                            FieldState::Instr(s) => s,
                            _ => String::new(),
                        };
                        *field = FieldState::Placeholder {
                            instr,
                            text: String::new(),
                        };
                    }
                    Some("end") => {
                        if let FieldState::Placeholder { instr, text } =
                            std::mem::replace(field, FieldState::Idle)
                        {
                            para.inlines.push(make_field(instr.trim(), &text));
                        } else {
                            *field = FieldState::Idle;
                        }
                    }
                    _ => {}
                }
            }
            "tab" => {
                if matches!(field, FieldState::Idle) {
                    para.inlines.push(Inline::Tab);
                }
            }
            "br" | "cr" => {
                if matches!(field, FieldState::Idle) {
                    para.inlines.push(Inline::Break);
                }
            }
            "footnoteReference" => {
                let id: u32 = child.attr("w:id").and_then(|v| v.parse().ok()).unwrap_or(0);
                para.inlines.push(Inline::FootnoteRef(id));
            }
            "endnoteReference" => {
                let id: u32 = child.attr("w:id").and_then(|v| v.parse().ok()).unwrap_or(0);
                para.inlines.push(Inline::EndnoteRef(id));
            }
            "drawing" => {
                if let Some(inline) = parse_drawing(ctx, child) {
                    para.inlines.push(inline);
                }
            }
            "pict" => {
                para.inlines.push(Inline::Image {
                    drawing_xml: child.serialize(),
                    part_name: String::new(),
                    alt: String::new(),
                });
            }
            "object" => {
                para.inlines.push(Inline::Image {
                    drawing_xml: child.serialize(),
                    part_name: String::new(),
                    alt: String::new(),
                });
            }
            _ => {}
        }
    }
}

fn merge_text_inlines(inlines: &mut Vec<Inline>) {
    let mut out: Vec<Inline> = Vec::with_capacity(inlines.len());
    for inline in inlines.drain(..) {
        let mut merged = false;
        if let Inline::Text { text, props } = &inline {
            if let Some(Inline::Text {
                text: pt,
                props: pp,
            }) = out.last_mut()
            {
                if *pp == *props {
                    pt.push_str(text);
                    merged = true;
                }
            }
        }
        if !merged {
            out.push(inline);
        }
    }
    *inlines = out;
}

// ---------------------------------------------------------------------------
// Drawings: charts, diagrams, pictures
// ---------------------------------------------------------------------------

fn parse_drawing(ctx: &mut Ctx, drawing: &Element) -> Option<Inline> {
    let gd = find_descendant(drawing, "graphicData")?;
    let uri = gd.attr("uri").unwrap_or("").to_string();

    if uri.contains("/chart") {
        let chart_el = find_descendant(gd, "chart")?;
        let rid = chart_el.attr("r:id")?.to_string();
        let part = ctx.rel_target_part(&rid)?;
        let data = load_chart(ctx, &part)?;
        ctx.consumed.insert(part);
        return Some(Inline::Chart(data));
    }
    if uri.contains("/diagram") {
        let rel_ids = find_descendant(gd, "relIds")?;
        let dm = rel_ids.attr("r:dm").unwrap_or("").to_string();
        let part = ctx.rel_target_part(&dm)?;
        let data = load_diagram(ctx, &part)?;
        ctx.consumed.insert(part);
        return Some(Inline::Diagram(data));
    }
    // Picture or unknown graphic: preserve the drawing fragment verbatim.
    let mut part_name = String::new();
    let mut alt = String::new();
    if let Some(blip) = find_descendant(drawing, "blip") {
        if let Some(rid) = blip.attr("r:embed").or_else(|| blip.attr("r:link")) {
            if let Some(p) = ctx.rel_target_part(rid) {
                part_name = p;
            }
        }
    }
    if let Some(doc_pr) = find_descendant(drawing, "docPr") {
        alt = doc_pr
            .attr("descr")
            .or_else(|| doc_pr.attr("name"))
            .unwrap_or("")
            .to_string();
    }
    let frag_el = drawing
        .element_children()
        .next()
        .map(|e| e.serialize())
        .unwrap_or_else(|| drawing.serialize());
    Some(Inline::Image {
        drawing_xml: frag_el,
        part_name,
        alt,
    })
}

fn load_chart(ctx: &mut Ctx, part: &str) -> Option<ChartData> {
    if let Some(c) = ctx.chart_cache.get(part) {
        return Some(c.clone());
    }
    let text = ctx.part_text(part).ok()?;
    let root = crate::xml::parse(&text).ok()?;
    let mut data = ChartData {
        chart_type: "bar".to_string(),
        title: String::new(),
        categories: Vec::new(),
        series: Vec::new(),
        raw_xml: root.serialize(),
    };
    if let Some(chart) = root.child("chart") {
        for child in chart.element_children() {
            let l = child.local();
            if l.ends_with("Chart") {
                data.chart_type = l.trim_end_matches("Chart").to_lowercase();
            }
            if l == "title" {
                data.title = descendant_texts(child, "t").join("");
            }
            if l.ends_with("Chart") {
                let mut sers: Vec<&Element> = Vec::new();
                find_all_descendants(child, "ser", &mut sers);
                for ser in sers {
                    let sdata = parse_series(ser);
                    if data.categories.is_empty() {
                        data.categories = sdata.1.clone();
                    }
                    data.series.push(sdata.0);
                }
            }
        }
    }
    ctx.chart_cache.insert(part.to_string(), data.clone());
    Some(data)
}

fn parse_series(ser: &Element) -> (ChartSeries, Vec<String>) {
    let mut name = String::new();
    let mut values: Vec<f64> = Vec::new();
    let mut categories: Vec<String> = Vec::new();
    if let Some(tx) = ser.child("tx") {
        let mut vs: Vec<&Element> = Vec::new();
        find_all_descendants(tx, "v", &mut vs);
        if let Some(v) = vs.first() {
            name = v.text_content();
        }
        if name.is_empty() {
            name = descendant_texts(tx, "t").join("");
        }
    }
    if let Some(cat) = ser.child("cat") {
        let mut cache: Vec<&Element> = Vec::new();
        find_all_descendants(cat, "v", &mut cache);
        // Values of the strCache/numCache only: descendant order matches
        // cache order for well-formed parts.
        categories = cache.iter().map(|e| e.text_content()).collect();
    }
    if let Some(val) = ser.child("val") {
        let mut cache: Vec<&Element> = Vec::new();
        find_all_descendants(val, "v", &mut cache);
        let mut num_cache: Vec<&Element> = Vec::new();
        if let Some(nc) = find_descendant(val, "numCache") {
            find_all_descendants(nc, "v", &mut num_cache);
        }
        let src = if num_cache.is_empty() { cache } else { num_cache };
        values = src
            .iter()
            .filter_map(|e| e.text_content().parse::<f64>().ok())
            .collect();
    }
    (
        ChartSeries { name, values },
        categories,
    )
}

fn load_diagram(ctx: &mut Ctx, part: &str) -> Option<DiagramData> {
    if let Some(d) = ctx.diagram_cache.get(part) {
        return Some(d.clone());
    }
    let text = ctx.part_text(part).ok()?;
    let root = crate::xml::parse(&text).ok()?;
    let mut nodes: Vec<String> = Vec::new();
    if let Some(pt_lst) = root.child("ptLst") {
        for pt in pt_lst.children_named("pt") {
            let t = descendant_texts(pt, "t").join("");
            if !t.is_empty() {
                nodes.push(t);
            }
        }
    }
    let data = DiagramData {
        kind: "smartart".to_string(),
        nodes,
        raw_xml: root.serialize(),
    };
    ctx.diagram_cache.insert(part.to_string(), data.clone());
    Some(data)
}

fn descendant_texts(el: &Element, local: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut found: Vec<&Element> = Vec::new();
    find_all_descendants(el, local, &mut found);
    for f in found {
        out.push(f.text_content());
    }
    if out.is_empty() {
        // Direct text content fallback.
        let t = el.text_content();
        if !t.trim().is_empty() {
            out.push(t);
        }
    }
    out
}

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

fn parse_table_props(tbl: &Element) -> TableProps {
    let mut props = TableProps::default();
    if let Some(tbl_pr) = tbl.child("tblPr") {
        if let Some(st) = tbl_pr.child("tblStyle") {
            props.style_id = val_attr(st).unwrap_or("").to_string();
        }
        if tbl_pr.child("tblBorders").is_some() {
            props.borders = true;
        }
        if let Some(w) = tbl_pr.child("tblW") {
            props.width_twips = val_attr(w).and_then(|v| v.parse().ok()).unwrap_or(0);
        }
    }
    props
}

fn parse_table_rows(ctx: &mut Ctx, tbl: &Element) -> Vec<Vec<TableCell>> {
    let mut rows = Vec::new();
    for tr in tbl.children_named("tr") {
        let mut row: Vec<TableCell> = Vec::new();
        for tc in tr.children_named("tc") {
            row.push(parse_cell(ctx, tc));
        }
        rows.push(row);
    }
    rows
}

fn parse_cell(ctx: &mut Ctx, tc: &Element) -> TableCell {
    let mut cell = TableCell {
        paragraphs: Vec::new(),
        width_twips: 0,
        vertical_align: "top".to_string(),
        grid_span: 1,
        v_merge: None,
    };
    if let Some(tc_pr) = tc.child("tcPr") {
        if let Some(w) = tc_pr.child("tcW") {
            cell.width_twips = val_attr(w).and_then(|v| v.parse().ok()).unwrap_or(0);
        }
        if let Some(gs) = tc_pr.child("gridSpan") {
            cell.grid_span = val_attr(gs).and_then(|v| v.parse().ok()).unwrap_or(1);
        }
        if let Some(va) = tc_pr.child("vAlign") {
            cell.vertical_align = val_attr(va).unwrap_or("top").to_string();
        }
        if let Some(vm) = tc_pr.child("vMerge") {
            cell.v_merge = Some(val_attr(vm) != Some("restart"));
        }
    }
    collect_cell_paragraphs(ctx, tc, &mut cell.paragraphs);
    if cell.paragraphs.is_empty() {
        cell.paragraphs.push(Paragraph::new(ctx.fresh_id()));
    }
    cell
}

fn collect_cell_paragraphs(ctx: &mut Ctx, el: &Element, out: &mut Vec<Paragraph>) {
    for child in el.element_children() {
        match child.local() {
            "p" => out.push(parse_paragraph(ctx, child)),
            "tbl" => {
                // Nested table: flatten its cell paragraphs (documented
                // limitation — the nested grid cannot be represented yet).
                for tr in child.children_named("tr") {
                    for tc in tr.children_named("tc") {
                        collect_cell_paragraphs(ctx, tc, out);
                    }
                }
            }
            "tcPr" => {}
            _ => {}
        }
    }
}
