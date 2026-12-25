#pragma once
// Structured document model for AuraWord (C++ port of the Rust model design).
// This is the single source of truth for document content: no HTML/DOM.
// Native objects keep verbatim raw XML payloads for exact DOCX round-trips;
// unmodeled package parts live in Document::preserved_* and are re-emitted
// byte-for-byte.

#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <utility>
#include <vector>

namespace aw {

using NodeId = uint32_t;

enum class Alignment { Left, Center, Right, Justify };

struct CharProps {
    bool bold = false;
    bool italic = false;
    bool underline = false;
    bool strike = false;
    bool superscript = false;
    bool subscript = false;
    std::string font = "Calibri";
    float size_pt = 11.0f;
    std::optional<std::string> color;
    bool operator==(const CharProps& o) const {
        return bold == o.bold && italic == o.italic && underline == o.underline &&
               strike == o.strike && superscript == o.superscript &&
               subscript == o.subscript && font == o.font &&
               size_pt == o.size_pt && color == o.color;
    }
};

struct ParaProps {
    std::string style_id = "Normal";
    Alignment alignment = Alignment::Justify;
    float line_spacing = 1.15f;
    float space_before_pt = 0.0f;
    float space_after_pt = 6.0f;
    bool keep_with_next = false;
    bool operator==(const ParaProps& o) const {
        return style_id == o.style_id && alignment == o.alignment &&
               line_spacing == o.line_spacing && space_before_pt == o.space_before_pt &&
               space_after_pt == o.space_after_pt && keep_with_next == o.keep_with_next;
    }
};

struct Revision {
    std::string author;
    std::string date;
    bool inserted = true; // false = deletion
};

enum class FieldKind { Page, NumPages, TableOfContents, Hyperlink, Custom };

struct ChartSeries {
    std::string name;
    std::vector<double> values;
};

struct ChartData {
    std::string chart_type = "bar"; // bar|line|pie|area|scatter|...
    std::string title;
    std::vector<std::string> categories;
    std::vector<ChartSeries> series;
    std::string raw_xml; // verbatim <c:chartSpace> when imported
};

struct DiagramData {
    std::string kind = "smartart";
    std::vector<std::string> nodes;
    std::string raw_xml; // verbatim <dgm:dataModel> when imported
};

struct Inline {
    enum class Type {
        Text, Field, Chart, Diagram, Equation, Break, Tab,
        FootnoteRef, EndnoteRef, CommentMark, Hyperlink, Image
    };
    Type type = Type::Text;
    std::string text;             // Text content / Hyperlink display / Equation linear
    CharProps props;              // Text / Hyperlink formatting
    // Field:
    FieldKind field_kind = FieldKind::Custom;
    std::string field_data;       // Hyperlink field: URL; Custom: instruction
    std::string placeholder;      // Field cached result
    // Refs / marks:
    uint32_t ref_id = 0;          // Footnote/Endnote/Comment id
    // Hyperlink:
    std::string url;
    // Objects:
    ChartData chart;
    DiagramData diagram;
    std::string raw_xml;          // Equation: <m:oMath>; Image: drawing fragment
    std::string part_name;        // Image: package part holding the bytes
    std::string alt;              // Image alt text

    static Inline make_text(std::string t, CharProps p = {}) {
        Inline i; i.type = Type::Text; i.text = std::move(t); i.props = std::move(p); return i;
    }
    static Inline make_break() { Inline i; i.type = Type::Break; return i; }
    static Inline make_tab() { Inline i; i.type = Type::Tab; return i; }
    static Inline make_field(FieldKind k, std::string data, std::string ph) {
        Inline i; i.type = Type::Field; i.field_kind = k;
        i.field_data = std::move(data); i.placeholder = std::move(ph); return i;
    }
    static Inline make_hyperlink(std::string u, std::string t, CharProps p = {}) {
        Inline i; i.type = Type::Hyperlink; i.url = std::move(u);
        i.text = std::move(t); i.props = std::move(p); return i;
    }
    static Inline make_footnote_ref(uint32_t id) {
        Inline i; i.type = Type::FootnoteRef; i.ref_id = id; return i;
    }
    static Inline make_endnote_ref(uint32_t id) {
        Inline i; i.type = Type::EndnoteRef; i.ref_id = id; return i;
    }
    static Inline make_comment_mark(uint32_t id) {
        Inline i; i.type = Type::CommentMark; i.ref_id = id; return i;
    }
    static Inline make_chart(ChartData c) {
        Inline i; i.type = Type::Chart; i.chart = std::move(c); return i;
    }
    static Inline make_diagram(DiagramData d) {
        Inline i; i.type = Type::Diagram; i.diagram = std::move(d); return i;
    }
    static Inline make_equation(std::string raw, std::string linear) {
        Inline i; i.type = Type::Equation; i.raw_xml = std::move(raw);
        i.text = std::move(linear); return i;
    }
    static Inline make_image(std::string drawing, std::string part, std::string alt_text) {
        Inline i; i.type = Type::Image; i.raw_xml = std::move(drawing);
        i.part_name = std::move(part); i.alt = std::move(alt_text); return i;
    }

    const std::string& text_ref() const {
        switch (type) {
            case Type::Text: return text;
            case Type::Hyperlink: return text;
            case Type::Field: return placeholder;
            default: return text; // empty for objects/breaks (text unused)
        }
    }

    // Number of code-point positions occupied by this inline in the editor.
    // Text-like inlines occupy their UTF-8 code points; controls and objects
    // occupy one atomic position. Keeping this in the model prevents the
    // editor and layout from disagreeing about caret offsets.
    size_t char_len() const {
        if (type == Type::Break || type == Type::Tab || is_object() ||
            type == Type::FootnoteRef || type == Type::EndnoteRef ||
            type == Type::CommentMark)
            return 1;
        size_t n = 0;
        for (unsigned char c : text_ref())
            if ((c & 0xC0) != 0x80) ++n;
        return n;
    }
    bool is_object() const {
        return type == Type::Chart || type == Type::Diagram ||
               type == Type::Equation || type == Type::Image;
    }
};

struct Paragraph {
    NodeId id = 0;
    ParaProps props;
    std::vector<Inline> inlines;
    std::optional<Revision> revision;
    std::optional<std::string> bookmark;

    Paragraph() = default;
    explicit Paragraph(NodeId i) : id(i) {}

    std::string plain_text() const {
        std::string s;
        for (const auto& in : inlines) {
            if (in.type == Inline::Type::Break) s.push_back('\n');
            else if (in.type == Inline::Type::Tab) s.push_back('\t');
            else s += in.text_ref();
        }
        return s;
    }
    size_t char_len() const {
        size_t n = 0;
        for (const auto& in : inlines) n += in.char_len();
        return n;
    }
};

struct TableCell {
    std::vector<Paragraph> paragraphs;
    uint32_t width_twips = 0;
    std::string vertical_align = "top";
    uint32_t grid_span = 1;
    std::optional<bool> v_merge; // nullopt none; true restart; false continue
    std::string text() const {
        std::string s;
        for (size_t i = 0; i < paragraphs.size(); ++i) {
            if (i) s.push_back('\n');
            s += paragraphs[i].plain_text();
        }
        return s;
    }
};

struct TableProps {
    std::string style_id;
    bool borders = false;
    uint32_t width_twips = 0;
};

struct Block {
    bool is_table = false;
    Paragraph paragraph;                       // when !is_table
    TableProps table_props;                    // when is_table
    std::vector<std::vector<TableCell>> rows;  // when is_table

    static Block para(Paragraph p) {
        Block b; b.paragraph = std::move(p); return b;
    }
    static Block table(TableProps tp, std::vector<std::vector<TableCell>> r) {
        Block b; b.is_table = true; b.table_props = std::move(tp); b.rows = std::move(r); return b;
    }
};

struct PageSetup {
    uint32_t width_twips = 11906;   // A4
    uint32_t height_twips = 16838;
    uint32_t margin_top_twips = 1440;
    uint32_t margin_bottom_twips = 1440;
    uint32_t margin_left_twips = 1718;
    uint32_t margin_right_twips = 1718;
    uint32_t header_distance_twips = 708;
    uint32_t footer_distance_twips = 708;
    std::string orientation = "portrait";
    uint32_t columns = 1;
    bool line_numbers = false;
    uint32_t content_width_twips() const {
        uint32_t m = margin_left_twips + margin_right_twips;
        return width_twips > m ? width_twips - m : 0;
    }
    uint32_t content_height_twips() const {
        uint32_t m = margin_top_twips + margin_bottom_twips;
        return height_twips > m ? height_twips - m : 0;
    }
};

struct Section {
    PageSetup page;
    std::string header;
    std::string footer;
    std::optional<std::vector<Block>> header_story;
    std::optional<std::vector<Block>> footer_story;
    // Paragraph id at whose end this section terminates (None = final section).
    std::optional<NodeId> ends_at_paragraph;
};

struct StyleDef {
    std::string style_id = "Normal";
    std::string name = "Normal";
    std::optional<std::string> based_on;
    std::optional<std::string> next;
    std::string font = "Calibri";
    float size_pt = 11.0f;
    std::optional<std::string> color;
    bool bold = false;
    bool italic = false;
    uint8_t outline_level = 9;
    bool hidden = false;
    bool locked = false;
    std::string style_type = "paragraph"; // paragraph|character|table|numbering
    std::string raw_body;                 // verbatim inner style XML (no <w:style>)
};

struct Comment {
    uint32_t id = 0;
    std::string author;
    std::string date;
    std::string text;
    bool resolved = false;
};

enum class NoteKind { Footnote, Endnote };

struct Note {
    uint32_t id = 0;
    NoteKind kind = NoteKind::Footnote;
    std::vector<Block> body;
};

struct Document {
    std::string title;
    std::string author;
    std::vector<Section> sections;
    std::vector<Block> body;
    std::map<std::string, StyleDef> styles;
    std::map<uint32_t, Comment> comments; // by id
    std::map<uint32_t, Note> notes;       // by id
    bool track_changes = false;
    std::string theme = "office";
    std::map<std::string, std::string> core_props;
    // Preservation triple: unmodeled parts re-emitted byte-for-byte.
    std::map<std::string, std::vector<uint8_t>> preserved_parts;
    std::map<std::string, std::pair<std::string, std::string>> preserved_rels; // id -> (type,target)
    std::map<std::string, std::string> content_types;
    std::string document_attrs;

    Document() {
        sections.push_back(Section{});
    }

    static Document blank(const std::string& title_) {
        Document d;
        d.title = title_;
        d.body.push_back(Block::para(Paragraph(1)));
        return d;
    }

    std::vector<const Paragraph*> paragraphs() const {
        std::vector<const Paragraph*> out;
        collect(body, out);
        return out;
    }
    std::vector<Paragraph*> paragraphs_mut() {
        std::vector<Paragraph*> out;
        collect_mut(body, out);
        return out;
    }
    const Paragraph* paragraph(NodeId id) const {
        for (auto* p : paragraphs()) if (p->id == id) return p;
        return nullptr;
    }
    Paragraph* paragraph_mut(NodeId id) {
        for (auto* p : paragraphs_mut()) if (p->id == id) return p;
        return nullptr;
    }
    std::string plain_text() const {
        std::string s;
        bool first = true;
        for (const auto& b : body) {
            if (!first) s.push_back('\n');
            first = false;
            if (!b.is_table) {
                s += b.paragraph.plain_text();
            } else {
                bool fc = true;
                for (const auto& row : b.rows)
                    for (const auto& cell : row) {
                        if (!fc) s.push_back('\t');
                        fc = false;
                        s += cell.text();
                    }
            }
        }
        return s;
    }
    void insert_paragraph_after(NodeId after, const Paragraph& np) {
        if (insert_into(body, after, np)) return;
        body.push_back(Block::para(np));
    }

private:
    static void collect(const std::vector<Block>& blocks, std::vector<const Paragraph*>& out) {
        for (const auto& b : blocks) {
            if (!b.is_table) out.push_back(&b.paragraph);
            else for (const auto& row : b.rows)
                for (const auto& cell : row)
                    for (const auto& p : cell.paragraphs) out.push_back(&p);
        }
    }
    static void collect_mut(std::vector<Block>& blocks, std::vector<Paragraph*>& out) {
        for (auto& b : blocks) {
            if (!b.is_table) out.push_back(&b.paragraph);
            else for (auto& row : b.rows)
                for (auto& cell : row)
                    for (auto& p : cell.paragraphs) out.push_back(&p);
        }
    }
    static bool insert_into(std::vector<Block>& blocks, NodeId after, const Paragraph& np) {
        for (size_t i = 0; i < blocks.size(); ++i) {
            if (!blocks[i].is_table) {
                if (blocks[i].paragraph.id == after) {
                    blocks.insert(blocks.begin() + static_cast<long>(i) + 1, Block::para(np));
                    return true;
                }
            } else {
                for (auto& row : blocks[i].rows)
                    for (auto& cell : row)
                        if (insert_into_paras(cell.paragraphs, after, np)) return true;
            }
        }
        return false;
    }
    static bool insert_into_paras(std::vector<Paragraph>& paras, NodeId after, const Paragraph& np) {
        for (size_t i = 0; i < paras.size(); ++i) {
            if (paras[i].id == after) {
                paras.insert(paras.begin() + static_cast<long>(i) + 1, np);
                return true;
            }
        }
        return false;
    }
};

} // namespace aw
