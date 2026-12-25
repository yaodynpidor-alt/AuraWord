#pragma once

// Shared unit boundary for the portable layout model and Windows renderers.
// Twips are 1/1440 inch; DirectWrite/Direct2D DIPs are 1/96 inch.
namespace aw::layout_units {

inline constexpr float twips_per_dip = 15.0f; // 1440 / 96
inline constexpr float dips_per_inch = 96.0f;
inline constexpr float dips_per_point = dips_per_inch / 72.0f;

[[nodiscard]] inline constexpr float twips_to_dips(float twips) {
    return twips / twips_per_dip;
}
[[nodiscard]] inline constexpr float dips_to_twips(float dips) {
    return dips * twips_per_dip;
}

} // namespace aw::layout_units
