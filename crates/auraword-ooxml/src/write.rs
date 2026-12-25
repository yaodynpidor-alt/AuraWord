//! Structured [`Document`] -> DOCX exporter.
//!
//! Generated parts (document, styles, comments, footnotes/endnotes,
//! settings, headers/footers, charts, diagrams) are rebuilt from the model.
//! Preserved parts are streamed back byte-for-byte with their original
//! relationships and content types.

use super::{
    part_bytes, parse_fragment, OoxmlError, CT_CHART, CT_COMMENTS, CT_CORE_PROPS,
    CT_DIAGRAM_DATA, CT_DOCUMENT, CT_ENDNOTES, CT_FOOTER, CT_FOOTNOTES, CT_HEADER,
    CT_SETTINGS, CT_STYLES, NS_A, NS_C, NS_CT, NS_DGM, NS_M, NS_PIC, NS_R, NS_REL, NS_W,
    NS_WP, REL_CHART, REL_COMMENTS, REL_CORE_PROPS, REL_DIAGRAM_DATA, REL_ENDNOTES,
    REL_FOOTER, REL_FOOTNOTES, REL_HEADER, REL_OFFICE_DOCUMENT, REL_SETTINGS, REL_STYLES,
};
use crate::xml::{Element, Node};
use auraword_model::{
    CharProps, ChartData, DiagramData, Document, FieldKind, Inline, NoteKind, Paragraph,
    StyleDef,
};
use std::collections::{BTreeMap, HashMap, HashSet};

struct WCtx {
    /// (id, type, target) generated relationships for word/document.xml.
    rels: Vec<(String, String, String)>,
    used_ids: HashSet<String>,
    next_rid: u32,
    /// Extra generated parts (name -> bytes): headers, footers, charts, diagrams.
    extra_parts: Vec<(String, Vec<u8>)>,
    chart_seq: u32,
    diagram_seq: u32,
    header_seq: u32,
    footer_seq: u32,
    ins_seq: u32,
    /// Paragraph id -> section index ending at that paragraph.
    section_breaks: HashMap<u32, usize>,
    sections: Vec<auraword_model::Section>,
    /// footnote/endnote old id -> emitted id (avoids separator ids 0/1).
    note_remap: HashMap<(NoteKind, u32), u32>,
    footnote_ids_used: HashSet<u32>,
    endnote_ids_used: HashSet<u32>,
}

impl WCtx {
    fn fresh_rid(&mut self) -> String {
        loop {
            let id = format!("rId{}", self.next_rid);
            self.next_rid += 1;
            if !self.used_ids.contains(&id) {
                self.used_ids.insert(id.clone());
                return id;
            }
        }
    }
    fn add_rel(&mut self, ty: &str, target: &str) -> String {
        let id = self.fresh_rid();
        self.rels.push((id.clone(), ty.to_string(), target.to_string()));
        id
    }
    fn remap_note(&self, kind: NoteKind, id: u32) -> u32 {
        self.note_remap.get(&(kind, id)).copied().unwrap_or(id)
    }
}

fn el(name: &str) -> Element {
    Element::new(name)
}

fn el_text(name: &str, text: &str) -> Element {
    let mut e = Element::new(name);
    e.push_text(text);
    e
}

fn el_val(name: &str, val: &str) -> Element {
    let mut e = Element::new(name);
    e.set_attr("w:val", val);
    e
}

fn rpr_element(props: &CharProps) -> Element {
    let mut rpr = el("w:rPr");
    if !props.font.is_empty() {
        let mut fonts = el("w:rFonts");
        fonts.set_attr("w:ascii", &props.font);
        fonts.set_attr("w:hAnsi", &props.font);
        rpr.push_child(fonts);
    }
    if props.bold {
        rpr.push_child(el("w:b"));
    }
    if props.italic {
        rpr.push_child(el("w:i"));
    }
    if props.underline {
        rpr.push_child(el_val("w:u", "single"));
    }
    if props.strike {
        rpr.push_child(el("w:strike"));
    }
    let half = (props.size_pt * 2.0).round().max(2.0) as u32;
    rpr.push_child(el_val("w:sz", &half.to_string()));
    rpr.push_child(el_val("w:szCs", &half.to_string()));
    if let Some(c) = &props.color {
        if !c.is_empty() {
            rpr.push_child(el_val("w:color", c));
        }
    }
    if props.superscript {
        rpr.push_child(el_val("w:vertAlign", "superscript"));
    } else if props.subscript {
        rpr.push_child(el_val("w:vertAlign", "subscript"));
    }
    rpr
}

fn text_run_element(props: &CharProps, text: &str, deleted: bool) -> Element {
    let mut r = el("w:r");
    r.push_child(rpr_element(props));
    let tname = if deleted { "w:delText" } else { "w:t" };
    let mut t = el(tname);
    if text.starts_with(' ')
        || text.ends_with(' ')
        || text.contains("  ")
        || text.contains('\t')
    {
        t.set_attr("xml:space", "preserve");
    }
    t.push_text(text);
    r.push_child(t);
    r
}

pub fn write_docx(doc: &Document) -> Result<Vec<u8>, OoxmlError> {
    let mut ctx = WCtx {
        rels: Vec::new(),
        used_ids: doc.preserved_rels.keys().cloned().collect(),
        next_rid: 1,
        extra_parts: Vec::new(),
        chart_seq: 0,
        diagram_seq: 0,
        header_seq: 0,
        footer_seq: 0,
        ins_seq: 5000,
        section_breaks: HashMap::new(),
        sections: doc.sections.clone(),
        note_remap: HashMap::new(),
        footnote_ids_used: HashSet::from([0, 1]),
        endnote_ids_used: HashSet::from([0, 1]),
    };

    // Note id remapping: avoid separator ids 0/1.
    {
        let mut fn_ids: Vec<u32> = doc
            .notes
            .values()
            .filter(|n| n.kind == NoteKind::Footnote)
            .map(|n| n.id)
            .collect();
        fn_ids.sort_unstable();
        for id in fn_ids {
            let mut nid = if id < 2 { id + 2 } else { id };
            while ctx.footnote_ids_used.contains(&nid) {
                nid += 1;
            }
            ctx.footnote_ids_used.insert(nid);
            ctx.note_remap.insert((NoteKind::Footnote, id), nid);
        }
        let mut en_ids: Vec<u32> = doc
            .notes
            .values()
            .filter(|n| n.kind == NoteKind::Endnote)
            .map(|n| n.id)
            .collect();
        en_ids.sort_unstable();
        for id in en_ids {
            let mut nid = if id < 2 { id + 2 } else { id };
            while ctx.endnote_ids_used.contains(&nid) {
                nid += 1;
            }
            ctx.endnote_ids_used.insert(nid);
            ctx.note_remap.insert((NoteKind::Endnote, id), nid);
        }
    }

    // Section breaks keyed by ending paragraph (all but final section).
    for (idx, sec) in doc.sections.iter().enumerate() {
        if let Some(pid) = sec.ends_at_paragraph {
            ctx.section_breaks.insert(pid, idx);
        }
    }

    // document.xml ------------------------------------------------------------
    let document_xml = build_document_xml(doc, &mut ctx)?;

    let mut parts: Vec<(String, Vec<u8>)> = Vec::new();
    parts.push(("word/document.xml".to_string(), part_bytes(&document_xml)));

    // extra parts generated while building the document (charts, diagrams,
    // headers, footers) — must be added before rels/content-types finalization
    let mut generated_overrides: [(&str, &str); 0] = [];
    let _ = &mut generated_overrides;

    // styles ------------------------------------------------------------------
    let styles_xml = build_styles_xml(doc);
    parts.push(("word/styles.xml".to_string(), part_bytes(&styles_xml)));
    ctx.add_rel(REL_STYLES, "styles.xml");

    // comments ----------------------------------------------------------------
    if !doc.comments.is_empty() {
        let cxml = build_comments_xml(doc);
        parts.push(("word/comments.xml".to_string(), part_bytes(&cxml)));
        ctx.add_rel(REL_COMMENTS, "comments.xml");
    }

    // footnotes / endnotes ------------------------------------------------------
    if doc.notes.values().any(|n| n.kind == NoteKind::Footnote) {
        let fxml = build_notes_xml(doc, &mut ctx, NoteKind::Footnote)?;
        parts.push(("word/footnotes.xml".to_string(), part_bytes(&fxml)));
        ctx.add_rel(REL_FOOTNOTES, "footnotes.xml");
    }
    if doc.notes.values().any(|n| n.kind == NoteKind::Endnote) {
        let exml = build_notes_xml(doc, &mut ctx, NoteKind::Endnote)?;
        parts.push(("word/endnotes.xml".to_string(), part_bytes(&exml)));
        ctx.add_rel(REL_ENDNOTES, "endnotes.xml");
    }

    // settings ------------------------------------------------------------------
    let settings_xml = build_settings_xml(doc);
    parts.push(("word/settings.xml".to_string(), part_bytes(&settings_xml)));
    ctx.add_rel(REL_SETTINGS, "settings.xml");

    // extra generated parts (headers/footers/charts/diagrams registered in ctx)
    let extra = std::mem::take(&mut ctx.extra_parts);
    let has_charts = extra.iter().any(|(n, _)| n.starts_with("word/charts/"));
    let has_diagrams = extra.iter().any(|(n, _)| n.starts_with("word/diagrams/"));
    let has_headers = extra.iter().any(|(n, _)| n.starts_with("word/header"));
    let has_footers = extra.iter().any(|(n, _)| n.starts_with("word/footer"));
    for (name, bytes) in extra {
        parts.push((name, bytes));
    }

    // preserved rels (verbatim, skipping ids now generated)
    let generated_ids: HashSet<&str> = ctx.rels.iter().map(|(id, _, _)| id.as_str()).collect();
    let mut all_rels: Vec<(String, String, String)> = ctx.rels.clone();
    for (id, (ty, target)) in &doc.preserved_rels {
        if !generated_ids.contains(id.as_str()) {
            all_rels.push((id.clone(), ty.clone(), target.clone()));
        }
    }

    // document rels part ---------------------------------------------------------
    {
        let mut root = el("Relationships");
        root.set_attr("xmlns", NS_REL);
        let mut sorted = all_rels.clone();
        sorted.sort_by(|a, b| {
            let na: u64 = a.0.trim_start_matches("rId").parse().unwrap_or(u64::MAX);
            let nb: u64 = b.0.trim_start_matches("rId").parse().unwrap_or(u64::MAX);
            na.cmp(&nb)
        });
        for (id, ty, target) in sorted {
            let mut rel = el("Relationship");
            rel.set_attr("Id", &id);
            rel.set_attr("Type", &ty);
            rel.set_attr("Target", &target);
            root.push_child(rel);
        }
        parts.push((
            "word/_rels/document.xml.rels".to_string(),
            part_bytes(&root),
        ));
    }

    // core properties --------------------------------------------------------------
    let mut core_props = doc.core_props.clone();
    if doc.title.is_empty() {
        core_props.entry("dc:title".into()).or_insert_with(String::new);
    }
    if !core_props.is_empty() {
        let cxml = build_core_props_xml(doc, &core_props);
        parts.push(("docProps/core.xml".to_string(), part_bytes(&cxml)));
    }

    // root rels -----------------------------------------------------------------------
    {
        let mut root = el("Relationships");
        root.set_attr("xmlns", NS_REL);
        let mut r1 = el("Relationship");
        r1.set_attr("Id", "rId1");
        r1.set_attr("Type", REL_OFFICE_DOCUMENT);
        r1.set_attr("Target", "word/document.xml");
        root.push_child(r1);
        if !core_props.is_empty() {
            let mut r2 = el("Relationship");
            r2.set_attr("Id", "rId2");
            r2.set_attr("Type", REL_CORE_PROPS);
            r2.set_attr("Target", "docProps/core.xml");
            root.push_child(r2);
        }
        parts.push(("_rels/.rels".to_string(), part_bytes(&root)));
    }

    // [Content_Types].xml ---------------------------------------------------------------
    {
        let mut root = el("Types");
        root.set_attr("xmlns", NS_CT);
        let mut def = |ext: &str, ty: &str, root: &mut Element| {
            let mut d = el("Default");
            d.set_attr("Extension", ext);
            d.set_attr("ContentType", ty);
            root.push_child(d);
        };
        def("rels", "application/vnd.openxmlformats-package.relationships+xml", &mut root);
        def("xml", "application/xml", &mut root);
        let mut ov = |pn: &str, ct: &str, root: &mut Element| {
            let mut o = el("Override");
            o.set_attr("PartName", pn);
            o.set_attr("ContentType", ct);
            root.push_child(o);
        };
        ov("/word/document.xml", CT_DOCUMENT, &mut root);
        ov("/word/styles.xml", CT_STYLES, &mut root);
        ov("/word/settings.xml", CT_SETTINGS, &mut root);
        if !doc.comments.is_empty() {
            ov("/word/comments.xml", CT_COMMENTS, &mut root);
        }
        if doc.notes.values().any(|n| n.kind == NoteKind::Footnote) {
            ov("/word/footnotes.xml", CT_FOOTNOTES, &mut root);
        }
        if doc.notes.values().any(|n| n.kind == NoteKind::Endnote) {
            ov("/word/endnotes.xml", CT_ENDNOTES, &mut root);
        }
        if !core_props.is_empty() without_unused(core_props_is_empty(&core_props)) {
            ov("/docProps/core.xml", CT_CORE_PROPS, &mut root);
        }
        if has_headers {
            for (name, _) in parts.iter().filter(|(n, _)| n.starts_with("word/header")) {
                let pn = format!("/{}", name);
                ov(&pn, CT_HEADER, &mut root);
            }
        }
        if has_footers {
            for (name, _) in parts.iter().filter(|(n, _)| n.starts_with("word/footer")) {
                let pn = format!("/{}", name);
                ov(&pn, CT_FOOTER, &mut root);
            }
        }
        if has_charts {
            for (name, _) in parts.iter().filter(|(n, _)| n.starts_with("word/charts/")) {
                let pn = format!("/{}", name);
                ov(&pn, CT_CHART, &mut root);
            }
        }
        if has_diagrams {
            for (name, _) in parts.iter().filter(|(n, _)| n.starts_with("word/diagrams/")) {
                let pn = format!("/{}", name);
                ov(&pn, CT_DIAGRAM_DATA, &mut root);
            }
        }
        // Preserved parts keep their original content types.
        let generated_names: HashSet<&str> = parts.iter().map(|(n, _)| n.as_str()).collect();
        for (pname, pbytes) in &doc.preserved_parts {
            if generated_names.contains(pname.as_str()) {
                continue;
            }
            let ct = doc
                .content_types
                .get(pname)
                .cloned()
                .unwrap_or_else(|| infer_content_type(pname));
            let pn = format!("/{}", pname);
            ov(&pn, &ct, &mut root);
            let _ = pbytes;
        }
        parts.push((
            "[Content_Types].xml".to_string(),
            part_bytes(&root),
        ));
    }

    // preserved parts verbatim -----------------------------------------------------------
    let existing: HashSet<String> = parts.iter().map(|(n, _)| n.clone()).collect();
    for (name, bytes) in &doc.preserved_parts {
        if !existing.contains(name) {
            parts.push((name.clone(), bytes.clone()));
        }
    }

    // [Content_Types].xml first (convention; readers don't require it)
    parts.sort_by(|a, b| {
        let rank = |n: &str| {
            if n == "[Content_Types].xml" {
                0
            } else if n == "_rels/.rels" {
                1
            } else {
                2
            }
        };
        rank(&a.0).cmp(&rank(&b.0))
    });

    Ok(super::zip::zip(&parts))
}

fn infer_content_type(part: &str) -> String {
    let ext = part.rsplit('.').next().unwrap_or("").to_lowercase();
    match ext.as_str() {
        "xml" => "application/xml".into(),
        "png" => "image/png".into(),
        "jpg" | "jpeg" => "image/jpeg".into(),
        "gif" => "image/gif".into(),
        "emf" => "image/x-emf".into(),
        "wmf" => "image/x-wmf".into(),
        "bin" => "application/vnd.openxmlformats-officedocument.oleObject".into(),
        _ => "application/octet-stream".into(),
    }
}

// ---------------------------------------------------------------------------
// document.xml
// ---------------------------------------------------------------------------

fn build_document_xml(doc: &Document, ctx: &mut WCtx) -> Result<Element, OoxmlError> {
    let mut root = el("w:document");
    root.set_attr("xmlns:w", NS_W);
    root.set_attr("xmlns:r", NS_R);
    root.set_attr("xmlns:m", NS_M);
    root.set_attr("xmlns:wp", NS_WP);
    root.set_attr("xmlns:a", NS_A);
    root.set_attr("xmlns:pic", NS_PIC);
    root.set_attr("xmlns:c", NS_C);
    root.set_attr("xmlns:dgm", NS_DGM);
    root.set_attr("xmlns:o", "urn:schemas-microsoft-com:office:office");
    root.set_attr("xmlns:v", "urn:schemas-microsoft-com:vml");
    root.set_attr("mc:Ignorable", "wp14");
    root.set_attr("xmlns:wp14", "http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing");

    let mut body = el("w:body");
    for block in &doc.body.blocks {
        body.push_child(block_element(ctx, block)?);
    }
    // final sectPr from the last section
    let last_idx = doc.sections.len().saturating_sub(1);
    if let Some(sec) = doc.sections.get(last_idx) {
        body.push_child(section_element(ctx, sec)?);
    }
    root.push_child(body);
    Ok(root)
}

fn block_element(ctx: &mut WCtx, block: &auraword_model::Block) -> Result<Element, OoxmlError> {
    use auraword_model::Block;
    match block {
        Block::Paragraph(p) => paragraph_element(ctx, p),
        Block::Table { props, rows } => table_element(ctx, props, rows),
    }
}

fn paragraph_element(ctx: &mut WCtx, p: &Paragraph) -> Result<Element, OoxmlError> {
    let mut pel = el("w:p");

    // pPr
    let mut ppr = el("w:pPr");
    if !p.props.style_id.is_empty() {
        ppr.push_child(el_val("w:pStyle", &p.props.style_id));
    }
    if p.props.keep_with_next {
        ppr.push_child(el("w:keepNext"));
    }
    {
        let jc = match p.props.alignment {
            auraword_model::Alignment::Left => "left",
            auraword_model::Alignment::Center => "center",
            auraword_model::Alignment::Right => "right",
            auraword_model::Alignment::Justify => "both",
        };
        ppr.push_child(el_val("w:jc", jc));
    }
    {
        let mut spacing = el("w:spacing");
        if p.props.space_before_pt > 0.0 {
            spacing.set_attr(
                "w:before",
                &((p.props.space_before_pt * 20.0).round() as u32).to_string(),
            );
        }
        if p.props.space_after_pt > 0.0 {
            spacing.set_attr(
                "w:after",
                &((p.props.space_after_pt * 20.0).round() as u32).to_string(),
            );
        }
        if (p.props.line_spacing - 1.0).abs() > 0.001 {
            spacing.set_attr(
                "w:line",
                &((p.props.line_spacing * 240.0).round() as u32).to_string(),
            );
            spacing.set_attr("w:lineRule", "auto");
        }
        if !spacing.attrs.is_empty() {
            ppr.push_child(spacing);
        }
    }
    // section break ending at this paragraph
    if let Some(&sec_idx) = ctx.section_breaks.get(&p.id) {
        let sec = ctx.sections[sec_idx].clone();
        ppr.push_child(section_element(ctx, &sec)?);
    }
    if !ppr.children.is_empty() {
        pel.push_child(ppr);
    }

    if let Some(bm) = &p.bookmark {
        let mut bs = el("w:bookmarkStart");
        bs.set_attr("w:id", "0");
        bs.set_attr("w:name", bm);
        pel.push_child(bs);
    }

    let deleted = matches!(&p.revision, Some(r) if !r.inserted);
    let inserted = matches!(&p.revision, Some(r) if r.inserted);

    let mut children: Vec<Element> = Vec::new();
    let mut open_comment: Option<u32> = None;

    let mut close_comment = |children: &mut Vec<Element>, open: &mut Option<u32>| {
        if let Some(cid) = open.take() {
            let mut end = el("w:commentRangeEnd");
            end.set_attr("w:id", &cid.to_string());
            children.push(end);
            let mut r = el("w:r");
            let mut cr = el("w:commentReference");
            cr.set_attr("w:id", &cid.to_string());
            r.push_child(cr);
            children.push(r);
        }
    };

    for inline in &p.inlines {
        match inline {
            Inline::Text { text, props } => {
                if !text.is_empty() {
                    children.push(text_run_element(props, text, deleted));
                }
            }
            Inline::Hyperlink { url, text, props } => {
                if deleted {
                    children.push(text_run_element(props, text, true));
                } else {
                    let rid = ctx.add_rel(
                        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink",
                        url,
                    );
                    let mut hl = el("w:hyperlink");
                    hl.set_attr("r:id", &rid);
                    hl.push_child(text_run_element(props, text, false));
                    children.push(hl);
                }
            }
            Inline::Break => {
                let mut r = el("w:r");
                r.push_child(el("w:br"));
                children.push(r);
            }
            Inline::Tab => {
                let mut r = el("w:r");
                r.push_child(el("w:tab"));
                children.push(r);
            }
            Inline::Field { kind, placeholder } => {
                let instr = field_instruction(kind);
                let mut fs = el("w:fldSimple");
                fs.set_attr("w:instr", &instr);
                let ph = if placeholder.is_empty() {
                    field_default_placeholder(kind)
                } else {
                    placeholder.as_str()
                };
                fs.push_child(text_run_element(&CharProps::default(), ph, deleted));
                children.push(fs);
            }
            Inline::FootnoteRef(id) => {
                let nid = ctx.remap_note(NoteKind::Footnote, *id);
                let mut r = el("w:r");
                let mut fr = el("w:footnoteReference");
                fr.set_attr("w:id", &nid.to_string());
                r.push_child(fr);
                children.push(r);
            }
            Inline::EndnoteRef(id) => {
                let nid = ctx.remap_note(NoteKind::Endnote, *id);
                let mut r = el("w:r");
                let mut er = el("w:endnoteReference");
                er.set_attr("w:id", &nid.to_string());
                r.push_child(er);
                children.push(r);
            }
            Inline::CommentMark(cid) => {
                close_comment(&mut children, &mut open_comment);
                let mut start = el("w:commentRangeStart");
                start.set_attr("w:id", &cid.to_string());
                children.push(start);
                open_comment = Some(*cid);
            }
            Inline::Equation { raw_xml, .. } => {
                let nodes = parse_fragment(raw_xml)?;
                for n in nodes {
                    if let Node::Element(e) = n {
                        children.push(e);
                    }
                }
            }
            Inline::Chart(data) => {
                children.push(chart_run(ctx, data)?);
            }
            Inline::Diagram(data) => {
                children.push(diagram_run(ctx, data)?);
            }
            Inline::Image { drawing_xml, .. } => {
                let nodes = parse_fragment(drawing_xml)?;
                let mut r = el("w:r");
                for n in nodes {
                    if let Node::Element(e) = n {
                        r.push_child(e);
                    }
                }
                children.push(r);
            }
        }
    }
    close_comment(&mut children, &mut open_comment);

    if inserted || deleted {
        let rev = p.revision.as_ref().unwrap();
        let wrap_name = if inserted { "w:ins" } else { "w:del" };
        let mut wrap = el(wrap_name);
        wrap.set_attr("w:id", &ctx.ins_seq.to_string());
        ctx.ins_seq += 1;
        if !rev.author.is_empty() {
            wrap.set_attr("w:author", &rev.author);
        }
        if !rev.date.is_empty() {
            wrap.set_attr("w:date", &rev.date);
        }
        for c in children {
            wrap.push_child(c);
        }
        pel.push_child(wrap);
    } else {
        for c in children {
            pel.push_child(c);
        }
    }

    if let Some(bm) = &p.bookmark {
        let mut be = el("w:bookmarkEnd");
        be.set_attr("w:id", "0");
        let _ = bm;
        pel.push_child(be);
    }
    Ok(pel)
}

fn field_instruction(kind: &FieldKind) -> String {
    match kind {
        FieldKind::Page => " PAGE ".to_string(),
        FieldKind::NumPages => " NUMPAGES ".to_string(),
        FieldKind::TableOfContents => " TOC \\o \"1-3\" \\h \\z \\u ".to_string(),
        FieldKind::Hyperlink { url } => format!(" HYPERLINK \"{}\" ", url),
        FieldKind::Custom(s) => format!(" {} ", s),
    }
}

fn field_default_placeholder(kind: &FieldKind) -> &'static str {
    match kind {
        FieldKind::Page => "1",
        FieldKind::NumPages => "1",
        FieldKind::TableOfContents => "",
        FieldKind::Hyperlink { .. } => "",
        FieldKind::Custom(_) => "",
    }
}

fn section_element(
    ctx: &mut WCtx,
    sec: &auraword_model::Section,
) -> Result<Element, OoxmlError> {
    let mut sect = el("w:sectPr");
    let pg = &sec.page;
    {
        let mut sz = el("w:pgSz");
        sz.set_attr("w:w", &pg.width_twips.to_string());
        sz.set_attr("w:h", &pg.height_twips.to_string());
        if pg.orientation == "landscape" {
            sz.set_attr("w:orient", "landscape");
        }
        sect.push_child(sz);
    }
    {
        let mut mar = el("w:pgMar");
        mar.set_attr("w:top", &pg.margin_top_twips.to_string());
        mar.set_attr("w:right", &pg.margin_right_twips.to_string());
        mar.set_attr("w:bottom", &pg.margin_bottom_twips.to_string());
        mar.set_attr("w:left", &pg.margin_left_twips.to_string());
        mar.set_attr("w:header", &pg.header_distance_twips.to_string());
        mar.set_attr("w:footer", &pg.footer_distance_twips.to_string());
        mar.set_attr("w:gutter", "0");
        sect.push_child(mar);
    }
    {
        let mut cols = el("w:cols");
        cols.set_attr("w:num", &pg.columns.to_string());
        cols.set_attr("w:space", "720");
        sect.push_child(cols);
    }
    if pg.line_numbers {
        let mut ln = el("w:lnNumType");
        ln.set_attr("w:countBy", "1");
        ln.set_attr("w:start", "0");
        ln.set_attr("w:distance", "360");
        ln.set_attr("w:restart", "continuous");
        sect.push_child(ln);
    }
    // headers / footers
    if let Some(story) = &sec.header_story {
        let rid = header_footer_part(ctx, story, true)?;
        let mut href = el("w:headerReference");
        href.set_attr("w:type", "default");
        href.set_attr("r:id", &rid);
        sect.push_child(href);
    }
    if let Some(story) = &sec.footer_story {
        let rid = header_footer_part(ctx, story, false)?;
        let mut fref = el("w:footerReference");
        fref.set_attr("w:type", "default");
        fref.set_attr("r:id", &rid);
        sect.push_child(fref);
    }
    Ok(sect)
}

fn header_footer_part(
    ctx: &mut WCtx,
    story: &[auraword_model::Block],
    is_header: bool,
) -> Result<String, OoxmlError> {
    let (root_name, rel_ty, seq) = if is_header {
        ctx.header_seq += 1;
        ("w:hdr", REL_HEADER, ctx.header_seq)
    } else {
        ctx.footer_seq += 1;
        ("w:ftr", REL_FOOTER, ctx.footer_seq)
    };
    let fname = if is_header {
        format!("header{}.xml", seq)
    } else {
        format!("footer{}.xml", seq)
    };
    let mut root = el(root_name);
    root.set_attr("xmlns:w", NS_W);
    root.set_attr("xmlns:r", NS_R);
    for block in story {
        root.push_child(block_element(ctx, block)?);
    }
    ctx.extra_parts
        .push((format!("word/{}", fname), part_bytes(&root)));
    Ok(ctx.add_rel(rel_ty, &fname))
}

fn table_element(
    ctx: &mut WCtx,
    props: &auraword_model::TableProps,
    rows: &[Vec<auraword_model::TableCell>],
) -> Result<Element, OoxmlError> {
    let mut tbl = el("w:tbl");
    let mut tbl_pr = el("w:tblPr");
    if !props.style_id.is_empty() {
        tbl_pr.push_child(el_val("w:tblStyle", &props.style_id));
    }
    {
        let mut w = el("w:tblW");
        w.set_attr("w:w", "0");
        w.set_attr("w:type", "auto");
        tbl_pr.push_child(w);
    }
    if props.borders {
        let mut borders = el("w:tblBorders");
        for side in ["w:top", "w:left", "w:bottom", "w:right", "w:insideH", "w:insideV"] {
            let mut b = el(side);
            b.set_attr("w:val", "single");
            b.set_attr("w:sz", "4");
            b.set_attr("w:space", "0");
            b.set_attr("w:color", "auto");
            borders.push_child(b);
        }
        tbl_pr.push_child(borders);
    }
    tbl.push_child(tbl_pr);

    // grid
    let ncols = rows.iter().map(|r| r.len()).max().unwrap_or(0);
    if ncols > 0 {
        let mut grid = el("w:tblGrid");
        let colw = if props.width_twips > 0 {
            props.width_twips / ncols as u32
        } else {
            0
        };
        for _ in 0..ncols {
            let mut gc = el("w:gridCol");
            gc.set_attr("w:w", &colw.to_string());
            grid.push_child(gc);
        }
        tbl.push_child(grid);
    }

    for row in rows {
        let mut tr = el("w:tr");
        for cell in row {
            let mut tc = el("w:tc");
            let mut tc_pr = el("w:tcPr");
            if cell.width_twips > 0 {
                let mut w = el("w:tcW");
                w.set_attr("w:w", &cell.width_twips.to_string());
                w.set_attr("w:type", "dxa");
                tc_pr.push_child(w);
            }
            if cell.grid_span > 1 {
                tc_pr.push_child(el_val("w:gridSpan", &cell.grid_span.to_string()));
            }
            if let Some(vm) = cell.v_merge {
                if vm {
                    tc_pr.push_child(el_val("w:vMerge", "restart"));
                } else {
                    tc_pr.push_child(el("w:vMerge"));
                }
            }
            if cell.vertical_align != "top" {
                tc_pr.push_child(el_val("w:vAlign", &cell.vertical_align));
            }
            if !tc_pr.children.is_empty() {
                tc.push_child(tc_pr);
            }
            if cell.paragraphs.is_empty() {
                tc.push_child(el("w:p"));
            } else {
                for p in &cell.paragraphs {
                    tc.push_child(paragraph_element(ctx, p)?);
                }
            }
            tr.push_child(tc);
        }
        tbl.push_child(tr);
    }
    Ok(tbl)
}

// ---------------------------------------------------------------------------
// Charts / diagrams
// ---------------------------------------------------------------------------

fn drawing_run(ctx: &mut WCtx, inner: Element, docpr_id: u32, name: &str) -> Element {
    let mut r = el("w:r");
    let mut drawing = el("w:drawing");
    let mut inline = el("wp:inline");
    inline.set_attr("distT", "0");
    inline.set_attr("distB", "0");
    inline.set_attr("distL", "0");
    inline.set_attr("distR", "0");
    let mut extent = el("wp:extent");
    extent.set_attr("cx", "5486400");
    extent.set_attr("cy", "3200400");
    inline.push_child(extent);
    let mut effect = el("wp:effectExtent");
    effect.set_attr("l", "0");
    effect.set_attr("t", "0");
    effect.set_attr("r", "0");
    effect.set_attr("b", "0");
    inline.push_child(effect);
    let mut doc_pr = el("wp:docPr");
    doc_pr.set_attr("id", &docpr_id.to_string());
    doc_pr.set_attr("name", name);
    inline.push_child(doc_pr);
    inline.push_child(inner);
    drawing.push_child(inline);
    r.push_child(drawing);
    r
}

fn graphic_element(uri: &str, data_el: Element) -> Element {
    let mut graphic = el("a:graphic");
    let mut gd = el("a:graphicData");
    gd.set_attr("uri", uri);
    gd.push_child(data_el);
    graphic.push_child(gd);
    graphic
}

fn chart_run(ctx: &mut WCtx, data: &ChartData) -> Result<Element, OoxmlError> {
    ctx.chart_seq += 1;
    let seq = ctx.chart_seq;
    let part_name = format!("word/charts/chart{}.xml", seq);
    let bytes = if !data.raw_xml.trim().is_empty() {
        data.raw_xml.as_bytes().to_vec()
    } else {
        build_chart_part(data).into_bytes()
    };
    // raw_xml is a stored <c:chartSpace> fragment: use verbatim. Generated
    // parts are full chartSpace elements too.
    ctx.extra_parts.push((part_name.clone(), bytes));
    let target = format!("charts/chart{}.xml", seq);
    let rid = ctx.add_rel(REL_CHART, &target);

    let mut chart_el = el("c:chart");
    chart_el.set_attr("r:id", &rid);
    let graphic = graphic_element(
        "http://schemas.openxmlformats.org/drawingml/2006/chart",
        chart_el,
    );
    Ok(drawing_run(ctx, graphic, 9000 + seq, &format!("Chart {}", seq)))
}

fn diagram_run(ctx: &mut WCtx, data: &DiagramData) -> Result<Element, OoxmlError> {
    ctx.diagram_seq += 1;
    let seq = ctx.diagram_seq;
    let part_name = format!("word/diagrams/data{}.xml", seq);
    let bytes = if !data.raw_xml.trim().is_empty() {
        data.raw_xml.as_bytes().to_vec()
    } else {
        build_diagram_part(data).into_bytes()
    };
    ctx.extra_parts.push((part_name, bytes));
    let target = format!("diagrams/data{}.xml", seq);
    let rid = ctx.add_rel(REL_DIAGRAM_DATA, &target);

    let mut rel_ids = el("dgm:relIds");
    rel_ids.set_attr("r:dm", &rid);
    let graphic = graphic_element(
        "http://schemas.openxmlformats.org/drawingml/2006/diagram",
        rel_ids,
    );
    Ok(drawing_run(ctx, graphic, 8000 + seq, &format!("Diagram {}", seq)))
}

fn build_chart_part(data: &ChartData) -> String {
    let mut root = el("c:chartSpace");
    root.set_attr("xmlns:c", NS_C);
    root.set_attr("xmlns:a", NS_A);
    root.set_attr("xmlns:r", NS_R);
    let mut chart = el("c:chart");
    let chart_tag = match data.chart_type.as_str() {
        "line" => "c:lineChart",
        "pie" => "c:pieChart",
        "area" => "c:areaChart",
        "scatter" => "c:scatterChart",
        _ => "c:barChart",
    };
    let mut chart_body = el(chart_tag);
    if chart_tag == "c:barChart" {
        let mut dir = el("c:barDir");
        dir.set_attr("w:val", "col");
        dir.set_attr("val", "col");
        chart_body.push_child(dir);
    }
    for ser in &data.series {
        let mut s = el("c:ser");
        let mut idx = el("c:idx");
        idx.set_attr("val", &data.series.iter().position(|x| std::ptr::eq(x, ser)).unwrap_or(0).to_string());
        s.push_child(idx);
        {
            let mut tx = el("c:tx");
            let mut str_ref = el("c:strRef");
            let mut str_cache = el("c:strCache");
            let mut v = el("c:v");
            v.push_text(&ser.name);
            str_cache.push_child(v);
            str_ref.push_child(str_cache);
            tx.push_child(str_ref);
            s.push_child(tx);
        }
        {
            let mut cat = el("c:cat");
            let mut str_ref = el("c:strRef");
            let mut str_cache = el("c:strCache");
            for c in &data.categories {
                let mut v = el("c:v");
                v.push_text(c);
                str_cache.push_child(v);
            }
            str_ref.push_child(str_cache);
            cat.push_child(str_ref);
            s.push_child(cat);
        }
        {
            let mut val = el("c:val");
            let mut num_ref = el("c:numRef");
            let mut num_cache = el("c:numCache");
            let mut fmt = el("c:formatCode");
            fmt.push_text("General");
            num_cache.push_child(fmt);
            for v in &ser.values {
                let mut ve = el("c:v");
                ve.push_text(&v.to_string());
                num_cache.push_child(ve);
            }
            num_ref.push_child(num_cache);
            val.push_child(num_ref);
            s.push_child(val);
        }
        chart_body.push_child(s);
    }
    chart.push_child(chart_body);
    root.push_child(chart);
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n{}",
        root.serialize()
    )
}

fn build_diagram_part(data: &DiagramData) -> String {
    let mut root = el("dgm:dataModel");
    root.set_attr("xmlns:dgm", NS_DGM);
    root.set_attr("xmlns:a", NS_A);
    let mut pt_lst = el("dgm:ptLst");
    for (i, text) in data.nodes.iter().enumerate() {
        let mut pt = el("dgm:pt");
        pt.set_attr("modelId", &format!("{{{}}}", uuid_like(i)));
        pt.set_attr("type", "node");
        let mut tx_body = el("dgm:t");
        let mut body = el("a:bodyPr");
        tx_body.push_child(body);
        let mut lst = el("a:lstStyle");
        tx_body.push_child(lst);
        let mut p = el("a:p");
        let mut r = el("a:r");
        let mut t = el("a:t");
        t.push_text(text);
        r.push_child(t);
        p.push_child(r);
        tx_body.push_child(p);
        pt.push_child(tx_body);
        pt_lst.push_child(pt);
    }
    root.push_child(pt_lst);
    root.push_child(el("dgm:cxnLst"));
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n{}",
        root.serialize()
    )
}

fn uuid_like(i: usize) -> String {
    format!("00000000-0000-4000-8000-{:012}", i + 1)
}

// ---------------------------------------------------------------------------
// Styles / comments / notes / settings / core props
// ---------------------------------------------------------------------------

fn build_styles_xml(doc: &Document) -> Element {
    let mut root = el("w:styles");
    root.set_attr("xmlns:w", NS_W);
    root.set_attr("xmlns:r", NS_R);

    let mut styles: Vec<StyleDef> = doc.styles.values().cloned().collect();
    if !styles.iter().any(|s| s.style_id == "Normal") {
        styles.push(StyleDef::default());
    }
    styles.sort_by(|a, b| a.style_id.cmp(&b.style_id));

    for st in &styles {
        let mut style_el = el("w:style");
        style_el.set_attr("w:type", &st.style_type);
        style_el.set_attr("w:styleId", &st.style_id);
        if st.style_type == "paragraph" && st.style_id == "Normal" {
            style_el.set_attr("w:default", "1");
        }
        if !st.raw_body.trim().is_empty() {
            if let Ok(nodes) = parse_fragment(&st.raw_body) {
                for n in nodes {
                    style_el.children.push(n);
                }
            }
        } else {
            style_el.push_child(el_val("w:name", &st.name));
            if let Some(b) = &st.based_on {
                style_el.push_child(el_val("w:basedOn", b));
            }
            if let Some(n) = &st.next {
                style_el.push_child(el_val("w:next", n));
            }
            style_el.push_child(el("w:qFormat"));
            if st.outline_level < 9 {
                let mut ppr = el("w:pPr");
                ppr.push_child(el_val("w:outlineLvl", &st.outline_level.to_string()));
                style_el.push_child(ppr);
            }
            let mut props = CharProps::default();
            props.font = st.font.clone();
            props.size_pt = st.size_pt;
            props.color = st.color.clone();
            props.bold = st.bold;
            props.italic = st.italic;
            style_el.push_child(rpr_element(&props));
        }
        root.push_child(style_el);
    }
    root
}

fn build_comments_xml(doc: &Document) -> Element {
    let mut root = el("w:comments");
    root.set_attr("xmlns:w", NS_W);
    let mut items: Vec<_> = doc.comments.values().collect();
    items.sort_by_key(|c| c.id);
    for c in items {
        let mut com = el("w:comment");
        com.set_attr("w:id", &c.id.to_string());
        com.set_attr("w:author", &c.author);
        if !c.date.is_empty() {
            com.set_attr("w:date", &c.date);
        }
        for line in c.text.split('\n') {
            let mut p = el("w:p");
            let mut r = el("w:r");
            let mut t = el("w:t");
            t.push_text(line);
            r.push_child(t);
            p.push_child(r);
            com.push_child(p);
        }
        if c.text.is_empty() {
            com.push_child(el("w:p"));
        }
        root.push_child(com);
    }
    root
}

fn build_notes_xml(
    doc: &Document,
    ctx: &mut WCtx,
    kind: NoteKind,
) -> Result<Element, OoxmlError> {
    let (root_name, item_name) = match kind {
        NoteKind::Footnote => ("w:footnotes", "w:footnote"),
        NoteKind::Endnote => ("w:endnotes", "w:endnote"),
    };
    let mut root = el(root_name);
    root.set_attr("xmlns:w", NS_W);
    root.set_attr("xmlns:r", NS_R);
    // separators (ids 0 and 1 are reserved by Word)
    for (ty, id, inner) in [
        ("separator", 0u32, "w:separator"),
        ("continuationSeparator", 1u32, "w:continuationSeparator"),
    ] {
        let mut item = el(item_name);
        item.set_attr("w:type", ty);
        item.set_attr("w:id", &id.to_string());
        let mut p = el("w:p");
        let mut r = el("w:r");
        r.push_child(el(inner));
        p.push_child(r);
        item.push_child(p);
        root.push_child(item);
    }
    let mut notes: Vec<_> = doc
        .notes
        .values()
        .filter(|n| n.kind == kind)
        .collect();
    notes.sort_by_key(|n| n.id);
    for note in notes {
        let nid = ctx.remap_note(kind, note.id);
        let mut item = el(item_name);
        item.set_attr("w:id", &nid.to_string());
        if note.body.is_empty() {
            item.push_child(el("w:p"));
        } else {
            for block in &note.body {
                item.push_child(block_element(ctx, block)?);
            }
        }
        root.push_child(item);
    }
    Ok(root)
}

fn build_settings_xml(doc: &Document) -> Element {
    let mut root = el("w:settings");
    root.set_attr("xmlns:w", NS_W);
    root.set_attr("xmlns:r", NS_R);
    root.set_attr("xmlns:o", "urn:schemas-microsoft-com:office:office");
    root.set_attr("xmlns:v", "urn:schemas-microsoft-com:vml");
    root.set_attr("mc:Ignorable", "w14");
    root.set_attr("xmlns:w14", "http://schemas.microsoft.com/office/word/2010/wordml");
    if doc.track_changes {
        root.push_child(el("w:trackRevisions"));
    }
    root.push_child(el_val("w:defaultTabStop", "720"));
    let mut compat = el("w:compat");
    let mut cs = el("w:compatSetting");
    cs.set_attr("w:name", "compatibilityMode");
    cs.set_attr("w:uri", "http://schemas.microsoft.com/office/word");
    cs.set_attr("w:val", "15");
    compat.push_child(cs);
    root.push_child(compat);
    root
}

fn build_core_props_xml(doc: &Document, props: &BTreeMap<String, String>) -> Element {
    let mut root = el("cp:coreProperties");
    root.set_attr("xmlns:cp", "http://schemas.openxmlformats.org/package/2006/metadata/core-properties");
    root.set_attr("xmlns:dc", "http://purl.org/dc/elements/1.1/");
    root.set_attr("xmlns:dcterms", "http://purl.org/dc/terms/");
    root.set_attr("xmlns:dcmitype", "http://purl.org/dc/dcmitype/");
    root.set_attr("xmlns:xsi", "http://www.w3.org/2001/XMLSchema-instance");
    let mut map = props.clone();
    if !doc.title.is_empty() {
        map.entry("dc:title".into()).or_insert_with(|| doc.title.clone());
    }
    if !doc.author.is_empty() {
        map.entry("dc:creator".into()).or_insert_with(|| doc.author.clone());
    }
    for (key, value) in &map {
        let local = key.rsplit(':').next().unwrap_or(key);
        let mut e = el(key);
        if local == "created" || local == "modified" {
            e.set_attr("xsi:type", "dcterms:W3CDTF");
        }
        e.push_text(value);
        root.push_child(e);
    }
    root
}
