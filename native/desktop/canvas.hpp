#pragma once

#ifdef _WIN32

#include "directwrite_measurer.hpp"
#include "editor/editor.hpp"
#include "layout/layout.hpp"
#include "layout/units.hpp"

#include <d2d1.h>
#include <windows.h>

namespace aw::desktop {

constexpr float kTwipsPerDip = layout_units::twips_per_dip;
constexpr float kPageOuterMarginDips = 24.0f;
constexpr float kPageGapDips = 16.0f;

inline float page_height_dips(const LayoutResult& layout) {
    return static_cast<float>(layout.page_setup.height_twips) / kTwipsPerDip;
}

inline float page_top_dips(const LayoutResult& layout, size_t index) {
    // Scrolling is applied by Canvas' render-target transform. Keeping page
    // coordinates independent of scroll makes painting and hit-testing use
    // exactly the same inverse transform.
    return kPageOuterMarginDips + static_cast<float>(index) *
           (page_height_dips(layout) + kPageGapDips);
}

inline float pixel_to_dips(HWND hwnd, LONG pixels) {
    const UINT dpi = GetDpiForWindow(hwnd);
    const float actual_dpi = dpi == 0 ? 96.0f : static_cast<float>(dpi);
    return static_cast<float>(pixels) * 96.0f / actual_dpi;
}

inline float client_height_dips(HWND hwnd) {
    RECT client{};
    if (!GetClientRect(hwnd, &client)) return 0.0f;
    return pixel_to_dips(hwnd, client.bottom - client.top);
}

// A deliberately small P0 canvas. It paints the portable layout's text lines
// and caret; it does not claim to render every Word object or reproduce Word's
// pagination. All paint errors are checked through EndDraw's HRESULT.
class Canvas {
public:
    Canvas(HWND hwnd, DirectWriteMeasurer& measurer);
    ~Canvas();

    Canvas(const Canvas&) = delete;
    Canvas& operator=(const Canvas&) = delete;

    bool valid() const { return factory_ != nullptr && measurer_.valid(); }

    bool render(const LayoutResult& layout, const Document& doc, const Editor& editor,
                float zoom, float scroll_dips, float content_top_dips,
                float content_height_dips);
    bool hit_test(const LayoutResult& layout, const Document& doc, POINT client,
                  float zoom, float scroll_dips, float content_top_dips,
                  float content_height_dips, Anchor& out) const;

private:
    HWND hwnd_;
    DirectWriteMeasurer& measurer_;
    ID2D1Factory* factory_ = nullptr;
};

} // namespace aw::desktop

#endif // _WIN32
