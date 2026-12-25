// Portable-core test suite (runs with plain g++ on Linux/macOS; the same
// sources build into the Windows shell). Each test is a real scenario:
// model edit, layout, DOCX round-trip, preservation guarantees.

#include "model/document.hpp"
#include "editor/editor.hpp"
#include "layout/layout.hpp"
#include "layout/units.hpp"
#include "ooxml/ooxml.hpp"
#include "commands/commands.hpp"
#include "ooxml/zip.hpp"
#include "ooxml/xml.hpp"

#include <cmath>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>

using namespace aw;

namespace {

int failures = 0;
int checks = 0;

void check(bool cond, const char* what) {
    ++checks;
    if (!cond) {
        ++failures;
        std::printf("FAIL: %s\n", what);
    }
}

void check_eq(const std::string& got, const std::string& want, const char* what) {
    ++checks;
    if (got != want) {
        ++failures;
        std::printf("FAIL: %s\n  got:  [%s]\n  want: [%s]\n", what, got.c_str(), want.c_str());
    }
}

// ---- model -----------------------------------------------------------------

Document make_doc() {
    Document d = Document::blank("T");
    Paragraph p(1);
    p.inlines.push_back(Inline::make_text("Hello, world!", CharProps{}));
    d.body.clear();
    d.body.push_back(Block::para(std::move(p)));
    return d;
}

void test_model() {
    Document d = make_doc();
    check_eq(d.plain_text(), "Hello, world!", "plain text");
    Paragraph* p = d.paragraph_mut(1);
    check(p != nullptr, "paragraph by id");
    check_eq(p->plain_text(), "Hello, world!", "paragraph text");
}

// ---- editor ----------------------------------------------------------------

void test_editor_insert() {
    Editor ed(make_doc());
    ed.set_caret({1, 5});
    check(ed.insert_text(" there"), "insert returns true");
    check_eq(ed.doc.plain_text(), "Hello there, world!", "text after insert");
    ed.undo();
    check_eq(ed.doc.plain_text(), "Hello, world!", "undo insert");
    ed.redo();
    check_eq(ed.doc.plain_text(), "Hello there, world!", "redo insert");

    Editor styled(make_doc());
    styled.doc.paragraph_mut(1)->inlines[0].props.bold = true;
    styled.set_caret({1, 13});
    check(styled.insert_text("!"), "insert at formatted paragraph end");
    check(styled.doc.paragraph(1)->inlines.back().props.bold,
          "caret-at-end inherits preceding run formatting");
}

void test_editor_split_undo() {
    Editor ed(make_doc());
    ed.set_caret({1, 7});
    check(ed.split_paragraph(), "split returns true");
    check_eq(ed.doc.plain_text(), "Hello, \nworld!", "text after split");
    check(ed.doc.paragraphs().size() == 2, "two paragraphs");
    ed.undo();
    check(ed.doc.paragraphs().size() == 1, "undo restores count");
    check_eq(ed.doc.plain_text(), "Hello, world!", "undo restores text");
}

void test_editor_format_undo() {
    Editor ed(make_doc());
    ed.set_caret({1, 0});
    const size_t before_typing_props = ed.mutation_serial();
    check(ed.set_char_props([](CharProps& p) { p.bold = true; }), "typing properties accepted");
    check(ed.mutation_serial() == before_typing_props,
          "typing properties do not dirty the document");
    ed.select_paragraph(1);
    check(ed.set_char_props([](CharProps& p) { p.bold = true; }), "set bold");
    check(ed.doc.paragraph(1)->inlines[0].props.bold, "bold applied");
    ed.undo();
    check(!ed.doc.paragraph(1)->inlines[0].props.bold, "undo bold");
}

void test_editor_reversed_mixed_format() {
    Document d = Document::blank("reversed-format");
    Paragraph p(1);
    CharProps bold;
    bold.bold = true;
    p.inlines.push_back(Inline::make_text("ab", bold));
    p.inlines.push_back(Inline::make_text("cd"));
    d.body.clear();
    d.body.push_back(Block::para(std::move(p)));
    Editor ed(d);
    ed.selection = {{1, 3}, {1, 1}}; // deliberately reversed: select "bc"
    check(ed.set_char_props([](CharProps& props) { props.italic = true; }),
          "reversed mixed-run selection can be formatted");
    check(ed.selection.start.offset == 1 && ed.selection.end.offset == 3,
          "formatting normalizes reversed anchors");
    std::string formatted;
    for (const auto& in : ed.doc.paragraph(1)->inlines) {
        for (size_t i = 0; i < Editor::utf8_len(in.text); ++i) {
            formatted.push_back(in.text[i]);
            check(in.props.italic == (formatted.size() == 2 || formatted.size() == 3),
                  "only selected mixed-run characters receive italic");
        }
    }
    check_eq(formatted, "abcd", "formatting does not delete or reorder text");
    check(ed.undo(), "undo reversed mixed-run formatting");
    for (const auto& in : ed.doc.paragraph(1)->inlines)
        check(!in.props.italic, "undo restores original run formatting");
}

void test_editor_noop_format() {
    Editor ed(make_doc());
    ed.selection = {{1, 0}, {1, 2}};
    const size_t serial = ed.mutation_serial();
    check(ed.set_char_props([](CharProps&) {}), "no-op character format is accepted");
    check(ed.mutation_serial() == serial && !ed.can_undo(),
          "no-op character format does not create history");
    check(ed.set_para_props([](ParaProps&) {}), "no-op paragraph format is accepted");
    check(ed.mutation_serial() == serial && !ed.can_undo(),
          "no-op paragraph format does not create history");
}

void test_editor_delete() {
    Editor ed(make_doc());
    ed.selection = {{1, 0}, {1, 5}};
    check(ed.delete_selection(), "delete selection");
    check_eq(ed.doc.plain_text(), ", world!", "text after delete");
    ed.undo();
    check_eq(ed.doc.plain_text(), "Hello, world!", "undo delete");
}

void test_editor_controls_and_paragraph_merge() {
    Editor ed(make_doc());
    ed.set_caret({1, 5});
    check(ed.insert_tab(), "insert real tab inline");
    check_eq(ed.doc.plain_text(), "Hello\t, world!", "tab is represented in plain text");
    bool has_tab = false;
    for (const auto& in : ed.doc.paragraph(1)->inlines)
        if (in.type == Inline::Type::Tab) has_tab = true;
    check(has_tab, "tab uses w:tab model inline");
    check(ed.delete_backward(), "backspace deletes tab atomically");
    check_eq(ed.doc.plain_text(), "Hello, world!", "tab removed without splitting UTF-8");
    ed.undo();
    check_eq(ed.doc.plain_text(), "Hello\t, world!", "undo tab deletion");

    Document d = Document::blank("merge");
    Paragraph first(1); first.inlines.push_back(Inline::make_text("one"));
    Paragraph second(2); second.inlines.push_back(Inline::make_text("two"));
    d.body.clear(); d.body.push_back(Block::para(first)); d.body.push_back(Block::para(second));
    Editor merge(d);
    merge.set_caret({2, 0});
    check(merge.delete_backward(), "backspace merges adjacent paragraphs");
    check_eq(merge.doc.plain_text(), "onetwo", "paragraph boundary removed");
    check(merge.doc.paragraphs().size() == 1, "merged paragraph count");
    check(merge.undo(), "undo paragraph merge");
    check_eq(merge.doc.plain_text(), "one\ntwo", "undo restores paragraph boundary");
    check(merge.redo(), "redo paragraph merge");
    check_eq(merge.doc.plain_text(), "onetwo", "redo restores merged text");
    check(merge.undo(), "restore paragraphs for forward-delete test");
    merge.set_caret({1, 3});
    check(merge.delete_forward(), "delete at end merges next paragraph");
    check_eq(merge.doc.plain_text(), "onetwo", "forward merge text");
}

void test_editor_multi_paragraph_delete() {
    Document d = Document::blank("delete-range");
    Paragraph one(1); one.inlines.push_back(Inline::make_text("one"));
    Paragraph two(2); two.inlines.push_back(Inline::make_text("two"));
    Paragraph three(3); three.inlines.push_back(Inline::make_text("three"));
    d.body.clear();
    d.body.push_back(Block::para(one));
    d.body.push_back(Block::para(two));
    d.body.push_back(Block::para(three));
    Editor ed(d);
    ed.selection = {{1, 1}, {2, 2}};
    check_eq(ed.selected_text(), "ne\ntw", "selected text uses document order and boundaries");
    // Reverse anchors as well: deletion must normalize document order.
    ed.selection = {{3, 2}, {1, 1}};
    check(ed.delete_selection(), "delete reversed cross-paragraph selection");
    check_eq(ed.doc.plain_text(), "oree", "cross-paragraph delete merges remaining text");
    check(ed.doc.paragraphs().size() == 1, "cross-paragraph delete removes boundaries");
    check(ed.undo(), "undo cross-paragraph delete");
    check_eq(ed.doc.plain_text(), "one\ntwo\nthree", "undo restores deleted paragraphs");

    Document table_doc = Document::blank("table-delete");
    TableCell cell_a; Paragraph a(1); a.inlines.push_back(Inline::make_text("A"));
    cell_a.paragraphs.push_back(std::move(a));
    TableCell cell_b; Paragraph b(2); b.inlines.push_back(Inline::make_text("B"));
    cell_b.paragraphs.push_back(std::move(b));
    table_doc.body.clear();
    table_doc.body.push_back(Block::table(TableProps{}, {{cell_a, cell_b}}));
    Editor table_ed(table_doc);
    table_ed.selection = {{1, 0}, {2, 1}};
    check(!table_ed.delete_selection(), "table-spanning deletion is not silently approximated");
    check(table_ed.doc.paragraphs().size() == 2, "rejected table deletion preserves structure");
}

void test_editor_utf8_and_control_roundtrip() {
    Editor ed(make_doc());
    ed.set_caret({1, 0});
    check(ed.insert_text("🙂"), "insert non-BMP UTF-8");
    check_eq(ed.doc.plain_text(), "🙂Hello, world!", "non-BMP text inserted");
    ed.set_caret({1, 1});
    check(ed.delete_backward(), "delete one non-BMP code point");
    check_eq(ed.doc.plain_text(), "Hello, world!", "non-BMP deletion is atomic");

    ed.set_caret({1, 5});
    check(ed.insert_tab(), "insert tab before comma");
    check(ed.insert_break(), "insert line break after tab");
    check_eq(ed.doc.plain_text(), "Hello\t\n, world!", "control text sequence");
    std::vector<uint8_t> bytes;
    std::string error;
    check(ooxml::write_docx(ed.doc, bytes, error), "write control inlines");
    Document reread;
    check(ooxml::read_docx(bytes, reread, error), "read control inlines");
    bool tab = false, br = false;
    if (const Paragraph* p = reread.paragraph(1))
        for (const auto& in : p->inlines) {
            tab = tab || in.type == Inline::Type::Tab;
            br = br || in.type == Inline::Type::Break;
        }
    check(tab && br, "DOCX preserves real tab and break elements");
    check_eq(reread.plain_text(), "Hello\t\n, world!", "control round-trip text");
}

void test_editor_style_def() {
    Editor ed(make_doc());
    check(ed.set_para_props([](ParaProps& p) { p.alignment = Alignment::Center; }), "center");
    check(ed.doc.paragraph(1)->props.alignment == Alignment::Center, "center applied");
    ed.undo();
    check(ed.doc.paragraph(1)->props.alignment == Alignment::Justify, "justify restored");
}

// ---- layout ----------------------------------------------------------------

void test_units() {
    check(layout_units::twips_to_dips(1440.0f) == 96.0f,
          "1440 twips equals 96 DIPs");
    check(layout_units::dips_to_twips(96.0f) == 1440.0f,
          "96 DIPs equals 1440 twips");
}

void test_layout() {
    Document d = make_doc();
    Paragraph p(1);
    p.inlines.push_back(Inline::make_text("word "));
    p.inlines.push_back(Inline::make_text("word", CharProps{}));
    // 4000 chars to force multiple lines/pages.
    std::string big = "Lorem ipsum dolor sit amet, consectetur adipiscing elit. ";
    std::string long_text;
    while (long_text.size() < 20000) long_text += big;
    p.inlines.clear();
    p.inlines.push_back(Inline::make_text(long_text));
    d.body.clear();
    d.body.push_back(Block::para(std::move(p)));
    ApproxMeasurer m;
    auto res = layout_document(d, m);
    check(res.pages.size() >= 2, "multi-page layout");
    check(res.total_lines > 5, "many lines");
    // every line within content width
    bool fits = true;
    for (auto& pg : res.pages)
        for (auto& ln : pg.lines)
            if (ln.x_twips + ln.width_twips > (float)res.page_setup.content_width_twips() + 1.0f)
                fits = false;
    check(fits, "lines fit content width");
}

void test_layout_source_offsets() {
    Document d = Document::blank("offsets");
    Paragraph p(1);
    p.inlines.push_back(Inline::make_text("ab"));
    p.inlines.push_back(Inline::make_tab());
    p.inlines.push_back(Inline::make_text("cd"));
    p.inlines.push_back(Inline::make_break());
    p.inlines.push_back(Inline::make_text("ef"));
    d.body.clear(); d.body.push_back(Block::para(std::move(p)));
    PageSetup page;
    page.width_twips = 20000;
    page.margin_left_twips = page.margin_right_twips = 0;
    page.margin_top_twips = page.margin_bottom_twips = 0;
    ApproxMeasurer m;
    const auto result = layout_story(d.body, page, m);
    check(result.pages.size() == 1 && result.pages[0].lines.size() == 2,
          "tab and break produce expected source lines");
    if (result.pages.size() == 1 && result.pages[0].lines.size() == 2) {
        const auto& first = result.pages[0].lines[0];
        const auto& second = result.pages[0].lines[1];
        check(first.start == 0 && first.end == 5, "first line retains source offsets");
        check(second.start == 6 && second.end == 8, "text after break retains source offsets");
        check_eq(second.text, "ef", "text after break is not lost");
    }
}

void test_layout_break_and_line_height() {
    Document d = Document::blank("break-line-height");
    Paragraph p(1);
    p.inlines.push_back(Inline::make_text("small"));
    p.inlines.push_back(Inline::make_break());
    CharProps large;
    large.size_pt = 20.0f;
    p.inlines.push_back(Inline::make_text("BIG", large));
    d.body.clear();
    d.body.push_back(Block::para(std::move(p)));
    PageSetup page;
    page.width_twips = 20000;
    page.margin_left_twips = page.margin_right_twips = 0;
    page.margin_top_twips = page.margin_bottom_twips = 0;
    ApproxMeasurer m;
    const auto result = layout_story(d.body, page, m);
    check(result.pages.size() == 1 && result.pages[0].lines.size() == 2,
          "explicit break creates two visual lines");
    if (result.pages.size() == 1 && result.pages[0].lines.size() == 2) {
        const auto& lines = result.pages[0].lines;
        check(lines[0].height_twips < lines[1].height_twips,
              "line height uses the runs on that visual line");
        check(lines[1].runs.size() == 1 && lines[1].runs[0].props.size_pt == 20.0f,
              "large run remains on the second visual line");
    }

    Paragraph trailing(2);
    trailing.inlines.push_back(Inline::make_text("ab"));
    trailing.inlines.push_back(Inline::make_break());
    d.body.clear();
    d.body.push_back(Block::para(std::move(trailing)));
    const auto trailing_result = layout_story(d.body, page, m);
    check(trailing_result.pages.size() == 1 && trailing_result.pages[0].lines.size() == 2,
          "trailing break creates a final empty visual line");
    if (trailing_result.pages.size() == 1 && trailing_result.pages[0].lines.size() == 2) {
        const auto& last = trailing_result.pages[0].lines.back();
        check(last.start == 3 && last.end == 3 && last.text.empty() && last.runs.empty(),
              "caret after trailing break has an empty source position");
    }
}

void test_layout_visual_line_boundaries() {
    struct FixedMeasurer : Measurer {
        float measure(const std::string& text, const CharProps&) const override {
            return static_cast<float>(Editor::utf8_len(text)) * 100.0f;
        }
    } measurer;

    PageSetup page;
    page.width_twips = 500;
    page.height_twips = 10000;
    page.margin_left_twips = page.margin_right_twips = 0;
    page.margin_top_twips = page.margin_bottom_twips = 0;

    Document wrapped = Document::blank("visual-line-boundaries");
    Paragraph wrapped_paragraph(1);
    wrapped_paragraph.inlines.push_back(Inline::make_text("abcdefghij"));
    wrapped.body.clear();
    wrapped.body.push_back(Block::para(std::move(wrapped_paragraph)));
    const auto result = layout_story(wrapped.body, page, measurer);
    check(result.pages.size() == 1 && result.pages[0].lines.size() == 2,
          "fixed-width fixture wraps into two visual lines");
    if (result.pages.size() == 1 && result.pages[0].lines.size() == 2) {
        const auto& lines = result.pages[0].lines;
        check(lines[0].start == 0 && lines[0].end == 5 &&
              lines[1].start == 5 && lines[1].end == 10,
              "wrapped lines retain source offsets");
    }

    Anchor out;
    check(visual_line_boundary(result, Anchor{1, 7}, true, out) && out == Anchor{1, 5},
          "Home uses the wrapped visual-line start");
    check(visual_line_boundary(result, Anchor{1, 7}, false, out) && out == Anchor{1, 10},
          "End uses the wrapped visual-line end");
    check(visual_line_boundary(result, Anchor{1, 2}, true, out) && out == Anchor{1, 0},
          "Home uses the first wrapped line start");
    check(visual_line_boundary(result, Anchor{1, 2}, false, out) && out == Anchor{1, 5},
          "End does not jump to the paragraph end");
    check(!visual_line_boundary(result, Anchor{99, 0}, true, out),
          "unknown paragraphs do not fabricate a layout anchor");

    Document breaks = Document::blank("visual-line-break-boundaries");
    Paragraph break_paragraph(1);
    break_paragraph.inlines.push_back(Inline::make_text("ab"));
    break_paragraph.inlines.push_back(Inline::make_break());
    break_paragraph.inlines.push_back(Inline::make_text("ef"));
    breaks.body.clear();
    breaks.body.push_back(Block::para(std::move(break_paragraph)));
    const auto break_result = layout_story(breaks.body, page, measurer);
    check(visual_line_boundary(break_result, Anchor{1, 2}, true, out) && out == Anchor{1, 0},
          "Home before an explicit break stays on the preceding line");
    check(visual_line_boundary(break_result, Anchor{1, 2}, false, out) && out == Anchor{1, 2},
          "End before an explicit break stays before the break");
    check(visual_line_boundary(break_result, Anchor{1, 3}, true, out) && out == Anchor{1, 3},
          "Home after an explicit break uses the following line start");
    check(visual_line_boundary(break_result, Anchor{1, 3}, false, out) && out == Anchor{1, 5},
          "End after an explicit break uses the following line end");

    Document trailing = Document::blank("visual-line-trailing-break");
    Paragraph trailing_paragraph(1);
    trailing_paragraph.inlines.push_back(Inline::make_text("ab"));
    trailing_paragraph.inlines.push_back(Inline::make_break());
    trailing.body.clear();
    trailing.body.push_back(Block::para(std::move(trailing_paragraph)));
    const auto trailing_result = layout_story(trailing.body, page, measurer);
    check(visual_line_boundary(trailing_result, Anchor{1, 3}, true, out) && out == Anchor{1, 3},
          "Home on the empty trailing line remains at its source position");
    check(visual_line_boundary(trailing_result, Anchor{1, 3}, false, out) && out == Anchor{1, 3},
          "End on the empty trailing line remains at its source position");
}

void test_layout_table_pagination() {
    Document d = Document::blank("table-pagination");
    TableCell cell;
    for (size_t i = 0; i < 3; ++i) {
        Paragraph p(static_cast<NodeId>(i + 1));
        p.props.line_spacing = 2.0f;
        p.inlines.push_back(Inline::make_text("x"));
        cell.paragraphs.push_back(std::move(p));
    }
    d.body.clear();
    d.body.push_back(Block::table(TableProps{}, {{cell}}));
    PageSetup page;
    page.width_twips = 1000;
    page.height_twips = 1000;
    page.margin_left_twips = page.margin_right_twips = 0;
    page.margin_top_twips = page.margin_bottom_twips = 0;
    ApproxMeasurer m;
    const auto result = layout_story(d.body, page, m);
    check(result.pages.size() == 3, "oversized table row continues across pages");
    bool fits = true;
    for (const auto& pg : result.pages) {
        for (const auto& line : pg.lines) {
            if (line.y_twips + line.height_twips > static_cast<float>(page.content_height_twips()) + 0.01f)
                fits = false;
        }
    }
    check(fits, "table continuation lines stay inside page bounds");
}

void test_layout_mixed_runs() {
    Document d = Document::blank("mixed-runs");
    Paragraph p(1);
    CharProps bold;
    bold.bold = true;
    bold.size_pt = 14.0f;
    CharProps italic;
    italic.italic = true;
    italic.size_pt = 10.0f;
    italic.color = "#c00000";
    p.inlines.push_back(Inline::make_text("plain "));
    p.inlines.push_back(Inline::make_text("bold", bold));
    p.inlines.push_back(Inline::make_text(" italic", italic));
    d.body.clear();
    d.body.push_back(Block::para(std::move(p)));
    PageSetup page;
    page.width_twips = 20000;
    page.margin_left_twips = page.margin_right_twips = 0;
    page.margin_top_twips = page.margin_bottom_twips = 0;
    ApproxMeasurer m;
    const auto result = layout_story(d.body, page, m);
    check(result.pages.size() == 1 && result.pages[0].lines.size() == 1,
          "mixed-run fixture produces one line");
    if (result.pages.size() == 1 && result.pages[0].lines.size() == 1) {
        const auto& line = result.pages[0].lines[0];
        check(line.runs.size() == 3, "mixed-run line retains three run fragments");
        if (line.runs.size() == 3) {
            check_eq(line.runs[0].text, "plain ", "first run text");
            check_eq(line.runs[1].text, "bold", "bold run text");
            check_eq(line.runs[2].text, " italic", "italic run text");
            check(line.runs[1].props.bold && line.runs[1].props.size_pt == 14.0f,
                  "bold run keeps its own properties");
            check(line.runs[2].props.italic && line.runs[2].props.size_pt == 10.0f &&
                      line.runs[2].props.color && *line.runs[2].props.color == "#c00000",
                  "italic run keeps size and color");
            check(line.runs[0].start == 0 && line.runs[0].end == 6 &&
                      line.runs[1].start == 6 && line.runs[1].end == 10 &&
                      line.runs[2].start == 10 && line.runs[2].end == 17,
                  "run source offsets are code-point based");
            float widths = 0.0f;
            float x = 0.0f;
            for (const auto& run : line.runs) {
                widths += run.width_twips;
                check(run.x_twips == x, "run x position is cumulative");
                x += run.width_twips;
            }
            check(std::fabs(widths - line.width_twips) < 0.01f,
                  "run widths sum to line width");
        }
        check(line.height_twips >= 14.0f * 20.0f * 1.2f,
              "line height accounts for the largest run");
    }
}

void test_layout_unicode_runs() {
    Document d = Document::blank("unicode-runs");
    Paragraph p(1);
    CharProps emoji_props;
    emoji_props.bold = true;
    p.inlines.push_back(Inline::make_text("Привет "));
    p.inlines.push_back(Inline::make_text("🙂", emoji_props));
    p.inlines.push_back(Inline::make_text(" мир"));
    d.body.clear();
    d.body.push_back(Block::para(std::move(p)));
    PageSetup page;
    page.width_twips = 20000;
    page.margin_left_twips = page.margin_right_twips = 0;
    page.margin_top_twips = page.margin_bottom_twips = 0;
    ApproxMeasurer m;
    const auto result = layout_story(d.body, page, m);
    check(result.pages.size() == 1 && result.pages[0].lines.size() == 1,
          "Unicode fixture produces one line");
    if (result.pages.size() == 1 && result.pages[0].lines.size() == 1) {
        const auto& runs = result.pages[0].lines[0].runs;
        check(runs.size() == 3, "Unicode runs remain separate");
        if (runs.size() == 3) {
            check_eq(runs[0].text, "Привет ", "Cyrillic run text");
            check_eq(runs[1].text, "🙂", "non-BMP run text");
            check(runs[1].start == Editor::utf8_len("Привет ") &&
                      runs[1].end == runs[1].start + 1,
                  "non-BMP run occupies one editor position");
            check(runs[2].start == runs[1].end, "Unicode run offsets remain contiguous");
        }
    }
}

void test_layout_sections() {
    Document d = Document::blank("sections-layout");
    d.sections.clear();
    Section first;
    first.page.width_twips = 10000;
    first.page.height_twips = 12000;
    first.page.margin_left_twips = first.page.margin_right_twips = 0;
    first.page.margin_top_twips = first.page.margin_bottom_twips = 0;
    first.ends_at_paragraph = 1;
    Section second;
    second.page.width_twips = 16000;
    second.page.height_twips = 14000;
    second.page.orientation = "landscape";
    second.page.margin_left_twips = second.page.margin_right_twips = 0;
    second.page.margin_top_twips = second.page.margin_bottom_twips = 0;
    d.sections.push_back(first);
    d.sections.push_back(second);
    Paragraph one(1); one.inlines.push_back(Inline::make_text("first"));
    Paragraph two(2); two.inlines.push_back(Inline::make_text("second"));
    d.body.clear();
    d.body.push_back(Block::para(one));
    d.body.push_back(Block::para(two));
    ApproxMeasurer m;
    const auto result = layout_document(d, m);
    check(result.pages.size() == 2, "section breaks produce separate pages");
    if (result.pages.size() == 2) {
        check(result.pages[0].section_index == 0 && result.pages[1].section_index == 1,
              "layout pages retain section indices");
        check(result.pages[0].page_setup.width_twips == 10000 &&
                  result.pages[1].page_setup.width_twips == 16000,
              "each page uses its own section page setup");
        check(result.pages[0].lines.size() == 1 && result.pages[0].lines[0].paragraph == 1 &&
                  result.pages[1].lines.size() == 1 && result.pages[1].lines[0].paragraph == 2,
              "section body blocks stay in their own pages");
    }
}

// ---- ooxml round-trip -------------------------------------------------------

void test_zip_roundtrip() {
    std::vector<std::pair<std::string, std::vector<uint8_t>>> entries;
    std::string payload(5000, 'A');
    payload += "B" + std::string(3000, 'C');
    entries.push_back({"a.txt", std::vector<uint8_t>(payload.begin(), payload.end())});
    entries.push_back({"dir/b.bin", std::vector<uint8_t>{1, 2, 3, 4, 5}});
    auto z = aw::zip::zip_write(entries);
    std::vector<std::pair<std::string, std::vector<uint8_t>>> out;
    std::string err;
    check(aw::zip::unzip(z.data(), z.size(), out, err), "zip unzip ok");
    check(out.size() == 2, "entry count");
    check(out[0].second == entries[0].second, "payload A preserved");
    check(out[1].second == entries[1].second, "payload B preserved");
}

void test_xml_roundtrip() {
    std::string src = "<w:p w:rsid=\"00\"><w:r><w:t xml:space=\"preserve\">A &amp; B &lt;C&gt;</w:t></w:r><w:tbl/></w:p>";
    aw::xml::Element root;
    std::string err;
    check(aw::xml::parse(src, root, err), "xml parse");
    check_eq(root.child("r")->child("t")->text_content(), "A & B <C>", "entity decode");
    check_eq(root.serialize(), src, "serialize identical");
    // entities in attributes
    std::string src2 = "<a b=\"x&amp;y\"/>";
    check(aw::xml::parse(src2, root, err), "attr parse");
    check_eq(root.attr("b").value_or(""), "x&y", "attr entity decode");
}

void test_ooxml_roundtrip() {
    Document d = make_doc();
    Paragraph p(1);
    p.props.alignment = Alignment::Center;
    p.inlines.clear();
    p.inlines.push_back(Inline::make_text("Bold", CharProps{true, false, false, false, false, false, "Calibri", 12.0f, std::nullopt}));
    p.inlines.push_back(Inline::make_text(" and "));
    p.inlines.push_back(Inline::make_text("plain", CharProps{}));
    d.body.clear();
    d.body.push_back(Block::para(std::move(p)));
    std::vector<uint8_t> bytes;
    std::string err;
    check(ooxml::write_docx(d, bytes, err), "write docx");
    Document d2;
    check(ooxml::read_docx(bytes, d2, err), "read docx");
    check_eq(d2.plain_text(), "Bold and plain", "roundtrip text");
    check(d2.paragraph(1) != nullptr, "roundtrip paragraph");
    if (d2.paragraph(1)) {
        check(d2.paragraph(1)->props.alignment == Alignment::Center, "roundtrip alignment");
        bool has_bold = false;
        for (auto& in : d2.paragraph(1)->inlines)
            if (in.type == Inline::Type::Text && in.props.bold) has_bold = true;
        check(has_bold, "roundtrip bold run");
    }
    std::vector<uint8_t> bytes2;
    check(ooxml::write_docx(d2, bytes2, err), "re-write");
    Document d3;
    check(ooxml::read_docx(bytes2, d3, err), "re-read");
    check_eq(d3.plain_text(), "Bold and plain", "double roundtrip text");
}

void test_ooxml_table() {
    Document d = Document::blank("T");
    TableProps tp; tp.borders = true; tp.width_twips = 9000;
    TableCell c1; Paragraph p1(1);
    p1.inlines.push_back(Inline::make_text("Cell A"));
    c1.paragraphs.push_back(std::move(p1));
    TableCell c2; Paragraph p2(2);
    p2.inlines.push_back(Inline::make_text("Cell B"));
    c2.paragraphs.push_back(std::move(p2));
    d.body.clear();
    d.body.push_back(Block::table(tp, {{c1, c2}}));
    std::vector<uint8_t> bytes;
    std::string err;
    check(ooxml::write_docx(d, bytes, err), "write table");
    Document d2;
    check(ooxml::read_docx(bytes, d2, err), "read table");
    check(!d2.body.empty() && d2.body[0].is_table, "table block");
    if (!d2.body.empty() && d2.body[0].is_table) {
        check(d2.body[0].rows.size() == 1, "table rows");
        check(d2.body[0].rows[0].size() == 2, "table cols");
        check_eq(d2.body[0].rows[0][0].text(), "Cell A", "cell A");
        check_eq(d2.body[0].rows[0][1].text(), "Cell B", "cell B");
    }
    check(d2.body.size() == 2 && !d2.body[1].is_table &&
              d2.body[1].paragraph.inlines.empty(),
          "closing table has one compatibility paragraph");
    std::vector<uint8_t> bytes2;
    check(ooxml::write_docx(d2, bytes2, err), "re-write table");
    Document d3;
    check(ooxml::read_docx(bytes2, d3, err), "re-read table");
    check(!d3.body.empty() && d3.body.size() == d2.body.size() && d3.body[0].is_table,
          "table roundtrip does not accumulate compatibility paragraphs");
}

void test_ooxml_comments_footnotes() {
    Document d = Document::blank("T");
    Comment c; c.id = 1; c.author = "Ann"; c.text = "Looks good";
    d.comments[1] = c;
    Note n; n.id = 2; n.kind = NoteKind::Footnote;
    Paragraph np(900); np.inlines.push_back(Inline::make_text("note body"));
    n.body.push_back(Block::para(std::move(np)));
    d.notes[2] = n;
    Paragraph p(1);
    p.inlines.push_back(Inline::make_text("Main "));
    p.inlines.push_back(Inline::make_footnote_ref(2));
    d.body.clear();
    d.body.push_back(Block::para(std::move(p)));
    std::vector<uint8_t> bytes;
    std::string err;
    check(ooxml::write_docx(d, bytes, err), "write comments/footnotes");
    Document d2;
    check(ooxml::read_docx(bytes, d2, err), "read comments/footnotes");
    check(d2.comments.count(1) == 1, "comment preserved");
    check(d2.comments.count(1) && d2.comments.at(1).author == "Ann", "comment author");
    check(d2.notes.count(2) == 1, "footnote preserved");
    check(d2.notes.count(2) && d2.notes.at(2).body.size() == 1, "footnote body");
}

void test_ooxml_unknown_parts_preserved() {
    Document d = make_doc();
    // Simulate an unmodeled part: an embedded custom XML part + rel.
    d.preserved_parts["word/customXml/item1.xml"] = std::vector<uint8_t>{'<','a','/','>'};
    d.preserved_rels["rId99"] = {
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml",
        "customXml/item1.xml"};
    d.content_types["word/customXml/item1.xml"] =
        "application/vnd.openxmlformats-officedocument.wordprocessingml.customXml+xml";
    std::vector<uint8_t> bytes;
    std::string err;
    check(ooxml::write_docx(d, bytes, err), "write with preserved part");
    Document d2;
    check(ooxml::read_docx(bytes, d2, err), "read back");
    check(d2.preserved_parts.count("word/customXml/item1.xml") == 1, "customXml part preserved");
    if (d2.preserved_parts.count("word/customXml/item1.xml")) {
        auto& v = d2.preserved_parts["word/customXml/item1.xml"];
        check(v.size() == 4 && v[0] == '<' && v[1] == 'a', "customXml bytes identical");
    }
}

void test_ooxml_chart_diagram_image() {
    // Realistic scenario: imported objects keep their drawing fragments, and
    // the object parts + relationships are preserved byte-for-byte.
    const std::string CHART_PART =
        "<c:chartSpace xmlns:c=\"http://schemas.openxmlformats.org/drawingml/2006/chart\">"
        "<c:chart><c:plotArea><c:barChart><c:ser><c:idx val=\"0\"/><c:order val=\"0\"/>"
        "<c:tx><c:v>Revenue</c:v></c:tx><c:cat><c:pt idx=\"0\"><c:v>Q1</c:v></c:pt>"
        "<c:pt idx=\"1\"><c:v>Q2</c:v></c:pt></c:cat>"
        "<c:val><c:numRef><c:numCache><c:pt idx=\"0\"><c:v>1</c:v></c:pt>"
        "<c:pt idx=\"1\"><c:v>2</c:v></c:pt></c:numCache></c:numRef></c:val></c:ser>"
        "</c:barChart></c:plotArea></c:chart></c:chartSpace>";
    const std::string DIAGRAM_PART =
        "<dgm:dataModel xmlns:dgm=\"http://schemas.openxmlformats.org/drawingml/2006/diagram\">"
        "<dgm:ptLst><dgm:pt modelId=\"0\"><dgm:prSet/><dgm:t><a:t xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\">Start</a:t></dgm:t></dgm:pt>"
        "<dgm:pt modelId=\"1\"><dgm:prSet/><dgm:t><a:t xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\">End</a:t></dgm:t></dgm:pt>"
        "</dgm:ptLst></dgm:dataModel>";
    Document d = make_doc();
    Inline chart = Inline::make_chart(ChartData{});
    chart.raw_xml =
        "<wp:inline xmlns:wp=\"http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing\">"
        "<a:graphic xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\">"
        "<a:graphicData uri=\"http://schemas.openxmlformats.org/drawingml/2006/chart\">"
        "<c:chart xmlns:c=\"http://schemas.openxmlformats.org/drawingml/2006/chart\" r:id=\"rId50\"/>"
        "</a:graphicData></a:graphic></wp:inline>";
    Inline dia = Inline::make_diagram(DiagramData{});
    dia.raw_xml =
        "<wp:inline xmlns:wp=\"http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing\">"
        "<a:graphic xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\">"
        "<a:graphicData uri=\"http://schemas.openxmlformats.org/drawingml/2006/diagram\">"
        "<dgm:relIds xmlns:dgm=\"http://schemas.openxmlformats.org/drawingml/2006/diagram\" "
        "xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\" r:dm=\"rId51\"/>"
        "</a:graphicData></a:graphic></wp:inline>";
    Inline img = Inline::make_image(
        "<pic:pic xmlns:pic=\"http://schemas.openxmlformats.org/drawingml/2006/picture\"/>",
        "word/media/image1.png", "logo");
    d.body[0].paragraph.inlines.push_back(chart);
    d.body[0].paragraph.inlines.push_back(dia);
    d.body[0].paragraph.inlines.push_back(img);
    d.preserved_parts["word/charts/chart1.xml"] =
        std::vector<uint8_t>(CHART_PART.begin(), CHART_PART.end());
    d.preserved_parts["word/diagrams/data1.xml"] =
        std::vector<uint8_t>(DIAGRAM_PART.begin(), DIAGRAM_PART.end());
    d.preserved_parts["word/media/image1.png"] = std::vector<uint8_t>{0x89, 'P', 'N', 'G'};
    d.preserved_rels["rId50"] = {
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart",
        "charts/chart1.xml"};
    d.preserved_rels["rId51"] = {
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagram",
        "diagrams/data1.xml"};
    d.preserved_rels["rId52"] = {
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image",
        "media/image1.png"};
    d.content_types["word/charts/chart1.xml"] =
        "application/vnd.openxmlformats-officedocument.drawingml.chart+xml";
    d.content_types["word/diagrams/data1.xml"] =
        "application/vnd.openxmlformats-officedocument.drawingml.diagramData+xml";
    d.content_types["word/media/image1.png"] = "image/png";

    std::vector<uint8_t> bytes;
    std::string err;
    check(ooxml::write_docx(d, bytes, err), "write objects");
    Document d2;
    check(ooxml::read_docx(bytes, d2, err), "read objects");
    bool chart_ok = false, dia_ok = false, img_ok = false;
    if (!d2.body.empty())
        for (auto& in : d2.body[0].paragraph.inlines) {
            if (in.type == Inline::Type::Chart) {
                chart_ok = true;
                check_eq(in.chart.series.size() == 1 ? in.chart.series[0].name : "", "Revenue",
                         "chart series parsed");
            }
            if (in.type == Inline::Type::Diagram) {
                dia_ok = true;
                check_eq(in.diagram.nodes.size() == 2 ? in.diagram.nodes[0] : "", "Start",
                         "diagram node parsed");
            }
            if (in.type == Inline::Type::Image) img_ok = true;
        }
    check(chart_ok, "chart re-read");
    check(dia_ok, "diagram re-read");
    check(img_ok, "image re-read");
    check(d2.preserved_parts.count("word/charts/chart1.xml") == 1, "chart part preserved");
    check(d2.preserved_parts.count("word/diagrams/data1.xml") == 1, "diagram part preserved");
    check(d2.preserved_parts.count("word/media/image1.png") == 1, "image part preserved");
}

void test_ooxml_hyperlink_field_toc() {
    Document d = Document::blank("T");
    Paragraph p(1);
    p.inlines.push_back(Inline::make_hyperlink("https://example.com", "Example"));
    p.inlines.push_back(Inline::make_field(FieldKind::Page, "", "1"));
    p.inlines.push_back(Inline::make_field(FieldKind::TableOfContents, "", "Right-click to update."));
    d.body.clear();
    d.body.push_back(Block::para(std::move(p)));
    std::vector<uint8_t> bytes;
    std::string err;
    check(ooxml::write_docx(d, bytes, err), "write link/field");
    Document d2;
    check(ooxml::read_docx(bytes, d2, err), "read link/field");
    bool link = false, page = false, toc = false;
    if (!d2.body.empty())
        for (auto& in : d2.body[0].paragraph.inlines) {
            if (in.type == Inline::Type::Hyperlink && in.url == "https://example.com") link = true;
            if (in.type == Inline::Type::Field && in.field_kind == FieldKind::Page) page = true;
            if (in.type == Inline::Type::Field && in.field_kind == FieldKind::TableOfContents) toc = true;
        }
    check(link, "hyperlink re-read");
    check(page, "PAGE field re-read");
    check(toc, "TOC field re-read");
}

void test_ooxml_sections_headers() {
    Document d = Document::blank("T");
    d.sections.clear();
    Section s1;
    s1.page.width_twips = 11906;
    Paragraph h(500); h.inlines.push_back(Inline::make_text("Header One"));
    s1.header_story = std::vector<Block>{Block::para(std::move(h))};
    s1.ends_at_paragraph = 1;
    Section s2;
    s2.page.orientation = "landscape";
    d.sections.push_back(s1);
    d.sections.push_back(s2);
    std::vector<uint8_t> bytes;
    std::string err;
    check(ooxml::write_docx(d, bytes, err), "write sections");
    Document d2;
    check(ooxml::read_docx(bytes, d2, err), "read sections");
    check(d2.sections.size() == 2, "section count");
    bool hdr = false;
    for (auto& s : d2.sections)
        if (s.header_story && !s.header_story->empty()) hdr = true;
    check(hdr, "header story roundtrip");
    bool landscape = false;
    for (auto& s : d2.sections)
        if (s.page.orientation == "landscape") landscape = true;
    check(landscape, "orientation roundtrip");
}

// ---- shell document transactions -------------------------------------------

void test_document_snapshot_undo() {
    Editor ed(make_doc());
    const uint32_t original_margin = ed.doc.sections[0].page.margin_top_twips;
    check(ed.update_document([](Document& document) {
        document.sections[0].page.margin_top_twips = 2000;
        document.sections[0].page.orientation = "landscape";
    }, "Page setup"), "page setup transaction accepted");
    check(ed.doc.sections[0].page.margin_top_twips == 2000, "page setup changed");
    check(ed.doc.sections[0].page.orientation == "landscape", "orientation changed");
    check(ed.undo(), "page setup undo");
    check(ed.doc.sections[0].page.margin_top_twips == original_margin,
          "page setup undo restores margin");
    check(ed.doc.sections[0].page.orientation == "portrait",
          "page setup undo restores orientation");
    check(ed.redo(), "page setup redo");
    check(ed.doc.sections[0].page.margin_top_twips == 2000, "page setup redo margin");
}

// ---- commands ---------------------------------------------------------------

void test_commands_registry_complete() {
    auto reg = build_core_commands();
    Editor ed(make_doc());
    check(reg.has(CommandId::HomeBold), "bold command");
    // Catalog entries are not working commands until they have real handlers.
    check(!reg.has(CommandId::InsertChart), "unimplemented chart is not advertised");
    check(!reg.execute(CommandId::InsertChart, ed), "unimplemented chart cannot execute");
    check(!reg.has(CommandId::HomeCut), "cut requires a clipboard service");
    check(!reg.has(CommandId::HomeFontColor), "colour picker is not a fixed-colour stub");
    check(!reg.has(CommandId::HomeClearFormatting), "partial clear is not advertised");
    check(!reg.has(CommandId::ReviewAccept), "partial revision accept is not advertised");
    check(!reg.has(CommandId::ReviewReject), "partial revision reject is not advertised");
    check(reg.has(CommandId::ReviewTrackChanges), "track changes command");
    // Execute bold through the registry.
    // Character formatting at a collapsed caret applies to subsequent typing;
    // select the paragraph to test formatting of existing text and undo.
    ed.select_paragraph(1);
    check(reg.execute(CommandId::HomeBold, ed), "registry executes bold");
    check(ed.doc.paragraph(1)->inlines[0].props.bold, "registry bold applied");
    check(reg.execute(CommandId::HomeUndo, ed), "registry undo");
    check(!ed.doc.paragraph(1)->inlines[0].props.bold, "registry undo effect");
    // Track changes toggles.
    check(!ed.doc.track_changes, "track off initially");
    check(reg.execute(CommandId::ReviewTrackChanges, ed), "toggle track changes");
    check(ed.doc.track_changes, "track on");
}

} // namespace

int main() {
    std::printf("AuraWord native core tests\n");
    test_model();
    test_editor_insert();
    test_editor_split_undo();
    test_editor_format_undo();
    test_editor_reversed_mixed_format();
    test_editor_noop_format();
    test_editor_delete();
    test_editor_controls_and_paragraph_merge();
    test_editor_multi_paragraph_delete();
    test_editor_utf8_and_control_roundtrip();
    test_editor_style_def();
    test_units();
    test_layout();
    test_layout_source_offsets();
    test_layout_break_and_line_height();
    test_layout_visual_line_boundaries();
    test_layout_table_pagination();
    test_layout_mixed_runs();
    test_layout_unicode_runs();
    test_layout_sections();
    test_zip_roundtrip();
    test_xml_roundtrip();
    test_ooxml_roundtrip();
    test_ooxml_table();
    test_ooxml_comments_footnotes();
    test_ooxml_unknown_parts_preserved();
    test_ooxml_chart_diagram_image();
    test_ooxml_hyperlink_field_toc();
    test_ooxml_sections_headers();
    test_document_snapshot_undo();
    test_commands_registry_complete();
    std::printf("%d checks, %d failures\n", checks, failures);
    return failures == 0 ? 0 : 1;
}
