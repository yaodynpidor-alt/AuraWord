#pragma once

#ifdef _WIN32

#include "layout/layout.hpp"

#include <dwrite.h>

#include <cstdint>
#include <map>
#include <string>

namespace aw::desktop {

bool utf8_to_wide(const std::string& input, std::wstring& output);
bool wide_to_utf8(const std::wstring& input, std::string& output);

// DirectWrite measures in DIPs (1/96 inch), while the portable layout model
// uses twips (1/1440 inch). Keep that conversion at this boundary: 15 twips
// per DIP. NATURAL measuring mode is intentional; it is not Word pagination.
class DirectWriteMeasurer final : public Measurer {
public:
    DirectWriteMeasurer();
    ~DirectWriteMeasurer() override;

    DirectWriteMeasurer(const DirectWriteMeasurer&) = delete;
    DirectWriteMeasurer& operator=(const DirectWriteMeasurer&) = delete;

    bool valid() const { return factory_ != nullptr; }
    bool measurement_ok() const { return measurement_ok_; }
    uint64_t measurement_failures() const { return measurement_failures_; }
    IDWriteFactory* factory() const { return factory_; }

    float measure(const std::string& text, const CharProps& props) const override;

    // max_width_dips is expressed in DIPs, not twips or pixels. The returned
    // layout is owned by the caller and must be released with Release().
    HRESULT create_layout(const std::string& text, const CharProps& props,
                          float max_width_dips, IDWriteTextLayout** layout) const;

private:
    IDWriteTextFormat* format_for(const CharProps& props) const;

    IDWriteFactory* factory_ = nullptr;
    std::wstring locale_ = L"en-us";
    mutable std::map<std::string, IDWriteTextFormat*> formats_;
    mutable bool measurement_ok_ = true;
    mutable uint64_t measurement_failures_ = 0;
};

} // namespace aw::desktop

#endif // _WIN32
