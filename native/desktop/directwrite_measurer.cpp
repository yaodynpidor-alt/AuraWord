#include "directwrite_measurer.hpp"
#include "layout/units.hpp"

#ifdef _WIN32

#include <windows.h>

#include <algorithm>
#include <bit>
#include <cmath>
#include <cstdint>
#include <limits>
#include <string>

namespace aw::desktop {
namespace {

constexpr float kDipsPerPoint = layout_units::dips_per_point;
constexpr float kLargeLayoutBound = 1000000.0f;

std::string format_key(const CharProps& props) {
    // Bit-exact size key: two different model sizes must never share a cached
    // DirectWrite format. Font length prefix avoids delimiter ambiguities.
    const uint32_t size_bits = std::bit_cast<uint32_t>(props.size_pt);
    return std::to_string(props.font.size()) + ":" + props.font + "|" +
           std::to_string(size_bits) + "|" +
           (props.bold ? "1" : "0") + (props.italic ? "1" : "0");
}

} // namespace

bool utf8_to_wide(const std::string& input, std::wstring& output) {
    output.clear();
    if (input.empty()) return true;
    if (input.size() > static_cast<size_t>(std::numeric_limits<int>::max())) return false;
    const int input_size = static_cast<int>(input.size());
    const int wide_size = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS,
                                               input.data(), input_size, nullptr, 0);
    if (wide_size <= 0) return false;
    output.resize(static_cast<size_t>(wide_size));
    const int written = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS,
                                             input.data(), input_size,
                                             output.data(), wide_size);
    if (written != wide_size) {
        output.clear();
        return false;
    }
    return true;
}

bool wide_to_utf8(const std::wstring& input, std::string& output) {
    output.clear();
    if (input.empty()) return true;
    if (input.size() > static_cast<size_t>(std::numeric_limits<int>::max())) return false;
    const int input_size = static_cast<int>(input.size());
    const int utf8_size = WideCharToMultiByte(CP_UTF8, 0, input.data(), input_size,
                                               nullptr, 0, nullptr, nullptr);
    if (utf8_size <= 0) return false;
    output.resize(static_cast<size_t>(utf8_size));
    const int written = WideCharToMultiByte(CP_UTF8, 0, input.data(), input_size,
                                             output.data(), utf8_size, nullptr, nullptr);
    if (written != utf8_size) {
        output.clear();
        return false;
    }
    return true;
}

DirectWriteMeasurer::DirectWriteMeasurer() {
    wchar_t locale[85]{};
    if (GetUserDefaultLocaleName(locale, static_cast<int>(sizeof(locale) / sizeof(locale[0]))) != 0)
        locale_ = locale;
    const HRESULT hr = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED,
                                           __uuidof(IDWriteFactory),
                                           reinterpret_cast<IUnknown**>(&factory_));
    if (FAILED(hr)) {
        if (factory_) factory_->Release();
        factory_ = nullptr;
    }
}

DirectWriteMeasurer::~DirectWriteMeasurer() {
    for (auto& [key, format] : formats_) {
        (void)key;
        if (format) format->Release();
    }
    formats_.clear();
    if (factory_) factory_->Release();
}

IDWriteTextFormat* DirectWriteMeasurer::format_for(const CharProps& props) const {
    if (!factory_) return nullptr;
    const std::string key = format_key(props);
    if (const auto it = formats_.find(key); it != formats_.end()) return it->second;

    std::wstring font;
    if (!utf8_to_wide(props.font.empty() ? "Calibri" : props.font, font)) return nullptr;
    IDWriteTextFormat* format = nullptr;
    const float size_dips = std::max(1.0f, props.size_pt) * kDipsPerPoint;
    const HRESULT hr = factory_->CreateTextFormat(
        font.c_str(), nullptr,
        props.bold ? DWRITE_FONT_WEIGHT_BOLD : DWRITE_FONT_WEIGHT_NORMAL,
        props.italic ? DWRITE_FONT_STYLE_ITALIC : DWRITE_FONT_STYLE_NORMAL,
        DWRITE_FONT_STRETCH_NORMAL, size_dips, locale_.c_str(), &format);
    if (FAILED(hr) || !format) return nullptr;
    // The portable layout engine performs wrapping. DirectWrite therefore gets
    // an already-wrapped line and must not wrap it a second time.
    if (FAILED(format->SetWordWrapping(DWRITE_WORD_WRAPPING_NO_WRAP))) {
        format->Release();
        return nullptr;
    }
    formats_.emplace(key, format);
    return format;
}

HRESULT DirectWriteMeasurer::create_layout(const std::string& text,
                                           const CharProps& props,
                                           float max_width_dips,
                                           IDWriteTextLayout** layout) const {
    if (!layout) return E_POINTER;
    *layout = nullptr;
    if (!factory_ || !std::isfinite(max_width_dips) || max_width_dips <= 0.0f)
        return E_INVALIDARG;
    if (text.empty()) return S_FALSE;

    std::wstring wide;
    if (!utf8_to_wide(text, wide) || wide.size() > std::numeric_limits<UINT32>::max())
        return E_INVALIDARG;
    IDWriteTextFormat* format = format_for(props);
    if (!format) return E_FAIL;
    const HRESULT hr = factory_->CreateTextLayout(
        wide.data(), static_cast<UINT32>(wide.size()), format,
        max_width_dips, kLargeLayoutBound, layout);
    if (FAILED(hr) || !*layout) return hr;

    // DirectWrite text formats carry font family/size/weight/style.  Underline,
    // strikethrough and OpenType script features are range properties on the
    // text layout, so apply them per run rather than to the whole paragraph.
    const DWRITE_TEXT_RANGE range{0, static_cast<UINT32>(wide.size())};
    if (props.underline) (void)(*layout)->SetUnderline(TRUE, range);
    if (props.strike) (void)(*layout)->SetStrikethrough(TRUE, range);
    if (props.superscript || props.subscript) {
        IDWriteTypography* typography = nullptr;
        if (SUCCEEDED(factory_->CreateTypography(&typography)) && typography) {
            DWRITE_FONT_FEATURE feature{};
            feature.nameTag = props.superscript ? DWRITE_FONT_FEATURE_TAG_SUPERSCRIPT
                                                : DWRITE_FONT_FEATURE_TAG_SUBSCRIPT;
            feature.parameter = 1;
            (void)typography->AddFontFeature(feature);
            (void)(*layout)->SetTypography(typography, range);
            typography->Release();
        }
    }
    return S_OK;
}

float DirectWriteMeasurer::measure(const std::string& text, const CharProps& props) const {
    if (text.empty()) return 0.0f;
    IDWriteTextLayout* layout = nullptr;
    if (FAILED(create_layout(text, props, kLargeLayoutBound, &layout)) || !layout) {
        measurement_ok_ = false;
        ++measurement_failures_;
        return 0.0f;
    }
    DWRITE_TEXT_METRICS metrics{};
    const HRESULT hr = layout->GetMetrics(&metrics);
    layout->Release();
    if (FAILED(hr) || !std::isfinite(metrics.widthIncludingTrailingWhitespace) ||
        metrics.widthIncludingTrailingWhitespace < 0.0f) {
        measurement_ok_ = false;
        ++measurement_failures_;
        return 0.0f;
    }
    measurement_ok_ = true;
    return layout_units::dips_to_twips(metrics.widthIncludingTrailingWhitespace);
}

} // namespace aw::desktop

#endif // _WIN32
