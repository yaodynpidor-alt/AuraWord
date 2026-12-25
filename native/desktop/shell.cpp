#include "shell.hpp"

#ifdef _WIN32

#include <algorithm>
#include <cmath>

namespace aw::desktop {
namespace {

constexpr float kTitleHeight = 36.0f;
constexpr float kTabsHeight = 36.0f;
constexpr float kRibbonHeight = 100.0f;
constexpr float kRibbonTop = kTitleHeight + kTabsHeight;
constexpr float kRibbonBottom = kRibbonTop + kRibbonHeight;
constexpr float kGroupTop = 76.0f;
constexpr float kGroupLabelTop = 156.0f;

const COLORREF kChrome = RGB(245, 245, 245);
const COLORREF kRibbon = RGB(255, 255, 255);
const COLORREF kText = RGB(32, 32, 32);
const COLORREF kMuted = RGB(96, 94, 92);
const COLORREF kDisabled = RGB(160, 160, 160);
const COLORREF kBorder = RGB(209, 209, 209);
const COLORREF kAccent = RGB(24, 90, 189);
const COLORREF kSelected = RGB(225, 239, 252);

void fill_rect(HDC dc, RECT r, COLORREF color) {
    HBRUSH brush = CreateSolidBrush(color);
    if (!brush) return;
    FillRect(dc, &r, brush);
    DeleteObject(brush);
}

void frame_rect(HDC dc, RECT r, COLORREF color) {
    HBRUSH brush = CreateSolidBrush(color);
    if (!brush) return;
    FrameRect(dc, &r, brush);
    DeleteObject(brush);
}

void draw_line(HDC dc, int x1, int y1, int x2, int y2, COLORREF color) {
    HPEN pen = CreatePen(PS_SOLID, 1, color);
    if (!pen) return;
    HGDIOBJ old = SelectObject(dc, pen);
    MoveToEx(dc, x1, y1, nullptr);
    LineTo(dc, x2, y2);
    SelectObject(dc, old);
    DeleteObject(pen);
}

void draw_text(HDC dc, RECT r, const std::wstring& value, COLORREF color,
               HFONT font, UINT flags = DT_SINGLELINE | DT_VCENTER | DT_END_ELLIPSIS) {
    if (!dc || value.empty()) return;
    HGDIOBJ old_font = SelectObject(dc, font);
    SetBkMode(dc, TRANSPARENT);
    SetTextColor(dc, color);
    DrawTextW(dc, value.c_str(), static_cast<int>(value.size()), &r, flags);
    SelectObject(dc, old_font);
}

std::wstring tab_label(ShellTab tab) {
    switch (tab) {
        case ShellTab::Home: return L"Главная";
        case ShellTab::Insert: return L"Вставка";
        case ShellTab::Layout: return L"Макет";
        case ShellTab::References: return L"Ссылки";
        case ShellTab::Review: return L"Рецензирование";
        case ShellTab::View: return L"Вид";
        case ShellTab::Help: return L"Справка";
    }
    return L"";
}

} // namespace

Shell::Shell(HWND hwnd) : hwnd_(hwnd) {}

int Shell::dpi() const {
    const UINT value = GetDpiForWindow(hwnd_);
    return value == 0 ? 96 : static_cast<int>(value);
}

LONG Shell::px(float value) const {
    const float scaled = value * static_cast<float>(dpi()) / 96.0f;
    return static_cast<LONG>(scaled + (scaled >= 0.0f ? 0.5f : -0.5f));
}

RECT Shell::rect(float left, float top, float width, float height) const {
    return RECT{px(left), px(top), px(left + width), px(top + height)};
}

float Shell::content_height_dips() const {
    RECT client{};
    if (!GetClientRect(hwnd_, &client)) return 0.0f;
    const float height = static_cast<float>(client.bottom - client.top) * 96.0f /
                         static_cast<float>(dpi());
    return std::max(0.0f, height - content_top_dips());
}

float Shell::content_width_dips() const {
    RECT client{};
    if (!GetClientRect(hwnd_, &client)) return 0.0f;
    return static_cast<float>(client.right - client.left) * 96.0f /
           static_cast<float>(dpi());
}

void Shell::set_active_tab(ShellTab tab) {
    if (active_tab_ == tab) return;
    active_tab_ = tab;
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void Shell::toggle_collapsed() {
    collapsed_ = !collapsed_;
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void Shell::paint() {
    HDC dc = GetDC(hwnd_);
    if (!dc) return;
    render(dc);
    ReleaseDC(hwnd_, dc);
}

ShellHit Shell::hit_test(POINT point) const {
    render(nullptr);
    auto inside = [](const RECT& r, POINT p) {
        return r.left <= p.x && p.x < r.right && r.top <= p.y && p.y < r.bottom;
    };
    if (inside(minimize_rect_, point)) return {ShellHitKind::Minimize};
    if (inside(maximize_rect_, point)) return {ShellHitKind::Maximize};
    if (inside(close_rect_, point)) return {ShellHitKind::Close};
    if (inside(file_rect_, point)) return {ShellHitKind::FileMenu};
    for (const auto& item : tabs_) {
        if (inside(item.rect, point)) return {ShellHitKind::Tab, item.tab, SC_NONE, true};
    }
    if (inside(search_rect_, point)) return {ShellHitKind::Command, ShellTab::Home, SC_SEARCH, true};
    for (const auto& item : top_items_) {
        if (inside(item.rect, point) && item.enabled && item.command != SC_NONE)
            return {ShellHitKind::Command, active_tab_, item.command, true};
    }
    for (const auto& item : controls_) {
        if (inside(item.rect, point))
            return {ShellHitKind::Command, active_tab_, item.command, item.enabled};
    }
    return {};
}

bool Shell::title_bar_hit(POINT point) const {
    if (point.y < 0 || point.y >= px(kTitleHeight)) return false;
    return hit_test(point).kind == ShellHitKind::None;
}

void Shell::render(HDC dc) const {
    controls_.clear();
    tabs_.clear();
    groups_.clear();
    top_items_.clear();
    file_rect_ = {};
    search_rect_ = {};
    minimize_rect_ = {};
    maximize_rect_ = {};
    close_rect_ = {};

    RECT client{};
    if (!GetClientRect(hwnd_, &client)) return;
    const float width = static_cast<float>(client.right - client.left) * 96.0f /
                        static_cast<float>(dpi());
    const float height = static_cast<float>(client.bottom - client.top) * 96.0f /
                         static_cast<float>(dpi());
    const bool draw = dc != nullptr;

    HFONT ui = nullptr, bold = nullptr, small = nullptr, icon = nullptr;
    if (draw) {
        ui = CreateFontW(-px(12), 0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE,
                         DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
                         CLEARTYPE_QUALITY, DEFAULT_PITCH | FF_DONTCARE, L"Segoe UI");
        bold = CreateFontW(-px(12), 0, 0, 0, FW_SEMIBOLD, FALSE, FALSE, FALSE,
                           DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
                           CLEARTYPE_QUALITY, DEFAULT_PITCH | FF_DONTCARE, L"Segoe UI");
        small = CreateFontW(-px(10), 0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE,
                            DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
                            CLEARTYPE_QUALITY, DEFAULT_PITCH | FF_DONTCARE, L"Segoe UI");
        icon = CreateFontW(-px(17), 0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE,
                           DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
                           CLEARTYPE_QUALITY, DEFAULT_PITCH | FF_DONTCARE, L"Segoe UI Symbol");
        if (dc) {
            SetBkMode(dc, TRANSPARENT);
            SetTextColor(dc, kText);
        }
    }

    auto text = [&](RECT r, const std::wstring& value, COLORREF color = kText,
                    HFONT font = nullptr, UINT flags = DT_SINGLELINE | DT_VCENTER | DT_END_ELLIPSIS) {
        if (draw) draw_text(dc, r, value, color, font ? font : ui, flags);
    };
    auto fill = [&](RECT r, COLORREF color) { if (draw) fill_rect(dc, r, color); };
    auto frame = [&](RECT r, COLORREF color = kBorder) { if (draw) frame_rect(dc, r, color); };
    auto line = [&](float x1, float y1, float x2, float y2, COLORREF color = kBorder) {
        if (draw) draw_line(dc, px(x1), px(y1), px(x2), px(y2), color);
    };

    auto large = [&](float x, float y, float w, float h, const std::wstring& label,
                     const std::wstring& glyph, int command, bool enabled = true,
                     bool active = false) {
        RECT r = rect(x, y, w, h);
        controls_.push_back({r, command, enabled});
        if (!draw) return;
        if (active) {
            fill(r, kSelected);
            frame(r, kAccent);
        }
        const COLORREF color = enabled ? kText : kDisabled;
        text(rect(x + 4, y + 5, w - 8, 29), glyph, enabled ? kText : kDisabled, icon,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER);
        text(rect(x + 3, y + 36, w - 6, h - 39), label, color, small,
             DT_WORDBREAK | DT_CENTER | DT_VCENTER);
        if (command != SC_NONE && enabled)
            text(rect(x + w - 13, y + h - 13, 10, 10), L"⌄", kMuted, small,
                 DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    };

    auto small_button = [&](float x, float y, float w, float h, const std::wstring& label,
                            const std::wstring& glyph, int command, bool enabled = true,
                            bool active = false) {
        RECT r = rect(x, y, w, h);
        controls_.push_back({r, command, enabled});
        if (!draw) return;
        if (active) {
            fill(r, kSelected);
            frame(r, kAccent);
        }
        const COLORREF color = enabled ? kText : kDisabled;
        if (label.empty()) {
            text(r, glyph, enabled ? kText : kDisabled, icon,
                 DT_SINGLELINE | DT_CENTER | DT_VCENTER);
        } else {
            text(rect(x + 2, y + 2, 23, h - 4), glyph, enabled ? kText : kDisabled, icon,
                 DT_SINGLELINE | DT_CENTER | DT_VCENTER);
            text(rect(x + 25, y + 1, w - 27, h - 2), label, color, small,
                 DT_SINGLELINE | DT_VCENTER | DT_END_ELLIPSIS);
        }
    };

    auto combo = [&](float x, float y, float w, float h, const std::wstring& value,
                     int command, bool enabled = true) {
        RECT r = rect(x, y, w, h);
        controls_.push_back({r, command, enabled});
        if (!draw) return;
        fill(r, RGB(255, 255, 255));
        frame(r, enabled ? kBorder : RGB(225, 225, 225));
        text(rect(x + 5, y + 1, w - 20, h - 2), value, enabled ? kText : kDisabled, small);
        text(rect(x + w - 17, y + 1, 14, h - 2), L"⌄", enabled ? kMuted : kDisabled, small,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    };

    auto style_card = [&](float x, float y, float w, float h, const std::wstring& title,
                          const std::wstring& subtitle, int command, bool active = false) {
        RECT r = rect(x, y, w, h);
        controls_.push_back({r, command, true});
        if (!draw) return;
        fill(r, RGB(255, 255, 255));
        frame(r, active ? kAccent : kBorder);
        text(rect(x + 5, y + 5, w - 10, 25), L"АаБбВв", kText, ui,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER);
        text(rect(x + 4, y + 34, w - 8, h - 36), title, kText, small,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER | DT_END_ELLIPSIS);
        if (!subtitle.empty())
            text(rect(x + 4, y + h - 15, w - 8, 12), subtitle, kMuted, small,
                 DT_SINGLELINE | DT_CENTER | DT_VCENTER | DT_END_ELLIPSIS);
    };

    auto group = [&](float x, float w, const std::wstring& label) {
        RECT r = rect(x, kGroupTop, w, 96);
        groups_.push_back({label, r});
        if (!draw) return;
        line(x + w, kGroupTop + 2, x + w, 153);
        text(rect(x + 2, kGroupLabelTop, w - 4, 14), label, kMuted, small,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER | DT_END_ELLIPSIS);
    };

    auto top_button = [&](float x, float y, float w, const std::wstring& label,
                          const std::wstring& glyph, int command, bool enabled = true,
                          bool primary = false) {
        RECT r = rect(x, y, w, 27);
        top_items_.push_back({r, command, enabled});
        if (!draw) return;
        if (primary && enabled) {
            fill(r, kAccent);
            text(r, label, RGB(255, 255, 255), ui,
                 DT_SINGLELINE | DT_CENTER | DT_VCENTER | DT_END_ELLIPSIS);
        } else {
            frame(r, enabled ? kBorder : RGB(225, 225, 225));
            const COLORREF color = enabled ? kText : kDisabled;
            text(rect(x + 4, y + 1, 18, 25), glyph, color, icon,
                 DT_SINGLELINE | DT_CENTER | DT_VCENTER);
            text(rect(x + 22, y + 1, w - 25, 25), label, color, small);
        }
    };

    auto window_button = [&](float x, const std::wstring& glyph, RECT& stored,
                             bool close = false) {
        RECT r = rect(x, 0, 46, kTitleHeight);
        stored = r;
        if (!draw) return;
        // The close glyph remains readable without relying on a hover state.
        text(r, glyph, kText, ui, DT_SINGLELINE | DT_CENTER | DT_VCENTER);
        (void)close;
    };

    // Title bar and tab strip share the same light background in the references.
    if (draw) {
        fill(rect(0, 0, width, kTitleHeight), kChrome);
        fill(rect(0, kTitleHeight, width, kTabsHeight), kChrome);
        if (!collapsed_) {
            fill(rect(0, kRibbonTop, width, kRibbonHeight), kRibbon);
            for (int i = 0; i < 6; ++i) {
                const COLORREF shade = RGB(245 - i, 245 - i, 245 - i);
                RECT shadow = rect(0, kRibbonBottom + static_cast<float>(i), width, 1);
                fill_rect(dc, shadow, shade);
            }
        }
    }

    // Word mark and quick-access glyphs.
    if (draw) {
        RECT mark = rect(12, 8, 20, 20);
        fill(mark, kAccent);
        text(mark, L"W", RGB(255, 255, 255), bold,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER);
        text(rect(40, 7, 22, 22), L"💾", kMuted, icon,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER);
        text(rect(63, 7, 22, 22), L"↶", kMuted, icon,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER);
        text(rect(86, 7, 22, 22), L"↷", kMuted, icon,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    }
    text(rect(112, 7, 180, 22), document_name_, kText, ui);
    if (draw) text(rect(298, 8, 18, 20), L"♧", RGB(16, 124, 65), icon,
                    DT_SINGLELINE | DT_CENTER | DT_VCENTER);

    const float search_width = std::min(450.0f, std::max(220.0f, width * 0.30f));
    const float search_x = (width - search_width) / 2.0f;
    search_rect_ = rect(search_x, 6, search_width, 26);
    if (draw) {
        fill(search_rect_, RGB(250, 250, 250));
        frame(search_rect_, kBorder);
        text(rect(search_x + 28, 7, search_width - 34, 24),
             L"Поиск инструментов, справки и другого (ALT + /)", kMuted, small);
        text(rect(search_x + 7, 8, 16, 20), L"⌕", kMuted, icon,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    }

    // Window controls are real Win32 commands, not browser chrome.
    const float close_x = width - 46.0f;
    window_button(close_x, L"✕", close_rect_, true);
    window_button(close_x - 46.0f, L"□", maximize_rect_);
    window_button(close_x - 92.0f, L"−", minimize_rect_);
    if (width > 760.0f) {
        text(rect(close_x - 250, 8, 42, 20), L"⚙", kMuted, icon,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER);
        text(rect(close_x - 205, 8, 48, 20), L"1M", kText, small,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    }
    if (width > 1100.0f) {
        text(rect(close_x - 405, 8, 155, 20), L"◇ Покупка Microsoft 365", kMuted, small,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    }

    // File and the seven reference tabs.
    file_rect_ = rect(8, kTitleHeight, 48, kTabsHeight);
    text(file_rect_, L"Файл", kText, ui, DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    const ShellTab order[] = {ShellTab::Home, ShellTab::Insert, ShellTab::Layout,
                              ShellTab::References, ShellTab::Review, ShellTab::View,
                              ShellTab::Help};
    const float tab_widths[] = {72, 72, 62, 70, 122, 48, 70};
    float tab_x = 60.0f;
    for (size_t i = 0; i < 7; ++i) {
        RECT r = rect(tab_x, kTitleHeight, tab_widths[i], kTabsHeight);
        tabs_.push_back({order[i], r});
        if (draw) {
            if (order[i] == active_tab_) {
                fill(r, kRibbon);
                RECT underline = rect(tab_x + 8, kTitleHeight + kTabsHeight - 2,
                                      tab_widths[i] - 16, 2);
                fill(underline, kAccent);
            }
            text(r, tab_label(order[i]), order[i] == active_tab_ ? kAccent : kText,
                 order[i] == active_tab_ ? bold : ui,
                 DT_SINGLELINE | DT_CENTER | DT_VCENTER);
        }
        tab_x += tab_widths[i];
    }

    if (width > 1050.0f) {
        const float right = width - 46.0f;
        top_button(right - 105, 43, 100, L"Поделиться", L"↗", SC_NONE, false, true);
        top_button(right - 225, 43, 112, L"Редактирование", L"✎", SC_TAB_HOME, true);
        top_button(right - 325, 43, 92, L"Встреча", L"♧", SC_NONE, false);
        top_button(right - 420, 43, 88, L"Примечания", L"▢", SC_TAB_REVIEW, true);
    }

    if (collapsed_) {
        // A small expand affordance remains available when the ribbon is hidden.
        small_button(8, 78, 28, 28, L"", L"⌃", SC_TOGGLE_RIBBON, true);
        if (draw) {
            if (ui) DeleteObject(ui);
            if (bold) DeleteObject(bold);
            if (small) DeleteObject(small);
            if (icon) DeleteObject(icon);
        }
        return;
    }

    // Ribbon groups. Coordinates are DIPs at the reference 96-DPI scale.
    if (active_tab_ == ShellTab::Home) {
        group(4, 150, L"Буфер обмена");
        large(8, 78, 58, 72, L"Вставить", L"▣", SC_PASTE);
        small_button(70, 80, 76, 22, L"Вырезать", L"✂", SC_CUT);
        small_button(70, 106, 76, 22, L"Копировать", L"⧉", SC_COPY);
        small_button(70, 132, 76, 22, L"Формат по образцу", L"⌁", SC_NONE, false);

        group(158, 360, L"Шрифт");
        combo(164, 80, 142, 26, L"Aptos (основной)", SC_FONT_FAMILY);
        combo(310, 80, 48, 26, L"12", SC_FONT_SIZE);
        small_button(364, 80, 25, 26, L"", L"A↑", SC_GROW_FONT);
        small_button(391, 80, 25, 26, L"", L"A↓", SC_SHRINK_FONT);
        small_button(418, 80, 25, 26, L"", L"Aa", SC_NONE, false);
        small_button(445, 80, 25, 26, L"", L"⌫", SC_CLEAR_FORMAT);
        small_button(474, 80, 25, 26, L"", L"A", SC_NONE, false);
        small_button(164, 112, 25, 26, L"", L"B", SC_BOLD);
        small_button(191, 112, 25, 26, L"", L"I", SC_ITALIC);
        small_button(218, 112, 25, 26, L"", L"U", SC_UNDERLINE);
        small_button(245, 112, 25, 26, L"", L"S", SC_STRIKE);
        small_button(272, 112, 25, 26, L"", L"X₂", SC_SUBSCRIPT);
        small_button(299, 112, 25, 26, L"", L"X²", SC_SUPERSCRIPT);
        small_button(326, 112, 25, 26, L"", L"A✦", SC_NONE, false);
        small_button(353, 112, 25, 26, L"", L"A▰", SC_NONE, false);
        small_button(380, 112, 25, 26, L"", L"A", SC_NONE, false);
        small_button(407, 112, 25, 26, L"", L"¶", SC_NONE, false);

        group(522, 300, L"Абзац");
        small_button(528, 80, 27, 26, L"", L"•", SC_NONE, false);
        small_button(557, 80, 27, 26, L"", L"1.", SC_NONE, false);
        small_button(586, 80, 27, 26, L"", L"≡", SC_NONE, false);
        small_button(615, 80, 27, 26, L"", L"↤", SC_NONE, false);
        small_button(644, 80, 27, 26, L"", L"↦", SC_NONE, false);
        small_button(673, 80, 27, 26, L"", L"¶", SC_NONE, false);
        small_button(702, 80, 27, 26, L"", L"≡", SC_NONE, false);
        small_button(528, 112, 27, 26, L"", L"≡", SC_ALIGN_LEFT);
        small_button(557, 112, 27, 26, L"", L"≡", SC_ALIGN_CENTER);
        small_button(586, 112, 27, 26, L"", L"≡", SC_ALIGN_RIGHT);
        small_button(615, 112, 27, 26, L"", L"≡", SC_ALIGN_JUSTIFY);
        small_button(644, 112, 27, 26, L"", L"↕", SC_LINE_SPACING);
        small_button(673, 112, 27, 26, L"", L"▰", SC_NONE, false);
        small_button(702, 112, 27, 26, L"", L"▯", SC_NONE, false);

        group(826, 360, L"Стили");
        style_card(832, 80, 105, 66, L"Обычный", L"Aptos, 12", SC_STYLE_NORMAL, true);
        style_card(943, 80, 105, 66, L"Без интервалов", L"Aptos, 12", SC_STYLE_NO_SPACING);
        style_card(1054, 80, 105, 66, L"Заголовок 1", L"Aptos Display, 16", SC_STYLE_HEADING1);

        group(1190, 180, L"Редактирование");
        small_button(1196, 80, 164, 22, L"Найти", L"⌕", SC_NONE, false);
        small_button(1196, 106, 164, 22, L"Заменить", L"⇄", SC_NONE, false);
        small_button(1196, 132, 164, 22, L"Выделить", L"↖", SC_SELECT_ALL);

        group(1374, 120, L"Голос");
        large(1380, 78, 106, 72, L"Диктовать", L"♙", SC_NONE, false);
        group(1498, 150, L"Проверка правописания");
        large(1504, 78, 136, 72, L"Редактор", L"✎", SC_NONE, false);
        group(1652, 130, L"Настройки");
        large(1658, 78, 116, 72, L"Настройки", L"⚙", SC_NONE, false);
    } else if (active_tab_ == ShellTab::Insert) {
        group(4, 150, L"Страницы");
        large(8, 78, 66, 72, L"Разрыв\nстраницы", L"▤", SC_NONE, false);
        large(78, 78, 66, 72, L"Пустая\nстраница", L"▤", SC_NONE, false);
        group(158, 100, L"Таблицы");
        large(164, 78, 86, 72, L"Таблица", L"▦", SC_NONE, false);
        group(262, 190, L"Иллюстрации");
        large(268, 78, 86, 72, L"Рисунки", L"▧", SC_NONE, false);
        large(358, 78, 86, 72, L"Фигуры", L"◯", SC_NONE, false);
        group(456, 130, L"Ссылки");
        large(462, 78, 56, 72, L"Ссылка", L"↗", SC_NONE, false);
        large(522, 78, 56, 72, L"Закладка", L"▮", SC_NONE, false);
        group(590, 150, L"Оглавление");
        large(596, 78, 136, 72, L"Оглавление", L"☰", SC_NONE, false);
        group(744, 150, L"Закладки");
        large(750, 78, 136, 72, L"Закладки", L"▮", SC_NONE, false);
        group(898, 170, L"Колонтитулы");
        large(904, 78, 76, 72, L"Верхний\nколонтитул", L"▤", SC_NONE, false);
        large(984, 78, 76, 72, L"Номер\nстраниц", L"#", SC_NONE, false);
        group(1072, 170, L"Текст");
        large(1078, 78, 76, 72, L"Дата и\nвремя", L"◷", SC_INSERT_DATE);
        large(1158, 78, 76, 72, L"Символ", L"©", SC_INSERT_SYMBOL);
        group(1246, 150, L"Примечания");
        large(1252, 78, 136, 72, L"Создать\nпримечание", L"▢", SC_NONE, false);
    } else if (active_tab_ == ShellTab::Layout) {
        group(4, 430, L"Параметры страницы");
        large(8, 78, 66, 72, L"Поля", L"▤", SC_MARGINS);
        large(78, 78, 66, 72, L"Ориентация", L"▥", SC_ORIENTATION);
        large(148, 78, 66, 72, L"Размер", L"▣", SC_PAGE_SIZE);
        large(218, 78, 66, 72, L"Столбцы", L"▥", SC_COLUMNS);
        large(288, 78, 66, 72, L"Разрывы", L"↔", SC_NONE, false);
        large(358, 78, 66, 72, L"Нумерация\nстрок", L"123", SC_NONE, false);
        group(438, 300, L"Абзац");
        text(rect(444, 80, 70, 20), L"Отступ", kText, small);
        combo(444, 104, 82, 25, L"0 см", SC_NONE, false);
        combo(444, 134, 82, 25, L"0 см", SC_NONE, false);
        text(rect(536, 80, 70, 20), L"Интервал", kText, small);
        combo(536, 104, 82, 25, L"0 пт", SC_SPACE_BEFORE);
        combo(536, 134, 82, 25, L"8 пт", SC_SPACE_AFTER);
        small_button(630, 104, 92, 25, L"1,15", L"↕", SC_LINE_SPACING);
        group(742, 180, L"Фон страницы");
        large(748, 78, 76, 72, L"Границы\nстраницы", L"▯", SC_NONE, false);
        large(828, 78, 86, 72, L"Цвет\nстраницы", L"▰", SC_NONE, false);
    } else if (active_tab_ == ShellTab::References) {
        group(4, 170, L"Оглавление");
        large(8, 78, 154, 72, L"Вставить\nоглавление", L"☰", SC_NONE, false);
        small_button(18, 106, 134, 22, L"Обновить оглавление", L"↻", SC_NONE, false);
        small_button(18, 132, 134, 22, L"Удалить оглавление", L"⌫", SC_NONE, false);
        group(178, 230, L"Сноски");
        large(184, 78, 100, 72, L"Вставить\nсноску", L"A₁", SC_NONE, false);
        small_button(290, 82, 110, 22, L"Вставить концевую сноску", L"A₁", SC_NONE, false);
        small_button(290, 108, 110, 22, L"Показать сноски", L"▤", SC_NONE, false);
        small_button(290, 134, 110, 22, L"Показать концевые сноски", L"▤", SC_NONE, false);
        group(420, 220, L"Ссылка и список литературы");
        large(426, 78, 208, 72, L"Ссылки", L"▤", SC_NONE, false);
    } else if (active_tab_ == ShellTab::Review) {
        group(4, 390, L"Проверка правописания");
        large(8, 78, 120, 72, L"Редактор", L"✎", SC_NONE, false);
        large(132, 78, 120, 72, L"Правописание", L"ABC", SC_NONE, false);
        large(256, 78, 130, 72, L"Статистика", L"≡", SC_WORD_COUNT);
        group(398, 170, L"Специальные возможности");
        large(404, 78, 156, 72, L"Проверка\nчитаемости", L"◉", SC_NONE, false);
        group(572, 170, L"Перевод");
        large(578, 78, 156, 72, L"Перевод", L"文", SC_NONE, false);
        group(746, 300, L"Примечания");
        large(752, 78, 136, 72, L"Создать\nпримечание", L"▢", SC_NONE, false);
        small_button(894, 82, 140, 22, L"Предыдущее", L"‹", SC_NONE, false);
        small_button(894, 108, 140, 22, L"Следующее", L"›", SC_NONE, false);
        small_button(894, 134, 140, 22, L"Удалить", L"⌫", SC_NONE, false);
        large(1038, 78, 100, 72, L"Показать\nпримечания", L"▢", SC_NONE, false);
        group(1146, 250, L"Разметка");
        combo(1152, 82, 104, 25, L"Фильтр", SC_NONE, false);
        combo(1264, 82, 124, 25, L"Все исправления", SC_NONE, false);
        combo(1152, 116, 236, 25, L"Отключено", SC_NONE, false);
        group(1400, 250, L"Отслеживание");
        large(1406, 78, 116, 72, L"Режим\nисправлений", L"✎", SC_TRACK_CHANGES,
              true, true);
        small_button(1528, 82, 106, 22, L"Принять", L"✓", SC_ACCEPT_REVISION);
        small_button(1528, 108, 106, 22, L"Отклонить", L"×", SC_REJECT_REVISION);
        group(1654, 250, L"Исправления");
        small_button(1660, 82, 230, 22, L"Принять все", L"✓", SC_NONE, false);
        small_button(1660, 108, 230, 22, L"Отклонить все", L"×", SC_NONE, false);
        small_button(1660, 134, 230, 22, L"Пометить все как прочтенные", L"✓", SC_NONE, false);
    } else if (active_tab_ == ShellTab::View) {
        group(4, 300, L"Представления документа");
        large(8, 78, 138, 72, L"Отдельные\nстраницы", L"▤", SC_ZOOM_ONE_PAGE, true, true);
        large(150, 78, 146, 72, L"Иммерсивное средство\nчтения", L"▤", SC_ZOOM_PAGE_WIDTH);
        group(308, 170, L"Масштаб");
        combo(314, 82, 74, 25, L"100%", SC_ZOOM_100);
        small_button(394, 82, 76, 25, L"100%", L"⌕", SC_ZOOM_100);
        group(482, 300, L"Показать");
        small_button(488, 82, 136, 22, L"Линейка", L"▤", SC_NONE, false);
        small_button(488, 108, 136, 22, L"Навигация", L"▤", SC_NONE, false);
        small_button(488, 134, 136, 22, L"Колонтитулы", L"▤", SC_NONE, false);
        small_button(634, 82, 136, 22, L"Сетка", L"▦", SC_NONE, false);
        small_button(634, 108, 136, 22, L"Концевые сноски", L"A₁", SC_NONE, false);
    } else if (active_tab_ == ShellTab::Help) {
        group(4, 430, L"Справка");
        large(8, 78, 78, 72, L"Справка", L"?", SC_HELP);
        large(90, 78, 78, 72, L"Обратиться в службу\nподдержки", L"♧", SC_NONE, false);
        large(172, 78, 78, 72, L"Отзывы и\nпредложения", L"♧", SC_NONE, false);
        large(254, 78, 78, 72, L"Специальные\nвозможности", L"♧", SC_NONE, false);
        large(336, 78, 78, 72, L"Новые\nвозможности", L"✦", SC_NONE, false);
    }

    // Floating zoom toolbar, as in the Word for web reference screenshots.
    if (draw) {
        RECT bar = rect(width - 250, height - 48, 238, 38);
        fill(bar, RGB(255, 255, 255));
        frame(bar, kBorder);
        RECT left_icon = rect(8, height - 48, 28, 28);
        fill(left_icon, RGB(255, 255, 255));
        frame(left_icon, kBorder);
        text(left_icon, L"▤", kMuted, icon, DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    }
    small_button(width - 242, height - 42, 28, 28, L"", L"−", SC_ZOOM_OUT);
    small_button(width - 70, height - 42, 28, 28, L"", L"+", SC_ZOOM_IN);
    small_button(width - 138, height - 42, 62, 28, L"100%", L"", SC_ZOOM_100);
    if (draw) {
        line(width - 208, height - 24, width - 82, height - 24, kBorder);
        text(rect(width - 42, height - 42, 24, 28), L"×", kMuted, ui,
             DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    }

    if (draw) {
        if (ui) DeleteObject(ui);
        if (bold) DeleteObject(bold);
        if (small) DeleteObject(small);
        if (icon) DeleteObject(icon);
    }
}

} // namespace aw::desktop

#endif // _WIN32
