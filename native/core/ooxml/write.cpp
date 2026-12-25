// Document -> DOCX writer (port of the Rust write.rs design).
// Emitted package: standard parts written from the model; preserved parts
// re-emitted byte-for-byte with their original relationship ids; imported
// chart/diagram/image drawings re-emitted from their stored fragments so
// geometry and relationship ids survive the round-trip exactly.

#include "ooxml/ooxml.hpp"
#include "ooxml/xml.hpp"
#include "ooxml/zip.hpp"

#include <algorithm>
#include <cmath>
#include <map>
#include <set>

namespace aw::ooxml {
namespace {

std::string wval(const std::string& v) { return " w:val=\"" + xml::escape_attr(v) + "\""; }
std::string attr_str(const char* name, const std::string& value) {
    return std::string(" ") + name + "=\"" + xml::escape_attr(value) + "\"";
}
std::string u32(uint32_t v) { return std::to_string(v); }

const std::string& doc_ns(const Document& doc) {
    static const std::string kDefault =
        "xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\" "
        "xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\" "
        "xmlns:wp=\"http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing\" "
        "xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\" "
        "xmlns:pic=\"http://schemas.openxmlformats.org/drawingml/2006/picture\" "
        "xmlns:c=\"http://schemas.openxmlformats.org/drawingml/2006/chart\" "
        "xmlns:dgm=\"http://schemas.openxmlformats.org/drawingml/2006/diagram\" "
        "xmlns:m=\"http://schemas.openxmlformats.org/officeDocument/2006/math\" "
        "xmlns:w14=\"http://schemas.microsoft.com/office/word/2010/wordml\" "
        "xmlns:mc=\"http://schemas.openxmlformats.org/markup-compatibility/2006\" "
        "mc:Ignorable=\"w14\"";
    static const std::string kEmpty;
    return doc.document_attrs.empty() ? kDefault : doc.document_attrs;
}

void write_rpr(std::string& o, const CharProps& p, const char* rstyle = nullptr) {
    o += "<w:rPr>";
    if (rstyle) o += std::string("<w:rStyle w:val=\"") + rstyle + "\"/>";
    o += "<w:rFonts w:ascii=\"" + xml::escape_attr(p.font) + "\" w:hAnsi=\"" +
         xml::escape_attr(p.font) + "\"/>";
    if (p.bold) o += "<w:b/>";
    if (p.italic) o += "<w:i/>";
    if (p.strike) o += "<w:strike/>";
    if (p.color) o += "<w:color" + wval(*p.color) + "/>";
    int half = (int)std::lround(p.size_pt * 2.0f);
    o += "<w:sz w:val=\"" + u32((uint32_t)half) + "\"/><w:szCs w:val=\"" +
         u32((uint32_t)half) + "\"/>";
    if (p.underline) o += "<w:u w:val=\"single\"/>";
    if (p.superscript) o += "<w:vertAlign w:val=\"superscript\"/>";
    else if (p.subscript) o += "<w:vertAlign w:val=\"subscript\"/>";
    o += "</w:rPr>";
}

std::string field_instruction(const Inline& in) {
    switch (in.field_kind) {
        case FieldKind::Page: return " PAGE ";
        case FieldKind::NumPages: return " NUMPAGES ";
        case FieldKind::TableOfContents: return " TOC \\o \"1-3\" \\h \\z \\u ";
        case FieldKind::Hyperlink: return " HYPERLINK \"" + in.field_data + "\" ";
        case FieldKind::Custom: return " " + in.field_data + " ";
    }
    return " ";
}

void write_field_runs(std::string& o, const Inline& in, const CharProps& props) {
    o += "<w:r><w:fldChar w:fldCharType=\"begin\"/></w:r>";
    o += "<w:r><w:instrText xml:space=\"preserve\">";
    o += xml::escape_text(field_instruction(in));
    o += "</w:instrText></w:r>";
    o += "<w:r><w:fldChar w:fldCharType=\"separate\"/></w:r>";
    o += "<w:r>";
    write_rpr(o, props);
    o += "<w:t xml:space=\"preserve\">" + xml::escape_text(in.placeholder) + "</w:t></w:r>";
    o += "<w:r><w:fldChar w:fldCharType=\"end\"/></w:r>";
}

struct Rel {
    std::string id, type, target;
};

struct WriterState {
    const Document& doc;
    std::vector<std::string> warnings;
    std::map<uint32_t, size_t> section_by_end;
    size_t final_section = 0;
    std::map<size_t, std::pair<std::string, std::string>> header_rids; // sec -> (rid, part)
    std::map<size_t, std::pair<std::string, std::string>> footer_rids;
    std::map<size_t, std::pair<std::string, std::string>> header_xml;  // sec -> (part, xml)
    std::map<size_t, std::pair<std::string, std::string>> footer_xml;
    std::vector<std::pair<std::string, std::string>> new_chart_parts;  // (part, xml)
    std::map<const Inline*, std::string> chart_rids;
    std::vector<std::pair<std::string, std::string>> hyperlink_rels;   // (rid, target)
    int next_hf = 1;
    int next_chart = 1;
    int next_rid_num = 1;

    explicit WriterState(const Document& d) : doc(d) {
        for (const auto& [id, ty] : doc.preserved_rels) {
            (void)ty;
            size_t pos = id.rfind("rId");
            if (pos == 0) {
                try {
                    next_rid_num = std::max(next_rid_num, (int)std::stoi(id.substr(3)) + 1);
                } catch (...) {}
            }
        }
    }
    std::string alloc_rid() { return "rId" + std::to_string(next_rid_num++); }
    std::string hyperlink_rid(const std::string& url) {
        for (const auto& [rid, target] : hyperlink_rels)
            if (target == url) return rid;
        std::string rid = alloc_rid();
        hyperlink_rels.emplace_back(rid, url);
        return rid;
    }
    uint32_t fresh_para_id() {
        uint32_t id = 1000000 + next_rid_num * 100 + next_hf;
        next_rid_num++;
        return id;
    }
    void warn(std::string w) { warnings.push_back(std::move(w)); }
};

// ---- sections --------------------------------------------------------------

void write_sectpr(std::string& o, WriterState& st, size_t idx) {
    if (idx >= st.doc.sections.size()) return;
    const Section& sec = st.doc.sections[idx];
    o += "<w:sectPr>";
    auto href = st.header_rids.find(idx);
    if (href != st.header_rids.end())
        o += "<w:headerReference w:type=\"default\" r:id=\"" + href->second.first + "\"/>";
    auto fref = st.footer_rids.find(idx);
    if (fref != st.footer_rids.end())
        o += "<w:footerReference w:type=\"default\" r:id=\"" + fref->second.first + "\"/>";
    o += "<w:pgSz w:w=\"" + u32(sec.page.width_twips) + "\" w:h=\"" +
         u32(sec.page.height_twips) + "\"";
    if (sec.page.orientation == "landscape") o += " w:orient=\"landscape\"";
    o += "/>";
    o += "<w:pgMar w:top=\"" + u32(sec.page.margin_top_twips) +
         "\" w:right=\"" + u32(sec.page.margin_right_twips) +
         "\" w:bottom=\"" + u32(sec.page.margin_bottom_twips) +
         "\" w:left=\"" + u32(sec.page.margin_left_twips) +
         "\" w:header=\"" + u32(sec.page.header_distance_twips) +
         "\" w:footer=\"" + u32(sec.page.footer_distance_twips) + "\" w:gutter=\"0\"/>";
    if (sec.page.columns > 1)
        o += "<w:cols w:num=\"" + u32(sec.page.columns) + "\" w:space=\"708\"/>";
    if (sec.page.line_numbers) o += "<w:lnNumType w:countBy=\"1\" w:restart=\"newPage\"/>";
    o += "</w:sectPr>";
}

// ---- inlines ----------------------------------------------------------------

void write_chart_inline(std::string& o, WriterState& st, const Inline& in) {
    if (!in.raw_xml.empty()) {
        o += "<w:r><w:drawing>" + in.raw_xml + "</w:drawing></w:r>";
        return;
    }
    if (in.chart.series.empty()) {
        st.warn("chart without data and without preserved drawing omitted");
        return;
    }
    // Synthesize a chart part for an editor-created chart.
    std::string part = "word/charts/chart" + std::to_string(st.next_chart++) + ".xml";
    std::string rid = st.alloc_rid();
    st.new_chart_parts.emplace_back(part, ""); // filled below
    st.chart_rids[&in] = rid;

    std::string type = in.chart.chart_type;
    for (auto& c : type) c = (char)std::tolower((unsigned char)c);
    bool has_axes = type != "pie" && type != "doughnut";
    std::string chart_el = has_axes ? "barChart" : (type == "pie" ? "pieChart" : "doughnutChart");
    if (type == "line") chart_el = "lineChart";
    if (type == "area") chart_el = "areaChart";

    std::string x = "<c:chartSpace xmlns:c=\"http://schemas.openxmlformats.org/drawingml/2006/chart\" "
                    "xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\" "
                    "xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">"
                    "<c:chart>";
    if (!in.chart.title.empty()) {
        x += "<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>" +
             xml::escape_text(in.chart.title) + "</a:t></a:r></a:p></c:rich></c:tx>"
             "<c:overlay val=\"0\"/></c:title>";
    } else {
        x += "<c:autoTitleDeleted val=\"1\"/>";
    }
    x += "<c:plotArea><c:layout/>";
    x += "<c:" + chart_el + ">";
    if (chart_el == "barChart") x += "<c:barDir val=\"col\"/><c:grouping val=\"clustered\"/>";
    if (chart_el == "lineChart" || chart_el == "areaChart")
        x += "<c:grouping val=\"standard\"/>";
    size_t ncat = in.chart.categories.size();
    for (size_t s = 0; s < in.chart.series.size(); ++s) {
        const ChartSeries& ser = in.chart.series[s];
        x += "<c:ser><c:idx val=\"" + u32((uint32_t)s) + "\"/><c:order val=\"" +
             u32((uint32_t)s) + "\"/>";
        x += "<c:tx><c:strRef><c:f>Sheet1!$B$" + std::to_string(s + 1) + "</c:f><c:strCache>"
             "<c:ptCount val=\"1\"/><c:pt idx=\"0\"><c:v>" + xml::escape_text(ser.name) +
             "</c:v></c:pt></c:strCache></c:strRef></c:tx>";
        if (!in.chart.categories.empty()) {
            x += "<c:cat><c:strRef><c:f>Sheet1!$A$2:$A$" + std::to_string(ncat + 1) +
                 "</c:f><c:strCache><c:ptCount val=\"" + u32((uint32_t)ncat) + "\"/>";
            for (size_t i = 0; i < ncat; ++i)
                x += "<c:pt idx=\"" + u32((uint32_t)i) + "\"><c:v>" +
                     xml::escape_text(in.chart.categories[i]) + "</c:v></c:pt>";
            x += "</c:strCache></c:strRef></c:cat>";
        }
        x += "<c:val><c:numRef><c:f>Sheet1!$B$2:$B$" + std::to_string(ser.values.size() + 1) +
             "</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val=\"" +
             u32((uint32_t)ser.values.size()) + "\"/>";
        for (size_t i = 0; i < ser.values.size(); ++i)
            x += "<c:pt idx=\"" + u32((uint32_t)i) + "\"><c:v>" +
                 std::to_string(ser.values[i]) + "</c:v></c:pt>";
        x += "</c:numCache></c:numRef></c:val></c:ser>";
    }
    if (has_axes) {
        x += "<c:axId val=\"111111111\"/><c:axId val=\"222222222\"/></c:" + chart_el + ">";
        x += "<c:catAx><c:axId val=\"111111111\"/><c:scaling><c:orientation val=\"minMax\"/>"
             "</c:scaling><c:delete val=\"0\"/><c:axPos val=\"b\"/><c:crossAx val=\"222222222\"/></c:catAx>";
        x += "<c:valAx><c:axId val=\"222222222\"/><c:scaling><c:orientation val=\"minMax\"/>"
             "</c:scaling><c:delete val=\"0\"/><c:axPos val=\"l\"/><c:crossAx val=\"111111111\"/></c:valAx>";
    } else {
        x += "<c:varyColors val=\"1\"/></c:" + chart_el + ">";
    }
    x += "</c:plotArea><c:plotVisOnly val=\"1\"/></c:chart></c:chartSpace>";
    // record generated part xml
    for (auto& [p, xml] : st.new_chart_parts)
        if (p == part) xml = x;

    o += "<w:r><w:drawing><wp:inline distT=\"0\" distB=\"0\" distL=\"0\" distR=\"0\">"
         "<wp:extent cx=\"5400000\" cy=\"3200000\"/><wp:effectExtent l=\"0\" t=\"0\" r=\"0\" b=\"0\"/>"
         "<wp:docPr id=\"1\" name=\"Chart 1\"/>"
         "<wp:cNvGraphicFramePr/>"
         "<a:graphic><a:graphicData uri=\"http://schemas.openxmlformats.org/drawingml/2006/chart\">"
         "<c:chart r:id=\"" + rid + "\"/>"
         "</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>";
}

void write_inlines(std::string& o, WriterState& st, const Paragraph& para) {
    std::set<uint32_t> comment_ids;
    for (const auto& in : para.inlines)
        if (in.type == Inline::Type::CommentMark) comment_ids.insert(in.ref_id);
    for (uint32_t id : comment_ids)
        o += "<w:commentRangeStart w:id=\"" + u32(id) + "\"/>";
    for (const auto& in : para.inlines) {
        switch (in.type) {
            case Inline::Type::Text:
                o += "<w:r>";
                write_rpr(o, in.props);
                o += "<w:t xml:space=\"preserve\">" + xml::escape_text(in.text) + "</w:t></w:r>";
                break;
            case Inline::Type::Break:
                o += "<w:r><w:br/></w:r>";
                break;
            case Inline::Type::Tab:
                o += "<w:r><w:tab/></w:r>";
                break;
            case Inline::Type::Field:
                write_field_runs(o, in, CharProps{});
                break;
            case Inline::Type::Hyperlink: {
                std::string url = in.url;
                if (url.empty()) url = "#";
                std::string rid = st.hyperlink_rid(url);
                o += "<w:hyperlink r:id=\"" + rid + "\">";
                o += "<w:r>";
                write_rpr(o, in.props, "Hyperlink");
                o += "<w:t xml:space=\"preserve\">" + xml::escape_text(in.text) + "</w:t></w:r>";
                o += "</w:hyperlink>";
                break;
            }
            case Inline::Type::FootnoteRef:
                o += "<w:r><w:rPr><w:rStyle w:val=\"FootnoteReference\"/></w:rPr>"
                     "<w:footnoteReference w:id=\"" + u32(in.ref_id) + "\"/></w:r>";
                break;
            case Inline::Type::EndnoteRef:
                o += "<w:r><w:rPr><w:rStyle w:val=\"EndnoteReference\"/></w:rPr>"
                     "<w:endnoteReference w:id=\"" + u32(in.ref_id) + "\"/></w:r>";
                break;
            case Inline::Type::CommentMark:
                break; // range start already emitted
            case Inline::Type::Equation:
                if (!in.raw_xml.empty()) {
                    o += in.raw_xml;
                } else {
                    o += "<m:oMath><m:r><m:t>" + xml::escape_text(in.text) + "</m:t></m:r></m:oMath>";
                }
                break;
            case Inline::Type::Chart:
                write_chart_inline(o, st, in);
                break;
            case Inline::Type::Diagram:
                if (!in.raw_xml.empty()) {
                    o += "<w:r><w:drawing>" + in.raw_xml + "</w:drawing></w:r>";
                } else {
                    st.warn("diagram without preserved drawing omitted");
                }
                break;
            case Inline::Type::Image:
                if (in.raw_xml.empty()) {
                    st.warn("image without drawing fragment omitted");
                    break;
                }
                if (in.raw_xml.rfind("<w:pict", 0) == 0 ||
                    in.raw_xml.rfind("<w:object", 0) == 0 ||
                    in.raw_xml.rfind("<w:drawing", 0) == 0) {
                    o += "<w:r>" + in.raw_xml + "</w:r>";
                } else {
                    o += "<w:r><w:drawing>" + in.raw_xml + "</w:drawing></w:r>";
                }
                break;
        }
    }
    for (uint32_t id : comment_ids)
        o += "<w:commentRangeEnd w:id=\"" + u32(id) + "\"/>"
             "<w:r><w:rPr><w:rStyle w:val=\"CommentReference\"/></w:rPr>"
             "<w:commentReference w:id=\"" + u32(id) + "\"/></w:r>";
}

// ---- paragraphs / blocks ----------------------------------------------------

void write_ppr(std::string& o, WriterState& st, const Paragraph& para) {
    o += "<w:pPr>";
    if (para.props.style_id != "Normal") o += "<w:pStyle" + wval(para.props.style_id) + "/>";
    if (para.props.keep_with_next) o += "<w:keepNext/>";
    if (para.props.space_before_pt != 0.0f || para.props.space_after_pt != 6.0f ||
        para.props.line_spacing != 1.15f) {
        o += "<w:spacing";
        o += " w:after=\"" + std::to_string((int)std::lround(para.props.space_after_pt * 20.0f)) + "\"";
        o += " w:before=\"" + std::to_string((int)std::lround(para.props.space_before_pt * 20.0f)) + "\"";
        o += " w:line=\"" + std::to_string((int)std::lround(para.props.line_spacing * 240.0f)) +
             "\" w:lineRule=\"auto\"/>";
    }
    const char* jc = nullptr;
    switch (para.props.alignment) {
        case Alignment::Left: jc = "left"; break;
        case Alignment::Center: jc = "center"; break;
        case Alignment::Right: jc = "right"; break;
        case Alignment::Justify: jc = "both"; break;
    }
    if (jc) o += std::string("<w:jc w:val=\"") + jc + "\"/>";
    auto it = st.section_by_end.find(para.id);
    if (it != st.section_by_end.end()) write_sectpr(o, st, it->second);
    o += "</w:pPr>";
}

void write_paragraph(std::string& o, WriterState& st, const Paragraph& para) {
    o += "<w:p>";
    write_ppr(o, st, para);
    if (para.bookmark) o += "<w:bookmarkStart w:id=\"0\"" + wval(*para.bookmark) +
                            "/><w:bookmarkEnd w:id=\"0\"/>";
    write_inlines(o, st, para);
    o += "</w:p>";
}

void write_table(std::string& o, WriterState& st, const Block& block) {
    o += "<w:tbl><w:tblPr>";
    if (!block.table_props.style_id.empty())
        o += "<w:tblStyle" + wval(block.table_props.style_id) + "/>";
    o += "<w:tblW w:w=\"" + u32(block.table_props.width_twips) + "\" w:type=\"dxa\"/>";
    if (block.table_props.borders) {
        o += "<w:tblBorders>";
        for (const char* side : {"top", "left", "bottom", "right", "insideH", "insideV"}) {
            o += std::string("<w:") + side + " w:val=\"single\" w:sz=\"4\" w:space=\"0\" " +
                 "w:color=\"auto\"/>";
        }
        o += "</w:tblBorders>";
    }
    o += "</w:tblPr>";
    size_t ncols = 0;
    for (const auto& row : block.rows) ncols = std::max(ncols, row.size());
    uint32_t total_w = block.table_props.width_twips;
    if (total_w == 0 && !st.doc.sections.empty())
        total_w = st.doc.sections[0].page.content_width_twips();
    uint32_t col_w = ncols ? total_w / (uint32_t)ncols : total_w;
    o += "<w:tblGrid>";
    for (size_t i = 0; i < ncols; ++i) o += "<w:gridCol w:w=\"" + u32(col_w) + "\"/>";
    o += "</w:tblGrid>";
    for (const auto& row : block.rows) {
        o += "<w:tr>";
        for (const auto& cell : row) {
            o += "<w:tc><w:tcPr>";
            uint32_t w = cell.width_twips ? cell.width_twips : col_w;
            o += "<w:tcW w:w=\"" + u32(w) + "\" w:type=\"dxa\"/>";
            if (cell.grid_span > 1) o += "<w:gridSpan w:val=\"" + u32(cell.grid_span) + "\"/>";
            if (cell.v_merge)
                o += *cell.v_merge ? "<w:vMerge w:val=\"restart\"/>" : "<w:vMerge/>";
            o += "<w:vAlign" + wval(cell.vertical_align) + "/>";
            o += "</w:tcPr>";
            if (cell.paragraphs.empty()) {
                Paragraph empty(st.fresh_para_id());
                write_paragraph(o, st, empty);
            } else {
                for (const auto& p : cell.paragraphs) write_paragraph(o, st, p);
            }
            o += "</w:tc>";
        }
        o += "</w:tr>";
    }
    o += "</w:tbl>";
}

void write_blocks(std::string& o, WriterState& st, const std::vector<Block>& blocks) {
    for (size_t i = 0; i < blocks.size(); ++i) {
        const Block& b = blocks[i];
        if (!b.is_table) {
            write_paragraph(o, st, b.paragraph);
            continue;
        }
        write_table(o, st, b);
        // Word expects a paragraph after a closing table and between adjacent
        // tables. Add that compatibility paragraph only when no explicit
        // paragraph follows; otherwise every round-trip would invent another
        // empty paragraph. An existing paragraph is preserved as-is.
        if (i + 1 == blocks.size() || blocks[i + 1].is_table) {
            Paragraph empty(st.fresh_para_id());
            write_paragraph(o, st, empty);
        }
    }
}

// ---- header/footer parts ----------------------------------------------------

void build_header_footer_parts(WriterState& st) {
    static const std::string TYPE_HEADER =
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/header";
    static const std::string TYPE_FOOTER =
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer";
    for (size_t i = 0; i < st.doc.sections.size(); ++i) {
        const Section& sec = st.doc.sections[i];
        if (sec.header_story) {
            std::string part = "word/header" + std::to_string(st.next_hf++) + ".xml";
            std::string rid = st.alloc_rid();
            std::string x = "<w:hdr " + doc_ns(st.doc) + ">";
            write_blocks(x, st, *sec.header_story);
            x += "</w:hdr>";
            st.header_rids[i] = {rid, part};
            st.header_xml[i] = {part, std::move(x)};
            (void)TYPE_HEADER;
        }
        if (sec.footer_story) {
            std::string part = "word/footer" + std::to_string(st.next_hf++) + ".xml";
            std::string rid = st.alloc_rid();
            std::string x = "<w:ftr " + doc_ns(st.doc) + ">";
            write_blocks(x, st, *sec.footer_story);
            x += "</w:ftr>";
            st.footer_rids[i] = {rid, part};
            st.footer_xml[i] = {part, std::move(x)};
        }
    }
}

// ---- parts -------------------------------------------------------------------

std::string content_types_xml(WriterState& st,
                              const std::vector<std::pair<std::string, std::string>>& overrides,
                              const std::set<std::string>& part_names) {
    std::string o = "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">";
    o += "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>";
    o += "<Default Extension=\"xml\" ContentType=\"application/xml\"/>";
    static const std::map<std::string, std::string> MEDIA = {
        {"png", "image/png"}, {"jpeg", "image/jpeg"}, {"jpg", "image/jpeg"},
        {"gif", "image/gif"}, {"bmp", "image/bmp"}, {"emf", "image/x-emf"},
        {"wmf", "image/x-wmf"}, {"tiff", "image/tiff"}, {"tif", "image/tiff"},
        {"wdp", "image/vnd.ms-photo"}, {"bin", "application/octet-stream"},
        {"pdf", "application/pdf"}, {"xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"},
        {"thmx", "application/vnd.ms-office.theme"},
    };
    std::set<std::string> emitted_ext = {"rels", "xml"};
    for (const auto& name : part_names) {
        size_t dot = name.rfind('.');
        if (dot == std::string::npos || dot + 1 >= name.size()) continue;
        std::string ext = name.substr(dot + 1);
        for (auto& c : ext) c = (char)std::tolower((unsigned char)c);
        if (ext == "rels" || ext == "xml") continue;
        if (!emitted_ext.insert(ext).second) continue;
        auto ct = MEDIA.find(ext);
        if (ct != MEDIA.end()) {
            o += "<Default Extension=\"" + ext + "\" ContentType=\"" + ct->second + "\"/>";
        } else {
            st.warn("no content type known for extension ." + ext + " (" + name + ")");
        }
    }
    std::set<std::string> seen;
    for (const auto& [pn, ct] : overrides) {
        if (!seen.insert(pn).second) continue;
        o += "<Override PartName=\"/" + pn + "\" ContentType=\"" + xml::escape_attr(ct) + "\"/>";
    }
    o += "</Types>";
    return o;
}

std::string rels_xml(const std::vector<Rel>& rels) {
    std::string o = "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">";
    for (const auto& r : rels) {
        o += "<Relationship Id=\"" + xml::escape_attr(r.id) + "\" Type=\"" +
             xml::escape_attr(r.type) + "\" Target=\"" + xml::escape_attr(r.target) + "\"/>";
    }
    o += "</Relationships>";
    return o;
}

std::string styles_xml(WriterState& st) {
    std::string o = "<w:styles " + doc_ns(st.doc) + ">";
    o += "<w:docDefaults><w:rPrDefault><w:rPr>"
         "<w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/>"
         "<w:sz w:val=\"22\"/><w:szCs w:val=\"22\"/>"
         "</w:rPr></w:rPrDefault>"
         "<w:pPrDefault><w:pPr><w:spacing w:after=\"120\" w:line=\"276\" w:lineRule=\"auto\"/></w:pPr></w:pPrDefault>"
         "</w:docDefaults>";
    for (const auto& [sid, def] : st.doc.styles) {
        (void)sid;
        o += "<w:style w:type=\"" + xml::escape_attr(def.style_type) + "\"";
        if (def.style_id == "Normal") o += " w:default=\"1\"";
        o += " w:styleId=\"" + xml::escape_attr(def.style_id) + "\">";
        if (!def.raw_body.empty()) {
            o += def.raw_body;
        } else {
            o += "<w:name w:val=\"" + xml::escape_attr(def.name) + "\"/>";
            if (def.based_on) o += "<w:basedOn" + wval(*def.based_on) + "/>";
            if (def.next) o += "<w:next" + wval(*def.next) + "/>";
            o += "<w:pPr>";
            if (def.outline_level < 9)
                o += "<w:outlineLvl w:val=\"" + u32(def.outline_level) + "\"/>";
            o += "</w:pPr>";
            CharProps cp;
            cp.font = def.font;
            cp.size_pt = def.size_pt;
            cp.color = def.color;
            cp.bold = def.bold;
            cp.italic = def.italic;
            write_rpr(o, cp);
        }
        o += "</w:style>";
    }
    o += "</w:styles>";
    return o;
}

std::string settings_xml(WriterState& st) {
    std::string o = "<w:settings " + doc_ns(st.doc) + ">";
    if (st.doc.track_changes) o += "<w:trackChanges/>";
    o += "<w:defaultTabStop w:val=\"708\"/>";
    o += "</w:settings>";
    return o;
}

std::string comments_xml(WriterState& st) {
    std::string o = "<w:comments " + doc_ns(st.doc) + ">";
    for (const auto& [id, c] : st.doc.comments) {
        (void)id;
        o += "<w:comment w:id=\"" + u32(c.id) + "\"" + attr_str("w:author", c.author) +
             attr_str("w:date", c.date) + attr_str("w:initials", c.author) + ">";
        size_t start = 0;
        std::string text = c.text;
        if (text.empty()) text = " ";
        while (start <= text.size()) {
            size_t nl = text.find('\n', start);
            std::string line = text.substr(start,
                nl == std::string::npos ? std::string::npos : nl - start);
            o += "<w:p><w:r><w:t xml:space=\"preserve\">" + xml::escape_text(line) +
                 "</w:t></w:r></w:p>";
            if (nl == std::string::npos) break;
            start = nl + 1;
        }
        o += "</w:comment>";
    }
    o += "</w:comments>";
    return o;
}

void write_note_body(std::string& o, WriterState& st, const Note& note, const char* style) {
    bool any = false;
    for (const auto& b : note.body) {
        if (!b.is_table) {
            o += "<w:p><w:pPr><w:pStyle w:val=\"" + std::string(style) + "\"/></w:pPr>";
            write_inlines(o, st, b.paragraph);
            o += "</w:p>";
            any = true;
        }
    }
    if (!any) o += "<w:p><w:pPr><w:pStyle w:val=\"" + std::string(style) + "\"/></w:pPr></w:p>";
}

std::string footnotes_xml(WriterState& st) {
    std::string o = "<w:footnotes " + doc_ns(st.doc) + ">";
    o += "<w:footnote w:type=\"separator\" w:id=\"-1\"><w:p><w:pPr>"
         "<w:spacing w:after=\"0\" w:line=\"240\" w:lineRule=\"auto\"/></w:pPr>"
         "<w:r><w:separator/></w:r></w:p></w:footnote>";
    bool id0_used = st.doc.notes.count(0) != 0;
    if (!id0_used)
        o += "<w:footnote w:type=\"continuationSeparator\" w:id=\"0\"><w:p><w:pPr>"
             "<w:spacing w:after=\"0\" w:line=\"240\" w:lineRule=\"auto\"/></w:pPr>"
             "<w:r><w:continuationSeparator/></w:r></w:p></w:footnote>";
    for (const auto& [id, note] : st.doc.notes) {
        (void)id;
        if (note.kind != NoteKind::Footnote) continue;
        o += "<w:footnote w:id=\"" + u32(note.id) + "\">";
        write_note_body(o, st, note, "FootnoteText");
        o += "</w:footnote>";
    }
    o += "</w:footnotes>";
    return o;
}

std::string endnotes_xml(WriterState& st) {
    std::string o = "<w:endnotes " + doc_ns(st.doc) + ">";
    bool id0_used = st.doc.notes.count(0) != 0;
    for (const auto& [id, note] : st.doc.notes) {
        (void)id;
        if (note.kind != NoteKind::Endnote) continue;
        (void)id0_used;
        o += "<w:endnote w:id=\"" + u32(note.id) + "\">";
        write_note_body(o, st, note, "EndnoteText");
        o += "</w:endnote>";
    }
    o += "</w:endnotes>";
    return o;
}

std::string core_xml(WriterState& st) {
    std::string o =
        "<cp:coreProperties "
        "xmlns:cp=\"http://schemas.openxmlformats.org/package/2006/metadata/core-properties\" "
        "xmlns:dc=\"http://purl.org/dc/elements/1.1/\" "
        "xmlns:dcterms=\"http://purl.org/dc/terms/\" "
        "xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\">";
    o += "<dc:title>" + xml::escape_text(st.doc.title) + "</dc:title>";
    o += "<dc:creator>" + xml::escape_text(st.doc.author) + "</dc:creator>";
    for (const auto& [k, v] : st.doc.core_props) {
        if (k == "dc:title" || k == "dc:creator") continue;
        o += "<" + k + ">" + xml::escape_text(v) + "</" + k + ">";
    }
    o += "</cp:coreProperties>";
    return o;
}

} // namespace

bool write_docx(const Document& doc, std::vector<uint8_t>& out, std::string& err) {
    WriterState st(doc);

    // section bookkeeping
    bool have_final = false;
    for (size_t i = 0; i < doc.sections.size(); ++i) {
        if (doc.sections[i].ends_at_paragraph)
            st.section_by_end[*doc.sections[i].ends_at_paragraph] = i;
        else {
            st.final_section = i;
            have_final = true;
        }
    }
    if (!have_final) st.final_section = doc.sections.empty() ? 0 : doc.sections.size() - 1;

    build_header_footer_parts(st);

    // main document part
    std::string doc_xml = "<w:document " + doc_ns(doc) + "><w:body>";
    write_blocks(doc_xml, st, doc.body);
    write_sectpr(doc_xml, st, st.final_section);
    doc_xml += "</w:body></w:document>";

    // document rels
    static const std::string RT =
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
    std::vector<Rel> doc_rels;
    doc_rels.push_back({st.alloc_rid(), RT + "styles", "styles.xml"});
    doc_rels.push_back({st.alloc_rid(), RT + "settings", "settings.xml"});
    if (!doc.notes.empty())
        doc_rels.push_back({st.alloc_rid(), RT + "footnotes", "footnotes.xml"});
    if (!doc.comments.empty())
        doc_rels.push_back({st.alloc_rid(), RT + "comments", "comments.xml"});
    for (const auto& [sec, hf] : st.header_xml) {
        doc_rels.push_back({st.header_rids[sec].first, RT + "header", hf.first.substr(5)});
    }
    for (const auto& [sec, ff] : st.footer_xml) {
        doc_rels.push_back({st.footer_rids[sec].first, RT + "footer", ff.first.substr(5)});
    }
    int chart_idx = 0;
    for (const auto& [inline_ptr, rid] : st.chart_rids) {
        (void)inline_ptr;
        if (chart_idx < (int)st.new_chart_parts.size()) {
            doc_rels.push_back({rid, RT + "chart", st.new_chart_parts[chart_idx].first.substr(5)});
        }
        ++chart_idx;
    }
    for (const auto& [rid, target] : st.hyperlink_rels)
        doc_rels.push_back({rid, RT + "hyperlink", target});
    for (const auto& [id, ty] : doc.preserved_rels)
        doc_rels.push_back({id, ty.first, ty.second});
    std::sort(doc_rels.begin(), doc_rels.end(),
              [](const Rel& a, const Rel& b) { return a.id < b.id; });

    // content type overrides: own parts + preserved overrides
    std::set<std::string> preserved_names;
    for (const auto& [name, bytes] : doc.preserved_parts) {
        (void)bytes;
        preserved_names.insert(name);
    }
    std::vector<std::pair<std::string, std::string>> overrides;
    overrides.emplace_back("docProps/core.xml",
        "application/vnd.openxmlformats-package.core-properties+xml");
    overrides.emplace_back("word/document.xml",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml");
    overrides.emplace_back("word/styles.xml",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml");
    overrides.emplace_back("word/settings.xml",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml");
    for (const auto& [sec, hf] : st.header_xml) {
        (void)sec;
        overrides.emplace_back(hf.first,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml");
    }
    for (const auto& [sec, ff] : st.footer_xml) {
        (void)sec;
        overrides.emplace_back(ff.first,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml");
    }
    if (!doc.notes.empty())
        overrides.emplace_back("word/footnotes.xml",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml");
    if (!doc.comments.empty())
        overrides.emplace_back("word/comments.xml",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml");
    for (const auto& [part, xml] : st.new_chart_parts) {
        (void)xml;
        overrides.emplace_back(part,
            "application/vnd.openxmlformats-officedocument.drawingml.chart+xml");
    }
    for (const auto& [pn, ct] : doc.content_types) {
        if (preserved_names.count(pn))
            overrides.emplace_back(pn, ct);
    }

    // package
    std::vector<std::pair<std::string, std::vector<uint8_t>>> entries;
    auto add_entry = [&](const std::string& name, const std::string& content) {
        entries.emplace_back(name, std::vector<uint8_t>(content.begin(), content.end()));
    };

    add_entry("[Content_Types].xml", content_types_xml(st, overrides, preserved_names));
    add_entry("_rels/.rels",
        rels_xml({{"rId1", RT + "officeDocument", "word/document.xml"},
                  {"rId2", "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties",
                   "docProps/core.xml"}}));
    add_entry("docProps/core.xml", core_xml(st));
    add_entry("word/document.xml", doc_xml);
    {
        std::string rels;
        {
            std::string o = "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">";
            for (const auto& r : doc_rels) {
                o += "<Relationship Id=\"" + xml::escape_attr(r.id) + "\" Type=\"" +
                     xml::escape_attr(r.type) + "\" Target=\"" + xml::escape_attr(r.target) + "\"/>";
            }
            rels = o + "</Relationships>";
        }
        add_entry("word/_rels/document.xml.rels", rels);
    }
    add_entry("word/styles.xml", styles_xml(st));
    add_entry("word/settings.xml", settings_xml(st));
    if (!doc.comments.empty()) add_entry("word/comments.xml", comments_xml(st));
    if (!doc.notes.empty()) {
        bool has_foot = false, has_end = false;
        for (const auto& [id, n] : doc.notes) {
            (void)id;
            if (n.kind == NoteKind::Footnote) has_foot = true;
            else has_end = true;
        }
        if (has_foot) add_entry("word/footnotes.xml", footnotes_xml(st));
        if (has_end) add_entry("word/endnotes.xml", endnotes_xml(st));
    }
    for (const auto& [sec, hf] : st.header_xml) {
        (void)sec;
        add_entry(hf.first, hf.second);
    }
    for (const auto& [sec, ff] : st.footer_xml) {
        (void)sec;
        add_entry(ff.first, ff.second);
    }
    for (const auto& [part, xml] : st.new_chart_parts) add_entry(part, xml);
    for (const auto& [name, bytes] : doc.preserved_parts) entries.emplace_back(name, bytes);

    out = zip::zip_write(entries);
    (void)err;
    return true;
}

} // namespace aw::ooxml
