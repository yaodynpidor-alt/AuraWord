#include "app.hpp"

#ifdef _WIN32

#include "ooxml/ooxml.hpp"

#include <commdlg.h>

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cwchar>
#include <cwctype>
#include <limits>
#include <iterator>
#include <string>
#include <utility>
#include <vector>

namespace aw::desktop {
namespace {

constexpr float kWheelStepDips = 48.0f;
constexpr int kFontFamilyMenuBase = 2001;
constexpr int kFontSizeMenuBase = 2101;
constexpr int kMarginMenuBase = 2201;
constexpr int kOrientationMenuBase = 2211;
constexpr int kPageSizeMenuBase = 2221;
constexpr int kColumnsMenuBase = 2231;
constexpr int kLineSpacingMenuBase = 2301;
constexpr int kSpaceBeforeMenuBase = 2311;
constexpr int kSpaceAfterMenuBase = 2321;
constexpr int kSymbolMenuBase = 2401;
constexpr const wchar_t* kSymbolLabels[] = {
    L"©", L"®", L"™", L"§", L"¶", L"€", L"£", L"¥", L"←", L"→", L"✓", L"…"
};

std::string windows_error(DWORD error) {
    return "Windows error " + std::to_string(error);
}

bool read_bytes(const std::wstring& path, std::vector<uint8_t>& out, std::string& err) {
    out.clear();
    HANDLE file = CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr,
                              OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (file == INVALID_HANDLE_VALUE) {
        err = "cannot open file: " + windows_error(GetLastError());
        return false;
    }
    LARGE_INTEGER size{};
    if (!GetFileSizeEx(file, &size) || size.QuadPart < 0 ||
        static_cast<unsigned long long>(size.QuadPart) >
            static_cast<unsigned long long>(std::numeric_limits<size_t>::max())) {
        err = "cannot determine file size";
        CloseHandle(file);
        return false;
    }
    out.resize(static_cast<size_t>(size.QuadPart));
    size_t offset = 0;
    while (offset < out.size()) {
        const DWORD chunk = static_cast<DWORD>(std::min<size_t>(out.size() - offset, 1024 * 1024));
        DWORD read = 0;
        if (!ReadFile(file, out.data() + offset, chunk, &read, nullptr) || read == 0) {
            err = "cannot read file: " + windows_error(GetLastError());
            CloseHandle(file);
            out.clear();
            return false;
        }
        offset += read;
    }
    CloseHandle(file);
    return true;
}

bool write_bytes_atomic(const std::wstring& path, const std::vector<uint8_t>& data,
                        std::string& err) {
    // P0 uses a unique sibling temporary file and an atomic replace. CREATE_NEW
    // prevents a concurrent/stale temporary file from being overwritten. A
    // failed write leaves the original destination untouched.
    HANDLE file = INVALID_HANDLE_VALUE;
    std::wstring temporary;
    for (unsigned int attempt = 0; attempt < 1000; ++attempt) {
        temporary = path + L".auraword-tmp-" + std::to_wstring(GetCurrentProcessId()) +
                    L"-" + std::to_wstring(attempt);
        file = CreateFileW(temporary.c_str(), GENERIC_WRITE, 0, nullptr,
                           CREATE_NEW, FILE_ATTRIBUTE_NORMAL, nullptr);
        if (file != INVALID_HANDLE_VALUE) break;
        if (GetLastError() != ERROR_ALREADY_EXISTS) {
            err = "cannot create temporary file: " + windows_error(GetLastError());
            return false;
        }
    }
    if (file == INVALID_HANDLE_VALUE) {
        err = "cannot create a unique temporary file";
        return false;
    }
    size_t offset = 0;
    bool ok = true;
    while (offset < data.size()) {
        const DWORD chunk = static_cast<DWORD>(std::min<size_t>(data.size() - offset, 1024 * 1024));
        DWORD written = 0;
        if (!WriteFile(file, data.data() + offset, chunk, &written, nullptr) || written != chunk) {
            err = "cannot write temporary file: " + windows_error(GetLastError());
            ok = false;
            break;
        }
        offset += written;
    }
    if (ok && !FlushFileBuffers(file)) {
        err = "cannot flush temporary file: " + windows_error(GetLastError());
        ok = false;
    }
    CloseHandle(file);
    if (!ok) {
        DeleteFileW(temporary.c_str());
        return false;
    }
    if (!MoveFileExW(temporary.c_str(), path.c_str(),
                     MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        err = "cannot replace destination: " + windows_error(GetLastError());
        DeleteFileW(temporary.c_str());
        return false;
    }
    return true;
}

bool choose_open_file(HWND hwnd, std::wstring& path) {
    wchar_t buffer[32768]{};
    OPENFILENAMEW dialog{};
    dialog.lStructSize = sizeof(dialog);
    dialog.hwndOwner = hwnd;
    dialog.lpstrFilter = L"Word documents (*.docx)\0*.docx\0All files (*.*)\0*.*\0\0";
    dialog.lpstrFile = buffer;
    dialog.nMaxFile = static_cast<DWORD>(sizeof(buffer) / sizeof(buffer[0]));
    dialog.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR;
    dialog.lpstrTitle = L"Open Word document";
    if (!GetOpenFileNameW(&dialog)) return false;
    path = buffer;
    return true;
}

bool choose_save_file(HWND hwnd, std::wstring& path) {
    wchar_t buffer[32768]{};
    if (!path.empty()) {
        const size_t count = std::min(path.size(), (sizeof(buffer) / sizeof(buffer[0])) - 1);
        std::copy_n(path.begin(), count, buffer);
        buffer[count] = L'\0';
    }
    OPENFILENAMEW dialog{};
    dialog.lStructSize = sizeof(dialog);
    dialog.hwndOwner = hwnd;
    dialog.lpstrFilter = L"Word documents (*.docx)\0*.docx\0All files (*.*)\0*.*\0\0";
    dialog.lpstrFile = buffer;
    dialog.nMaxFile = static_cast<DWORD>(sizeof(buffer) / sizeof(buffer[0]));
    dialog.lpstrDefExt = L"docx";
    dialog.Flags = OFN_PATHMUSTEXIST | OFN_OVERWRITEPROMPT | OFN_NOCHANGEDIR;
    dialog.lpstrTitle = L"Save Word document";
    if (!GetSaveFileNameW(&dialog)) return false;
    path = buffer;
    return true;
}

bool shift_pressed() { return (GetKeyState(VK_SHIFT) & 0x8000) != 0; }
bool control_pressed() { return (GetKeyState(VK_CONTROL) & 0x8000) != 0; }

size_t paragraph_index(const Document& doc, NodeId id) {
    const auto paragraphs = doc.paragraphs();
    for (size_t i = 0; i < paragraphs.size(); ++i)
        if (paragraphs[i]->id == id) return i;
    return paragraphs.size();
}

size_t section_index_for_paragraph(const Document& doc, NodeId id) {
    if (doc.sections.empty()) return 0;
    size_t current = 0;
    for (const auto& block : doc.body) {
        if (detail::block_contains_paragraph(block, id))
            return std::min(current, doc.sections.size() - 1);
        if (current + 1 < doc.sections.size() && doc.sections[current].ends_at_paragraph &&
            detail::block_contains_paragraph(block, *doc.sections[current].ends_at_paragraph))
            ++current;
    }
    return std::min(current, doc.sections.size() - 1);
}

bool page_setup_equal(const PageSetup& a, const PageSetup& b) {
    return a.width_twips == b.width_twips && a.height_twips == b.height_twips &&
           a.margin_top_twips == b.margin_top_twips &&
           a.margin_bottom_twips == b.margin_bottom_twips &&
           a.margin_left_twips == b.margin_left_twips &&
           a.margin_right_twips == b.margin_right_twips &&
           a.header_distance_twips == b.header_distance_twips &&
           a.footer_distance_twips == b.footer_distance_twips &&
           a.orientation == b.orientation && a.columns == b.columns &&
           a.line_numbers == b.line_numbers;
}

size_t count_words(const std::string& utf8) {
    std::wstring text;
    if (!utf8_to_wide(utf8, text)) return 0;
    size_t words = 0;
    bool in_word = false;
    for (const wchar_t ch : text) {
        const bool space = std::iswspace(ch) != 0;
        if (!space && !in_word) ++words;
        in_word = !space;
    }
    return words;
}

Anchor clamp_anchor(const Document& doc, Anchor value) {
    const auto paragraphs = doc.paragraphs();
    if (paragraphs.empty()) return Anchor{};
    if (const Paragraph* paragraph = doc.paragraph(value.paragraph)) {
        value.offset = std::min(value.offset, paragraph->char_len());
        return value;
    }
    return Anchor{paragraphs.front()->id, 0};
}

bool anchor_after(const Document& doc, const Anchor& a, const Anchor& b) {
    const size_t ai = paragraph_index(doc, a.paragraph);
    const size_t bi = paragraph_index(doc, b.paragraph);
    if (ai != bi) return ai > bi;
    return a.offset > b.offset;
}

} // namespace

DesktopApplication::DesktopApplication(HINSTANCE, HWND hwnd)
    : hwnd_(hwnd),
      editor_(std::make_unique<Editor>(Document::blank("Untitled"))),
      commands_(build_core_commands()), measurer_(), canvas_(hwnd, measurer_), shell_(hwnd) {}

bool DesktopApplication::initialize() {
    if (!measurer_.valid() || !canvas_.valid()) {
        show_error("DirectWrite or Direct2D could not be initialized.");
        return false;
    }
    sync_from_editor();
    update_title();
    return ensure_layout();
}

void DesktopApplication::show_error(const std::string& message) {
    std::wstring wide;
    if (utf8_to_wide(message, wide))
        MessageBoxW(hwnd_, wide.c_str(), L"AuraWord", MB_OK | MB_ICONERROR);
    else
        MessageBoxA(hwnd_, message.c_str(), "AuraWord", MB_OK | MB_ICONERROR);
}

void DesktopApplication::update_title() {
    std::wstring name = path_.empty() ? L"Document 1" : path_;
    if (!path_.empty()) {
        const size_t slash = path_.find_last_of(L"\\/");
        if (slash != std::wstring::npos) name = path_.substr(slash + 1);
    }
    std::wstring window_name = name;
    if (dirty_) window_name = L"*" + window_name;
    shell_.set_document_name(window_name);
    const std::wstring title = L"AuraWord — " + window_name;
    SetWindowTextW(hwnd_, title.c_str());
}

void DesktopApplication::sync_from_editor() {
    if (!editor_) return;
    Anchor start = clamp_anchor(editor_->doc, editor_->selection.start);
    Anchor end = clamp_anchor(editor_->doc, editor_->selection.end);
    if (anchor_after(editor_->doc, start, end)) std::swap(start, end);
    anchor_ = start;
    caret_ = end;
    editor_->selection = Selection{start, end};
}

void DesktopApplication::sync_editor_selection() {
    if (!editor_) return;
    anchor_ = clamp_anchor(editor_->doc, anchor_);
    caret_ = clamp_anchor(editor_->doc, caret_);
    Anchor start = anchor_;
    Anchor end = caret_;
    if (anchor_after(editor_->doc, start, end)) std::swap(start, end);
    editor_->selection = Selection{start, end};
}

void DesktopApplication::set_caret(const Anchor& requested, bool extend_selection) {
    if (!editor_) return;
    const Anchor next = clamp_anchor(editor_->doc, requested);
    if (!extend_selection) anchor_ = next;
    caret_ = next;
    sync_editor_selection();
    caret_scroll_pending_ = true;
    ensure_caret_visible();
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void DesktopApplication::ensure_caret_visible() {
    if (!editor_ || layout_.pages.empty()) return;
    // Keep the actual caret during a backward drag selection.  Selection::end
    // is normalized document order and can be the anchor in that case.
    const Anchor& caret = caret_;
    const LayoutPage* caret_page = nullptr;
    const LayoutLine* caret_line = nullptr;
    for (const auto& page : layout_.pages) {
        for (const auto& line : page.lines) {
            if (line.paragraph == caret.paragraph && caret.offset >= line.start &&
                caret.offset < line.end) {
                caret_page = &page;
                caret_line = &line;
                break;
            }
        }
        if (caret_line) break;
    }
    if (!caret_line) {
        for (const auto& page : layout_.pages) {
            for (const auto& line : page.lines) {
                if (line.paragraph == caret.paragraph && caret.offset == line.start) {
                    caret_page = &page;
                    caret_line = &line;
                    break;
                }
            }
            if (caret_line) break;
        }
    }
    if (!caret_line) {
        for (const auto& page : layout_.pages) {
            for (const auto& line : page.lines) {
                if (line.paragraph == caret.paragraph && caret.offset <= line.end &&
                    (!caret_line || line.end >= caret_line->end)) {
                    caret_page = &page;
                    caret_line = &line;
                }
            }
        }
    }
    if (!caret_page || !caret_line) return;

    const float zoom = zoom_ > 0.01f ? zoom_ : 1.0f;
    const float top = page_top_dips(layout_, caret_page->index) +
                      static_cast<float>(caret_page->page_setup.margin_top_twips) / kTwipsPerDip +
                      caret_line->y_twips / kTwipsPerDip;
    const float bottom = top + caret_line->height_twips / kTwipsPerDip;
    const float visible_height = shell_.content_height_dips() / zoom;
    if (top < scroll_dips_) {
        scroll_dips_ = top;
    } else if (bottom > scroll_dips_ + visible_height) {
        scroll_dips_ = bottom - visible_height;
    }

    const float viewport_width = shell_.content_width_dips() / zoom;
    if (viewport_width > 0.0f) {
        const float page_width = page_width_dips(layout_, *caret_page);
        const float page_left = std::max(kPageOuterMarginDips,
                                         (viewport_width - page_width) / 2.0f);
        const float line_left = page_left +
            static_cast<float>(caret_page->page_setup.margin_left_twips) / kTwipsPerDip +
            caret_line->x_twips / kTwipsPerDip;
        float caret_x = line_left;
        const LayoutRun* caret_run = nullptr;
        for (const auto& run : caret_line->runs) {
            if (caret.offset == run.start) {
                caret_run = &run;
                break;
            }
            if (caret.offset > run.start && caret.offset < run.end) {
                caret_run = &run;
                break;
            }
            if (caret.offset == run.end) caret_run = &run;
        }
        if (!caret_run && !caret_line->runs.empty())
            caret_run = caret.offset <= caret_line->start ? &caret_line->runs.front()
                                                           : &caret_line->runs.back();
        if (caret_run) {
            const size_t count = Editor::utf8_len(caret_run->text);
            size_t local = caret.offset > caret_run->start ? caret.offset - caret_run->start : 0;
            local = std::min(local, count);
            float prefix = 0.0f;
            if (local >= count) {
                prefix = caret_run->width_twips;
            } else if (local > 0 && caret_run->kind == LayoutRun::Kind::Text) {
                const auto chars = Editor::utf8_chars(caret_run->text);
                std::string prefix_text;
                for (size_t i = 0; i < local; ++i) prefix_text += chars[i];
                prefix = measurer_.measure(prefix_text, caret_run->props);
                if (!measurer_.measurement_ok())
                    prefix = caret_run->width_twips * static_cast<float>(local) /
                             static_cast<float>(std::max<size_t>(1, count));
            } else if (local > 0 && count > 0) {
                prefix = caret_run->width_twips * static_cast<float>(local) /
                         static_cast<float>(count);
            }
            caret_x = line_left + caret_run->x_twips / kTwipsPerDip + prefix / kTwipsPerDip;
        }
        if (caret_x < scroll_x_dips_) {
            scroll_x_dips_ = caret_x;
        } else if (caret_x > scroll_x_dips_ + viewport_width) {
            scroll_x_dips_ = caret_x - viewport_width;
        }
    }
    clamp_scroll();
}

void DesktopApplication::after_edit(bool changed) {
    if (changed) {
        dirty_ = true;
        layout_dirty_ = true;
        caret_scroll_pending_ = true;
    }
    sync_from_editor();
    update_title();
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void DesktopApplication::mark_saved() {
    dirty_ = false;
    update_title();
    InvalidateRect(hwnd_, nullptr, TRUE);
}

bool DesktopApplication::ensure_layout() {
    if (!editor_ || !measurer_.valid()) return false;
    bool measurement_failed = false;
    if (layout_dirty_) {
        const uint64_t failures_before = measurer_.measurement_failures();
        layout_ = layout_document(editor_->doc, measurer_);
        layout_dirty_ = false;
        measurement_failed = measurer_.measurement_failures() != failures_before;
    }
    if (measurement_failed) {
        if (!measurement_error_shown_) {
            measurement_error_shown_ = true;
            show_error("DirectWrite could not measure the document text.");
        }
        return false;
    }
    measurement_error_shown_ = false;
    clamp_scroll();
    return true;
}

void DesktopApplication::paint() {
    if (editor_ && ensure_layout()) {
        if (caret_scroll_pending_) {
            ensure_caret_visible();
            caret_scroll_pending_ = false;
        }
        size_t current_page = 0;
        for (size_t i = 0; i < layout_.pages.size(); ++i) {
            for (const auto& line : layout_.pages[i].lines) {
                if (line.paragraph == caret_.paragraph && caret_.offset >= line.start &&
                    caret_.offset <= line.end) {
                    current_page = i;
                    break;
                }
            }
        }
        if (!layout_.pages.empty()) {
            const auto& page = layout_.pages[current_page];
            const float page_top = page_top_dips(layout_, current_page);
            const float page_height = page_height_dips(layout_, page);
            shell_.set_vertical_ruler_geometry(page_top, page_height, scroll_dips_);
            shell_.set_horizontal_ruler_scroll(scroll_x_dips_);
            shell_.set_ruler_geometry(page_width_dips(layout_, page),
                                      static_cast<float>(page.page_setup.margin_left_twips) / kTwipsPerDip,
                                      static_cast<float>(page.page_setup.margin_right_twips) / kTwipsPerDip,
                                      zoom_);
        }
        const size_t words = count_words(editor_->doc.plain_text());
        shell_.set_status_info(current_page + 1, layout_.pages.size(), words, zoom_);
        const bool painted = canvas_.render(layout_, editor_->doc, *editor_, zoom_,
                                            scroll_dips_, scroll_x_dips_, shell_.content_top_dips(),
                                            shell_.content_left_dips(), shell_.content_height_dips());
        if (painted) {
            paint_error_shown_ = false;
        } else if (!paint_error_shown_) {
            paint_error_shown_ = true;
            show_error("Direct2D could not paint the document.");
        }
    }
    // GDI paints the native chrome after Direct2D, so the document is clipped
    // visually by the opaque title/tab/ribbon areas without a web view.
    shell_.paint();
}

bool DesktopApplication::confirm_discard() {
    if (!dirty_) return true;
    const int answer = MessageBoxW(hwnd_,
        L"The document has unsaved changes. Discard them?",
        L"AuraWord", MB_YESNOCANCEL | MB_ICONWARNING);
    return answer == IDYES;
}

void DesktopApplication::new_document() {
    if (!confirm_discard()) return;
    editor_ = std::make_unique<Editor>(Document::blank("Untitled"));
    path_.clear();
    dirty_ = false;
    layout_dirty_ = true;
    measurement_error_shown_ = false;
    paint_error_shown_ = false;
    scroll_dips_ = 0.0f;
    scroll_x_dips_ = 0.0f;
    sync_from_editor();
    update_title();
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void DesktopApplication::open_document() {
    if (!confirm_discard()) return;
    std::wstring path;
    if (choose_open_file(hwnd_, path)) (void)load_path(path);
}

bool DesktopApplication::load_path(const std::wstring& path) {
    std::vector<uint8_t> bytes;
    std::string error;
    if (!read_bytes(path, bytes, error)) {
        show_error(error);
        return false;
    }
    Document document;
    if (!ooxml::read_docx(bytes, document, error)) {
        show_error("DOCX import failed: " + error);
        return false;
    }
    if (document.paragraphs().empty()) {
        show_error("DOCX import failed: the document has no editable paragraphs.");
        return false;
    }
    editor_ = std::make_unique<Editor>(std::move(document));
    path_ = path;
    dirty_ = false;
    layout_dirty_ = true;
    measurement_error_shown_ = false;
    paint_error_shown_ = false;
    scroll_dips_ = 0.0f;
    scroll_x_dips_ = 0.0f;
    sync_from_editor();
    update_title();
    InvalidateRect(hwnd_, nullptr, TRUE);
    return true;
}

bool DesktopApplication::save_path(const std::wstring& path) {
    if (!editor_) return false;
    std::vector<uint8_t> bytes;
    std::string error;
    if (!ooxml::write_docx(editor_->doc, bytes, error)) {
        show_error("DOCX export failed: " + error);
        return false;
    }
    if (!write_bytes_atomic(path, bytes, error)) {
        show_error(error);
        return false;
    }
    return true;
}

bool DesktopApplication::save_document(bool save_as) {
    if (!editor_) return false;
    std::wstring target = path_;
    if (save_as || target.empty()) {
        if (!choose_save_file(hwnd_, target)) return false;
    }
    if (!save_path(target)) return false;
    path_ = target;
    mark_saved();
    return true;
}

void DesktopApplication::execute(CommandId id) {
    if (!editor_ || !commands_.has(id)) return;
    const size_t before = editor_->mutation_serial();
    if (commands_.execute(id, *editor_))
        after_edit(editor_->mutation_serial() != before);
}

void DesktopApplication::move_horizontal(int direction, bool extend_selection) {
    if (!editor_) return;
    if (!extend_selection && !editor_->selection.is_collapsed()) {
        set_caret(direction < 0 ? editor_->selection.start : editor_->selection.end, false);
        return;
    }
    const auto paragraphs = editor_->doc.paragraphs();
    if (paragraphs.empty()) return;
    size_t index = paragraph_index(editor_->doc, caret_.paragraph);
    if (index == paragraphs.size()) return;
    Anchor next = clamp_anchor(editor_->doc, caret_);
    if (direction < 0) {
        if (next.offset > 0) {
            --next.offset;
        } else if (index > 0) {
            --index;
            next = Anchor{paragraphs[index]->id, paragraphs[index]->char_len()};
        }
    } else {
        if (next.offset < paragraphs[index]->char_len()) {
            ++next.offset;
        } else if (index + 1 < paragraphs.size()) {
            ++index;
            next = Anchor{paragraphs[index]->id, 0};
        }
    }
    set_caret(next, extend_selection);
}

void DesktopApplication::move_vertical(int direction, bool extend_selection) {
    if (!editor_) return;
    if (!ensure_layout()) return;

    // Move between visual lines, not just paragraphs.  This is important for
    // wrapped paragraphs and for documents with several pages.  The source
    // column is retained as a portable approximation; Canvas remains the
    // authority for exact pixel hit-testing.
    std::vector<const LayoutLine*> lines;
    for (const auto& page : layout_.pages)
        for (const auto& line : page.lines) lines.push_back(&line);
    size_t current = lines.size();
    for (size_t i = 0; i < lines.size(); ++i) {
        const auto& line = *lines[i];
        if (line.paragraph == caret_.paragraph && caret_.offset >= line.start &&
            caret_.offset <= line.end) {
            current = i;
            break;
        }
    }
    if (current < lines.size()) {
        const int next = static_cast<int>(current) + direction;
        if (next >= 0 && next < static_cast<int>(lines.size())) {
            const auto& source = *lines[current];
            const auto& target = *lines[static_cast<size_t>(next)];
            const size_t column = caret_.offset > source.start ? caret_.offset - source.start : 0;
            const size_t target_length = target.end > target.start ? target.end - target.start : 0;
            set_caret(Anchor{target.paragraph, target.start + std::min(column, target_length)},
                      extend_selection);
            return;
        }
        return;
    }

    // Fallback for a caret in a part of the model not represented by layout
    // (for example an unrendered object story).
    const auto paragraphs = editor_->doc.paragraphs();
    const size_t index = paragraph_index(editor_->doc, caret_.paragraph);
    if (index == paragraphs.size()) return;
    const int next_index = static_cast<int>(index) + direction;
    if (next_index < 0 || next_index >= static_cast<int>(paragraphs.size())) return;
    const Paragraph* target = paragraphs[static_cast<size_t>(next_index)];
    set_caret(Anchor{target->id, std::min(caret_.offset, target->char_len())}, extend_selection);
}

void DesktopApplication::move_to_document_boundary(bool first) {
    if (!editor_) return;
    const auto paragraphs = editor_->doc.paragraphs();
    if (paragraphs.empty()) return;
    if (first) set_caret(Anchor{paragraphs.front()->id, 0}, shift_pressed());
    else set_caret(Anchor{paragraphs.back()->id, paragraphs.back()->char_len()}, shift_pressed());
}

void DesktopApplication::move_to_visual_line_boundary(bool first, bool extend_selection) {
    if (!editor_) return;

    Anchor next;
    bool found = ensure_layout() && visual_line_boundary(layout_, caret_, first, next);
    if (!found) {
        // Preserve basic keyboard navigation if a measurement/layout backend
        // is unavailable or a story is not represented in the layout.
        const Paragraph* paragraph = editor_->doc.paragraph(caret_.paragraph);
        if (!paragraph) return;
        next = Anchor{paragraph->id, first ? 0 : paragraph->char_len()};
    }
    set_caret(next, extend_selection);
}

void DesktopApplication::backspace() {
    if (!editor_) return;
    sync_editor_selection();
    const size_t before = editor_->mutation_serial();
    if (editor_->delete_backward()) after_edit(editor_->mutation_serial() != before);
}

void DesktopApplication::forward_delete() {
    if (!editor_) return;
    sync_editor_selection();
    const size_t before = editor_->mutation_serial();
    if (editor_->delete_forward()) after_edit(editor_->mutation_serial() != before);
}

void DesktopApplication::key_down(WPARAM key, LPARAM flags) {
    (void)flags;
    if (!editor_) return;
    const bool control = control_pressed();
    const bool shift = shift_pressed();
    if (control) {
        switch (key) {
            case 'N': new_document(); return;
            case 'O': open_document(); return;
            case 'S': (void)save_document(shift); return;
            case 'Z': execute(shift ? CommandId::HomeRedo : CommandId::HomeUndo); return;
            case 'Y': execute(CommandId::HomeRedo); return;
            case 'B': execute(CommandId::HomeBold); return;
            case 'I': execute(CommandId::HomeItalic); return;
            case 'U': execute(CommandId::HomeUnderline); return;
            case 'C': (void)copy_selection_to_clipboard(); return;
            case 'X':
                if (copy_selection_to_clipboard()) {
                    sync_editor_selection();
                    const size_t before = editor_->mutation_serial();
                    if (editor_->delete_selection()) after_edit(editor_->mutation_serial() != before);
                }
                return;
            case 'V': (void)paste_from_clipboard(); return;
            case 'L': execute(CommandId::HomeAlignLeft); return;
            case 'E': execute(shift ? CommandId::ReviewTrackChanges : CommandId::HomeAlignCenter); return;
            case 'R': execute(CommandId::HomeAlignRight); return;
            case 'J': execute(CommandId::HomeAlignJustify); return;
            case 'A': {
                const auto paragraphs = editor_->doc.paragraphs();
                if (!paragraphs.empty()) {
                    anchor_ = Anchor{paragraphs.front()->id, 0};
                    caret_ = Anchor{paragraphs.back()->id, paragraphs.back()->char_len()};
                    sync_editor_selection();
                    InvalidateRect(hwnd_, nullptr, TRUE);
                }
                return;
            }
            case VK_HOME: move_to_document_boundary(true); return;
            case VK_END: move_to_document_boundary(false); return;
            case VK_F1: shell_.toggle_collapsed(); return;
            case VK_ADD: case VK_OEM_PLUS:
                zoom_ = std::min(400.0f, zoom_ + 0.1f); clamp_scroll();
                InvalidateRect(hwnd_, nullptr, TRUE); return;
            case VK_SUBTRACT: case VK_OEM_MINUS:
                zoom_ = std::max(10.0f, zoom_ - 0.1f); clamp_scroll();
                InvalidateRect(hwnd_, nullptr, TRUE); return;
            default: break;
        }
    }

    switch (key) {
        case VK_LEFT: move_horizontal(-1, shift); return;
        case VK_RIGHT: move_horizontal(1, shift); return;
        case VK_UP: move_vertical(-1, shift); return;
        case VK_DOWN: move_vertical(1, shift); return;
        case VK_HOME: move_to_visual_line_boundary(true, shift); return;
        case VK_END: move_to_visual_line_boundary(false, shift); return;
        case VK_BACK: backspace(); return;
        case VK_DELETE: forward_delete(); return;
        case VK_RETURN: {
            sync_editor_selection();
            const size_t before = editor_->mutation_serial();
            if (editor_->split_paragraph()) after_edit(editor_->mutation_serial() != before);
            return;
        }
        case VK_TAB: {
            sync_editor_selection();
            const size_t before = editor_->mutation_serial();
            if (editor_->insert_tab()) after_edit(editor_->mutation_serial() != before);
            return;
        }
        case VK_PRIOR: vertical_scroll(SB_PAGEUP); return;
        case VK_NEXT: vertical_scroll(SB_PAGEDOWN); return;
        case VK_ESCAPE: set_caret(caret_, false); return;
        default: break;
    }
}

void DesktopApplication::char_input(WCHAR key) {
    if (!editor_ || key < 32 || key == 127) return;
    std::wstring wide;
    if (key >= 0xd800 && key <= 0xdbff) {
        pending_high_surrogate_ = key;
        return;
    }
    if (key >= 0xdc00 && key <= 0xdfff) {
        if (!pending_high_surrogate_) return;
        wide.push_back(pending_high_surrogate_);
        wide.push_back(key);
        pending_high_surrogate_ = 0;
    } else {
        // A high surrogate not followed by a low surrogate is not valid UTF-16.
        pending_high_surrogate_ = 0;
        wide.push_back(key);
    }
    std::string utf8;
    if (!wide_to_utf8(wide, utf8)) return;
    sync_editor_selection();
    const size_t before = editor_->mutation_serial();
    if (editor_->insert_text(utf8)) after_edit(editor_->mutation_serial() != before);
}

void DesktopApplication::ime_input(const std::wstring& text) {
    for (const WCHAR key : text) char_input(key);
}

void DesktopApplication::dpi_changed() {
    layout_dirty_ = true;
    clamp_scroll();
    InvalidateRect(hwnd_, nullptr, TRUE);
}

bool DesktopApplication::title_bar_hit(POINT point) {
    return shell_.title_bar_hit(point);
}

void DesktopApplication::mouse_down(POINT point, bool extend_selection) {
    if (!editor_) return;
    const ShellHit shell_hit = shell_.hit_test(point);
    // Temporary runtime diagnostic for the Windows smoke harness. Remove this
    // instrumentation after the title-bar hit-test defect is corrected.
    const std::wstring debug_title = L"AuraWord debug hit=" +
        std::to_wstring(static_cast<int>(shell_hit.kind)) + L" command=" +
        std::to_wstring(shell_hit.command) + L" point=" + std::to_wstring(point.x) +
        L"," + std::to_wstring(point.y);
    SetWindowTextW(hwnd_, debug_title.c_str());
    switch (shell_hit.kind) {
        case ShellHitKind::Minimize:
            (void)SendMessageW(hwnd_, WM_SYSCOMMAND, SC_MINIMIZE, 0);
            return;
        case ShellHitKind::Maximize: {
            // Window commands must not be issued while the document drag
            // capture owns the mouse button. Release it before SC_MAXIMIZE;
            // otherwise Win32 can ignore the command during this mouse-down.
            if (GetCapture() == hwnd_) ReleaseCapture();
            const LRESULT result = SendMessageW(hwnd_, WM_SYSCOMMAND,
                               IsZoomed(hwnd_) ? SC_RESTORE : SC_MAXIMIZE, 0);
            SetWindowTextW(hwnd_, (debug_title + L" after-command result=" +
                                   std::to_wstring(result) + L" zoomed=" +
                                   std::to_wstring(IsZoomed(hwnd_) != 0)).c_str());
            return;
        }
        case ShellHitKind::Close:
            close_requested();
            return;
        case ShellHitKind::Tab:
            shell_.set_active_tab(shell_hit.tab);
            return;
        case ShellHitKind::FileMenu:
            show_file_menu(point);
            return;
        case ShellHitKind::Command:
            shell_.set_pressed(shell_hit.enabled ? shell_hit.command : SC_NONE);
            if (shell_hit.enabled && shell_hit.command != SC_NONE)
                handle_shell_command(shell_hit.command, point);
            return;
        case ShellHitKind::None:
            break;
    }
    // Clicking an empty part of the custom chrome must not move the caret.
    const UINT dpi = GetDpiForWindow(hwnd_);
    const float scale = (dpi == 0 ? 96.0f : static_cast<float>(dpi)) / 96.0f;
    const float content_top_pixels = shell_.content_top_dips() * scale;
    const float content_left_pixels = shell_.content_left_dips() * scale;
    const float content_bottom_pixels =
        (shell_.content_top_dips() + shell_.content_height_dips()) * scale;
    if (point.y < static_cast<LONG>(content_top_pixels) ||
        point.x < static_cast<LONG>(content_left_pixels) ||
        point.y >= static_cast<LONG>(content_bottom_pixels)) return;
    if (!ensure_layout()) return;
    SetFocus(hwnd_);
    dragging_ = true;
    Anchor hit{};
    if (canvas_.hit_test(layout_, editor_->doc, point, zoom_, scroll_dips_, scroll_x_dips_,
                         shell_.content_top_dips(), shell_.content_left_dips(),
                         shell_.content_height_dips(), hit)) {
        if (!extend_selection) anchor_ = hit;
        caret_ = hit;
        sync_editor_selection();
        InvalidateRect(hwnd_, nullptr, TRUE);
    }
}

void DesktopApplication::mouse_move(POINT point) {
    shell_.set_hover(point);
    if (!dragging_ || !editor_ || !ensure_layout()) return;
    Anchor hit{};
    if (canvas_.hit_test(layout_, editor_->doc, point, zoom_, scroll_dips_, scroll_x_dips_,
                         shell_.content_top_dips(), shell_.content_left_dips(),
                         shell_.content_height_dips(), hit)) {
        caret_ = hit;
        sync_editor_selection();
        InvalidateRect(hwnd_, nullptr, TRUE);
    }
}

void DesktopApplication::mouse_up() {
    dragging_ = false;
    shell_.set_pressed(SC_NONE);
    wchar_t previous[512]{};
    GetWindowTextW(hwnd_, previous, static_cast<int>(std::size(previous)));
    SetWindowTextW(hwnd_, (std::wstring(previous) + L" | mouse-up zoomed=" +
                           std::to_wstring(IsZoomed(hwnd_) != 0)).c_str());
}

void DesktopApplication::clamp_scroll() {
    if (!editor_) return;
    const float zoom = zoom_ > 0.01f ? zoom_ : 1.0f;
    const float visible_y = shell_.content_height_dips() / zoom;
    const float visible_x = shell_.content_width_dips() / zoom;
    float total_y = 2.0f * kPageOuterMarginDips;
    float max_page_width = 0.0f;
    for (size_t i = 0; i < layout_.pages.size(); ++i) {
        total_y += page_height_dips(layout_, layout_.pages[i]);
        if (i + 1 < layout_.pages.size()) total_y += kPageGapDips;
        max_page_width = std::max(max_page_width, page_width_dips(layout_, layout_.pages[i]));
    }
    const float maximum_y = std::max(0.0f, total_y - visible_y);
    const float total_x = max_page_width + 2.0f * kPageOuterMarginDips;
    const float maximum_x = std::max(0.0f, total_x - visible_x);
    scroll_dips_ = std::max(0.0f, std::min(scroll_dips_, maximum_y));
    scroll_x_dips_ = std::max(0.0f, std::min(scroll_x_dips_, maximum_x));

    SCROLLINFO info{};
    info.cbSize = sizeof(info);
    info.fMask = SIF_RANGE | SIF_PAGE | SIF_POS;
    info.nMin = 0;
    info.nMax = static_cast<int>(std::ceil(maximum_y));
    info.nPage = static_cast<UINT>(std::max(1.0f, std::ceil(visible_y)));
    info.nPos = static_cast<int>(std::lround(scroll_dips_));
    (void)SetScrollInfo(hwnd_, SB_VERT, &info, TRUE);

    info = SCROLLINFO{};
    info.cbSize = sizeof(info);
    info.fMask = SIF_RANGE | SIF_PAGE | SIF_POS;
    info.nMin = 0;
    info.nMax = static_cast<int>(std::ceil(maximum_x));
    info.nPage = static_cast<UINT>(std::max(1.0f, std::ceil(visible_x)));
    info.nPos = static_cast<int>(std::lround(scroll_x_dips_));
    (void)SetScrollInfo(hwnd_, SB_HORZ, &info, TRUE);
}

void DesktopApplication::wheel(int delta) {
    if ((GetKeyState(VK_SHIFT) & 0x8000) != 0) {
        horizontal_wheel(-delta);
        return;
    }
    scroll_dips_ -= (static_cast<float>(delta) / 120.0f) * kWheelStepDips;
    clamp_scroll();
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void DesktopApplication::horizontal_wheel(int delta) {
    scroll_x_dips_ += (static_cast<float>(delta) / 120.0f) * kWheelStepDips;
    clamp_scroll();
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void DesktopApplication::vertical_scroll(WPARAM command, int position) {
    const float page = shell_.content_height_dips() / (zoom_ > 0.01f ? zoom_ : 1.0f);
    switch (command) {
        case SB_LINEUP: scroll_dips_ -= kWheelStepDips; break;
        case SB_LINEDOWN: scroll_dips_ += kWheelStepDips; break;
        case SB_PAGEUP: scroll_dips_ -= page; break;
        case SB_PAGEDOWN: scroll_dips_ += page; break;
        case SB_TOP: scroll_dips_ = 0.0f; break;
        case SB_BOTTOM: scroll_dips_ = 1000000.0f; break;
        case SB_THUMBPOSITION:
        case SB_THUMBTRACK: scroll_dips_ = static_cast<float>(position); break;
        default: break;
    }
    clamp_scroll();
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void DesktopApplication::horizontal_scroll(WPARAM command, int position) {
    const float page = shell_.content_width_dips() / (zoom_ > 0.01f ? zoom_ : 1.0f);
    switch (command) {
        case SB_LINELEFT: scroll_x_dips_ -= kWheelStepDips; break;
        case SB_LINERIGHT: scroll_x_dips_ += kWheelStepDips; break;
        case SB_PAGELEFT: scroll_x_dips_ -= page; break;
        case SB_PAGERIGHT: scroll_x_dips_ += page; break;
        case SB_LEFT: scroll_x_dips_ = 0.0f; break;
        case SB_RIGHT: scroll_x_dips_ = 1000000.0f; break;
        case SB_THUMBPOSITION:
        case SB_THUMBTRACK: scroll_x_dips_ = static_cast<float>(position); break;
        default: break;
    }
    clamp_scroll();
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void DesktopApplication::show_file_menu(POINT point) {
    POINT screen = point;
    (void)ClientToScreen(hwnd_, &screen);
    HMENU menu = CreatePopupMenu();
    if (!menu) return;
    AppendMenuW(menu, MF_STRING, IDM_FILE_NEW, L"Создать");
    AppendMenuW(menu, MF_STRING, IDM_FILE_OPEN, L"Открыть…");
    AppendMenuW(menu, MF_SEPARATOR, 0, nullptr);
    AppendMenuW(menu, MF_STRING, IDM_FILE_SAVE, L"Сохранить");
    AppendMenuW(menu, MF_STRING, IDM_FILE_SAVE_AS, L"Сохранить как…");
    AppendMenuW(menu, MF_SEPARATOR, 0, nullptr);
    AppendMenuW(menu, MF_STRING, IDM_FILE_EXIT, L"Выход");
    const UINT chosen = TrackPopupMenu(menu, TPM_LEFTALIGN | TPM_TOPALIGN | TPM_RETURNCMD,
                                       screen.x, screen.y, 0, hwnd_, nullptr);
    DestroyMenu(menu);
    if (chosen) command(static_cast<int>(chosen));
}

void DesktopApplication::show_font_menu(bool size) {
    POINT screen{};
    // The ribbon owns the pointer position; use the current cursor when this
    // menu is opened from a combo box.
    (void)GetCursorPos(&screen);
    HMENU menu = CreatePopupMenu();
    if (!menu) return;
    if (size) {
        const wchar_t* labels[] = {L"8", L"9", L"10", L"11", L"12", L"14", L"16",
                                   L"18", L"20", L"24", L"28", L"36", L"48", L"72"};
        for (size_t i = 0; i < std::size(labels); ++i)
            AppendMenuW(menu, MF_STRING, kFontSizeMenuBase + static_cast<int>(i), labels[i]);
    } else {
        const wchar_t* fonts[] = {L"Calibri", L"Aptos", L"Arial", L"Times New Roman",
                                  L"Cambria", L"Georgia", L"Segoe UI"};
        for (size_t i = 0; i < std::size(fonts); ++i)
            AppendMenuW(menu, MF_STRING, kFontFamilyMenuBase + static_cast<int>(i), fonts[i]);
    }
    const UINT chosen = TrackPopupMenu(menu, TPM_LEFTALIGN | TPM_TOPALIGN | TPM_RETURNCMD,
                                       screen.x, screen.y, 0, hwnd_, nullptr);
    DestroyMenu(menu);
    if (chosen) command(static_cast<int>(chosen));
}

void DesktopApplication::show_page_menu(int command_id) {
    POINT screen{};
    (void)GetCursorPos(&screen);
    HMENU menu = CreatePopupMenu();
    if (!menu) return;
    if (command_id == SC_MARGINS) {
        const wchar_t* labels[] = {L"Обычные", L"Узкие", L"Умеренные", L"Широкие"};
        for (size_t i = 0; i < std::size(labels); ++i)
            AppendMenuW(menu, MF_STRING, kMarginMenuBase + static_cast<int>(i), labels[i]);
    } else if (command_id == SC_ORIENTATION) {
        AppendMenuW(menu, MF_STRING, kOrientationMenuBase, L"Книжная");
        AppendMenuW(menu, MF_STRING, kOrientationMenuBase + 1, L"Альбомная");
    } else if (command_id == SC_PAGE_SIZE) {
        const wchar_t* labels[] = {L"A4", L"Letter", L"Legal", L"A3"};
        for (size_t i = 0; i < std::size(labels); ++i)
            AppendMenuW(menu, MF_STRING, kPageSizeMenuBase + static_cast<int>(i), labels[i]);
    } else if (command_id == SC_COLUMNS) {
        AppendMenuW(menu, MF_STRING, kColumnsMenuBase, L"Одна");
        AppendMenuW(menu, MF_STRING, kColumnsMenuBase + 1, L"Две");
        AppendMenuW(menu, MF_STRING, kColumnsMenuBase + 2, L"Три");
    }
    const UINT chosen = TrackPopupMenu(menu, TPM_LEFTALIGN | TPM_TOPALIGN | TPM_RETURNCMD,
                                       screen.x, screen.y, 0, hwnd_, nullptr);
    DestroyMenu(menu);
    if (chosen) command(static_cast<int>(chosen));
}

void DesktopApplication::show_paragraph_menu(int command_id) {
    POINT screen{};
    (void)GetCursorPos(&screen);
    HMENU menu = CreatePopupMenu();
    if (!menu) return;
    int base = kLineSpacingMenuBase;
    const wchar_t* labels[] = {L"1,0", L"1,15", L"1,5", L"2,0", L"2,5", L"3,0"};
    size_t count = std::size(labels);
    if (command_id == SC_SPACE_BEFORE) {
        base = kSpaceBeforeMenuBase;
        const wchar_t* before[] = {L"0 пт", L"6 пт", L"12 пт", L"24 пт", L"36 пт"};
        for (size_t i = 0; i < std::size(before); ++i)
            AppendMenuW(menu, MF_STRING, base + static_cast<int>(i), before[i]);
        count = 0;
    } else if (command_id == SC_SPACE_AFTER) {
        base = kSpaceAfterMenuBase;
        const wchar_t* after[] = {L"0 пт", L"6 пт", L"8 пт", L"10 пт", L"12 пт", L"24 пт"};
        for (size_t i = 0; i < std::size(after); ++i)
            AppendMenuW(menu, MF_STRING, base + static_cast<int>(i), after[i]);
        count = 0;
    } else {
        for (size_t i = 0; i < count; ++i)
            AppendMenuW(menu, MF_STRING, base + static_cast<int>(i), labels[i]);
    }
    (void)count;
    const UINT chosen = TrackPopupMenu(menu, TPM_LEFTALIGN | TPM_TOPALIGN | TPM_RETURNCMD,
                                       screen.x, screen.y, 0, hwnd_, nullptr);
    DestroyMenu(menu);
    if (chosen) command(static_cast<int>(chosen));
}

void DesktopApplication::show_symbol_menu() {
    POINT screen{};
    (void)GetCursorPos(&screen);
    HMENU menu = CreatePopupMenu();
    if (!menu) return;
    for (size_t i = 0; i < std::size(kSymbolLabels); ++i)
        AppendMenuW(menu, MF_STRING, kSymbolMenuBase + static_cast<UINT_PTR>(i), kSymbolLabels[i]);
    const UINT chosen = TrackPopupMenu(menu, TPM_LEFTALIGN | TPM_TOPALIGN | TPM_RETURNCMD,
                                       screen.x, screen.y, 0, hwnd_, nullptr);
    DestroyMenu(menu);
    if (chosen) command(static_cast<int>(chosen));
}

void DesktopApplication::show_command_palette(POINT point) {
    POINT screen = point;
    (void)ClientToScreen(hwnd_, &screen);
    HMENU menu = CreatePopupMenu();
    if (!menu) return;
    const std::pair<int, const wchar_t*> items[] = {
        {SC_NEW, L"Создать документ"}, {SC_OPEN, L"Открыть DOCX"},
        {SC_SAVE, L"Сохранить"}, {SC_UNDO, L"Отменить"}, {SC_REDO, L"Повторить"},
        {SC_BOLD, L"Жирный"}, {SC_ITALIC, L"Курсив"}, {SC_UNDERLINE, L"Подчёркнутый"},
        {SC_ALIGN_LEFT, L"По левому краю"}, {SC_ALIGN_CENTER, L"По центру"},
        {SC_ALIGN_RIGHT, L"По правому краю"}, {SC_TRACK_CHANGES, L"Исправления"},
        {SC_ZOOM_100, L"Масштаб 100%"}, {SC_WORD_COUNT, L"Статистика"},
        {SC_ABOUT, L"О программе"},
    };
    for (const auto& [id, label] : items)
        AppendMenuW(menu, MF_STRING, static_cast<UINT_PTR>(id), label);
    const UINT chosen = TrackPopupMenu(menu, TPM_LEFTALIGN | TPM_TOPALIGN | TPM_RETURNCMD,
                                       screen.x, screen.y, 0, hwnd_, nullptr);
    DestroyMenu(menu);
    if (chosen) handle_shell_command(static_cast<int>(chosen), point);
}

bool DesktopApplication::copy_selection_to_clipboard() {
    if (!editor_) return false;
    const std::string text = editor_->selected_text();
    if (text.empty()) return false;
    std::wstring wide;
    if (!utf8_to_wide(text, wide)) return false;
    if (!OpenClipboard(hwnd_)) return false;
    (void)EmptyClipboard();
    HGLOBAL memory = GlobalAlloc(GMEM_MOVEABLE, (wide.size() + 1) * sizeof(wchar_t));
    if (!memory) {
        CloseClipboard();
        return false;
    }
    wchar_t* destination = static_cast<wchar_t*>(GlobalLock(memory));
    if (!destination) {
        GlobalFree(memory);
        CloseClipboard();
        return false;
    }
    std::copy(wide.begin(), wide.end(), destination);
    destination[wide.size()] = L'\0';
    (void)GlobalUnlock(memory);
    if (!SetClipboardData(CF_UNICODETEXT, memory)) {
        GlobalFree(memory);
        CloseClipboard();
        return false;
    }
    CloseClipboard();
    return true;
}

bool DesktopApplication::paste_from_clipboard() {
    if (!editor_ || !OpenClipboard(hwnd_)) return false;
    std::string text;
    if (IsClipboardFormatAvailable(CF_UNICODETEXT)) {
        HANDLE data = GetClipboardData(CF_UNICODETEXT);
        const wchar_t* wide = data ? static_cast<const wchar_t*>(GlobalLock(data)) : nullptr;
        if (wide) {
            (void)wide_to_utf8(wide, text);
            (void)GlobalUnlock(data);
        }
    }
    CloseClipboard();
    if (text.empty()) return false;
    sync_editor_selection();
    const size_t before = editor_->mutation_serial();
    if (!editor_->insert_text(text)) return false;
    after_edit(editor_->mutation_serial() != before);
    return true;
}

void DesktopApplication::apply_style(int command_id) {
    if (!editor_) return;
    const size_t before = editor_->mutation_serial();
    if (command_id == SC_STYLE_NORMAL) {
        (void)editor_->set_para_props([](ParaProps& p) {
            p.style_id = "Normal";
            p.keep_with_next = false;
        });
        (void)editor_->set_char_props([](CharProps& p) {
            p = CharProps{};
        });
    } else if (command_id == SC_STYLE_NO_SPACING) {
        (void)editor_->set_para_props([](ParaProps& p) {
            p.style_id = "NoSpacing";
            p.line_spacing = 1.0f;
            p.space_before_pt = 0.0f;
            p.space_after_pt = 0.0f;
        });
    } else {
        const bool heading1 = command_id == SC_STYLE_HEADING1;
        (void)editor_->set_para_props([heading1](ParaProps& p) {
            p.style_id = heading1 ? "Heading1" : "Heading2";
            p.keep_with_next = true;
            p.space_before_pt = heading1 ? 12.0f : 10.0f;
            p.space_after_pt = 6.0f;
        });
        (void)editor_->set_char_props([heading1](CharProps& p) {
            p.font = heading1 ? "Calibri Light" : "Calibri";
            p.size_pt = heading1 ? 16.0f : 13.0f;
            p.color = "#2f5496";
            p.bold = false;
            p.italic = false;
        });
    }
    after_edit(editor_->mutation_serial() != before);
}

void DesktopApplication::change_page_setup(int command_id, int value) {
    if (!editor_ || editor_->doc.sections.empty()) return;
    const size_t section_index = section_index_for_paragraph(editor_->doc, caret_.paragraph);
    if (section_index >= editor_->doc.sections.size()) return;
    const PageSetup before_page = editor_->doc.sections[section_index].page;
    auto mutate_page = [command_id, value, section_index](Document& document) {
        if (section_index >= document.sections.size()) return;
        PageSetup& page = document.sections[section_index].page;
        if (command_id == SC_MARGINS) {
            const uint32_t vertical[] = {1440, 720, 1440, 1440};
            const uint32_t horizontal[] = {1440, 720, 1080, 2880};
            const int index = std::max(0, std::min(value, 3));
            page.margin_top_twips = vertical[index];
            page.margin_bottom_twips = vertical[index];
            page.margin_left_twips = horizontal[index];
            page.margin_right_twips = horizontal[index];
        } else if (command_id == SC_ORIENTATION) {
            const bool landscape = value != 0;
            if ((page.orientation == "landscape") != landscape)
                std::swap(page.width_twips, page.height_twips);
            page.orientation = landscape ? "landscape" : "portrait";
        } else if (command_id == SC_PAGE_SIZE) {
            uint32_t width = 11906, height = 16838; // A4
            if (value == 1) { width = 12240; height = 15840; }       // Letter
            else if (value == 2) { width = 12240; height = 21360; } // Legal
            else if (value == 3) { width = 16838; height = 23811; } // A3
            if (page.orientation == "landscape") std::swap(width, height);
            page.width_twips = width;
            page.height_twips = height;
        } else if (command_id == SC_COLUMNS) {
            page.columns = static_cast<uint32_t>(std::max(1, std::min(value + 1, 3)));
        }
    };
    Document probe = editor_->doc;
    mutate_page(probe);
    if (page_setup_equal(before_page, probe.sections[section_index].page)) {
        after_edit(false);
        return;
    }
    const size_t before = editor_->mutation_serial();
    (void)editor_->update_document(mutate_page, "Page setup");
    after_edit(editor_->mutation_serial() != before);
}

void DesktopApplication::show_word_count() {
    if (!editor_) return;
    const std::string text = editor_->doc.plain_text();
    std::wstring wide;
    if (!utf8_to_wide(text, wide)) return;
    const std::wstring message = L"Слов: " + std::to_wstring(count_words(text)) +
                                 L"\nСимволов: " + std::to_wstring(Editor::utf8_len(text));
    MessageBoxW(hwnd_, message.c_str(), L"Статистика", MB_OK | MB_ICONINFORMATION);
}

void DesktopApplication::handle_shell_command(int command_id, POINT point) {
    (void)point;
    if (!editor_) return;
    switch (command_id) {
        case SC_NEW: new_document(); return;
        case SC_OPEN: open_document(); return;
        case SC_SAVE: (void)save_document(false); return;
        case SC_SAVE_AS: (void)save_document(true); return;
        case SC_EXIT: close_requested(); return;
        case SC_UNDO: execute(CommandId::HomeUndo); return;
        case SC_REDO: execute(CommandId::HomeRedo); return;
        case SC_CUT:
            if (copy_selection_to_clipboard()) {
                sync_editor_selection();
                const size_t before = editor_->mutation_serial();
                if (editor_->delete_selection()) after_edit(editor_->mutation_serial() != before);
            }
            return;
        case SC_COPY: (void)copy_selection_to_clipboard(); return;
        case SC_PASTE: (void)paste_from_clipboard(); return;
        case SC_SELECT_ALL: {
            const auto paragraphs = editor_->doc.paragraphs();
            if (!paragraphs.empty()) {
                anchor_ = Anchor{paragraphs.front()->id, 0};
                caret_ = Anchor{paragraphs.back()->id, paragraphs.back()->char_len()};
                sync_editor_selection();
                InvalidateRect(hwnd_, nullptr, TRUE);
            }
            return;
        }
        case SC_BOLD: execute(CommandId::HomeBold); return;
        case SC_ITALIC: execute(CommandId::HomeItalic); return;
        case SC_UNDERLINE: execute(CommandId::HomeUnderline); return;
        case SC_STRIKE: execute(CommandId::HomeStrike); return;
        case SC_SUBSCRIPT: execute(CommandId::HomeSubscript); return;
        case SC_SUPERSCRIPT: execute(CommandId::HomeSuperscript); return;
        case SC_FONT_FAMILY: show_font_menu(false); return;
        case SC_FONT_SIZE: show_font_menu(true); return;
        case SC_GROW_FONT:
        case SC_SHRINK_FONT: {
            const size_t before = editor_->mutation_serial();
            const float delta = command_id == SC_GROW_FONT ? 1.0f : -1.0f;
            (void)editor_->set_char_props([delta](CharProps& p) {
                p.size_pt = std::max(1.0f, std::min(256.0f, p.size_pt + delta));
            });
            after_edit(editor_->mutation_serial() != before);
            return;
        }
        case SC_CLEAR_FORMAT: {
            const size_t before = editor_->mutation_serial();
            (void)editor_->set_char_props([](CharProps& p) { p = CharProps{}; });
            after_edit(editor_->mutation_serial() != before);
            return;
        }
        case SC_ALIGN_LEFT: execute(CommandId::HomeAlignLeft); return;
        case SC_ALIGN_CENTER: execute(CommandId::HomeAlignCenter); return;
        case SC_ALIGN_RIGHT: execute(CommandId::HomeAlignRight); return;
        case SC_ALIGN_JUSTIFY: execute(CommandId::HomeAlignJustify); return;
        case SC_LINE_SPACING:
        case SC_SPACE_BEFORE:
        case SC_SPACE_AFTER: show_paragraph_menu(command_id); return;
        case SC_STYLE_NORMAL:
        case SC_STYLE_NO_SPACING:
        case SC_STYLE_HEADING1:
        case SC_STYLE_HEADING2: apply_style(command_id); return;
        case SC_INSERT_DATE: {
            SYSTEMTIME now{};
            GetLocalTime(&now);
            wchar_t buffer[64]{};
            (void)swprintf(buffer, std::size(buffer), L"%02u.%02u.%04u %02u:%02u",
                           static_cast<unsigned>(now.wDay), static_cast<unsigned>(now.wMonth),
                           static_cast<unsigned>(now.wYear), static_cast<unsigned>(now.wHour),
                           static_cast<unsigned>(now.wMinute));
            std::string text;
            if (wide_to_utf8(buffer, text)) {
                sync_editor_selection();
                const size_t before = editor_->mutation_serial();
                if (editor_->insert_text(text)) after_edit(editor_->mutation_serial() != before);
            }
            return;
        }
        case SC_INSERT_SYMBOL: show_symbol_menu(); return;
        case SC_MARGINS:
        case SC_ORIENTATION:
        case SC_PAGE_SIZE:
        case SC_COLUMNS: show_page_menu(command_id); return;
        case SC_TRACK_CHANGES: execute(CommandId::ReviewTrackChanges); return;
        case SC_ACCEPT_REVISION:
        case SC_REJECT_REVISION: {
            sync_editor_selection();
            const Paragraph* paragraph = editor_->doc.paragraph(caret_.paragraph);
            const size_t before = editor_->mutation_serial();
            if (paragraph && paragraph->revision &&
                editor_->resolve_revision(caret_.paragraph, command_id == SC_ACCEPT_REVISION))
                after_edit(editor_->mutation_serial() != before);
            return;
        }
        case SC_ZOOM_IN:
        case SC_ZOOM_OUT:
            zoom_ = std::max(0.1f, std::min(4.0f, zoom_ +
                (command_id == SC_ZOOM_IN ? 0.1f : -0.1f)));
            clamp_scroll();
            InvalidateRect(hwnd_, nullptr, TRUE);
            return;
        case SC_ZOOM_100: zoom_ = 1.0f; clamp_scroll(); InvalidateRect(hwnd_, nullptr, TRUE); return;
        case SC_ZOOM_ONE_PAGE:
            if (!layout_.pages.empty()) {
                const float available = shell_.content_height_dips();
                const float page = page_height_dips(layout_) + 2.0f * kPageOuterMarginDips;
                zoom_ = std::max(0.1f, std::min(4.0f, available / page));
                clamp_scroll();
                InvalidateRect(hwnd_, nullptr, TRUE);
            }
            return;
        case SC_ZOOM_PAGE_WIDTH: {
            const float page = static_cast<float>(layout_.page_setup.width_twips) / kTwipsPerDip;
            if (page > 0.0f) {
                zoom_ = std::max(0.1f, std::min(4.0f, shell_.content_width_dips() / page));
                clamp_scroll();
                InvalidateRect(hwnd_, nullptr, TRUE);
            }
            return;
        }
        case SC_WORD_COUNT: show_word_count(); return;
        case SC_HELP:
            MessageBoxW(hwnd_,
                L"AuraWord Desktop — краткое руководство\n\n"
                L"Введите текст прямо в документе. Ctrl+O — открыть DOCX, Ctrl+S — сохранить.\n"
                L"Ctrl+Z / Ctrl+Y — отменить / повторить. Ctrl+B / I / U — форматирование.\n"
                L"Вкладки ленты переключаются мышью; неподдерживаемые команды отключены.",
                L"Справка", MB_OK | MB_ICONINFORMATION);
            return;
        case SC_ABOUT:
            MessageBoxW(hwnd_,
                L"AuraWord Desktop\nНативное Windows-приложение\nC++20 / Win32 / Direct2D / DirectWrite",
                L"О программе", MB_OK | MB_ICONINFORMATION);
            return;
        case SC_SEARCH: show_command_palette(point); return;
        case SC_TAB_HOME: shell_.set_active_tab(ShellTab::Home); return;
        case SC_TAB_REVIEW: shell_.set_active_tab(ShellTab::Review); return;
        case SC_TAB_VIEW: shell_.set_active_tab(ShellTab::View); return;
        case SC_TOGGLE_RIBBON: shell_.toggle_collapsed(); return;
        case SC_TOGGLE_RULER:
            shell_.toggle_ruler();
            clamp_scroll();
            InvalidateRect(hwnd_, nullptr, TRUE);
            return;
        case SC_WINDOW_MINIMIZE:
            (void)SendMessageW(hwnd_, WM_SYSCOMMAND, SC_MINIMIZE, 0);
            return;
        case SC_WINDOW_MAXIMIZE:
            (void)SendMessageW(hwnd_, WM_SYSCOMMAND, IsZoomed(hwnd_) ? SC_RESTORE : SC_MAXIMIZE, 0);
            return;
        case SC_WINDOW_CLOSE: close_requested(); return;
        default: return;
    }
}

void DesktopApplication::command(int id) {
    if (id >= kFontFamilyMenuBase && id < kFontFamilyMenuBase + 7) {
        const wchar_t* fonts[] = {L"Calibri", L"Aptos", L"Arial", L"Times New Roman",
                                  L"Cambria", L"Georgia", L"Segoe UI"};
        std::string font;
        if (editor_ && wide_to_utf8(fonts[id - kFontFamilyMenuBase], font)) {
            const size_t before = editor_->mutation_serial();
            (void)editor_->set_char_props([font](CharProps& p) { p.font = font; });
            after_edit(editor_->mutation_serial() != before);
        }
        return;
    }
    if (id >= kFontSizeMenuBase && id < kFontSizeMenuBase + 14) {
        const float sizes[] = {8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72};
        if (editor_) {
            const size_t before = editor_->mutation_serial();
            const float size = sizes[id - kFontSizeMenuBase];
            (void)editor_->set_char_props([size](CharProps& p) { p.size_pt = size; });
            after_edit(editor_->mutation_serial() != before);
        }
        return;
    }
    if (id >= kMarginMenuBase && id < kMarginMenuBase + 4) {
        change_page_setup(SC_MARGINS, id - kMarginMenuBase); return;
    }
    if (id >= kOrientationMenuBase && id < kOrientationMenuBase + 2) {
        change_page_setup(SC_ORIENTATION, id - kOrientationMenuBase); return;
    }
    if (id >= kPageSizeMenuBase && id < kPageSizeMenuBase + 4) {
        change_page_setup(SC_PAGE_SIZE, id - kPageSizeMenuBase); return;
    }
    if (id >= kColumnsMenuBase && id < kColumnsMenuBase + 3) {
        change_page_setup(SC_COLUMNS, id - kColumnsMenuBase); return;
    }
    if (id >= kLineSpacingMenuBase && id < kLineSpacingMenuBase + 6) {
        const float values[] = {1.0f, 1.15f, 1.5f, 2.0f, 2.5f, 3.0f};
        if (editor_) {
            const size_t before = editor_->mutation_serial();
            const float value = values[id - kLineSpacingMenuBase];
            (void)editor_->set_para_props([value](ParaProps& p) { p.line_spacing = value; });
            after_edit(editor_->mutation_serial() != before);
        }
        return;
    }
    if (id >= kSpaceBeforeMenuBase && id < kSpaceBeforeMenuBase + 5) {
        const float values[] = {0, 6, 12, 24, 36};
        if (editor_) {
            const size_t before = editor_->mutation_serial();
            const float value = values[id - kSpaceBeforeMenuBase];
            (void)editor_->set_para_props([value](ParaProps& p) { p.space_before_pt = value; });
            after_edit(editor_->mutation_serial() != before);
        }
        return;
    }
    if (id >= kSpaceAfterMenuBase && id < kSpaceAfterMenuBase + 6) {
        const float values[] = {0, 6, 8, 10, 12, 24};
        if (editor_) {
            const size_t before = editor_->mutation_serial();
            const float value = values[id - kSpaceAfterMenuBase];
            (void)editor_->set_para_props([value](ParaProps& p) { p.space_after_pt = value; });
            after_edit(editor_->mutation_serial() != before);
        }
        return;
    }
    if (id >= kSymbolMenuBase &&
        id < kSymbolMenuBase + static_cast<int>(std::size(kSymbolLabels))) {
        if (!editor_) return;
        const std::wstring symbol(kSymbolLabels[id - kSymbolMenuBase]);
        std::string utf8;
        if (!wide_to_utf8(symbol, utf8)) return;
        sync_editor_selection();
        const size_t before = editor_->mutation_serial();
        if (editor_->insert_text(utf8)) after_edit(editor_->mutation_serial() != before);
        return;
    }
    switch (id) {
        case IDM_FILE_NEW: new_document(); break;
        case IDM_FILE_OPEN: open_document(); break;
        case IDM_FILE_SAVE: (void)save_document(false); break;
        case IDM_FILE_SAVE_AS: (void)save_document(true); break;
        case IDM_FILE_EXIT: close_requested(); break;
        case IDM_EDIT_UNDO: execute(CommandId::HomeUndo); break;
        case IDM_EDIT_REDO: execute(CommandId::HomeRedo); break;
        case IDM_FORMAT_BOLD: execute(CommandId::HomeBold); break;
        case IDM_FORMAT_ITALIC: execute(CommandId::HomeItalic); break;
        case IDM_FORMAT_UNDERLINE: execute(CommandId::HomeUnderline); break;
        case IDM_ALIGN_LEFT: execute(CommandId::HomeAlignLeft); break;
        case IDM_ALIGN_CENTER: execute(CommandId::HomeAlignCenter); break;
        case IDM_ALIGN_RIGHT: execute(CommandId::HomeAlignRight); break;
        case IDM_ALIGN_JUSTIFY: execute(CommandId::HomeAlignJustify); break;
        case IDM_REVIEW_TRACK_CHANGES: execute(CommandId::ReviewTrackChanges); break;
        default: break;
    }
}

void DesktopApplication::close_requested() {
    if (confirm_discard()) DestroyWindow(hwnd_);
}

void DesktopApplication::size_changed() {
    clamp_scroll();
    InvalidateRect(hwnd_, nullptr, TRUE);
}

} // namespace aw::desktop

#endif // _WIN32
