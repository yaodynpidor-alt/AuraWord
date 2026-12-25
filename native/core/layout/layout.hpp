#pragma once
// Page layout engine: structured model -> pages of positioned lines.
// The Measurer trait abstracts text measurement (twips). ApproxMeasurer is
// the deterministic default for tests; the Windows DirectWrite backend
// implements the same trait (see desktop/directwrite_measurer.cpp).

#include "model/document.hpp"
#include "editor/editor.hpp" // utf8 helpers

#include <algorithm>
#include <string>
#include <vector>

namespace aw {

class Measurer {
public:
    virtual ~Measurer() = default;
    virtual float measure(const std::string& text, const CharProps& props) const = 0;
};

class ApproxMeasurer : public Measurer {
public:
    float measure(const std::string& text, const CharProps& props) const override {
        const float em = props.size_pt * 20.0f; // twips
        const float ratio = props.bold ? 0.54f : 0.5f;
        float w = 0.0f;
        for (auto& ch : Editor::utf8_chars(text == "" ? std::string() : text)) {
            char c = ch.size() == 1 ? ch[0] : '?';
            float r = ratio;
            if (c == ' ' || c == '\t') r = 0.28f;
            else if (c == 'i' || c == 'l' || c == 'j' || c == 'f' || c == 't' ||
                     c == '.' || c == ',' || c == ':' || c == ';') r = 0.30f;
            else if (c == 'm' || c == 'w' || c == 'M' || c == 'W') r = 0.85f;
            w += em * r;
        }
        return w;
    }
};

struct LayoutLine {
    NodeId paragraph = 0;
    size_t start = 0; // char offset in paragraph (code points)
    size_t end = 0;
    std::string text;
    float x_twips = 0, width_twips = 0, y_twips = 0, height_twips = 0;
    Alignment alignment = Alignment::Justify;
};

struct LayoutPage {
    size_t index = 0;
    std::vector<LayoutLine> lines;
    std::vector<std::string> footnotes;
};

struct LayoutResult {
    std::vector<LayoutPage> pages;
    PageSetup page_setup;
    size_t total_lines = 0;
};

namespace detail {

struct Segment {
    std::string text;
    size_t start = 0, end = 0;
    float width = 0;
};

struct Unit {
    enum Kind { Ch, Break, TabK, Object } kind = Ch;
    std::string ch; // one code point (utf8), or an object replacement character
    CharProps props;
    size_t start = 0, end = 0; // source positions in the paragraph
};

inline std::vector<Segment> wrap_paragraph(const Paragraph& p, float max_width,
                                           const Measurer& measurer) {
    std::vector<Unit> units;
    size_t source = 0;
    auto add_text = [&](const std::string& text, const CharProps& props) {
        for (auto& c : Editor::utf8_chars(text)) {
            units.push_back({Unit::Ch, c, props, source, source + 1});
            ++source;
        }
    };
    for (const auto& in : p.inlines) {
        switch (in.type) {
            case Inline::Type::Text:
                add_text(in.text, in.props);
                break;
            case Inline::Type::Hyperlink:
                add_text(in.text, in.props);
                break;
            case Inline::Type::Field:
                add_text(in.placeholder, CharProps{});
                break;
            case Inline::Type::Break:
                units.push_back({Unit::Break, "", {}, source, source + 1});
                ++source;
                break;
            case Inline::Type::Tab:
                units.push_back({Unit::TabK, "\t", {}, source, source + 1});
                ++source;
                break;
            default:
                units.push_back({Unit::Object, "\xEF\xBF\xBC", {}, source, source + 1});
                ++source;
                break;
        }
    }
    std::vector<Segment> segments;
    if (units.empty()) {
        segments.push_back({"", 0, 0, 0.0f});
        return segments;
    }
    auto width_of = [&](const Unit& u) -> float {
        switch (u.kind) {
            case Unit::Ch: return measurer.measure(u.ch, u.props);
            case Unit::TabK: return 360.0f;
            case Unit::Object: return 2000.0f;
            case Unit::Break: return 0.0f;
        }
        return 0.0f;
    };
    std::vector<Unit> cur;
    float cur_w = 0.0f;
    auto flush = [&](size_t empty_start, size_t empty_end) {
        Segment s;
        if (cur.empty()) {
            // A break with no preceding text still needs a source position so
            // an empty line can be hit-tested without inventing an offset.
            s.start = empty_start;
            s.end = empty_end;
        } else {
            s.start = cur.front().start;
            s.end = cur.back().end;
            for (const auto& u : cur) s.text += u.ch;
        }
        s.width = cur_w;
        segments.push_back(std::move(s));
        cur.clear();
        cur_w = 0.0f;
    };
    for (const auto& u : units) {
        const float w = width_of(u);
        if (u.kind == Unit::Break) {
            flush(u.start, u.end);
        } else if (u.kind == Unit::Ch && u.ch == " ") {
            if (cur_w + w > max_width && !cur.empty()) flush(u.start, u.end);
            else { cur.push_back(u); cur_w += w; }
        } else {
            if (cur_w + w > max_width && !cur.empty()) {
                long sp = -1;
                for (long i = (long)cur.size() - 1; i >= 0; --i)
                    if (cur[(size_t)i].kind == Unit::Ch && cur[(size_t)i].ch == " ") {
                        sp = i;
                        break;
                    }
                if (sp >= 0) {
                    const Unit space_unit = cur[(size_t)sp];
                    std::vector<Unit> tail(cur.begin() + sp + 1, cur.end());
                    float tail_w = 0;
                    for (auto& t : tail) tail_w += width_of(t);
                    cur.erase(cur.begin() + sp, cur.end());
                    // Recompute the remaining width before adding the break
                    // space; the erased tail belongs to the next line.
                    cur_w = 0.0f;
                    for (const auto& remaining : cur) cur_w += width_of(remaining);
                    cur.push_back({Unit::Ch, " ", tail.empty() ? CharProps{} : tail[0].props,
                                   space_unit.start, space_unit.end});
                    cur_w += width_of(cur.back());
                    flush(space_unit.start, space_unit.end);
                    cur = tail;
                    cur_w = tail_w;
                    if (cur_w + w <= max_width || cur.empty()) {
                        cur.push_back(u);
                        cur_w += w;
                    } else {
                        flush(u.start, u.end);
                        cur.push_back(u);
                        cur_w += w;
                    }
                } else {
                    flush(u.start, u.end);
                    cur.push_back(u);
                    cur_w += w;
                }
            } else {
                cur.push_back(u);
                cur_w += w;
            }
        }
    }
    if (!cur.empty() || segments.empty()) flush(source, source);
    // Source offsets are carried by Unit/Segment. Do not recompute them from
    // visible text: tabs, breaks, and objects have editor positions but may
    // not have the same UTF-8 text representation.
    return segments;
}

inline float line_height(const Paragraph& p) {
    float max_pt = 11.0f;
    for (const auto& in : p.inlines)
        if (in.type == Inline::Type::Text || in.type == Inline::Type::Hyperlink)
            max_pt = std::max(max_pt, in.props.size_pt);
    return max_pt * 20.0f * 1.2f * std::max(0.5f, p.props.line_spacing);
}

} // namespace detail

inline LayoutResult layout_story(const std::vector<Block>& blocks, const PageSetup& page,
                                 const Measurer& measurer) {
    LayoutResult result;
    result.page_setup = page;
    const float content_w = (float)page.content_width_twips();
    const float content_h = (float)page.content_height_twips();
    std::vector<LayoutLine> lines;
    float y = 0.0f;
    auto flush_page = [&]() {
        LayoutPage pg;
        pg.index = result.pages.size();
        pg.lines = std::move(lines);
        lines.clear();
        result.pages.push_back(std::move(pg));
    };
    for (const auto& block : blocks) {
        if (!block.is_table) {
            const Paragraph& p = block.paragraph;
            auto segs = detail::wrap_paragraph(p, content_w, measurer);
            float lh = detail::line_height(p);
            if (p.props.keep_with_next && !segs.empty() && !lines.empty() &&
                y + lh * (float)segs.size() > content_h) {
                flush_page();
                y = 0.0f;
            }
            for (const auto& seg : segs) {
                if (y + lh > content_h && !lines.empty()) { flush_page(); y = 0.0f; }
                LayoutLine line;
                line.paragraph = p.id;
                line.start = seg.start; line.end = seg.end;
                line.text = seg.text;
                line.width_twips = seg.width;
                line.y_twips = y;
                line.height_twips = lh;
                line.alignment = p.props.alignment;
                switch (p.props.alignment) {
                    case Alignment::Center: line.x_twips = std::max(0.0f, content_w - seg.width) / 2.0f; break;
                    case Alignment::Right: line.x_twips = std::max(0.0f, content_w - seg.width); break;
                    default: line.x_twips = 0.0f; break;
                }
                lines.push_back(std::move(line));
                y += lh;
            }
            y += p.props.space_after_pt * 20.0f;
            if (y > content_h && !lines.empty()) { flush_page(); y = 0.0f; }
        } else {
            size_t ncols = 0;
            for (auto& row : block.rows) ncols = std::max(ncols, row.size());
            if (ncols == 0) ncols = 1;
            float col_w = content_w / (float)ncols;
            for (const auto& row : block.rows) {
                std::vector<LayoutLine> row_lines;
                float row_h = 0.0f;
                for (size_t ci = 0; ci < row.size(); ++ci) {
                    float cell_x = (float)ci * col_w;
                    float cell_y = 0.0f;
                    for (const auto& p : row[ci].paragraphs) {
                        auto segs = detail::wrap_paragraph(p, col_w, measurer);
                        float lh = detail::line_height(p);
                        for (const auto& seg : segs) {
                            LayoutLine line;
                            line.paragraph = p.id;
                            line.start = seg.start; line.end = seg.end;
                            line.text = seg.text;
                            line.x_twips = cell_x;
                            line.width_twips = seg.width;
                            line.y_twips = y + cell_y;
                            line.height_twips = lh;
                            line.alignment = p.props.alignment;
                            row_lines.push_back(std::move(line));
                            cell_y += lh;
                        }
                        cell_y += p.props.space_after_pt * 20.0f;
                    }
                    row_h = std::max(row_h, cell_y);
                }
                if (y + row_h > content_h && !lines.empty()) {
                    flush_page();
                    y = 0.0f;
                    for (auto& l : row_lines) l.y_twips = std::max(0.0f, l.y_twips - row_h);
                }
                lines.insert(lines.end(), std::make_move_iterator(row_lines.begin()),
                             std::make_move_iterator(row_lines.end()));
                y += row_h;
            }
        }
    }
    if (!lines.empty() || result.pages.empty()) flush_page();
    for (auto& pg : result.pages) result.total_lines += pg.lines.size();
    return result;
}

inline LayoutResult layout_document(const Document& doc, const Measurer& measurer) {
    PageSetup page = doc.sections.empty() ? PageSetup{} : doc.sections[0].page;
    return layout_story(doc.body, page, measurer);
}

} // namespace aw
