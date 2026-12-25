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

CharProps props_for_line(const Document& doc, const LayoutLine& line) {
    if (const Paragraph* paragraph = doc.paragraph(line.paragraph)) {
        for (const auto& in : paragraph->inlines) {
            if ((in.type == Inline::Type::Text || in.type == Inline::Type::Hyperlink ||
                 in.type == Inline::Type::Field) && !in.text_ref().empty())
                return in.props;
        }
    }
    return CharProps{};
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
        // Invalid source color metadata must not prevent the document painting.
    }
    return color;
}

float line_left_dips(const LayoutResult& layout, const LayoutLine& line, float page_left) {
    return page_left +
           static_cast<float>(layout.page_setup.margin_left_twips) / kTwipsPerDip +
           line.x_twips / kTwipsPerDip;
}

float line_top_dips(const LayoutResult& layout, const LayoutPage& page,
                    const LayoutLine& line) {
    return page_top_dips(layout, page.index) +
           static_cast<float>(layout.page_setup.margin_top_twips) / kTwipsPerDip +
           line.y_twips / kTwipsPerDip;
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
                    float zoom, float scroll_dips, float content_top_dips,
                    float content_height_dips) {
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

    ID2D1SolidColorBrush* background = nullptr;
    ID2D1SolidColorBrush* page_brush = nullptr;
    ID2D1SolidColorBrush* text_brush = nullptr;
    ID2D1SolidColorBrush* selection_brush = nullptr;
    hr = target->CreateSolidColorBrush(D2D1::ColorF(0.960784f, 0.960784f, 0.960784f, 1.0f), &background);
    if (SUCCEEDED(hr))
        hr = target->CreateSolidColorBrush(D2D1::ColorF(D2D1::ColorF::White), &page_brush);
    if (SUCCEEDED(hr))
        hr = target->CreateSolidColorBrush(D2D1::ColorF(D2D1::ColorF::Black), &text_brush);
    if (SUCCEEDED(hr))
        hr = target->CreateSolidColorBrush(D2D1::ColorF(0.75f, 0.85f, 0.98f, 0.65f), &selection_brush);
    if (FAILED(hr)) {
        if (selection_brush) selection_brush->Release();
        if (text_brush) text_brush->Release();
        if (page_brush) page_brush->Release();
        if (background) background->Release();
        target->Release();
        return false;
    }

    bool paint_ok = true;
    target->BeginDraw();
    target->Clear(D2D1::ColorF(0.960784f, 0.960784f, 0.960784f, 1.0f));
    const float viewport_width = pixel_to_dips(hwnd_, client.right - client.left) / zoom;
    const float page_width = static_cast<float>(layout.page_setup.width_twips) / kTwipsPerDip;
    const float page_left = std::max(kPageOuterMarginDips, (viewport_width - page_width) / 2.0f);
    // Map document DIPs to window DIPs explicitly. In particular, the ribbon
    // offset is not scaled by zoom, while document scrolling is.
    target->SetTransform(D2D1::Matrix3x2F(zoom, 0.0f, 0.0f, zoom,
                                           0.0f, content_top_dips - scroll_dips * zoom));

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
        const float bottom = top + page_height_dips(layout);
        if (bottom < visible_top || top > visible_bottom) continue;
        target->FillRectangle(D2D1::RectF(page_left, top,
                                          page_left + page_width, bottom), page_brush);

        for (const auto& line : page.lines) {
            if (line.text.empty()) continue;
            const CharProps props = props_for_line(doc, line);
            if (!editor.selection.is_collapsed() && selection_brush) {
                const size_t line_paragraph = document_paragraph_index(doc, line.paragraph);
                if (line_paragraph >= selection_start_index &&
                    line_paragraph <= selection_end_index &&
                    selection_start_index < doc.paragraphs().size() &&
                    selection_end_index < doc.paragraphs().size()) {
                    size_t from = line.start;
                    size_t to = line.end;
                    if (line_paragraph == selection_start_index)
                        from = std::max(from, selection_start.offset);
                    if (line_paragraph == selection_end_index)
                        to = std::min(to, selection_end.offset);
                    if (from < to) {
                        const size_t local_from = from - line.start;
                        const size_t local_to = to - line.start;
                        const std::string prefix = codepoint_substring(line.text, 0, local_from);
                        const std::string selected = codepoint_substring(line.text, local_from, local_to);
                        const float prefix_width = measurer_.measure(prefix, props);
                        const float selected_width = measurer_.measure(selected, props);
                        if (!measurer_.measurement_ok()) {
                            paint_ok = false;
                        } else {
                            const float x = line_left_dips(layout, line, page_left) +
                                            prefix_width / kTwipsPerDip;
                            const float y = line_top_dips(layout, page, line);
                            const float h = line.height_twips / kTwipsPerDip;
                            target->FillRectangle(D2D1::RectF(
                                x, y, x + selected_width / kTwipsPerDip, y + h), selection_brush);
                        }
                    }
                }
            }
            IDWriteTextLayout* text_layout = nullptr;
            if (FAILED(measurer_.create_layout(line.text, props, 1000000.0f, &text_layout)) ||
                !text_layout) {
                paint_ok = false;
                continue;
            }

            ID2D1SolidColorBrush* line_brush = text_brush;
            if (props.color) {
                ID2D1SolidColorBrush* colored = nullptr;
                if (SUCCEEDED(target->CreateSolidColorBrush(color_from_hex(props.color), &colored)))
                    line_brush = colored;
                else
                    paint_ok = false;
            }
            const float x = line_left_dips(layout, line, page_left);
            const float y = line_top_dips(layout, page, line);
            target->DrawTextLayout(D2D1::Point2F(x, y), text_layout, line_brush,
                                   D2D1_DRAW_TEXT_OPTIONS_NONE);
            if (line_brush != text_brush && line_brush) line_brush->Release();
            text_layout->Release();
        }
    }

    // Paint a caret only for a collapsed selection. Selection rectangles are
    // painted above; mixed-run visual layout remains a separate limitation.
    if (editor.selection.is_collapsed()) {
        const Anchor& caret = editor.selection.end;
        const LayoutPage* caret_page = nullptr;
        const LayoutLine* caret_line = nullptr;
        // Prefer the line containing the caret. If a paragraph crossed a page
        // boundary, use its last line as a safe fallback.
        for (const auto& page : layout.pages) {
            for (const auto& line : page.lines) {
                if (line.paragraph == caret.paragraph && caret.offset >= line.start &&
                    caret.offset <= line.end) {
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
                    if (line.paragraph == caret.paragraph &&
                        (!caret_line || line.end >= caret_line->end)) {
                        caret_page = &page;
                        caret_line = &line;
                    }
                }
            }
        }
        if (caret_page && caret_line) {
            size_t local = caret.offset > caret_line->start ? caret.offset - caret_line->start : 0;
            if (caret_line->end > caret_line->start)
                local = std::min(local, caret_line->end - caret_line->start);
            else
                local = 0;
            local = std::min(local, Editor::utf8_len(caret_line->text));
            const std::string prefix = codepoint_substring(caret_line->text, 0, local);
            const float prefix_width = measurer_.measure(prefix, props_for_line(doc, *caret_line));
            if (!measurer_.measurement_ok()) {
                paint_ok = false;
            } else {
                const float x = line_left_dips(layout, *caret_line, page_left) + prefix_width / kTwipsPerDip;
                const float y = line_top_dips(layout, *caret_page, *caret_line);
                const float h = caret_line->height_twips / kTwipsPerDip;
                target->FillRectangle(D2D1::RectF(x, y, x + 1.0f, y + h), text_brush);
            }
        }
    }

    const HRESULT end_hr = target->EndDraw();
    selection_brush->Release();
    text_brush->Release();
    page_brush->Release();
    background->Release();
    target->Release();
    return paint_ok && SUCCEEDED(hr) && SUCCEEDED(end_hr);
}

bool Canvas::hit_test(const LayoutResult& layout, const Document& doc, POINT client,
                      float zoom, float scroll_dips, float content_top_dips,
                      float content_height_dips, Anchor& out) const {
    if (!valid() || layout.pages.empty()) return false;
    zoom = usable_zoom(zoom);
    const float client_y = pixel_to_dips(hwnd_, client.y);
    if (client_y < content_top_dips ||
        client_y > content_top_dips + content_height_dips) return false;
    const float x_dips = pixel_to_dips(hwnd_, client.x) / zoom;
    const float y_dips = (client_y - content_top_dips) / zoom + scroll_dips;
    RECT client_rect{};
    if (!GetClientRect(hwnd_, &client_rect)) return false;
    const float viewport_width = pixel_to_dips(hwnd_, client_rect.right - client_rect.left) / zoom;
    const float page_width = static_cast<float>(layout.page_setup.width_twips) / kTwipsPerDip;
    const float page_left = std::max(kPageOuterMarginDips, (viewport_width - page_width) / 2.0f);
    const float page_height = page_height_dips(layout);

    const LayoutPage* best_page = nullptr;
    float best_page_distance = std::numeric_limits<float>::max();
    for (const auto& page : layout.pages) {
        const float top = page_top_dips(layout, page.index);
        const float distance = y_dips < top ? top - y_dips :
                               (y_dips > top + page_height ? y_dips - (top + page_height) : 0.0f);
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

    const CharProps props = props_for_line(doc, *best_line);
    const float relative_x = std::max(0.0f, x_dips - line_left_dips(layout, *best_line, page_left));
    const auto chars = Editor::utf8_chars(best_line->text);
    size_t best_offset = 0;
    float best_distance = std::fabs(relative_x);
    for (size_t i = 1; i <= chars.size(); ++i) {
        const std::string prefix = codepoint_substring(best_line->text, 0, i);
        const float width = measurer_.measure(prefix, props) / kTwipsPerDip;
        if (!measurer_.measurement_ok()) return false;
        const float distance = std::fabs(relative_x - width);
        if (distance < best_distance) {
            best_distance = distance;
            best_offset = i;
        }
    }
    const Paragraph* paragraph = doc.paragraph(best_line->paragraph);
    if (!paragraph) return false;
    out = Anchor{best_line->paragraph,
                 std::min(best_line->start + best_offset, paragraph->char_len())};
    return true;
}

} // namespace aw::desktop

#endif // _WIN32
