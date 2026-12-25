// Reproducible DOCX fixture for the native Windows GUI verification job.
// This is a test utility, not a second document editor or a runtime dependency.

#include "layout/layout.hpp"
#include "model/document.hpp"
#include "ooxml/ooxml.hpp"

#include <cstdint>
#include <fstream>
#include <iostream>
#include <string>
#include <utility>
#include <vector>

namespace {

using namespace aw;

Paragraph paragraph(NodeId id, std::vector<Inline> inlines) {
    Paragraph p(id);
    p.inlines = std::move(inlines);
    return p;
}

TableCell cell(NodeId id, const std::string& text) {
    TableCell result;
    result.paragraphs.push_back(paragraph(id, {Inline::make_text(text)}));
    return result;
}

bool validate_roundtrip(const Document& source, const Document& imported, std::string& error) {
    auto require = [&](bool condition, const char* message) {
        if (!condition) error = message;
        return condition;
    };
    if (!require(imported.body.size() == source.body.size(),
                 "fixture body block count changed during round-trip")) return false;

    const Paragraph* mixed = nullptr;
    for (const Paragraph* candidate : imported.paragraphs()) {
        if (candidate->plain_text().find("Plain ") != std::string::npos &&
            candidate->plain_text().find("Reference link") != std::string::npos) {
            mixed = candidate;
            break;
        }
    }
    if (!require(mixed != nullptr, "mixed-run paragraph is missing")) return false;
    bool bold = false;
    bool italic = false;
    bool hyperlink = false;
    bool footnote = false;
    for (const Inline& in : mixed->inlines) {
        if (in.type == Inline::Type::Text && in.text == "bold" && in.props.bold) bold = true;
        if (in.type == Inline::Type::Text && in.text == " italic" && in.props.italic) italic = true;
        if (in.type == Inline::Type::Hyperlink && in.text == "Reference link" &&
            in.url == "https://example.com") hyperlink = true;
        if (in.type == Inline::Type::FootnoteRef && in.ref_id == 2) footnote = true;
    }
    if (!require(bold && italic, "mixed-run formatting was not preserved")) return false;
    if (!require(hyperlink, "hyperlink was not preserved")) return false;
    if (!require(footnote, "footnote reference was not preserved")) return false;

    const Block* table = nullptr;
    for (const Block& block : imported.body) {
        if (block.is_table) {
            table = &block;
            break;
        }
    }
    if (!require(table != nullptr, "table block is missing")) return false;
    if (!require(table->rows.size() == 2 && table->rows[0].size() == 2 &&
                     table->rows[1].size() == 2,
                 "table dimensions changed during round-trip")) return false;
    if (!require(table->rows[0][0].text() == "Table A1" &&
                     table->rows[1][1].text() == "Table B2",
                 "table cell text changed during round-trip")) return false;

    if (!require(imported.sections.size() == 2, "section count changed during round-trip"))
        return false;
    if (!require(imported.sections[1].page.orientation == "landscape" &&
                     imported.sections[1].page.width_twips == 16838,
                 "landscape section settings were not preserved")) return false;
    if (!require(imported.notes.count(2) == 1 && imported.notes.at(2).body.size() == 1,
                 "footnote body was not preserved")) return false;
    const std::string text = imported.plain_text();
    if (!require(text.find("Pagination line 40") != std::string::npos &&
                     text.find("Final section marker") != std::string::npos,
                 "multipage text is incomplete")) return false;

    std::vector<uint8_t> rewritten;
    if (!require(ooxml::write_docx(imported, rewritten, error), "fixture re-write failed"))
        return false;
    Document again;
    if (!require(ooxml::read_docx(rewritten, again, error), "fixture re-read failed"))
        return false;
    if (!require(again.body.size() == imported.body.size() &&
                     again.plain_text() == imported.plain_text() &&
                     again.sections.size() == imported.sections.size() &&
                     again.notes.size() == imported.notes.size(),
                 "fixture is not stable across a second round-trip")) return false;
    return true;
}

} // namespace

int main(int argc, char** argv) {
    if (argc != 2) {
        std::cerr << "usage: auraword_runtime_fixture <out.docx>\n";
        return 2;
    }

    Document doc = Document::blank("Native runtime fixture");
    doc.body.clear();
    doc.sections.clear();

    CharProps bold;
    bold.bold = true;
    bold.size_pt = 14.0f;
    CharProps italic;
    italic.italic = true;
    italic.size_pt = 10.0f;
    italic.color = "#C00000";

    std::vector<Inline> mixed;
    mixed.push_back(Inline::make_text("Plain "));
    mixed.push_back(Inline::make_text("bold", bold));
    mixed.push_back(Inline::make_text(" italic", italic));
    mixed.push_back(Inline::make_hyperlink("https://example.com", "Reference link"));
    mixed.push_back(Inline::make_footnote_ref(2));
    mixed.push_back(Inline::make_text(" Reference marker"));
    doc.body.push_back(Block::para(paragraph(1, std::move(mixed))));

    TableProps table_props;
    table_props.style_id = "RuntimeTable";
    table_props.borders = true;
    std::vector<std::vector<TableCell>> rows{
        {cell(10, "Table A1"), cell(11, "Table B1")},
        {cell(12, "Table A2"), cell(13, "Table B2")},
    };
    doc.body.push_back(Block::table(table_props, std::move(rows)));
    doc.body.push_back(Block::para(paragraph(2, {Inline::make_text("Section one end")})));

    Section first;
    first.ends_at_paragraph = 2;
    Section second;
    second.page.width_twips = 16838;
    second.page.height_twips = 11906;
    second.page.orientation = "landscape";
    doc.sections.push_back(first);
    doc.sections.push_back(second);

    doc.body.push_back(Block::para(paragraph(3, {
        Inline::make_field(FieldKind::TableOfContents, "", "Table of Contents"),
        Inline::make_text(" Section two start"),
    })));
    for (int i = 0; i < 40; ++i) {
        doc.body.push_back(Block::para(paragraph(
            static_cast<NodeId>(100 + i),
            {Inline::make_text("Pagination line " + std::to_string(i + 1) +
                               " with mixed text")})));
    }
    doc.body.push_back(Block::para(paragraph(200, {Inline::make_text("Final section marker")})));

    Paragraph note_paragraph = paragraph(300, {Inline::make_text("Footnote reference text")});
    Note note;
    note.id = 2;
    note.kind = NoteKind::Footnote;
    note.body.push_back(Block::para(std::move(note_paragraph)));
    doc.notes[2] = std::move(note);

    std::vector<uint8_t> bytes;
    std::string error;
    if (!ooxml::write_docx(doc, bytes, error)) {
        std::cerr << "fixture write failed: " << error << "\n";
        return 1;
    }
    Document imported;
    if (!ooxml::read_docx(bytes, imported, error)) {
        std::cerr << "fixture read-back failed: " << error << "\n";
        return 1;
    }
    if (!validate_roundtrip(doc, imported, error)) {
        std::cerr << "fixture validation failed: " << error << "\n";
        return 1;
    }

    std::ofstream output(argv[1], std::ios::binary);
    if (!output) {
        std::cerr << "cannot create fixture\n";
        return 1;
    }
    output.write(reinterpret_cast<const char*>(bytes.data()),
                 static_cast<std::streamsize>(bytes.size()));
    if (!output.good()) return 1;

    ApproxMeasurer measurer;
    const LayoutResult layout = layout_document(imported, measurer);
    std::cout << "fixture bytes=" << bytes.size() << " paragraphs=" << imported.paragraphs().size()
              << " sections=" << imported.sections.size() << " pages=" << layout.pages.size()
              << " notes=" << imported.notes.size() << "\n";
    return layout.pages.size() >= 2 && imported.sections.size() == 2 && imported.notes.count(2) == 1 ? 0 : 1;
}
