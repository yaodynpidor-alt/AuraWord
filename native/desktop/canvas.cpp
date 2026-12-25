#include "canvas.hpp"

#ifdef _WIN32

#include <algorithm>
#include <cmath>
#include <limits>
#include <string>
#include <vector>

namespace aw::desktop {
namespace {

float usable_zoom(float zoom) {
    return std::isfinite(zoom) && zoom > 0.01f ? zoom : 1.0f;
}

std::string codepoint_substring(const std::string& text, size_t from, size_t to) {
    const auto chars = Editor::utf8_chars(text);
    from = std::min(from, chars.size());
    to = std::min(to, chars.size());
    if (to < from) std::swap(from, to);
    std::string out;
    for (size_t i = from; i < to; ++i) out += chars[i];
    return out;
}

size_t document_paragraph_index(const Document& doc, NodeId id) {
    const auto paragraphs = doc.paragraphs();
    for (size_t i = 0; i < paragraphs.size(); ++i)
        if (paragraphs[i]->id == id) return i;
    return paragraphs.size();
}

D2D1_COLOR_F color_from_hex(const std::optional<std::string>& value) {
    D2D1_COLOR_F color = D2D1::ColorF(D2D1::ColorF::Black);
    if (!value || value->size() < 6) return color;
    try {
        const unsigned long rgb = std::stoul(value->substr(0, 6), nullptr, 16);
        color.r = static_cast<float>((rgb >> 16) & 0xff) / 255.0f;
        color.g = static_cast<float>((rgb >> 8) & 0xff) / 255.0f;
        color.b = static_cast<float>(rgb & 0xff) / 255.0f;
    } catch (...) {
        // Invalid source color metadata must not prevent document painting.
    }
    return color;
}

float line_left_dips(const LayoutResult& layout, const LayoutPage& page,
                     const LayoutLine& line, float page_left) {
    (void)layout;
    return page_left +
           static_cast<float>(page.page_setup.margin_left_twips) / kTwipsPerDip +
           line.x_twips / kTwipsPerDip;
}

float line_top_dips(const LayoutResult& layout, const LayoutPage& page,
                    const LayoutLine& line) {
    (void)layout;
    return page_top_dips(layout, page.index) +
           static_cast<float>(page.page_setup.margin_top_twips) / kTwipsPerDip +
           line.y_twips / kTwipsPerDip;
}

float run_left_dips(const LayoutResult& layout, const LayoutPage& page,
                    const LayoutLine& line, const LayoutRun& run, float page_left) {
    return line_left_dips(layout, page, line, page_left) + run.x_twips / kTwipsPerDip;
}

// Return the width of a run prefix in twips.  Full-run widths come from the
// layout itself; partial widths use the same DirectWrite measurer as painting.
float run_prefix_width(const DirectWriteMeasurer& measurer, const LayoutRun& run,
                       size_t text_offset, bool& ok) {
    ok = true;
    const size_t count = Editor::utf8_len(run.text);
    if (text_offset <= 0 || count == 0) return 0.0f;
    if (text_offset >= count) return run.width_twips;
    // Tabs and objects are atomic layout units with deterministic widths.
    // Measuring their placeholder text would disagree with the layout and
    // move the caret to a different horizontal position.
    if (run.kind != LayoutRun::Kind::Text)
        return run.width_twips * static_cast<float>(text_offset) /
               static_cast<float>(count);
    const std::string prefix = codepoint_substring(run.text, 0, text_offset);
    const float width = measurer.measure(prefix, run.props);
    ok = measurer.measurement_ok();
    return width;
}

struct RunSelection {
    bool active = false;
    size_t from = 0;
    size_t to = 0;
};

RunSelection selection_for_run(const LayoutRun& run, size_t paragraph_index,
                               size_t selection_start_index, size_t selection_end_index,
                               const Anchor& selection_start, const Anchor& selection_end) {
    RunSelection result;
    if (paragraph_index < selection_start_index || paragraph_index > selection_end_index)
        return result;
    size_t from = run.start;
    size_t to = run.end;
    if (paragraph_index == selection_start_index) from = std::max(from, selection_start.offset);
    if (paragraph_index == selection_end_index) to = std::min(to, selection_end.offset);
    from = std::min(from, run.end);
    to = std::min(to, run.end);
    if (from >= to) return result;
    result.active = true;
    result.from = from;
    result.to = to;
    return result;
}

} // namespace

Canvas::Canvas(HWND hwnd, DirectWriteMeasurer& measurer)
    : hwnd_(hwnd), measurer_(measurer) {
    const HRESULT hr = D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED,
                                         __uuidof(ID2D1Factory), nullptr,
                                         reinterpret_cast<void**>(&factory_));
    if (FAILED(hr)) factory_ = nullptr;
}

Canvas::~Canvas() {
    if (factory_) factory_->Release();
}

bool Canvas::render(const LayoutResult& layout, const Document& doc, const Editor& editor,
                    float zoom, float scroll_dips, float scroll_x_dips, float content_top_dips,
                    float content_left_dips, float content_height_dips) {
    if (!valid() || layout.pages.empty()) return false;
    zoom = usable_zoom(zoom);

    RECT client{};
    if (!GetClientRect(hwnd_, &client)) return false;
    const UINT32 width = static_cast<UINT32>(std::max<LONG>(1, client.right - client.left));
    const UINT32 height = static_cast<UINT32>(std::max<LONG>(1, client.bottom - client.top));

    ID2D1HwndRenderTarget* target = nullptr;
    D2D1_RENDER_TARGET_PROPERTIES target_properties = D2D1::RenderTargetProperties();
    const UINT dpi = GetDpiForWindow(hwnd_);
    target_properties.dpiX = target_properties.dpiY = dpi == 0 ? 96.0f : static_cast<float>(dpi);
    HRESULT hr = factory_->CreateHwndRenderTarget(
        target_properties, D2D1::HwndRenderTargetProperties(hwnd_, D2D1::SizeU(width, height)), &target);
    if (FAILED(hr) || !target) return false;

    ID2D1SolidColorBrush* shadow_brush = nullptr;
    ID2D1SolidColorBrush* page_brush = nullptr;
    ID2D1SolidColorBrush* border_brush = nullptr;
    ID2D1SolidColorBrush* text_brush = nullptr;
    ID2D1SolidColorBrush* selection_brush = nullptr;
    hr = target->CreateSolidColorBrush(D2D1::ColorF(0.0f, 0.0f, 0.0f, 0.16f), &shadow_brush);
    if (SUCCEEDED(hr))
        hr = target->CreateSolidColorBrush(D2D1::ColorF(D2D1::ColorF::White), &page_brush);
    if (SUCCEEDED(hr))
        hr = target->CreateSolidColorBrush(D2D1::ColorF(0.82f, 0.82f, 0.82f, 1.0f), &border_brush);
    if (SUCCEEDED(hr))
        hr = target->CreateSolidColorBrush(D2D1::ColorF(D2D1::ColorF::Black), &text_brush);
    if (SUCCEEDED(hr))
        hr = target->CreateSolidColorBrush(D2D1::ColorF(0.20f, 0.45f, 0.85f, 0.35f), &selection_brush);
    if (FAILED(hr)) {
        if (selection_brush) selection_brush->Release();
        if (text_brush) text_brush->Release();
        if (border_brush) border_brush->Release();
        if (page_brush) page_brush->Release();
        if (shadow_brush) shadow_brush->Release();
        target->Release();
        return false;
    }

    bool paint_ok = true;
    target->BeginDraw();
    target->Clear(D2D1::ColorF(0.960784f, 0.960784f, 0.960784f, 1.0f));
    const float viewport_width =
        (pixel_to_dips(hwnd_, client.right - client.left) - content_left_dips) / zoom;
    // Keep the document out of the native chrome.  The transform is in DIPs;
    // the clip is also expressed in DIPs and is converted by the render target.
    const float clip_right = std::max(
        content_left_dips, pixel_to_dips(hwnd_, client.right - client.left));
    const float clip_bottom = std::max(
        content_top_dips, pixel_to_dips(hwnd_, client.bottom - client.top) - 26.0f);
    target->PushAxisAlignedClip(
        D2D1::RectF(content_left_dips, content_top_dips, clip_right, clip_bottom),
        D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
    target->SetTransform(D2D1::Matrix3x2F(zoom, 0.0f, 0.0f, zoom,
                                           content_left_dips - scroll_x_dips * zoom,
                                           content_top_dips - scroll_dips * zoom));

    const float visible_top = scroll_dips;
    const float visible_bottom = scroll_dips + content_height_dips / zoom;
    Anchor selection_start = editor.selection.start;
    Anchor selection_end = editor.selection.end;
    size_t selection_start_index = document_paragraph_index(doc, selection_start.paragraph);
    size_t selection_end_index = document_paragraph_index(doc, selection_end.paragraph);
    if (selection_start_index > selection_end_index ||
        (selection_start_index == selection_end_index &&
         selection_start.offset > selection_end.offset)) {
        std::swap(selection_start, selection_end);
        std::swap(selection_start_index, selection_end_index);
    }

    for (const auto& page : layout.pages) {
        const float top = page_top_dips(layout, page.index);
        const float page_height = page_height_dips(layout, page);
        const float bottom = top + page_height;
        if (bottom < visible_top || top > visible_bottom) continue;
        const float page_width = page_width_dips(layout, page);
        const float page_left = std::max(kPageOuterMarginDips,
                                         (viewport_width - page_width) / 2.0f);
        target->FillRectangle(D2D1::RectF(page_left + 3.0f, top + 4.0f,
                                          page_left + page_width + 3.0f, bottom + 4.0f),
                              shadow_brush);
        target->FillRectangle(D2D1::RectF(page_left, top, page_left + page_width, bottom),
                              page_brush);
        target->DrawRectangle(D2D1::RectF(page_left, top, page_left + page_width, bottom),
                              border_brush, 1.0f);

        for (const auto& line : page.lines) {
            const float line_top = line_top_dips(layout, page, line);
            const float line_height = line.height_twips / kTwipsPerDip;
            if (line_top > visible_bottom || line_top + line_height < visible_top) continue;
            const size_t line_paragraph = document_paragraph_index(doc, line.paragraph);
            if (line_paragraph >= doc.paragraphs().size()) continue;

            for (const auto& run : line.runs) {
                if (run.text.empty()) continue;
                const RunSelection selected = selection_for_run(
                    run, line_paragraph, selection_start_index, selection_end_index,
                    selection_start, selection_end);
                const float run_left = run_left_dips(layout, page, line, run, page_left);
                if (!editor.selection.is_collapsed() && selected.active && selection_brush) {
                    float selection_x = run_left;
                    float selection_width = run.width_twips / kTwipsPerDip;
                    if (run.kind == LayoutRun::Kind::Text) {
                        const size_t text_length = Editor::utf8_len(run.text);
                        const size_t local_from = std::min(text_length, selected.from - run.start);
                        const size_t local_to = std::min(text_length, selected.to - run.start);
                        bool prefix_ok = true;
                        const float prefix_width = run_prefix_width(
                            measurer_, run, local_from, prefix_ok);
                        if (!prefix_ok) {
                            paint_ok = false;
                        } else {
                            selection_x += prefix_width / kTwipsPerDip;
                            if (local_from == 0 && local_to == text_length) {
                                selection_width = run.width_twips / kTwipsPerDip;
                            } else {
                                const std::string selected_text = codepoint_substring(
                                    run.text, local_from, local_to);
                                const float selected_width = measurer_.measure(
                                    selected_text, run.props);
                                if (!measurer_.measurement_ok()) paint_ok = false;
                                selection_width = selected_width / kTwipsPerDip;
                            }
                        }
                    }
                    target->FillRectangle(D2D1::RectF(
                        selection_x, line_top, selection_x + selection_width,
                        line_top + line_height), selection_brush);
                }

                // A tab has layout width but no glyph to paint.  Objects keep
                // their explicit placeholder; neither is measured as ordinary
                // text a second time by the renderer.
                if (run.kind == LayoutRun::Kind::Tab) continue;

                IDWriteTextLayout* text_layout = nullptr;
                const float max_width = std::max(1.0f, run.width_twips / kTwipsPerDip);
                if (FAILED(measurer_.create_layout(run.text, run.props, max_width, &text_layout)) ||
                    !text_layout) {
                    paint_ok = false;
                    continue;
                }

                ID2D1SolidColorBrush* run_brush = text_brush;
                if (run.props.color) {
                    ID2D1SolidColorBrush* colored = nullptr;
                    if (SUCCEEDED(target->CreateSolidColorBrush(color_from_hex(run.props.color),
                                                                 &colored)))
                        run_brush = colored;
                    else
                        paint_ok = false;
                }
                target->DrawTextLayout(D2D1::Point2F(run_left, line_top), text_layout,
                                       run_brush, D2D1_DRAW_TEXT_OPTIONS_NONE);
                if (run_brush != text_brush && run_brush) run_brush->Release();
                text_layout->Release();
            }
        }
    }

    // Paint a caret only for a collapsed selection.  Prefer a line containing
    // the caret strictly inside its source range, then use a boundary line.
    if (editor.selection.is_collapsed()) {
        const Anchor& caret = editor.selection.end;
        const LayoutPage* caret_page = nullptr;
        const LayoutLine* caret_line = nullptr;
        for (const auto& page : layout.pages) {
            for (const auto& line : page.lines) {
                if (line.paragraph == caret.paragraph && caret.offset >= line.start &&
                    caret.offset < line.end) {
                    caret_page = &page;
                    caret_line = &line;
                    break;
                }
            }
            if (caret_line) break;
        }
        if (!caret_line) {
            for (const auto& page : layout.pages) {
                for (const auto& line : page.lines) {
                    if (line.paragraph == caret.paragraph && caret.offset == line.start) {
                        caret_page = &page;
                        caret_line = &line;
                        break;
                    }
                }
                if (caret_line) break;
            }
        }
        if (!caret_line) {
            for (const auto& page : layout.pages) {
                for (const auto& line : page.lines) {
                    if (line.paragraph == caret.paragraph && caret.offset <= line.end &&
                        (!caret_line || line.end >= caret_line->end)) {
                        caret_page = &page;
                        caret_line = &line;
                    }
                }
            }
        }
        if (caret_page && caret_line) {
            const float page_width = page_width_dips(layout, *caret_page);
            const float page_left = std::max(kPageOuterMarginDips,
                                             (viewport_width - page_width) / 2.0f);
            const float line_left = line_left_dips(layout, *caret_page, *caret_line, page_left);
            float caret_x = line_left;
            const LayoutRun* caret_run = nullptr;
            for (const auto& run : caret_line->runs) {
                if (caret.offset == run.start) {
                    caret_run = &run;
                    break;
                }
                if (caret.offset > run.start && caret.offset < run.end) {
                    caret_run = &run;
                    break;
                }
                if (caret.offset == run.end) caret_run = &run;
            }
            if (!caret_run && !caret_line->runs.empty())
                caret_run = caret.offset <= caret_line->start ? &caret_line->runs.front()
                                                               : &caret_line->runs.back();
            if (caret_run) {
                const size_t text_length = Editor::utf8_len(caret_run->text);
                size_t local = caret.offset > caret_run->start ? caret.offset - caret_run->start : 0;
                local = std::min(local, text_length);
                bool width_ok = true;
                const float prefix_width = run_prefix_width(measurer_, *caret_run, local, width_ok);
                if (!width_ok) paint_ok = false;
                caret_x = run_left_dips(layout, *caret_page, *caret_line, *caret_run, page_left) +
                          prefix_width / kTwipsPerDip;
            }
            const float caret_y = line_top_dips(layout, *caret_page, *caret_line);
            const float caret_height = caret_line->height_twips / kTwipsPerDip;
            target->FillRectangle(D2D1::RectF(caret_x, caret_y, caret_x + 1.0f,
                                              caret_y + caret_height), text_brush);
        }
    }

    target->PopAxisAlignedClip();
    const HRESULT end_hr = target->EndDraw();
    selection_brush->Release();
    text_brush->Release();
    border_brush->Release();
    page_brush->Release();
    shadow_brush->Release();
    target->Release();
    return paint_ok && SUCCEEDED(end_hr);
}

bool Canvas::hit_test(const LayoutResult& layout, const Document& doc, POINT client,
                      float zoom, float scroll_dips, float scroll_x_dips, float content_top_dips,
                      float content_left_dips, float content_height_dips, Anchor& out) const {
    if (!valid() || layout.pages.empty()) return false;
    zoom = usable_zoom(zoom);
    const float client_y = pixel_to_dips(hwnd_, client.y);
    if (client_y < content_top_dips ||
        client_y > content_top_dips + content_height_dips) return false;
    const float client_x = pixel_to_dips(hwnd_, client.x);
    if (client_x < content_left_dips) return false;
    const float x_dips = (client_x - content_left_dips) / zoom + scroll_x_dips;
    const float y_dips = (client_y - content_top_dips) / zoom + scroll_dips;
    RECT client_rect{};
    if (!GetClientRect(hwnd_, &client_rect)) return false;
    const float viewport_width =
        (pixel_to_dips(hwnd_, client_rect.right - client_rect.left) - content_left_dips) / zoom;

    const LayoutPage* best_page = nullptr;
    float best_page_distance = std::numeric_limits<float>::max();
    for (const auto& page : layout.pages) {
        const float top = page_top_dips(layout, page.index);
        const float height = page_height_dips(layout, page);
        const float distance = y_dips < top ? top - y_dips :
                               (y_dips > top + height ? y_dips - (top + height) : 0.0f);
        if (distance < best_page_distance) {
            best_page_distance = distance;
            best_page = &page;
        }
    }
    if (!best_page) return false;

    const LayoutLine* best_line = nullptr;
    float best_line_distance = std::numeric_limits<float>::max();
    for (const auto& line : best_page->lines) {
        const float top = line_top_dips(layout, *best_page, line);
        const float bottom = top + line.height_twips / kTwipsPerDip;
        const float distance = y_dips < top ? top - y_dips :
                               (y_dips > bottom ? y_dips - bottom : 0.0f);
        if (distance < best_line_distance) {
            best_line_distance = distance;
            best_line = &line;
        }
    }
    if (!best_line) return false;

    const Paragraph* paragraph = doc.paragraph(best_line->paragraph);
    if (!paragraph) return false;
    const float page_width = page_width_dips(layout, *best_page);
    const float page_left = std::max(kPageOuterMarginDips,
                                     (viewport_width - page_width) / 2.0f);
    const float line_left = line_left_dips(layout, *best_page, *best_line, page_left);
    float best_distance = std::fabs(x_dips - line_left);
    out = Anchor{best_line->paragraph, std::min(best_line->start, paragraph->char_len())};

    for (const auto& run : best_line->runs) {
        const size_t count = run.kind == LayoutRun::Kind::Text ? Editor::utf8_len(run.text) : 1;
        const float run_left = run_left_dips(layout, *best_page, *best_line, run, page_left);
        for (size_t i = 0; i <= count; ++i) {
            bool width_ok = true;
            const float prefix_width = run_prefix_width(measurer_, run, i, width_ok);
            if (!width_ok) return false;
            const float caret_x = run_left + prefix_width / kTwipsPerDip;
            const float distance = std::fabs(x_dips - caret_x);
            if (distance < best_distance) {
                best_distance = distance;
                out = Anchor{best_line->paragraph,
                             std::min(run.start + i, paragraph->char_len())};
            }
        }
    }
    return true;
}

} // namespace aw::desktop

#endif // _WIN32
