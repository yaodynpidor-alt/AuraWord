#include "shell.hpp"

#ifdef _WIN32

#include <algorithm>
#include <cmath>
#include <initializer_list>
#include <string>
#include <vector>

namespace aw::desktop {
namespace {

constexpr float kTitleHeight = 36.0f;
constexpr float kTabsHeight = 34.0f;
constexpr float kRibbonTop = kTitleHeight + kTabsHeight;
constexpr float kRibbonMinHeight = 100.0f;
constexpr float kRulerHeight = 24.0f;
constexpr float kStatusHeight = 26.0f;
constexpr float kVerticalRulerWidth = 24.0f;

enum class SpecKind { Large, Small, Combo, Style };
struct Spec {
    int command = SC_NONE;
    std::wstring label;
    SpecKind kind = SpecKind::Small;
    float width = 0.0f;
    bool enabled = true;
};
struct GroupSpec {
    std::wstring label;
    std::vector<Spec> controls;
};
struct GroupSize { float width = 0.0f; float height = 0.0f; };

COLORREF chrome_color(bool dark) { return dark ? RGB(43, 43, 43) : RGB(245, 245, 245); }
COLORREF ribbon_color(bool dark) { return dark ? RGB(43, 43, 43) : RGB(255, 255, 255); }
COLORREF text_color(bool dark) { return dark ? RGB(240, 240, 240) : RGB(32, 32, 32); }
COLORREF muted_color(bool dark) { return dark ? RGB(190, 190, 190) : RGB(96, 94, 92); }
COLORREF border_color(bool dark) { return dark ? RGB(90, 90, 90) : RGB(209, 209, 209); }
COLORREF hover_color(bool dark) { return dark ? RGB(62, 62, 62) : RGB(232, 242, 252); }
constexpr COLORREF kAccent = RGB(24, 90, 189);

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
    if (!dc || value.empty() || !font) return;
    HGDIOBJ old_font = SelectObject(dc, font);
    SetBkMode(dc, TRANSPARENT);
    SetTextColor(dc, color);
    DrawTextW(dc, value.c_str(), static_cast<int>(value.size()), &r, flags);
    SelectObject(dc, old_font);
}

bool inside(const RECT& r, POINT p) {
    return r.left <= p.x && p.x < r.right && r.top <= p.y && p.y < r.bottom;
}

std::wstring tab_label(ShellTab tab) {
    switch (tab) {
        case ShellTab::Home: return L"Главная";
        case ShellTab::Insert: return L"Вставка";
        case ShellTab::Draw: return L"Рисование";
        case ShellTab::Design: return L"Конструктор";
        case ShellTab::Layout: return L"Макет";
        case ShellTab::References: return L"Ссылки";
        case ShellTab::Mailings: return L"Рассылки";
        case ShellTab::Review: return L"Рецензирование";
        case ShellTab::View: return L"Вид";
        case ShellTab::Help: return L"Справка";
    }
    return L"";
}

std::wstring command_label(int command) {
    switch (command) {
        case SC_NEW: return L"Создать";
        case SC_OPEN: return L"Открыть";
        case SC_SAVE: return L"Сохранить";
        case SC_SAVE_AS: return L"Сохранить как";
        case SC_UNDO: return L"Отменить";
        case SC_REDO: return L"Повторить";
        case SC_CUT: return L"Вырезать";
        case SC_COPY: return L"Копировать";
        case SC_PASTE: return L"Вставить";
        case SC_SELECT_ALL: return L"Выделить все";
        case SC_BOLD: return L"Жирный";
        case SC_ITALIC: return L"Курсив";
        case SC_UNDERLINE: return L"Подчёркнутый";
        case SC_STRIKE: return L"Зачёркнутый";
        case SC_SUBSCRIPT: return L"Нижний индекс";
        case SC_SUPERSCRIPT: return L"Верхний индекс";
        case SC_FONT_FAMILY: return L"Шрифт";
        case SC_FONT_SIZE: return L"Размер";
        case SC_GROW_FONT: return L"Увеличить";
        case SC_SHRINK_FONT: return L"Уменьшить";
        case SC_CLEAR_FORMAT: return L"Очистить формат";
        case SC_ALIGN_LEFT: return L"По левому краю";
        case SC_ALIGN_CENTER: return L"По центру";
        case SC_ALIGN_RIGHT: return L"По правому краю";
        case SC_ALIGN_JUSTIFY: return L"По ширине";
        case SC_LINE_SPACING: return L"Интервал";
        case SC_SPACE_BEFORE: return L"Перед";
        case SC_SPACE_AFTER: return L"После";
        case SC_STYLE_NORMAL: return L"Обычный";
        case SC_STYLE_NO_SPACING: return L"Без интервалов";
        case SC_STYLE_HEADING1: return L"Заголовок 1";
        case SC_STYLE_HEADING2: return L"Заголовок 2";
        case SC_INSERT_DATE: return L"Дата и время";
        case SC_INSERT_SYMBOL: return L"Символ";
        case SC_MARGINS: return L"Поля";
        case SC_ORIENTATION: return L"Ориентация";
        case SC_PAGE_SIZE: return L"Размер";
        case SC_COLUMNS: return L"Столбцы";
        case SC_TRACK_CHANGES: return L"Исправления";
        case SC_ACCEPT_REVISION: return L"Принять";
        case SC_REJECT_REVISION: return L"Отклонить";
        case SC_ZOOM_IN: return L"Увеличить";
        case SC_ZOOM_OUT: return L"Уменьшить";
        case SC_ZOOM_100: return L"100%";
        case SC_ZOOM_ONE_PAGE: return L"Одна страница";
        case SC_ZOOM_PAGE_WIDTH: return L"По ширине";
        case SC_WORD_COUNT: return L"Статистика";
        case SC_HELP: return L"Справка";
        case SC_ABOUT: return L"О программе";
        case SC_TOGGLE_RIBBON: return L"Развернуть ленту";
        case SC_TOGGLE_RULER: return L"Линейка";
        default: return L"";
    }
}

float spec_width(const Spec& spec, bool compact) {
    if (compact) return 28.0f;
    if (spec.kind == SpecKind::Combo) return spec.width > 0.0f ? spec.width : 110.0f;
    if (spec.kind == SpecKind::Style) return 92.0f;
    if (spec.kind == SpecKind::Large) return 64.0f;
    if (spec.label.empty()) return 28.0f;
    return std::max(64.0f, static_cast<float>(spec.label.size()) * 6.0f + 20.0f);
}

std::vector<std::vector<Spec>> pack_rows(const std::vector<Spec>& specs, float max_width,
                                         bool compact) {
    std::vector<std::vector<Spec>> rows;
    if (specs.empty()) return rows;
    if (compact) {
        for (size_t i = 0; i < specs.size(); i += 6) {
            const size_t end = std::min(i + 6, specs.size());
            rows.emplace_back(specs.begin() + static_cast<std::ptrdiff_t>(i),
                              specs.begin() + static_cast<std::ptrdiff_t>(end));
        }
        return rows;
    }
    std::vector<Spec> row;
    float width = 0.0f;
    for (const auto& spec : specs) {
        const float w = spec_width(spec, false);
        if (!row.empty() && width + w > max_width) {
            rows.push_back(std::move(row));
            row.clear();
            width = 0.0f;
        }
        row.push_back(spec);
        width += w;
    }
    if (!row.empty()) rows.push_back(std::move(row));
    return rows;
}

std::vector<GroupSpec> ribbon_specs(ShellTab tab) {
    using K = SpecKind;
    switch (tab) {
        case ShellTab::Home:
            return {
                {L"Буфер обмена", {
                    {SC_PASTE, L"Вставить", K::Large}, {SC_CUT, L"", K::Small},
                    {SC_COPY, L"", K::Small}, {SC_SELECT_ALL, L"", K::Small}}},
                {L"Шрифт", {
                    {SC_FONT_FAMILY, L"Aptos", K::Combo, 132.0f},
                    {SC_FONT_SIZE, L"12", K::Combo, 48.0f},
                    {SC_GROW_FONT, L"", K::Small}, {SC_SHRINK_FONT, L"", K::Small},
                    {SC_BOLD, L"", K::Small}, {SC_ITALIC, L"", K::Small},
                    {SC_UNDERLINE, L"", K::Small}, {SC_STRIKE, L"", K::Small},
                    {SC_SUPERSCRIPT, L"", K::Small}, {SC_SUBSCRIPT, L"", K::Small}}},
                {L"Абзац", {
                    {SC_ALIGN_LEFT, L"", K::Small}, {SC_ALIGN_CENTER, L"", K::Small},
                    {SC_ALIGN_RIGHT, L"", K::Small}, {SC_ALIGN_JUSTIFY, L"", K::Small},
                    {SC_LINE_SPACING, L"1,15", K::Combo, 72.0f},
                    {SC_SPACE_BEFORE, L"0 пт", K::Combo, 72.0f},
                    {SC_SPACE_AFTER, L"8 пт", K::Combo, 72.0f}}},
                {L"Стили", {
                    {SC_STYLE_NORMAL, L"Обычный", K::Style},
                    {SC_STYLE_NO_SPACING, L"Без интервалов", K::Style},
                    {SC_STYLE_HEADING1, L"Заголовок 1", K::Style},
                    {SC_STYLE_HEADING2, L"Заголовок 2", K::Style}}},
                {L"Редактирование", {{SC_WORD_COUNT, L"Статистика", K::Large}}},
            };
        case ShellTab::Insert:
            return {
                {L"Текст", {
                    {SC_INSERT_DATE, L"Дата и\nвремя", K::Large},
                    {SC_INSERT_SYMBOL, L"Символ", K::Large}}},
            };
        case ShellTab::Layout:
            return {
                {L"Параметры страницы", {
                    {SC_MARGINS, L"Поля", K::Large},
                    {SC_ORIENTATION, L"Ориентация", K::Large},
                    {SC_PAGE_SIZE, L"Размер", K::Large}}},
                {L"Абзац", {
                    {SC_LINE_SPACING, L"1,15", K::Combo, 82.0f},
                    {SC_SPACE_BEFORE, L"0 пт", K::Combo, 82.0f},
                    {SC_SPACE_AFTER, L"8 пт", K::Combo, 82.0f}}},
            };
        case ShellTab::Review:
            return {
                {L"Проверка", {{SC_WORD_COUNT, L"Статистика", K::Large}}},
                {L"Отслеживание", {
                    {SC_TRACK_CHANGES, L"Исправления", K::Large},
                    {SC_ACCEPT_REVISION, L"Принять", K::Large},
                    {SC_REJECT_REVISION, L"Отклонить", K::Large}}},
            };
        case ShellTab::View:
            return {
                {L"Масштаб", {
                    {SC_ZOOM_OUT, L"", K::Small}, {SC_ZOOM_100, L"100%", K::Combo, 64.0f},
                    {SC_ZOOM_IN, L"", K::Small}, {SC_ZOOM_ONE_PAGE, L"Одна страница", K::Large},
                    {SC_ZOOM_PAGE_WIDTH, L"По ширине", K::Large}}},
                {L"Показать", {
                    {SC_TOGGLE_RULER, L"Линейка", K::Large},
                    {SC_TOGGLE_RIBBON, L"Лента", K::Large}}},
            };
        case ShellTab::Help:
            return {
                {L"Справка", {
                    {SC_HELP, L"Справка", K::Large}, {SC_ABOUT, L"О программе", K::Large}}},
            };
        case ShellTab::Draw:
        case ShellTab::Design:
        case ShellTab::References:
        case ShellTab::Mailings:
            return {}; // Explicit empty state; no fake commands are painted.
    }
    return {};
}

void draw_command_icon(HDC dc, int command, RECT r, COLORREF color, HFONT ui, HFONT bold) {
    if (!dc) return;
    const int cx = (r.left + r.right) / 2;
    const int cy = (r.top + r.bottom) / 2;
    auto text = [&](const std::wstring& value, HFONT font = nullptr) {
        draw_text(dc, r, value, color, font ? font : ui, DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    };
    auto line = [&](int x1, int y1, int x2, int y2) { draw_line(dc, x1, y1, x2, y2, color); };
    switch (command) {
        case SC_BOLD: text(L"B", bold); break;
        case SC_ITALIC: text(L"I", ui); break;
        case SC_UNDERLINE: text(L"U", ui); line(r.left + 5, r.bottom - 4, r.right - 5, r.bottom - 4); break;
        case SC_STRIKE: text(L"S", ui); line(r.left + 4, cy, r.right - 4, cy); break;
        case SC_SUBSCRIPT: text(L"X₂"); break;
        case SC_SUPERSCRIPT: text(L"X²"); break;
        case SC_FONT_FAMILY: case SC_FONT_SIZE: case SC_GROW_FONT: case SC_SHRINK_FONT:
            text(L"A"); break;
        case SC_ALIGN_LEFT: case SC_ALIGN_CENTER: case SC_ALIGN_RIGHT: case SC_ALIGN_JUSTIFY: {
            const int widths[] = {18, 13, 18, 18};
            const int index = command == SC_ALIGN_LEFT ? 0 : command == SC_ALIGN_CENTER ? 1 :
                              command == SC_ALIGN_RIGHT ? 2 : 3;
            for (int i = 0; i < 4; ++i) {
                const int w = i == 3 && index == 3 ? 18 : widths[index];
                const int x = index == 1 ? cx - w / 2 : index == 2 ? r.right - 4 - w : r.left + 4;
                line(x, r.top + 5 + i * 4, x + w, r.top + 5 + i * 4);
            }
            break;
        }
        case SC_CUT:
            line(r.left + 5, r.top + 5, r.right - 5, r.bottom - 5);
            line(r.left + 5, r.bottom - 5, r.right - 5, r.top + 5);
            break;
        case SC_COPY:
            frame_rect(dc, RECT{r.left + 4, r.top + 4, r.right - 7, r.bottom - 7}, color);
            frame_rect(dc, RECT{r.left + 8, r.top + 8, r.right - 3, r.bottom - 3}, color);
            break;
        case SC_PASTE:
            frame_rect(dc, RECT{r.left + 5, r.top + 5, r.right - 5, r.bottom - 4}, color);
            line(r.left + 8, r.top + 10, r.right - 8, r.top + 10);
            line(r.left + 8, r.top + 14, r.right - 8, r.top + 14);
            break;
        case SC_SAVE:
            frame_rect(dc, RECT{r.left + 4, r.top + 4, r.right - 4, r.bottom - 4}, color);
            line(r.left + 8, r.top + 8, r.right - 8, r.top + 8);
            break;
        case SC_UNDO: case SC_REDO: {
            const int direction = command == SC_UNDO ? -1 : 1;
            line(cx - direction * 7, cy - 5, cx + direction * 6, cy - 5);
            line(cx - direction * 7, cy - 5, cx - direction * 7, cy + 5);
            line(cx - direction * 7, cy + 5, cx + direction * 6, cy + 5);
            break;
        }
        case SC_INSERT_DATE:
            frame_rect(dc, RECT{r.left + 4, r.top + 5, r.right - 4, r.bottom - 4}, color);
            line(r.left + 4, r.top + 10, r.right - 4, r.top + 10);
            break;
        case SC_INSERT_SYMBOL: text(L"Ω"); break;
        case SC_MARGINS: case SC_ORIENTATION: case SC_PAGE_SIZE:
            frame_rect(dc, RECT{r.left + 6, r.top + 3, r.right - 6, r.bottom - 3}, color);
            line(r.left + 9, r.top + 7, r.right - 9, r.top + 7);
            break;
        case SC_ACCEPT_REVISION:
            line(r.left + 5, cy, cx - 2, r.bottom - 6);
            line(cx - 2, r.bottom - 6, r.right - 4, r.top + 5);
            break;
        case SC_REJECT_REVISION:
            line(r.left + 5, r.top + 5, r.right - 5, r.bottom - 5);
            line(r.left + 5, r.bottom - 5, r.right - 5, r.top + 5);
            break;
        case SC_TRACK_CHANGES:
            line(r.left + 5, r.bottom - 5, r.right - 5, r.top + 5);
            line(r.left + 5, r.bottom - 5, r.left + 10, r.bottom - 5);
            break;
        case SC_ZOOM_IN: case SC_ZOOM_OUT: case SC_ZOOM_100: case SC_ZOOM_ONE_PAGE:
        case SC_ZOOM_PAGE_WIDTH:
            text(command == SC_ZOOM_100 ? L"100%" : L"⌕"); break;
        case SC_WORD_COUNT:
            for (int i = 0; i < 3; ++i) line(r.left + 5, r.top + 6 + i * 5, r.right - 5 - i * 3, r.top + 6 + i * 5);
            break;
        case SC_HELP: text(L"?", bold); break;
        case SC_ABOUT: text(L"i", bold); break;
        case SC_TOGGLE_RULER:
            frame_rect(dc, RECT{r.left + 3, r.top + 7, r.right - 3, r.bottom - 7}, color);
            for (int x = r.left + 7; x < r.right - 4; x += 5) line(x, r.top + 8, x, r.top + 12);
            break;
        case SC_TOGGLE_RIBBON: text(L"⌃"); break;
        default: frame_rect(dc, RECT{r.left + 6, r.top + 6, r.right - 6, r.bottom - 6}, color); break;
    }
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

void Shell::set_active_tab(ShellTab tab) {
    if (active_tab_ == tab) return;
    active_tab_ = tab;
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void Shell::toggle_collapsed() {
    collapsed_ = !collapsed_;
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void Shell::toggle_ruler() {
    ruler_visible_ = !ruler_visible_;
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void Shell::set_hover(POINT point) {
    if (hover_.x == point.x && hover_.y == point.y) return;
    hover_ = point;
    InvalidateRect(hwnd_, nullptr, FALSE);
}

void Shell::set_pressed(int command) {
    if (pressed_command_ == command) return;
    pressed_command_ = command;
    InvalidateRect(hwnd_, nullptr, FALSE);
}

void Shell::set_dark_theme(bool dark) {
    if (dark_ == dark) return;
    dark_ = dark;
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void Shell::set_ruler_geometry(float page_width, float margin_left, float margin_right, float zoom) {
    const float next_zoom = zoom > 0.01f ? zoom : 1.0f;
    if (ruler_page_width_ == page_width && ruler_margin_left_ == margin_left &&
        ruler_margin_right_ == margin_right && ruler_zoom_ == next_zoom) return;
    ruler_page_width_ = page_width;
    ruler_margin_left_ = margin_left;
    ruler_margin_right_ = margin_right;
    ruler_zoom_ = next_zoom;
    InvalidateRect(hwnd_, nullptr, FALSE);
}

void Shell::set_vertical_ruler_geometry(float page_top, float page_height, float scroll) {
    page_top = std::isfinite(page_top) ? page_top : 0.0f;
    page_height = std::isfinite(page_height) && page_height > 0.0f ? page_height : 1.0f;
    scroll = std::isfinite(scroll) ? scroll : 0.0f;
    if (ruler_page_top_ == page_top && ruler_page_height_ == page_height &&
        ruler_scroll_ == scroll) return;
    ruler_page_top_ = page_top;
    ruler_page_height_ = page_height;
    ruler_scroll_ = scroll;
    InvalidateRect(hwnd_, nullptr, FALSE);
}

void Shell::set_horizontal_ruler_scroll(float scroll_x) {
    scroll_x = std::isfinite(scroll_x) ? std::max(0.0f, scroll_x) : 0.0f;
    if (ruler_scroll_x_ == scroll_x) return;
    ruler_scroll_x_ = scroll_x;
    InvalidateRect(hwnd_, nullptr, FALSE);
}

void Shell::set_status_info(size_t page, size_t pages, size_t words, float zoom) {
    const float next_zoom = zoom > 0.01f ? zoom : 1.0f;
    if (status_page_ == page && status_pages_ == pages && status_words_ == words &&
        status_zoom_ == next_zoom) return;
    status_page_ = page;
    status_pages_ = pages;
    status_words_ = words;
    status_zoom_ = next_zoom;
    InvalidateRect(hwnd_, nullptr, FALSE);
}

float Shell::content_top_dips() const {
    build_layout();
    return content_top_dips_;
}

float Shell::content_left_dips() const {
    build_layout();
    return content_left_dips_;
}

float Shell::content_height_dips() const {
    build_layout();
    RECT client{};
    if (!GetClientRect(hwnd_, &client)) return 0.0f;
    const float height = static_cast<float>(client.bottom - client.top) * 96.0f /
                         static_cast<float>(dpi());
    return std::max(0.0f, height - content_top_dips_ - kStatusHeight);
}

float Shell::content_width_dips() const {
    build_layout();
    RECT client{};
    if (!GetClientRect(hwnd_, &client)) return 0.0f;
    const float width = static_cast<float>(client.right - client.left) * 96.0f /
                        static_cast<float>(dpi());
    return std::max(0.0f, width - content_left_dips_);
}

void Shell::paint() {
    HDC dc = GetDC(hwnd_);
    if (!dc) return;
    render(dc);
    ReleaseDC(hwnd_, dc);
}

ShellHit Shell::hit_test(POINT point) const {
    build_layout();
    if (inside(minimize_rect_, point)) return {ShellHitKind::Minimize};
    if (inside(maximize_rect_, point)) return {ShellHitKind::Maximize};
    if (inside(close_rect_, point)) return {ShellHitKind::Close};
    if (inside(file_rect_, point)) return {ShellHitKind::FileMenu};
    for (const auto& item : tabs_)
        if (inside(item.rect, point)) return {ShellHitKind::Tab, item.tab, SC_NONE, true};
    if (inside(search_rect_, point)) return {ShellHitKind::Command, ShellTab::Home, SC_SEARCH, true};
    for (const auto& item : top_items_)
        if (inside(item.rect, point) && item.enabled && item.command != SC_NONE)
            return {ShellHitKind::Command, active_tab_, item.command, true};
    for (auto it = controls_.rbegin(); it != controls_.rend(); ++it)
        if (inside(it->rect, point))
            return {ShellHitKind::Command, active_tab_, it->command, it->enabled};
    return {};
}

bool Shell::title_bar_hit(POINT point) const {
    if (point.y < 0 || point.y >= px(kTitleHeight)) return false;
    return hit_test(point).kind == ShellHitKind::None;
}

void Shell::build_layout() const {
    controls_.clear();
    tabs_.clear();
    groups_.clear();
    top_items_.clear();
    file_rect_ = search_rect_ = minimize_rect_ = maximize_rect_ = close_rect_ = {};
    ruler_rect_ = status_rect_ = {};

    RECT client{};
    if (!GetClientRect(hwnd_, &client)) return;
    const float width = static_cast<float>(client.right - client.left) * 96.0f /
                        static_cast<float>(dpi());
    const float height = static_cast<float>(client.bottom - client.top) * 96.0f /
                         static_cast<float>(dpi());
    content_left_dips_ = ruler_visible_ ? kVerticalRulerWidth : 0.0f;
    status_rect_ = rect(0, height - kStatusHeight, width, kStatusHeight);

    file_rect_ = rect(8, kTitleHeight, 48, kTabsHeight);
    const ShellTab order[] = {ShellTab::Home, ShellTab::Insert, ShellTab::Draw,
                              ShellTab::Design, ShellTab::Layout, ShellTab::References,
                              ShellTab::Mailings, ShellTab::Review, ShellTab::View,
                              ShellTab::Help};
    const float base_widths[] = {72, 72, 76, 82, 62, 70, 82, 122, 48, 70};
    float tab_scale = 1.0f;
    float total_tabs = 0.0f;
    for (float w : base_widths) total_tabs += w;
    if (width > 100.0f) tab_scale = std::min(1.0f, (width - 64.0f) / total_tabs);
    tab_scale = std::max(0.62f, tab_scale);
    float tab_x = 60.0f;
    for (size_t i = 0; i < std::size(order); ++i) {
        const float w = base_widths[i] * tab_scale;
        RECT r = rect(tab_x, kTitleHeight, w, kTabsHeight);
        tabs_.push_back({order[i], r});
        tab_x += w;
    }

    // Quick Access Toolbar: every item has a real application command.
    const int qat_commands[] = {SC_SAVE, SC_UNDO, SC_REDO};
    for (size_t i = 0; i < std::size(qat_commands); ++i)
        top_items_.push_back({rect(44.0f + static_cast<float>(i) * 30.0f, 5, 28, 26),
                              qat_commands[i], true, command_label(qat_commands[i])});
    if (width >= 640.0f) {
        const float search_width = std::min(450.0f, std::max(180.0f, width * 0.30f));
        const float search_x = (width - search_width) / 2.0f;
        search_rect_ = rect(search_x, 6, search_width, 26);
    }
    const float close_x = width - 46.0f;
    close_rect_ = rect(close_x, 0, 46, kTitleHeight);
    maximize_rect_ = rect(close_x - 46, 0, 46, kTitleHeight);
    minimize_rect_ = rect(close_x - 92, 0, 46, kTitleHeight);

    float ribbon_bottom = kRibbonTop;
    if (collapsed_) {
        // Reserve a real collapsed ribbon bar; otherwise its toggle overlaps
        // the horizontal ruler and the document viewport starts too high.
        ribbon_bottom = kRibbonTop + 34.0f;
        controls_.push_back({rect(content_left_dips_ + 4, kRibbonTop + 4, 28, 26),
                             SC_TOGGLE_RIBBON, true, L"", false, false});
    } else {
        const auto specs = ribbon_specs(active_tab_);
        const float available = std::max(1.0f, width - content_left_dips_ - 8.0f);
        float full_width = 0.0f;
        for (const auto& group : specs) {
            // Measure with the same packing rules used by placement below.
            std::vector<Spec> large, small;
            for (const auto& spec : group.controls) {
                if (spec.kind == SpecKind::Large || spec.kind == SpecKind::Style) large.push_back(spec);
                else small.push_back(spec);
            }
            float group_width = 0.0f;
            if (!large.empty()) {
                for (const auto& spec : large) group_width += spec_width(spec, false);
                if (!small.empty()) {
                    auto rows = pack_rows(small, 160.0f, false);
                    float small_width = 0.0f;
                    for (const auto& row : rows) {
                        float row_width = 0.0f;
                        for (const auto& spec : row) row_width += spec_width(spec, false);
                        small_width = std::max(small_width, row_width);
                    }
                    group_width += 8.0f + small_width;
                }
                group_width += 12.0f;
            } else {
                auto rows = pack_rows(group.controls, 300.0f, false);
                float row_width_max = 0.0f;
                for (const auto& row : rows) {
                    float row_width = 0.0f;
                    for (const auto& spec : row) row_width += spec_width(spec, false);
                    row_width_max = std::max(row_width_max, row_width);
                }
                group_width = row_width_max + 12.0f;
            }
            full_width += group_width + 8.0f;
        }
        const bool compact = full_width > available;

        auto place_group = [&](const GroupSpec& group, bool compact_mode, float x, float y) {
            auto add_control = [&](float left, float top, float w, float h, const Spec& spec,
                                   bool large, bool combo) {
                controls_.push_back({rect(left, top, w, h), spec.command, spec.enabled,
                                     compact_mode ? L"" : spec.label, large, combo});
            };
            if (compact_mode) {
                for (size_t i = 0; i < group.controls.size(); ++i) {
                    const size_t row = i / 6;
                    const size_t col = i % 6;
                    add_control(x + 4.0f + static_cast<float>(col) * 30.0f,
                                y + 4.0f + static_cast<float>(row) * 26.0f,
                                28.0f, 24.0f, group.controls[i], false, false);
                }
                return;
            }
            std::vector<Spec> large, small;
            for (const auto& spec : group.controls) {
                if (spec.kind == SpecKind::Large || spec.kind == SpecKind::Style) large.push_back(spec);
                else small.push_back(spec);
            }
            if (!large.empty()) {
                float large_x = x + 4.0f;
                float large_width = 0.0f;
                for (const auto& spec : large) {
                    const float w = spec_width(spec, false);
                    add_control(large_x, y + 4.0f, w, 64.0f, spec, true, false);
                    large_x += w;
                    large_width += w;
                }
                if (!small.empty()) {
                    auto rows = pack_rows(small, 160.0f, false);
                    float small_x = x + 4.0f + large_width + 8.0f;
                    for (size_t row = 0; row < rows.size(); ++row) {
                        float small_y = y + 4.0f + static_cast<float>(row) * 26.0f;
                        float item_x = small_x;
                        for (const auto& spec : rows[row]) {
                            const float w = spec_width(spec, false);
                            add_control(item_x, small_y, w, 24.0f, spec, false,
                                        spec.kind == SpecKind::Combo);
                            item_x += w;
                        }
                    }
                }
            } else {
                auto rows = pack_rows(group.controls, 300.0f, false);
                for (size_t row = 0; row < rows.size(); ++row) {
                    float item_x = x + 4.0f;
                    const float item_y = y + 4.0f + static_cast<float>(row) * 26.0f;
                    for (const auto& spec : rows[row]) {
                        const float w = spec_width(spec, false);
                        add_control(item_x, item_y, w, 24.0f, spec, false,
                                    spec.kind == SpecKind::Combo);
                        item_x += w;
                    }
                }
            }
        };

        auto measure_group = [&](const GroupSpec& group, bool compact_mode) -> GroupSize {
            if (compact_mode) {
                const size_t rows = (group.controls.size() + 5) / 6;
                return {std::min<size_t>(6, group.controls.size()) * 30.0f + 8.0f,
                        static_cast<float>(rows) * 26.0f + 20.0f};
            }
            std::vector<Spec> large, small;
            for (const auto& spec : group.controls) {
                if (spec.kind == SpecKind::Large || spec.kind == SpecKind::Style) large.push_back(spec);
                else small.push_back(spec);
            }
            if (!large.empty()) {
                float large_width = 0.0f;
                for (const auto& spec : large) large_width += spec_width(spec, false);
                float small_width = 0.0f;
                size_t small_rows = 0;
                if (!small.empty()) {
                    auto rows = pack_rows(small, 160.0f, false);
                    small_rows = rows.size();
                    for (const auto& row : rows) {
                        float row_width = 0.0f;
                        for (const auto& spec : row) row_width += spec_width(spec, false);
                        small_width = std::max(small_width, row_width);
                    }
                }
                const float small_bottom = small_rows
                    ? static_cast<float>(small_rows) * 26.0f + 2.0f : 0.0f;
                return {large_width + (small_rows ? small_width + 8.0f : 0.0f) + 12.0f,
                        std::max(68.0f, small_bottom) + 18.0f};
            }
            auto rows = pack_rows(group.controls, 300.0f, false);
            float max_row = 0.0f;
            for (const auto& row : rows) {
                float row_width = 0.0f;
                for (const auto& spec : row) row_width += spec_width(spec, false);
                max_row = std::max(max_row, row_width);
            }
            return {max_row + 12.0f, static_cast<float>(rows.size()) * 26.0f + 20.0f};
        };

        const float start_x = content_left_dips_ + 4.0f;
        float x = start_x;
        float y = kRibbonTop + 4.0f;
        float row_height = 0.0f;
        for (const auto& group : specs) {
            const GroupSize size = measure_group(group, compact);
            if (x > start_x && x + size.width > start_x + available) {
                x = start_x;
                y += row_height + 4.0f;
                row_height = 0.0f;
            }
            place_group(group, compact, x, y);
            groups_.push_back({group.label, rect(x, y, size.width, size.height)});
            x += size.width + 8.0f;
            row_height = std::max(row_height, size.height);
        }
        ribbon_bottom = std::max(kRibbonTop + kRibbonMinHeight, y + row_height + 4.0f);
    }

    if (ruler_visible_) ruler_rect_ = rect(content_left_dips_, ribbon_bottom,
                                           width - content_left_dips_, kRulerHeight);
    content_top_dips_ = ribbon_bottom + (ruler_visible_ ? kRulerHeight : 0.0f);

    // Status-bar zoom commands are real controls, not a decorative floating
    // toolbar.  They are added last so reverse hit-testing gives them priority.
    const float status_y = height - kStatusHeight + 2.0f;
    const float right = width - 8.0f;
    controls_.push_back({rect(right - 28, status_y, 28, 22), SC_ZOOM_IN, true, L"+", false, false});
    controls_.push_back({rect(right - 92, status_y, 60, 22), SC_ZOOM_100, true, L"100%", false, true});
    controls_.push_back({rect(right - 122, status_y, 28, 22), SC_ZOOM_OUT, true, L"−", false, false});
    controls_.push_back({rect(right - 210, status_y, 82, 22), SC_ZOOM_ONE_PAGE, true,
                         L"Одна стр.", false, false});
}

void Shell::render(HDC dc) const {
    build_layout();
    if (!dc) return;
    RECT client{};
    if (!GetClientRect(hwnd_, &client)) return;
    const float width = static_cast<float>(client.right - client.left) * 96.0f /
                        static_cast<float>(dpi());
    const float height = static_cast<float>(client.bottom - client.top) * 96.0f /
                         static_cast<float>(dpi());
    const float inv_dpi = 96.0f / static_cast<float>(dpi());
    const float ruler_y = ruler_visible_ ? static_cast<float>(ruler_rect_.top) * inv_dpi : 0.0f;

    HFONT ui = CreateFontW(-px(12), 0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE,
                           DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
                           CLEARTYPE_QUALITY, DEFAULT_PITCH | FF_DONTCARE, L"Segoe UI");
    HFONT bold = CreateFontW(-px(12), 0, 0, 0, FW_SEMIBOLD, FALSE, FALSE, FALSE,
                             DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
                             CLEARTYPE_QUALITY, DEFAULT_PITCH | FF_DONTCARE, L"Segoe UI");
    HFONT small = CreateFontW(-px(10), 0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE,
                              DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
                              CLEARTYPE_QUALITY, DEFAULT_PITCH | FF_DONTCARE, L"Segoe UI");
    if (!ui) ui = static_cast<HFONT>(GetStockObject(DEFAULT_GUI_FONT));
    if (!bold) bold = ui;
    if (!small) small = ui;
    const bool own_ui = ui != static_cast<HFONT>(GetStockObject(DEFAULT_GUI_FONT));
    const bool own_bold = bold != ui;
    const bool own_small = small != ui;

    const COLORREF chrome = chrome_color(dark_);
    const COLORREF ribbon = ribbon_color(dark_);
    const COLORREF text = text_color(dark_);
    const COLORREF muted = muted_color(dark_);
    const COLORREF border = border_color(dark_);
    const COLORREF hover_fill = hover_color(dark_);
    auto text_at = [&](RECT r, const std::wstring& value, COLORREF color = RGB(1, 2, 3),
                       HFONT font = nullptr, UINT flags = DT_SINGLELINE | DT_VCENTER | DT_END_ELLIPSIS) {
        if (color == RGB(1, 2, 3)) color = text;
        draw_text(dc, r, value, color, font ? font : ui, flags);
    };

    fill_rect(dc, rect(0, 0, width, kTitleHeight), chrome);
    fill_rect(dc, rect(0, kTitleHeight, width, kTabsHeight), chrome);
    const float ribbon_bottom = content_top_dips_ - (ruler_visible_ ? kRulerHeight : 0.0f);
    fill_rect(dc, rect(0, kRibbonTop, width, ribbon_bottom - kRibbonTop), ribbon);
    if (ruler_visible_) fill_rect(dc, ruler_rect_, chrome);
    fill_rect(dc, status_rect_, chrome);
    draw_line(dc, 0, status_rect_.top, client.right, status_rect_.top, border);

    // Application mark and document identity.
    RECT mark = rect(12, 8, 20, 20);
    fill_rect(dc, mark, kAccent);
    text_at(mark, L"W", RGB(255, 255, 255), bold,
            DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    for (const auto& item : top_items_) {
        if (inside(item.rect, hover_)) fill_rect(dc, item.rect, hover_fill);
        draw_command_icon(dc, item.command, item.rect, text, ui, bold);
    }
    const float name_x = 140.0f;
    const float search_left = static_cast<float>(search_rect_.left) * inv_dpi;
    const float available_name = std::max(0.0f, search_left - name_x - 12.0f);
    const float name_width = std::min(std::max(80.0f, (width - name_x) * 0.28f),
                                      available_name);
    if (name_width >= 40.0f)
        text_at(rect(name_x, 7, name_width, 22), document_name_, text, ui);

    if (search_rect_.right > search_rect_.left) {
        fill_rect(dc, search_rect_, dark_ ? RGB(55, 55, 55) : RGB(250, 250, 250));
        frame_rect(dc, search_rect_, inside(search_rect_, hover_) ? kAccent : border);
        text_at(rect(static_cast<float>(search_rect_.left) * inv_dpi + 28.0f, 7,
                     static_cast<float>(search_rect_.right - search_rect_.left) * inv_dpi - 34.0f, 24),
                L"Поиск инструментов, справки и другого (ALT + /)", muted, small);
    }

    auto window_button = [&](RECT r, const std::wstring& glyph) {
        if (inside(r, hover_)) fill_rect(dc, r, hover_fill);
        text_at(r, glyph, text, ui, DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    };
    window_button(minimize_rect_, L"−");
    window_button(maximize_rect_, L"□");
    window_button(close_rect_, L"✕");

    for (const auto& item : tabs_) {
        const bool active = item.tab == active_tab_;
        if (active) fill_rect(dc, item.rect, ribbon);
        else if (inside(item.rect, hover_)) fill_rect(dc, item.rect, hover_fill);
        if (active) {
            const float x = static_cast<float>(item.rect.left) * 96.0f / dpi();
            const float w = static_cast<float>(item.rect.right - item.rect.left) * 96.0f / dpi();
            fill_rect(dc, rect(x + 8, kTitleHeight + kTabsHeight - 2, w - 16, 2), kAccent);
        }
        text_at(item.rect, tab_label(item.tab), active ? kAccent : text,
                active ? bold : ui, DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    }
    text_at(file_rect_, L"Файл", text, ui, DT_SINGLELINE | DT_CENTER | DT_VCENTER);

    for (const auto& group : groups_) {
        if (group.rect.right < client.right) draw_line(dc, group.rect.right, group.rect.top + 2,
                                                       group.rect.right, group.rect.bottom - 4, border);
        const float x = static_cast<float>(group.rect.left) * 96.0f / dpi();
        const float w = static_cast<float>(group.rect.right - group.rect.left) * 96.0f / dpi();
        const float y = static_cast<float>(group.rect.bottom) * 96.0f / dpi() - 16.0f;
        text_at(rect(x + 2, y, w - 4, 14), group.label, muted, small,
                DT_SINGLELINE | DT_CENTER | DT_VCENTER | DT_END_ELLIPSIS);
    }
    if (groups_.empty() && !collapsed_) {
        const std::wstring message = active_tab_ == ShellTab::References
            ? L"Команды ссылок пока не реализованы"
            : L"Раздел пока не реализован — доступные команды не имитируются";
        text_at(rect(content_left_dips_ + 12, kRibbonTop + 34,
                     std::max(100.0f, width - content_left_dips_ - 24), 28), message, muted, ui);
    }

    for (const auto& control : controls_) {
        const bool is_hover = inside(control.rect, hover_);
        const bool pressed = is_hover && control.command == pressed_command_;
        if (is_hover) fill_rect(dc, control.rect, pressed ? border : hover_fill);
        if (pressed) frame_rect(dc, control.rect, kAccent);
        const COLORREF color = control.enabled ? text : muted;
        if (control.combo) {
            fill_rect(dc, control.rect, dark_ ? RGB(55, 55, 55) : RGB(255, 255, 255));
            frame_rect(dc, control.rect, border);
            const float x = static_cast<float>(control.rect.left) * 96.0f / dpi();
            const float w = static_cast<float>(control.rect.right - control.rect.left) * 96.0f / dpi();
            const float y = static_cast<float>(control.rect.top) * 96.0f / dpi();
            const float h = static_cast<float>(control.rect.bottom - control.rect.top) * 96.0f / dpi();
            const std::wstring value = control.label.empty() ? command_label(control.command) : control.label;
            text_at(rect(x + 5, y + 1, std::max(8.0f, w - 20), h - 2), value, color, small);
            text_at(rect(x + w - 17, y + 1, 14, h - 2), L"⌄", muted, small,
                    DT_SINGLELINE | DT_CENTER | DT_VCENTER);
        } else if (control.large) {
            const float x = static_cast<float>(control.rect.left) * 96.0f / dpi();
            const float y = static_cast<float>(control.rect.top) * 96.0f / dpi();
            const float w = static_cast<float>(control.rect.right - control.rect.left) * 96.0f / dpi();
            const float h = static_cast<float>(control.rect.bottom - control.rect.top) * 96.0f / dpi();
            RECT icon = rect(x + 4, y + 4, std::max(20.0f, w - 8), 30);
            draw_command_icon(dc, control.command, icon, color, ui, bold);
            const std::wstring label = control.label.empty() ? command_label(control.command) : control.label;
            text_at(rect(x + 3, y + 36, w - 6, std::max(12.0f, h - 39)), label, color, small,
                    DT_WORDBREAK | DT_CENTER | DT_VCENTER);
        } else if (control.label.empty()) {
            draw_command_icon(dc, control.command, control.rect, color, ui, bold);
        } else {
            const float x = static_cast<float>(control.rect.left) * 96.0f / dpi();
            const float y = static_cast<float>(control.rect.top) * 96.0f / dpi();
            const float w = static_cast<float>(control.rect.right - control.rect.left) * 96.0f / dpi();
            const float h = static_cast<float>(control.rect.bottom - control.rect.top) * 96.0f / dpi();
            draw_command_icon(dc, control.command,
                              rect(x + 2, y + 2, 22, std::max(12.0f, h - 4)), color, ui, bold);
            text_at(rect(x + 25, y + 1, std::max(8.0f, w - 27), h - 2), control.label, color, small);
        }
    }

    if (ruler_visible_) {
        HRGN ruler_clip = CreateRectRgnIndirect(&ruler_rect_);
        if (ruler_clip) SelectClipRgn(dc, ruler_clip);
        const float zoom = ruler_zoom_ > 0.01f ? ruler_zoom_ : 1.0f;
        const float page_width = std::max(1.0f, ruler_page_width_ * zoom);
        const float available = std::max(1.0f, width - content_left_dips_);
        const float page_left = content_left_dips_ + zoom *
            (std::max(24.0f, (available / zoom - ruler_page_width_) / 2.0f) - ruler_scroll_x_);
        const float page_right = page_left + page_width;
        const float margin_left = page_left + ruler_margin_left_ * zoom;
        const float margin_right = page_right - ruler_margin_right_ * zoom;
        if (margin_left > page_left) fill_rect(dc, rect(content_left_dips_, ruler_y,
                                                         margin_left - content_left_dips_, kRulerHeight),
                                               dark_ ? RGB(55, 55, 55) : RGB(232, 232, 232));
        if (margin_right < page_right) fill_rect(dc, rect(margin_right, ruler_y,
                                                           page_right - margin_right, kRulerHeight),
                                                 dark_ ? RGB(55, 55, 55) : RGB(232, 232, 232));
        const float centimeter = 37.795f * zoom;
        float ruler_x = margin_left;
        for (int index = 0; ruler_x <= margin_right && centimeter > 2.0f;
             ++index, ruler_x += centimeter) {
            draw_line(dc, px(ruler_x), px(ruler_y + 12), px(ruler_x), px(ruler_y + 20), muted);
            if (index % 2 == 0)
                text_at(rect(ruler_x - 10, ruler_y + 1, 20, 12), std::to_wstring(index / 2 + 1), muted, small,
                        DT_SINGLELINE | DT_CENTER | DT_VCENTER);
        }
        draw_line(dc, px(page_left), px(ruler_y + kRulerHeight - 1),
                  px(page_right), px(ruler_y + kRulerHeight - 1), border);
        if (ruler_clip) {
            SelectClipRgn(dc, nullptr);
            DeleteObject(ruler_clip);
        }
    }
    if (ruler_visible_) {
        const float x = content_left_dips_ - 18.0f;
        const float ruler_bottom = height - kStatusHeight;
        const float page_top = content_top_dips_ + (ruler_page_top_ - ruler_scroll_) * ruler_zoom_;
        const float page_bottom = page_top + ruler_page_height_ * ruler_zoom_;
        const float top = std::max(content_top_dips_ + 4.0f, std::min(ruler_bottom - 4.0f, page_top));
        const float bottom = std::max(top + 2.0f, std::min(ruler_bottom - 4.0f, page_bottom));
        fill_rect(dc, rect(x - 6.0f, content_top_dips_, 24.0f,
                           ruler_bottom - content_top_dips_), dark_ ? RGB(49, 49, 49) : RGB(245, 245, 245));
        draw_line(dc, px(x + 16.0f), px(content_top_dips_), px(x + 16.0f), px(ruler_bottom), border);
        const float step = 9.0f * ruler_zoom_;
        if (step >= 2.0f) {
            const float first_dip = std::max(0.0f, (content_top_dips_ - page_top) / ruler_zoom_);
            const float last_dip = std::min(ruler_page_height_,
                                            (ruler_bottom - page_top) / ruler_zoom_);
            const int first_tick = static_cast<int>(std::floor(first_dip / 9.0f));
            const int last_tick = static_cast<int>(std::ceil(last_dip / 9.0f));
            for (int tick = std::max(0, first_tick); tick <= last_tick; ++tick) {
                const float dip = static_cast<float>(tick) * 9.0f;
                const float y = page_top + dip * ruler_zoom_;
                if (y < content_top_dips_ + 3.0f || y > ruler_bottom - 3.0f) continue;
                const bool major = tick % 8 == 0;
                draw_line(dc, px(x + (major ? 6.0f : 11.0f)), px(y), px(x + 16.0f), px(y),
                          major ? muted : border);
            }
        }
        if (bottom > top) fill_rect(dc, rect(x - 2.0f, top, 6.0f, bottom - top),
                                    dark_ ? RGB(160, 160, 160) : RGB(110, 110, 110));
        text_at(rect(0.0f, std::max(content_top_dips_ + 2.0f, top - 13.0f), 24.0f, 12.0f),
                std::to_wstring(status_page_), muted, small, DT_SINGLELINE | DT_CENTER | DT_VCENTER);
    }

    const std::wstring status = L"Страница " + std::to_wstring(status_page_) + L" из " +
                                std::to_wstring(status_pages_) + L"    Слов: " +
                                std::to_wstring(status_words_);
    text_at(rect(8, height - kStatusHeight + 3, std::max(100.0f, width * 0.45f), 20), status, muted, small);
    const std::wstring zoom = std::to_wstring(static_cast<int>(std::lround(status_zoom_ * 100.0f))) + L"%";
    text_at(rect(width - 310, height - kStatusHeight + 3, 80, 20), zoom, muted, small);

    if (own_ui) DeleteObject(ui);
    if (own_bold) DeleteObject(bold);
    if (own_small) DeleteObject(small);
}

} // namespace aw::desktop

#endif // _WIN32
