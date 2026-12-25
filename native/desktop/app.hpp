#pragma once

#ifdef _WIN32

#include "canvas.hpp"
#include "commands/commands.hpp"
#include "directwrite_measurer.hpp"
#include "editor/editor.hpp"
#include "layout/layout.hpp"
#include "shell.hpp"

#include <windows.h>

#include <memory>
#include <string>

namespace aw::desktop {

enum MenuId {
    IDM_FILE_NEW = 1001,
    IDM_FILE_OPEN,
    IDM_FILE_SAVE,
    IDM_FILE_SAVE_AS,
    IDM_FILE_EXIT,
    IDM_EDIT_UNDO,
    IDM_EDIT_REDO,
    IDM_FORMAT_BOLD,
    IDM_FORMAT_ITALIC,
    IDM_FORMAT_UNDERLINE,
    IDM_ALIGN_LEFT,
    IDM_ALIGN_CENTER,
    IDM_ALIGN_RIGHT,
    IDM_ALIGN_JUSTIFY,
    IDM_REVIEW_TRACK_CHANGES,
};

class DesktopApplication {
public:
    DesktopApplication(HINSTANCE instance, HWND hwnd);
    ~DesktopApplication() = default;

    bool initialize();
    void paint();
    void key_down(WPARAM key, LPARAM flags);
    void char_input(WCHAR key);
    void ime_input(const std::wstring& text);
    void dpi_changed();
    void mouse_down(POINT point, bool extend_selection);
    void mouse_move(POINT point);
    void mouse_up();
    void wheel(int delta);
    void horizontal_wheel(int delta);
    void vertical_scroll(WPARAM command, int position = 0);
    void horizontal_scroll(WPARAM command, int position = 0);
    void command(int id);
    void close_requested();
    void size_changed();
    bool title_bar_hit(POINT point);
    // Optional command-line DOCX opening is also used by the Windows runtime
    // smoke harness; ordinary double-click launch still starts a blank document.
    bool load_path(const std::wstring& path);

private:
    void new_document();
    void open_document();
    bool save_document(bool save_as);
    bool save_path(const std::wstring& path);
    bool confirm_discard();

    void execute(CommandId id);
    void after_edit(bool changed);
    void mark_saved();
    bool ensure_layout();
    void update_title();
    void show_error(const std::string& message);
    void handle_shell_command(int command, POINT point);
    void show_file_menu(POINT point);
    void show_font_menu(bool size);
    void show_page_menu(int command);
    void show_paragraph_menu(int command);
    void show_symbol_menu();
    void show_command_palette(POINT point);
    bool copy_selection_to_clipboard();
    bool paste_from_clipboard();
    void apply_style(int command);
    void change_page_setup(int command, int value);
    void show_word_count();

    void sync_from_editor();
    void sync_editor_selection();
    void set_caret(const Anchor& caret, bool extend_selection);
    void ensure_caret_visible();
    void move_horizontal(int direction, bool extend_selection);
    void move_vertical(int direction, bool extend_selection);
    void move_to_document_boundary(bool first);
    void move_to_visual_line_boundary(bool first, bool extend_selection);
    void backspace();
    void forward_delete();
    void clamp_scroll();

    HWND hwnd_;
    std::unique_ptr<Editor> editor_;
    CommandRegistry commands_;
    DirectWriteMeasurer measurer_;
    Canvas canvas_;
    Shell shell_;
    LayoutResult layout_;
    bool layout_dirty_ = true;
    bool dirty_ = false;
    bool measurement_error_shown_ = false;
    bool paint_error_shown_ = false;
    std::wstring path_;
    float zoom_ = 1.0f;
    float scroll_dips_ = 0.0f;
    float scroll_x_dips_ = 0.0f;
    // Keep the drag/keyboard anchor separately because Editor::selection is
    // normalized into start/end order for the portable editing operations.
    Anchor anchor_{1, 0};
    Anchor caret_{1, 0};
    bool dragging_ = false;
    bool caret_scroll_pending_ = false;
    WCHAR pending_high_surrogate_ = 0;
};

} // namespace aw::desktop

#endif // _WIN32
