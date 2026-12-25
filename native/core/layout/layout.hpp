#pragma once
// Page layout engine: structured model -> pages of positioned lines.
//
// A LayoutLine is not a single formatted string.  It owns LayoutRun fragments;
// every fragment keeps its source paragraph offsets and CharProps.  The Windows
// canvas uses those fragments for DirectWrite painting, selection and
// hit-testing, so formatting cannot be accidentally taken from the first run
// of a line.

#include "model/document.hpp"
#include "editor/editor.hpp" // utf8 helpers

#include <algorithm>
#include <limits>
#include <string>
#include <utility>
#include <vector>

namespace aw {

class Measurer {
public:
    virtual ~Measurer() = default;
    // Width is returned in twips.  Implementations must use the same font
    // properties as the renderer; Desktop's DirectWriteMeasurer does so.
    virtual float measure(const std::string& text, const CharProps& props) const = 0;
};

class ApproxMeasurer : public Measurer {
public:
    float measure(const std::string& text, const CharProps& props) const override {
        const float em = props.size_pt * 20.0f; // twips
        const float ratio = props.bold ? 0.54f : 0.5f;
        float w = 0.0f;
        for (auto& ch : Editor::utf8_chars(text)) {
            const char c = ch.size() == 1 ? ch[0] : '?';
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

struct LayoutRun {
    enum class Kind { Text, Tab, Object };
    Kind kind = Kind::Text;
    std::string text;
    // Code-point offsets in the containing paragraph, not UTF-8 byte offsets.
    size_t start = 0;
    size_t end = 0;
    // Index of the source Inline.  Keeping this even when two adjacent runs
    // have equal properties preserves editor/run boundaries for rendering.
    size_t source_inline = 0;
    CharProps props;
    // x is relative to LayoutLine::x_twips; width is in twips.
    float x_twips = 0.0f;
    float width_twips = 0.0f;
};

struct LayoutLine {
    NodeId paragraph = 0;
    size_t start = 0; // char offset in paragraph (code points)
    size_t end = 0;
    // Kept for compatibility with the portable CLI and tests.  New renderers
    // should use runs instead of treating this as one formatted string.
    std::string text;
    std::vector<LayoutRun> runs;
    float x_twips = 0, width_twips = 0, y_twips = 0, height_twips = 0;
    Alignment alignment = Alignment::Justify;
};

struct LayoutPage {
    size_t index = 0;
    size_t section_index = 0;
    PageSetup page_setup{};
    std::vector<LayoutLine> lines;
    std::vector<std::string> footnotes;
};

struct LayoutResult {
    std::vector<LayoutPage> pages;
    // Kept as the first section's setup for source compatibility.  Renderers
    // must use LayoutPage::page_setup when pages can belong to different
    // sections.
    PageSetup page_setup;
    size_t total_lines = 0;
};

// Resolve the visual line used by keyboard navigation for a source caret.
// A caret strictly inside a line belongs to that line.  At a wrap boundary the
// following line wins, matching the canvas' caret affinity; an explicit-break
// gap remains attached to the preceding line.  Empty lines are valid targets.
// The returned anchor uses the same code-point offsets as Editor::Anchor.
inline bool visual_line_boundary(const LayoutResult& layout, const Anchor& caret,
                                 bool first, Anchor& out) {
    const LayoutLine* start_match = nullptr;
    const LayoutLine* end_match = nullptr;
    const LayoutLine* nearest = nullptr;
    size_t nearest_distance = std::numeric_limits<size_t>::max();

    for (const auto& page : layout.pages) {
        for (const auto& line : page.lines) {
            if (line.paragraph != caret.paragraph) continue;

            const size_t distance = caret.offset < line.start ? line.start - caret.offset
                : (caret.offset > line.end ? caret.offset - line.end : 0);
            if (distance < nearest_distance) {
                nearest_distance = distance;
                nearest = &line;
            }

            if (caret.offset >= line.start && caret.offset < line.end) {
                out = Anchor{line.paragraph, first ? line.start : line.end};
                return true;
            }
            if (caret.offset == line.start && !start_match) start_match = &line;
            if (caret.offset == line.end &&
                (!end_match || line.start >= end_match->start))
                end_match = &line;
        }
    }

    // Prefer an explicit start (including an empty line), then an explicit
    // end.  The nearest-line fallback handles a caret in a break gap or in a
    // model story which has no exact layout range.
    const LayoutLine* line = start_match ? start_match : (end_match ? end_match : nearest);
    if (!line) return false;
    out = Anchor{line->paragraph, first ? line->start : line->end};
    return true;
}

namespace detail {

enum class UnitKind { Ch, Break, TabK, Object };

struct Unit {
    UnitKind kind = UnitKind::Ch;
    std::string ch; // one code point (UTF-8), a tab, or an object placeholder
    CharProps props;
    size_t start = 0, end = 0; // source positions in the paragraph
    size_t source_inline = 0;
};

struct Segment {
    std::string text;
    size_t start = 0, end = 0;
    float width = 0.0f;
    std::vector<Unit> units;
    std::vector<LayoutRun> runs;
};

inline bool same_run(const Unit& a, const Unit& b) {
    return a.source_inline == b.source_inline && a.kind == b.kind && a.props == b.props;
}

// Measure contiguous units as runs.  In particular, a bold 14 pt run and a
// normal 11 pt run in one line are measured and stored independently.
inline float measure_units(const std::vector<Unit>& units, const Measurer& measurer,
                           std::vector<LayoutRun>* output = nullptr) {
    if (output) output->clear();
    float total = 0.0f;
    size_t i = 0;
    while (i < units.size()) {
        if (units[i].kind == UnitKind::Break) {
            ++i;
            continue;
        }
        size_t j = i + 1;
        while (j < units.size() && units[j].kind != UnitKind::Break &&
               same_run(units[i], units[j]))
            ++j;

        LayoutRun run;
        run.source_inline = units[i].source_inline;
        run.start = units[i].start;
        run.end = units[j - 1].end;
        run.props = units[i].props;
        if (units[i].kind == UnitKind::TabK) run.kind = LayoutRun::Kind::Tab;
        else if (units[i].kind == UnitKind::Object) run.kind = LayoutRun::Kind::Object;
        else run.kind = LayoutRun::Kind::Text;

        for (size_t k = i; k < j; ++k) run.text += units[k].ch;
        if (run.kind == LayoutRun::Kind::Text) {
            run.width_twips = measurer.measure(run.text, run.props);
        } else if (run.kind == LayoutRun::Kind::Tab) {
            run.width_twips = 360.0f * static_cast<float>(j - i);
        } else {
            // Objects are preserved by OOXML but their visual object renderer
            // is a separate feature.  Keep a deterministic atomic placeholder
            // width rather than silently giving the whole line another run's
            // metrics.
            run.width_twips = 2000.0f * static_cast<float>(j - i);
        }
        total += run.width_twips;
        if (output) output->push_back(std::move(run));
        i = j;
    }
    return total;
}

inline std::vector<Segment> wrap_paragraph(const Paragraph& p, float max_width,
                                           const Measurer& measurer) {
    std::vector<Unit> units;
    size_t source = 0;
    for (size_t inline_index = 0; inline_index < p.inlines.size(); ++inline_index) {
        const Inline& in = p.inlines[inline_index];
        auto add_text = [&](const std::string& text, const CharProps& props) {
            for (auto& c : Editor::utf8_chars(text)) {
                Unit u;
                u.kind = UnitKind::Ch;
                u.ch = c;
                u.props = props;
                u.start = source;
                u.end = source + 1;
                u.source_inline = inline_index;
                units.push_back(std::move(u));
                ++source;
            }
        };
        auto add_atomic = [&](UnitKind kind, const std::string& text) {
            Unit u;
            u.kind = kind;
            u.ch = text;
            u.props = in.props;
            u.start = source;
            u.end = source + 1;
            u.source_inline = inline_index;
            units.push_back(std::move(u));
            ++source;
        };

        switch (in.type) {
            case Inline::Type::Text:
                add_text(in.text, in.props);
                break;
            case Inline::Type::Hyperlink:
                add_text(in.text, in.props);
                break;
            case Inline::Type::Field:
                add_text(in.placeholder, in.props);
                break;
            case Inline::Type::Break:
                add_atomic(UnitKind::Break, "");
                break;
            case Inline::Type::Tab:
                add_atomic(UnitKind::TabK, "\t");
                break;
            default:
                add_atomic(UnitKind::Object, "\xEF\xBF\xBD");
                break;
        }
    }

    std::vector<Segment> segments;
    std::vector<Unit> cur;
    float cur_width = 0.0f;
    auto unit_width = [&](const Unit& u) {
        if (u.kind == UnitKind::Break) return 0.0f;
        if (u.kind == UnitKind::TabK) return 360.0f;
        if (u.kind == UnitKind::Object) return 2000.0f;
        return measurer.measure(u.ch, u.props);
    };
    auto recompute_width = [&]() {
        cur_width = 0.0f;
        for (const auto& u : cur) cur_width += unit_width(u);
    };
    auto flush_units = [&](const std::vector<Unit>& input, size_t empty_start,
                           size_t empty_end) {
        Segment s;
        s.units = input;
        if (input.empty()) {
            s.start = empty_start;
            s.end = empty_end;
        } else {
            s.start = input.front().start;
            s.end = input.back().end;
            for (const auto& u : input) s.text += u.ch;
            s.width = measure_units(input, measurer, &s.runs);
        }
        segments.push_back(std::move(s));
    };
    auto flush_cur = [&]() {
        flush_units(cur, 0, 0);
        cur.clear();
        cur_width = 0.0f;
    };

    for (const auto& u : units) {
        if (u.kind == UnitKind::Break) {
            // A break terminates the current visual line and is not painted as
            // a text glyph.  Empty breaks still produce an empty line so the
            // caret has a valid source position.
            if (cur.empty()) flush_units({}, u.start, u.end);
            else flush_cur();
            continue;
        }
        if (cur.empty()) {
            cur.push_back(u);
            cur_width = unit_width(u);
            continue;
        }

        // Use per-code-point widths for the incremental decision.  Final
        // segments are measured as complete runs below, which preserves
        // DirectWrite kerning without quadratic measurement of every prefix.
        if (cur_width + unit_width(u) <= max_width) {
            cur.push_back(u);
            cur_width += unit_width(u);
            continue;
        }

        // A space which does not fit starts the next line, matching the
        // previous editor's source-offset behavior without losing the space.
        if (u.kind == UnitKind::Ch && u.ch == " ") {
            flush_cur();
            cur.push_back(u);
            cur_width = unit_width(u);
            continue;
        }

        long space = -1;
        for (long i = static_cast<long>(cur.size()) - 1; i >= 0; --i) {
            if (cur[static_cast<size_t>(i)].kind == UnitKind::Ch &&
                cur[static_cast<size_t>(i)].ch == " ") {
                space = i;
                break;
            }
        }
        if (space >= 0) {
            const size_t split = static_cast<size_t>(space);
            std::vector<Unit> tail(cur.begin() + static_cast<std::ptrdiff_t>(split + 1), cur.end());
            std::vector<Unit> line(cur.begin(), cur.begin() + static_cast<std::ptrdiff_t>(split + 1));
            flush_units(line, 0, 0);
            cur = std::move(tail);
            recompute_width();
            if (cur.empty()) {
                cur.push_back(u);
                cur_width = unit_width(u);
            } else if (cur_width + unit_width(u) <= max_width) {
                cur.push_back(u);
                cur_width += unit_width(u);
            } else {
                flush_cur();
                cur.push_back(u);
                cur_width = unit_width(u);
            }
        } else {
            // No break opportunity: emit the current chunk and put the new
            // code point on the next line.  This also guarantees progress for
            // an unusually long unbroken word.
            flush_cur();
            cur.push_back(u);
            cur_width = unit_width(u);
        }
    }
    if (!cur.empty() || segments.empty()) {
        flush_units(cur, source, source);
    } else if (!units.empty() && units.back().kind == UnitKind::Break) {
        // A trailing explicit break still creates a new, empty visual line.
        // Without this line the caret immediately after the break has no
        // layout position and is painted on the preceding line.
        flush_units({}, source, source);
    }
    return segments;
}

inline float line_height(const Paragraph& p) {
    float max_pt = 11.0f;
    for (const auto& in : p.inlines) {
        if (in.type == Inline::Type::Text || in.type == Inline::Type::Hyperlink ||
            in.type == Inline::Type::Field || in.type == Inline::Type::Tab || in.is_object())
            max_pt = std::max(max_pt, in.props.size_pt);
    }
    return max_pt * 20.0f * 1.2f * std::max(0.5f, p.props.line_spacing);
}

// Height is a property of the visual line, not of the whole paragraph.  A
// large run on one wrapped line must not inflate every other line and cause
// unnecessary page flushes.
inline float segment_line_height(const Segment& segment, const Paragraph& p) {
    float max_pt = 11.0f;
    for (const auto& unit : segment.units) {
        if (unit.kind != UnitKind::Break)
            max_pt = std::max(max_pt, unit.props.size_pt);
    }
    return max_pt * 20.0f * 1.2f * std::max(0.5f, p.props.line_spacing);
}

inline LayoutLine make_layout_line(const Paragraph& p, const Segment& segment,
                                   float x_offset, float available_width,
                                   float y, float height) {
    LayoutLine line;
    line.paragraph = p.id;
    line.start = segment.start;
    line.end = segment.end;
    line.text = segment.text;
    line.runs = segment.runs;
    line.width_twips = segment.width;
    line.y_twips = y;
    line.height_twips = height;
    line.alignment = p.props.alignment;
    const float remaining = std::max(0.0f, available_width - segment.width);
    switch (p.props.alignment) {
        case Alignment::Center: line.x_twips = x_offset + remaining / 2.0f; break;
        case Alignment::Right: line.x_twips = x_offset + remaining; break;
        case Alignment::Left:
        case Alignment::Justify: line.x_twips = x_offset; break;
    }
    float x = 0.0f;
    for (auto& run : line.runs) {
        run.x_twips = x;
        x += run.width_twips;
    }
    return line;
}

inline bool block_contains_paragraph(const Block& block, NodeId id) {
    if (!block.is_table) return block.paragraph.id == id;
    for (const auto& row : block.rows)
        for (const auto& cell : row)
            for (const auto& p : cell.paragraphs)
                if (p.id == id) return true;
    return false;
}

} // namespace detail

inline LayoutResult layout_story(const std::vector<Block>& blocks, const PageSetup& page,
                                 const Measurer& measurer) {
    LayoutResult result;
    result.page_setup = page;
    const float content_w = static_cast<float>(page.content_width_twips());
    const float content_h = static_cast<float>(page.content_height_twips());
    std::vector<LayoutLine> lines;
    float y = 0.0f;
    auto flush_page = [&]() {
        LayoutPage pg;
        pg.index = result.pages.size();
        pg.page_setup = page;
        pg.lines = std::move(lines);
        lines.clear();
        result.pages.push_back(std::move(pg));
    };

    for (const auto& block : blocks) {
        if (!block.is_table) {
            const Paragraph& p = block.paragraph;
            auto segs = detail::wrap_paragraph(p, content_w, measurer);
            std::vector<float> heights;
            heights.reserve(segs.size());
            float paragraph_height = 0.0f;
            for (const auto& seg : segs) {
                const float lh = detail::segment_line_height(seg, p);
                heights.push_back(lh);
                paragraph_height += lh;
            }
            const float before = std::max(0.0f, p.props.space_before_pt) * 20.0f;
            if (p.props.keep_with_next && !segs.empty() && !lines.empty() &&
                y + before + paragraph_height > content_h) {
                flush_page();
                y = 0.0f;
            }
            if (!lines.empty() && heights.size() == 1 &&
                y + before + heights.front() > content_h) {
                flush_page();
                y = 0.0f;
            }
            y += before;
            for (size_t seg_index = 0; seg_index < segs.size(); ++seg_index) {
                const float lh = heights[seg_index];
                if (y + lh > content_h && !lines.empty()) {
                    flush_page();
                    y = 0.0f;
                }
                lines.push_back(detail::make_layout_line(
                    p, segs[seg_index], 0.0f, content_w, y, lh));
                y += lh;
            }
            y += std::max(0.0f, p.props.space_after_pt) * 20.0f;
            if (y > content_h && !lines.empty()) {
                flush_page();
                y = 0.0f;
            }
        } else {
            size_t ncols = 0;
            for (const auto& row : block.rows) ncols = std::max(ncols, row.size());
            if (ncols == 0) ncols = 1;
            const float col_w = content_w / static_cast<float>(ncols);
            for (const auto& row : block.rows) {
                std::vector<LayoutLine> row_lines;
                float row_h = 0.0f;
                for (size_t ci = 0; ci < row.size(); ++ci) {
                    const float cell_x = static_cast<float>(ci) * col_w;
                    float cell_y = 0.0f;
                    for (const auto& p : row[ci].paragraphs) {
                        auto segs = detail::wrap_paragraph(p, col_w, measurer);
                        cell_y += std::max(0.0f, p.props.space_before_pt) * 20.0f;
                        for (const auto& seg : segs) {
                            const float lh = detail::segment_line_height(seg, p);
                            // Keep row lines relative to the row.  If the row
                            // moves to another page, only this final offset
                            // changes; run geometry and source offsets do not.
                            row_lines.push_back(detail::make_layout_line(
                                p, seg, cell_x, col_w, cell_y, lh));
                            cell_y += lh;
                        }
                        cell_y += std::max(0.0f, p.props.space_after_pt) * 20.0f;
                    }
                    row_h = std::max(row_h, cell_y);
                }
                std::sort(row_lines.begin(), row_lines.end(),
                          [](const LayoutLine& a, const LayoutLine& b) {
                              if (a.y_twips != b.y_twips) return a.y_twips < b.y_twips;
                              return a.x_twips < b.x_twips;
                          });
                auto append_chunk = [&](std::vector<LayoutLine> chunk,
                                        float chunk_start, float chunk_end) {
                    if (chunk.empty()) return;
                    const float chunk_height = std::max(0.0f, chunk_end - chunk_start);
                    if (y + chunk_height > content_h) {
                        if (!lines.empty()) {
                            flush_page();
                            y = 0.0f;
                        } else if (y > 0.0f) {
                            // Do not create an empty page just because a
                            // preceding spacer could not fit either.
                            y = 0.0f;
                        }
                    }
                    for (auto& line : chunk) {
                        line.y_twips += y - chunk_start;
                        lines.push_back(std::move(line));
                    }
                    y += chunk_height;
                };

                if (row_h <= content_h) {
                    append_chunk(std::move(row_lines), 0.0f, row_h);
                } else {
                    // A row taller than a page is continued in vertical
                    // chunks instead of being painted beyond the page bottom.
                    std::vector<LayoutLine> chunk;
                    float chunk_start = 0.0f;
                    float chunk_end = 0.0f;
                    for (auto& line : row_lines) {
                        const float top = line.y_twips;
                        const float bottom = top + line.height_twips;
                        if (chunk.empty()) {
                            chunk_start = top;
                            chunk_end = bottom;
                            chunk.push_back(std::move(line));
                        } else if (bottom - chunk_start <= content_h) {
                            chunk_end = std::max(chunk_end, bottom);
                            chunk.push_back(std::move(line));
                        } else {
                            append_chunk(std::move(chunk), chunk_start, chunk_end);
                            chunk.clear();
                            chunk_start = top;
                            chunk_end = bottom;
                            chunk.push_back(std::move(line));
                        }
                    }
                    if (!chunk.empty()) append_chunk(std::move(chunk), chunk_start, chunk_end);
                }
                if (y > content_h && !lines.empty()) {
                    flush_page();
                    y = 0.0f;
                }
            }
        }
    }
    if (!lines.empty() || result.pages.empty()) flush_page();
    for (auto& pg : result.pages) result.total_lines += pg.lines.size();
    return result;
}

inline LayoutResult layout_document(const Document& doc, const Measurer& measurer) {
    LayoutResult result;
    if (doc.sections.empty()) {
        result = layout_story(doc.body, PageSetup{}, measurer);
        return result;
    }

    result.page_setup = doc.sections.front().page;
    std::vector<std::vector<Block>> section_blocks(doc.sections.size());
    size_t current = 0;
    for (const auto& block : doc.body) {
        if (current >= section_blocks.size()) current = section_blocks.size() - 1;
        section_blocks[current].push_back(block);
        if (current + 1 < doc.sections.size() && doc.sections[current].ends_at_paragraph &&
            detail::block_contains_paragraph(block, *doc.sections[current].ends_at_paragraph))
            ++current;
    }

    for (size_t i = 0; i < doc.sections.size(); ++i) {
        auto part = layout_story(section_blocks[i], doc.sections[i].page, measurer);
        for (auto& page : part.pages) {
            page.index = result.pages.size();
            page.section_index = i;
            page.page_setup = doc.sections[i].page;
            result.total_lines += page.lines.size();
            result.pages.push_back(std::move(page));
        }
    }
    if (result.pages.empty()) {
        auto part = layout_story({}, result.page_setup, measurer);
        for (auto& page : part.pages) {
            page.index = result.pages.size();
            result.total_lines += page.lines.size();
            result.pages.push_back(std::move(page));
        }
    }
    return result;
}

} // namespace aw
