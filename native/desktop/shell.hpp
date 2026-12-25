#pragma once

#ifdef _WIN32

#include <windows.h>

#include <string>
#include <vector>

namespace aw::desktop {

// Native shell: no browser, WebView, localhost or development server is
// involved.  Layout is rebuilt from the current client width and DPI.
enum class ShellTab { Home, Insert, Draw, Design, Layout, References, Mailings, Review, View, Help };

enum class ShellHitKind { None, Tab, FileMenu, Command, Minimize, Maximize, Close };

// Commands which have a real handler in DesktopApplication.  The shell only
// creates controls for commands in this implemented set; the larger command
// catalog remains in the portable command registry for future features.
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
    SC_TOGGLE_RULER,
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
    void toggle_ruler();
    bool ruler_visible() const { return ruler_visible_; }
    void set_document_name(const std::wstring& name) { document_name_ = name; }

    void set_hover(POINT point);
    void set_pressed(int command);
    void set_dark_theme(bool dark);
    void set_ruler_geometry(float page_width, float margin_left, float margin_right, float zoom);
    void set_vertical_ruler_geometry(float page_top, float page_height, float scroll);
    void set_horizontal_ruler_scroll(float scroll_x);
    void set_status_info(size_t page, size_t pages, size_t words, float zoom);

    // Content coordinates are DIPs (1/96 inch), independently of window DPI.
    // The left ruler and status bar are excluded from the document viewport.
    float content_top_dips() const;
    float content_left_dips() const;
    float content_height_dips() const;
    float content_width_dips() const;

private:
    struct Control {
        RECT rect{};
        int command = SC_NONE;
        bool enabled = false;
        std::wstring label;
        bool large = false;
        bool combo = false;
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
        std::wstring label;
    };

    HWND hwnd_;
    ShellTab active_tab_ = ShellTab::Home;
    bool collapsed_ = false;
    bool ruler_visible_ = true;
    bool dark_ = false;
    std::wstring document_name_ = L"Document 1";
    POINT hover_{-1, -1};
    int pressed_command_ = SC_NONE;
    float ruler_page_width_ = 793.0f;
    float ruler_margin_left_ = 114.0f;
    float ruler_margin_right_ = 114.0f;
    float ruler_zoom_ = 1.0f;
    float ruler_page_top_ = 24.0f;
    float ruler_page_height_ = 1123.0f;
    float ruler_scroll_ = 0.0f;
    float ruler_scroll_x_ = 0.0f;
    size_t status_page_ = 1;
    size_t status_pages_ = 1;
    size_t status_words_ = 0;
    float status_zoom_ = 1.0f;

    mutable std::vector<Control> controls_;
    mutable std::vector<TabItem> tabs_;
    mutable std::vector<GroupItem> groups_;
    mutable std::vector<TopItem> top_items_;
    mutable RECT file_rect_{};
    mutable RECT search_rect_{};
    mutable RECT minimize_rect_{};
    mutable RECT maximize_rect_{};
    mutable RECT close_rect_{};
    mutable RECT ruler_rect_{};
    mutable RECT status_rect_{};
    mutable float content_top_dips_ = 172.0f;
    mutable float content_left_dips_ = 0.0f;

    int dpi() const;
    LONG px(float value) const;
    RECT rect(float left, float top, float width, float height) const;
    void build_layout() const;
    void render(HDC dc) const;
};

} // namespace aw::desktop

#endif // _WIN32
