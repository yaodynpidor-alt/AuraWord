#pragma once

#ifdef _WIN32

#include <windows.h>

#include <string>
#include <vector>

namespace aw::desktop {

// The shell is deliberately native: all of these rectangles are painted by
// Win32/GDI in the application window. No browser, web view, or local server
// is involved in creating or using the interface.
enum class ShellTab { Home, Insert, Layout, References, Review, View, Help };

enum class ShellHitKind { None, Tab, FileMenu, Command, Minimize, Maximize, Close };

// Commands which have a real handler in DesktopApplication. Other ribbon
// items use SC_NONE and are painted disabled rather than pretending to work.
enum ShellCommand {
    SC_NONE = 0,
    SC_SEARCH,
    SC_FILE_MENU,
    SC_NEW,
    SC_OPEN,
    SC_SAVE,
    SC_SAVE_AS,
    SC_EXIT,
    SC_UNDO,
    SC_REDO,
    SC_CUT,
    SC_COPY,
    SC_PASTE,
    SC_SELECT_ALL,
    SC_BOLD,
    SC_ITALIC,
    SC_UNDERLINE,
    SC_STRIKE,
    SC_SUBSCRIPT,
    SC_SUPERSCRIPT,
    SC_FONT_FAMILY,
    SC_FONT_SIZE,
    SC_GROW_FONT,
    SC_SHRINK_FONT,
    SC_CLEAR_FORMAT,
    SC_ALIGN_LEFT,
    SC_ALIGN_CENTER,
    SC_ALIGN_RIGHT,
    SC_ALIGN_JUSTIFY,
    SC_LINE_SPACING,
    SC_SPACE_BEFORE,
    SC_SPACE_AFTER,
    SC_STYLE_NORMAL,
    SC_STYLE_NO_SPACING,
    SC_STYLE_HEADING1,
    SC_STYLE_HEADING2,
    SC_INSERT_DATE,
    SC_INSERT_SYMBOL,
    SC_MARGINS,
    SC_ORIENTATION,
    SC_PAGE_SIZE,
    SC_COLUMNS,
    SC_TRACK_CHANGES,
    SC_ACCEPT_REVISION,
    SC_REJECT_REVISION,
    SC_ZOOM_IN,
    SC_ZOOM_OUT,
    SC_ZOOM_100,
    SC_ZOOM_ONE_PAGE,
    SC_ZOOM_PAGE_WIDTH,
    SC_WORD_COUNT,
    SC_HELP,
    SC_ABOUT,
    SC_TAB_HOME,
    SC_TAB_REVIEW,
    SC_TAB_VIEW,
    SC_WINDOW_MINIMIZE,
    SC_WINDOW_MAXIMIZE,
    SC_WINDOW_CLOSE,
    SC_TOGGLE_RIBBON,
};

struct ShellHit {
    ShellHitKind kind = ShellHitKind::None;
    ShellTab tab = ShellTab::Home;
    int command = SC_NONE;
    bool enabled = false;
};

class Shell {
public:
    explicit Shell(HWND hwnd);

    void paint();
    ShellHit hit_test(POINT point) const;
    bool title_bar_hit(POINT point) const;

    ShellTab active_tab() const { return active_tab_; }
    void set_active_tab(ShellTab tab);
    bool collapsed() const { return collapsed_; }
    void toggle_collapsed();
    void set_document_name(const std::wstring& name) { document_name_ = name; }

    // Content coordinates are DIPs (1/96 inch), independently of the window
    // DPI. Canvas uses the same origin for painting and hit-testing.
    float content_top_dips() const { return collapsed_ ? 72.0f : 172.0f; }
    float content_height_dips() const;
    float content_width_dips() const;

private:
    struct Control {
        RECT rect{};
        int command = SC_NONE;
        bool enabled = false;
    };
    struct TabItem {
        ShellTab tab = ShellTab::Home;
        RECT rect{};
    };
    struct GroupItem {
        std::wstring label;
        RECT rect{};
    };
    struct TopItem {
        RECT rect{};
        int command = SC_NONE;
        bool enabled = false;
    };

    HWND hwnd_;
    ShellTab active_tab_ = ShellTab::Home;
    bool collapsed_ = false;
    std::wstring document_name_ = L"Document 1";

    mutable std::vector<Control> controls_;
    mutable std::vector<TabItem> tabs_;
    mutable std::vector<GroupItem> groups_;
    mutable std::vector<TopItem> top_items_;
    mutable RECT file_rect_{};
    mutable RECT search_rect_{};
    mutable RECT minimize_rect_{};
    mutable RECT maximize_rect_{};
    mutable RECT close_rect_{};

    int dpi() const;
    LONG px(float value) const;
    RECT rect(float left, float top, float width, float height) const;
    void render(HDC dc) const;
};

} // namespace aw::desktop

#endif // _WIN32
