use auraword_model::{
    Alignment, Block, CharProps, ChartData, ChartSeries, Comment, Document, Inline, Note,
    NoteKind, PageSetup, Paragraph, Revision, Section, StyleDef, TableCell, TableProps,
};
use auraword_ooxml::{read_docx, write_docx, zip};

fn text_para(id: u32, text: &str) -> Paragraph {
    let mut p = Paragraph::new(id);
    p.inlines.push(Inline::Text {
        text: text.to_string(),
        props: CharProps::default(),
    });
    p
}

#[test]
fn model_to_docx_roundtrip() {
    let mut doc = Document::blank("Roundtrip");
    doc.track_changes = true;

    // Heading + Normal styles.
    let mut heading = StyleDef::default();
    heading.style_id = "Heading1".into();
    heading.name = "heading 1".into();
    heading.size_pt = 16.0;
    heading.bold = true;
    heading.outline_level = 0;
    doc.styles.insert("Heading1".into(), heading);
    doc.styles.insert("Normal".into(), StyleDef::default());

    doc.body.blocks.clear();
    let mut h = text_para(1, "Title text");
    h.props.style_id = "Heading1".into();
    doc.body.blocks.push(Block::Paragraph(h));

    // Paragraph: bold run + plain run + footnote ref.
    let mut p2 = Paragraph::new(2);
    let mut bold = CharProps::default();
    bold.bold = true;
    p2.inlines.push(Inline::Text {
        text: "Bold".into(),
        props: bold,
    });
    p2.inlines.push(Inline::Text {
        text: " plain".into(),
        props: CharProps::default(),
    });
    p2.inlines.push(Inline::FootnoteRef(2));
    doc.body.blocks.push(Block::Paragraph(p2));

    // Hyperlink paragraph.
    let mut p3 = Paragraph::new(3);
    p3.inlines.push(Inline::Hyperlink {
        url: "https://example.org".into(),
        text: "a link".into(),
        props: CharProps::default(),
    });
    doc.body.blocks.push(Block::Paragraph(p3));

    // Commented paragraph.
    let mut p4 = Paragraph::new(4);
    p4.inlines.push(Inline::CommentMark(1));
    p4.inlines.push(Inline::Text {
        text: "commented words".into(),
        props: CharProps::default(),
    });
    doc.body.blocks.push(Block::Paragraph(p4));
    doc.comments.insert(
        1,
        Comment {
            id: 1,
            author: "Tester".into(),
            date: "2026-01-01T00:00:00Z".into(),
            text: "Looks good".into(),
            resolved: false,
        },
    );

    // Revision paragraph.
    let mut p5 = text_para(5, "tracked insertion");
    p5.revision = Some(Revision {
        author: "Tester".into(),
        date: "2026-01-01T00:00:00Z".into(),
        inserted: true,
    });
    doc.body.blocks.push(Block::Paragraph(p5));

    // Table 2x2.
    let cell = |id: u32, t: &str| TableCell {
        paragraphs: vec![text_para(id, t)],
        width_twips: 2000,
        vertical_align: "top".into(),
        grid_span: 1,
        v_merge: None,
    };
    doc.body.blocks.push(Block::Table {
        props: TableProps {
            style_id: "TableGrid".into(),
            borders: true,
            width_twips: 8000,
        },
        rows: vec![
            vec![cell(6, "A1"), cell(7, "B1")],
            vec![cell(8, "A2"), cell(9, "B2")],
        ],
    });

    // Footnote body.
    doc.notes.insert(
        2,
        Note {
            id: 2,
            kind: NoteKind::Footnote,
            body: vec![Block::Paragraph(text_para(50, "footnote body"))],
        },
    );

    // Landscape A4-ish custom setup.
    doc.sections[0].page = PageSetup {
        width_twips: 16838,
        height_twips: 11906,
        margin_top_twips: 1000,
        margin_bottom_twips: 1000,
        margin_left_twips: 1200,
        margin_right_twips: 1200,
        header_distance_twips: 600,
        footer_distance_twips: 600,
        orientation: "landscape".into(),
        columns: 2,
        line_numbers: true,
    };

    let bytes = write_docx(&doc).unwrap();
    // Sanity: valid zip with expected parts.
    let entries = zip::unzip(&bytes).unwrap();
    let names: Vec<&str> = entries.iter().map(|(n, _)| n.as_str()).collect();
    assert!(names.contains(&"word/document.xml"), "{:?}", names);
    assert!(names.contains(&"word/comments.xml"), "{:?}", names);
    assert!(names.contains(&"word/footnotes.xml"), "{:?}", names);
    assert!(names.contains(&"word/styles.xml"), "{:?}", names);
    assert!(names.contains(&"docProps/core.xml"), "{:?}", names);

    let back = read_docx(&bytes).unwrap();
    let text = back.plain_text();
    assert!(text.contains("Title text"), "text: {}", text);
    assert!(text.contains("Bold plain"), "text: {}", text);
    assert!(text.contains("commented words"), "text: {}", text);
    assert!(text.contains("tracked insertion"), "text: {}", text);
    assert!(text.contains("A1"), "text: {}", text);
    assert!(back.track_changes, "trackChanges lost");
    assert_eq!(back.comments.len(), 1);
    assert_eq!(back.comments[&1].text, "Looks good");
    assert_eq!(back.comments[&1].author, "Tester");
    assert_eq!(back.notes.len(), 1);
    assert_eq!(back.notes[&2].body.len(), 1);
    // hyperlink survived as URL
    let mut found_url = None;
    for p in back.paragraphs() {
        for i in &p.inlines {
            if let Inline::Hyperlink { url, .. } = i {
                found_url = Some(url.clone());
            }
        }
    }
    assert_eq!(found_url.as_deref(), Some("https://example.org"));
    // page setup
    assert_eq!(back.sections[0].page.orientation, "landscape");
    assert_eq!(back.sections[0].page.columns, 2);
    assert!(back.sections[0].page.line_numbers);
    assert_eq!(back.sections[0].page.margin_left_twips, 1200);
    // table shape
    let has_table = back.body.blocks.iter().any(|b| match b {
        Block::Table { rows, .. } => rows.len() == 2 && rows[0].len() == 2,
        _ => false,
    });
    assert!(has_table, "table lost");
    // heading style survived
    assert!(back.styles.contains_key("Heading1"), "styles: {:?}", back.styles.keys().collect::<Vec<_>>());
    // footnote ref present in paragraph 2 (some paragraph carries it)
    let has_fn_ref = back
        .paragraphs()
        .iter()
        .any(|p| p.inlines.iter().any(|i| matches!(i, Inline::FootnoteRef(2))));
    assert!(has_fn_ref, "footnote reference lost");
    // comment mark present
    let has_cm = back
        .paragraphs()
        .iter()
        .any(|p| p.inlines.iter().any(|i| matches!(i, Inline::CommentMark(1))));
    assert!(has_cm, "comment mark lost");
    // revision kept
    let has_rev = back.paragraphs().iter().any(|p| p.revision.is_some());
    assert!(has_rev, "revision lost");
}

#[test]
fn unknown_parts_preserved() {
    let document_xml = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Keep me</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/><w:cols w:space="720"/></w:sectPr></w:body></w:document>"#;
    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/customXml/item1.xml" ContentType="application/xml"/><Override PartName="/word/embeddings/oleObject1.bin" ContentType="application/vnd.openxmlformats-officedocument.oleObject"/><Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>"#;
    let root_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>"#;
    let doc_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/></Relationships>"#;
    let custom = b"<root><secret>42</secret></root>".to_vec();
    let ole = vec![0u8, 1, 2, 3, 250, 251, 252];
    let theme = b"<a:theme name=\"Office\"/>".to_vec();

    let entries: Vec<(String, Vec<u8>)> = vec![
        ("[Content_Types].xml".into(), content_types.as_bytes().to_vec()),
        ("_rels/.rels".into(), root_rels.as_bytes().to_vec()),
        (
            "word/_rels/document.xml.rels".into(),
            doc_rels.as_bytes().to_vec(),
        ),
        ("word/document.xml".into(), document_xml.as_bytes().to_vec()),
        ("customXml/item1.xml".into(), custom.clone()),
        ("word/embeddings/oleObject1.bin".into(), ole.clone()),
        ("word/theme/theme1.xml".into(), theme.clone()),
    ];
    let bytes = zip::zip(&entries);

    let doc = read_docx(&bytes).unwrap();
    assert!(doc.plain_text().contains("Keep me"));
    assert_eq!(
        doc.preserved_parts.get("customXml/item1.xml").map(|v| v.as_slice()),
        Some(custom.as_slice())
    );
    assert_eq!(
        doc.preserved_parts
            .get("word/embeddings/oleObject1.bin")
            .map(|v| v.as_slice()),
        Some(ole.as_slice())
    );
    assert_eq!(
        doc.preserved_rels.get("rId1").map(|(t, _)| t.as_str()),
        Some("http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme")
    );
    assert_eq!(
        doc.content_types.get("word/theme/theme1.xml").map(|s| s.as_str()),
        Some("application/vnd.openxmlformats-officedocument.theme+xml")
    );

    // Re-export: unknown parts byte-identical.
    let out = write_docx(&doc).unwrap();
    let back_entries = zip::unzip(&out).unwrap();
    let get = |name: &str| {
        back_entries
            .iter()
            .find(|(n, _)| n == name)
            .map(|(_, b)| b.clone())
    };
    assert_eq!(get("customXml/item1.xml"), Some(custom));
    assert_eq!(get("word/embeddings/oleObject1.bin"), Some(ole));
    assert_eq!(get("word/theme/theme1.xml"), Some(theme));
    let doc_xml = String::from_utf8_lossy(&get("word/document.xml").unwrap()).to_string();
    assert!(doc_xml.contains("Keep me"), "{}", doc_xml);
    let rels_xml = String::from_utf8_lossy(&get("word/_rels/document.xml.rels").unwrap()).to_string();
    assert!(rels_xml.contains("theme/theme1.xml"), "{}", rels_xml);
    assert!(rels_xml.contains("rId1"), "{}", rels_xml);
}

#[test]
fn chart_and_equation_roundtrip() {
    let mut doc = Document::blank("Objects");
    doc.body.blocks.clear();
    let mut p1 = Paragraph::new(1);
    p1.inlines.push(Inline::Chart(ChartData {
        chart_type: "bar".into(),
        title: "Sales".into(),
        categories: vec!["Q1".into(), "Q2".into()],
        series: vec![ChartSeries {
            name: "Revenue".into(),
            values: vec![10.0, 20.0],
        }],
        raw_xml: String::new(),
    }));
    doc.body.blocks.push(Block::Paragraph(p1));

    let mut p2 = Paragraph::new(2);
    p2.inlines.push(Inline::Equation {
        raw_xml: "<m:oMath><m:r><m:t>x+1</m:t></m:r></m:oMath>".into(),
        linear: "x+1".into(),
    });
    doc.body.blocks.push(Block::Paragraph(p2));

    let bytes = write_docx(&doc).unwrap();
    let entries = zip::unzip(&bytes).unwrap();
    assert!(
        entries.iter().any(|(n, _)| n == "word/charts/chart1.xml"),
        "chart part missing: {:?}",
        entries.iter().map(|(n, _)| n).collect::<Vec<_>>()
    );
    let doc_xml = String::from_utf8_lossy(
        &entries.iter().find(|(n, _)| n == "word/document.xml").unwrap().1,
    )
    .to_string();
    assert!(doc_xml.contains("m:oMath"), "equation lost: {}", doc_xml);

    let back = read_docx(&bytes).unwrap();
    let mut found_chart = false;
    let mut found_eq = false;
    for p in back.paragraphs() {
        for i in &p.inlines {
            match i {
                Inline::Chart(c) => {
                    found_chart = true;
                    assert_eq!(c.series.len(), 1);
                    assert_eq!(c.series[0].values, vec![10.0, 20.0]);
                    assert_eq!(c.categories, vec!["Q1".to_string(), "Q2".to_string()]);
                }
                Inline::Equation { raw_xml, .. } => {
                    found_eq = true;
                    assert!(raw_xml.contains("x+1"), "{}", raw_xml);
                }
                _ => {}
            }
        }
    }
    assert!(found_chart, "chart not restored");
    assert!(found_eq, "equation not restored");
}

#[test]
fn section_break_roundtrip() {
    let mut doc = Document::blank("Sections");
    doc.body.blocks.clear();
    let mut p1 = text_para(1, "Section one");
    p1.props.alignment = Alignment::Left;
    doc.body.blocks.push(Block::Paragraph(p1));
    doc.body.blocks
        .push(Block::Paragraph(text_para(2, "Section two")));
    doc.sections = vec![
        Section {
            page: PageSetup {
                orientation: "portrait".into(),
                width_twips: 11906,
                height_twips: 16838,
                ..PageSetup::default()
            },
            header: String::new(),
            footer: String::new(),
            header_story: None,
            footer_story: None,
            ends_at_paragraph: Some(1),
        },
        Section {
            page: PageSetup {
                orientation: "landscape".into(),
                width_twips: 16838,
                height_twips: 11906,
                ..PageSetup::default()
            },
            header: String::new(),
            footer: String::new(),
            header_story: None,
            footer_story: None,
            ends_at_paragraph: None,
        },
    ];

    let bytes = write_docx(&doc).unwrap();
    let back = read_docx(&bytes).unwrap();
    assert_eq!(back.sections.len(), 2, "sections: {:?}", back.sections.len());
    assert_eq!(back.sections[0].page.orientation, "portrait");
    assert_eq!(back.sections[1].page.orientation, "landscape");
    assert!(back.sections[0].ends_at_paragraph.is_some());
    let text = back.plain_text();
    assert!(text.contains("Section one") && text.contains("Section two"), "{}", text);
}
