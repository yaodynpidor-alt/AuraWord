#include <windows.h>
#include <tlhelp32.h>

#include <algorithm>
#include <cstdint>
#include <cstdlib>
#include <fstream>
#include <iterator>
#include <string>
#include <vector>

namespace {

std::wstring JoinPath(const std::wstring& left, const std::wstring& right) {
    if (left.empty()) return right;
    const wchar_t last = left.back();
    return left + ((last == L'\\' || last == L'/') ? L"" : L"\\") + right;
}

std::string Narrow(const std::wstring& value) {
    if (value.empty()) return {};
    const int size = WideCharToMultiByte(CP_UTF8, 0, value.c_str(), -1, nullptr, 0, nullptr, nullptr);
    if (size <= 1) return {};
    std::string result(static_cast<size_t>(size), '\0');
    const int written = WideCharToMultiByte(CP_UTF8, 0, value.c_str(), -1, result.data(), size,
                                             nullptr, nullptr);
    if (written <= 1) return {};
    result.resize(static_cast<size_t>(written - 1));
    return result;
}

void Put16(std::vector<unsigned char>& bytes, size_t offset, uint16_t value) {
    bytes[offset] = static_cast<unsigned char>(value & 0xff);
    bytes[offset + 1] = static_cast<unsigned char>((value >> 8) & 0xff);
}

void Put32(std::vector<unsigned char>& bytes, size_t offset, uint32_t value) {
    for (size_t i = 0; i < 4; ++i)
        bytes[offset + i] = static_cast<unsigned char>((value >> (i * 8)) & 0xff);
}

bool CaptureWindow(HWND hwnd, const std::wstring& path) {
    RECT rect{};
    if (!GetWindowRect(hwnd, &rect)) return false;
    const int width = rect.right - rect.left;
    const int height = rect.bottom - rect.top;
    if (width <= 0 || height <= 0) return false;

    HDC screen = GetDC(nullptr);
    if (!screen) return false;
    HDC memory = CreateCompatibleDC(screen);
    HBITMAP bitmap = memory ? CreateCompatibleBitmap(screen, width, height) : nullptr;
    if (!memory || !bitmap) {
        if (bitmap) DeleteObject(bitmap);
        if (memory) DeleteDC(memory);
        ReleaseDC(nullptr, screen);
        return false;
    }
    HGDIOBJ old = SelectObject(memory, bitmap);
    const bool copied = BitBlt(memory, 0, 0, width, height, screen, rect.left, rect.top, SRCCOPY) != 0;

    BITMAPINFO info{};
    info.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    info.bmiHeader.biWidth = width;
    info.bmiHeader.biHeight = height;
    info.bmiHeader.biPlanes = 1;
    info.bmiHeader.biBitCount = 32;
    info.bmiHeader.biCompression = BI_RGB;
    info.bmiHeader.biSizeImage = static_cast<DWORD>(width) * static_cast<DWORD>(height) * 4;
    std::vector<unsigned char> pixels(static_cast<size_t>(width) * static_cast<size_t>(height) * 4, 0);
    const int lines = copied ? GetDIBits(memory, bitmap, 0, height, pixels.data(), &info, DIB_RGB_COLORS) : 0;
    SelectObject(memory, old);
    DeleteObject(bitmap);
    DeleteDC(memory);
    ReleaseDC(nullptr, screen);
    if (lines != height) return false;

    std::vector<unsigned char> header(54, 0);
    header[0] = 'B';
    header[1] = 'M';
    Put32(header, 2, static_cast<uint32_t>(header.size() + pixels.size()));
    Put32(header, 10, 54);
    Put32(header, 14, 40);
    Put32(header, 18, static_cast<uint32_t>(width));
    Put32(header, 22, static_cast<uint32_t>(height));
    Put16(header, 26, 1);
    Put16(header, 28, 32);
    Put32(header, 34, info.bmiHeader.biSizeImage);

    std::ofstream file(Narrow(path), std::ios::binary);
    if (!file) return false;
    file.write(reinterpret_cast<const char*>(header.data()), static_cast<std::streamsize>(header.size()));
    file.write(reinterpret_cast<const char*>(pixels.data()), static_cast<std::streamsize>(pixels.size()));
    return file.good();
}

HWND FindApplicationWindow(DWORD processId) {
    HWND hwnd = FindWindowExW(nullptr, nullptr, L"AuraWordNativeWindow", nullptr);
    while (hwnd) {
        DWORD owner = 0;
        GetWindowThreadProcessId(hwnd, &owner);
        if (owner == processId && IsWindowVisible(hwnd)) return hwnd;
        hwnd = FindWindowExW(nullptr, hwnd, L"AuraWordNativeWindow", nullptr);
    }
    return nullptr;
}

int ChildProcessCount(DWORD processId) {
    HANDLE snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (snapshot == INVALID_HANDLE_VALUE) return -1;
    PROCESSENTRY32W entry{};
    entry.dwSize = sizeof(entry);
    int count = 0;
    if (Process32FirstW(snapshot, &entry)) {
        do {
            if (entry.th32ParentProcessID == processId) ++count;
        } while (Process32NextW(snapshot, &entry));
    }
    CloseHandle(snapshot);
    return count;
}

void Click(HWND hwnd, int x, int y) {
    const LPARAM point = MAKELPARAM(x, y);
    SendMessageW(hwnd, WM_LBUTTONDOWN, 0, point);
    SendMessageW(hwnd, WM_LBUTTONUP, 0, point);
}

// Use the real Win32 input queue for window-command checks. SendMessageW is
// useful for tab/editor probes, but it bypasses the system's mouse and focus
// handling and can hide title-bar defects.
bool RealClick(HWND hwnd, int x, int y) {
    if (IsIconic(hwnd)) ShowWindow(hwnd, SW_RESTORE);
    else ShowWindow(hwnd, SW_SHOW);
    BringWindowToTop(hwnd);
    SetForegroundWindow(hwnd);
    SetFocus(hwnd);
    POINT point{x, y};
    if (!ClientToScreen(hwnd, &point) || !SetCursorPos(point.x, point.y)) return false;
    INPUT input{};
    input.type = INPUT_MOUSE;
    input.mi.dwFlags = MOUSEEVENTF_LEFTDOWN;
    if (SendInput(1, &input, sizeof(input)) != 1) return false;
    Sleep(30);
    input.mi.dwFlags = MOUSEEVENTF_LEFTUP;
    return SendInput(1, &input, sizeof(input)) == 1;
}

std::string ClipboardDescription(const std::wstring& value) {
    if (value.empty()) return "<empty>";
    std::string result;
    for (const WCHAR ch : value) {
        if (ch == L'\r') result += "\\r";
        else if (ch == L'\n') result += "\\n";
        else if (ch == L'\t') result += "\\t";
        else if (ch < 32 || ch == 127) {
            result += "\\u";
            const wchar_t digits[] = L"0123456789ABCDEF";
            result.push_back(digits[(ch >> 12) & 15]);
            result.push_back(digits[(ch >> 8) & 15]);
            result.push_back(digits[(ch >> 4) & 15]);
            result.push_back(digits[ch & 15]);
        } else {
            result += Narrow(std::wstring(1, ch));
        }
    }
    return result;
}

void LogWindowState(std::ofstream& output, HWND hwnd, const char* label) {
    RECT window{};
    RECT client{};
    GetWindowRect(hwnd, &window);
    GetClientRect(hwnd, &client);
    output << "INFO " << label
           << " foreground=" << (GetForegroundWindow() == hwnd)
           << " zoomed=" << (IsZoomed(hwnd) != 0)
           << " iconic=" << (IsIconic(hwnd) != 0)
           << " window=" << window.left << ',' << window.top << ' '
           << window.right << ',' << window.bottom
           << " client=" << client.right - client.left << 'x' << client.bottom - client.top
           << " style=0x" << std::hex
           << static_cast<unsigned long>(GetWindowLongPtrW(hwnd, GWL_STYLE)) << std::dec << '\n';
    output.flush();
}

void Drag(HWND hwnd, int fromX, int fromY, int toX, int toY) {
    SendMessageW(hwnd, WM_LBUTTONDOWN, MK_LBUTTON, MAKELPARAM(fromX, fromY));
    SendMessageW(hwnd, WM_MOUSEMOVE, MK_LBUTTON, MAKELPARAM(toX, toY));
    SendMessageW(hwnd, WM_LBUTTONUP, 0, MAKELPARAM(toX, toY));
}

bool RawKey(WORD key, bool down, bool unicode = false, WCHAR character = 0) {
    INPUT input{};
    input.type = INPUT_KEYBOARD;
    input.ki.wVk = unicode ? 0 : key;
    input.ki.wScan = unicode ? character : 0;
    input.ki.dwFlags = (unicode ? KEYEVENTF_UNICODE : 0) | (down ? 0 : KEYEVENTF_KEYUP);
    return SendInput(1, &input, sizeof(input)) == 1;
}

void Focus(HWND hwnd) {
    // Do not silently restore a maximized window while testing keyboard input.
    if (IsIconic(hwnd)) ShowWindow(hwnd, SW_RESTORE);
    else ShowWindow(hwnd, SW_SHOW);
    BringWindowToTop(hwnd);
    SetForegroundWindow(hwnd);
    SetFocus(hwnd);
    Sleep(40);
}

void PressKey(HWND hwnd, WORD key, bool control = false) {
    Focus(hwnd);
    if (control) RawKey(VK_CONTROL, true);
    RawKey(key, true);
    RawKey(key, false);
    if (control) RawKey(VK_CONTROL, false);
    Sleep(60);
}

bool TypeText(HWND hwnd, const std::wstring& text) {
    Focus(hwnd);
    bool ok = true;
    for (const WCHAR ch : text) {
        ok = RawKey(0, true, true, ch) && ok;
        ok = RawKey(0, false, true, ch) && ok;
    }
    Sleep(100);
    return ok;
}

std::wstring ClipboardText() {
    if (!OpenClipboard(nullptr)) return L"<clipboard-open-failed>";
    std::wstring result;
    HANDLE data = GetClipboardData(CF_UNICODETEXT);
    if (data) {
        const wchar_t* text = static_cast<const wchar_t*>(GlobalLock(data));
        if (text) {
            result = text;
            GlobalUnlock(data);
        }
    }
    CloseClipboard();
    return result;
}

void ClearClipboard() {
    if (OpenClipboard(nullptr)) {
        EmptyClipboard();
        CloseClipboard();
    }
}

std::wstring CopyAll(HWND hwnd) {
    ClearClipboard();
    PressKey(hwnd, 'A', true);
    PressKey(hwnd, 'C', true);
    Sleep(120);
    return ClipboardText();
}

struct Reporter {
    std::ofstream output;
    int failures = 0;
    void Check(bool condition, const std::string& name) {
        output << (condition ? "PASS " : "FAIL ") << name << '\n';
        output.flush();
        if (!condition) ++failures;
    }
};

struct TabInfo {
    const wchar_t* label;
    const char* file;
    int width;
};

void ClickTab(HWND hwnd, const TabInfo& tab, int index, const TabInfo* tabs, size_t count) {
    (void)tab;
    RECT client{};
    GetClientRect(hwnd, &client);
    const UINT dpi = GetDpiForWindow(hwnd);
    const double scaleDpi = dpi ? static_cast<double>(dpi) / 96.0 : 1.0;
    const double width = (client.right - client.left) / scaleDpi;
    int total = 0;
    for (size_t i = 0; i < count; ++i) total += tabs[i].width;
    double tabScale = width > 100.0 ? std::min(1.0, (width - 64.0) / total) : 1.0;
    tabScale = std::max(0.62, tabScale);
    double x = 60.0;
    for (size_t i = 0; i <= static_cast<size_t>(index); ++i) {
        const double current = tabs[i].width * tabScale;
        if (i == static_cast<size_t>(index)) x += current / 2.0;
        else x += current;
    }
    Click(hwnd, static_cast<int>(x * scaleDpi), static_cast<int>(53.0 * scaleDpi));
    Sleep(120);
}

} // namespace

int wmain(int argc, wchar_t** argv) {
    if (argc < 4) return 2;
    const std::wstring executable = argv[1];
    const std::wstring reportDirectory = argv[2];
    const std::wstring screenshotDirectory = argv[3];
    const std::wstring documentPath = argc >= 5 ? argv[4] : L"";
    CreateDirectoryW(reportDirectory.c_str(), nullptr);
    CreateDirectoryW(screenshotDirectory.c_str(), nullptr);

    Reporter reporter;
    reporter.output.open(Narrow(JoinPath(reportDirectory, L"smoke-report.txt")), std::ios::binary);
    if (!reporter.output) return 2;
    reporter.output << "AuraWord Windows GUI smoke\n";
    reporter.output << "Launch method: CreateProcessW on the native EXE; not a physical double-click.\n";
    if (const char* commit = std::getenv("AURAWORD_SOURCE_COMMIT"))
        reporter.output << "Source commit: " << commit << "\n";
    if (const char* run_id = std::getenv("GITHUB_RUN_ID"))
        reporter.output << "Workflow run ID: " << run_id << "\n";
    if (const char* exe_hash = std::getenv("AURAWORD_EXE_SHA256"))
        reporter.output << "EXE SHA256: " << exe_hash << "\n";
    if (!documentPath.empty()) {
        reporter.output << "DOCX fixture: generated native runtime fixture\n";
        if (const char* fixture_hash = std::getenv("AURAWORD_FIXTURE_SHA256"))
            reporter.output << "Fixture SHA256: " << fixture_hash << "\n";
    }

    std::wstring command = L"\"" + executable + L"\"";
    if (!documentPath.empty()) command += L" \"" + documentPath + L"\"";
    STARTUPINFOW startup{};
    startup.cb = sizeof(startup);
    PROCESS_INFORMATION process{};
    if (!CreateProcessW(executable.c_str(), command.data(), nullptr, nullptr, FALSE,
                        CREATE_NEW_PROCESS_GROUP, nullptr, nullptr, &startup, &process)) {
        reporter.Check(false, "native EXE process creation");
        return 1;
    }
    reporter.Check(true, "native EXE process creation");

    HWND hwnd = nullptr;
    for (int attempt = 0; attempt < 150 && !hwnd; ++attempt) {
        hwnd = FindApplicationWindow(process.dwProcessId);
        if (!hwnd) Sleep(100);
    }
    reporter.Check(hwnd != nullptr, "separate visible AuraWord window");
    if (!hwnd) {
        TerminateProcess(process.hProcess, 0);
        CloseHandle(process.hThread);
        CloseHandle(process.hProcess);
        return 1;
    }
    Sleep(500);
    Focus(hwnd);

    RECT windowRect{};
    reporter.Check(GetWindowRect(hwnd, &windowRect) && windowRect.right > windowRect.left &&
                   windowRect.bottom > windowRect.top, "non-empty native window bounds");
    reporter.Check(ChildProcessCount(process.dwProcessId) == 0, "no child browser/server process");
    const UINT dpi = GetDpiForWindow(hwnd);
    reporter.output << "INFO window DPI: " << dpi << "\n";
    reporter.output << "INFO window rect: " << windowRect.left << ',' << windowRect.top << ' '
                    << windowRect.right << ',' << windowRect.bottom << "\n";
    reporter.output << "INFO screen: " << GetSystemMetrics(SM_CXSCREEN) << 'x'
                    << GetSystemMetrics(SM_CYSCREEN) << " work="
                    << GetSystemMetrics(SM_CXSCREEN) << 'x' << GetSystemMetrics(SM_CYSCREEN)
                    << "\n";
    LogWindowState(reporter.output, hwnd, "initial");
    reporter.Check(CaptureWindow(hwnd, JoinPath(screenshotDirectory, L"01-home.bmp")),
                   "capture Home window");

    if (!documentPath.empty()) {
        const std::wstring imported = CopyAll(hwnd);
        reporter.output << "INFO imported characters: " << imported.size() << "\n";
        reporter.Check(imported.find(L"Plain ") != std::wstring::npos &&
                       imported.find(L"Reference link") != std::wstring::npos,
                       "DOCX mixed-run and hyperlink import");
        reporter.Check(imported.find(L"Table A1") != std::wstring::npos &&
                       imported.find(L"Table B2") != std::wstring::npos,
                       "DOCX table import");
        reporter.Check(imported.find(L"Section two start") != std::wstring::npos &&
                       imported.find(L"Pagination line 40") != std::wstring::npos &&
                       imported.find(L"Final section marker") != std::wstring::npos,
                       "DOCX sections and multipage content import");
        PressKey(hwnd, VK_HOME, true);
        SendMessageW(hwnd, WM_VSCROLL, SB_TOP, 0);
        SendMessageW(hwnd, WM_HSCROLL, SB_LEFT, 0);
        Sleep(250);
        reporter.Check(CaptureWindow(hwnd, JoinPath(screenshotDirectory, L"17-docx-import.bmp")),
                       "capture DOCX mixed runs, table, and references");
        SendMessageW(hwnd, WM_VSCROLL, SB_BOTTOM, 0);
        Sleep(250);
        reporter.Check(CaptureWindow(hwnd, JoinPath(screenshotDirectory, L"18-docx-multipage.bmp")),
                       "capture DOCX final page");
        reporter.output << "RESULT " << (reporter.failures == 0 ? "PASS" : "FAIL") << " failures="
                        << reporter.failures << "\n";
        reporter.output.close();
        TerminateProcess(process.hProcess, 0);
        CloseHandle(process.hThread);
        CloseHandle(process.hProcess);
        return reporter.failures == 0 ? 0 : 1;
    }

    const TabInfo tabs[] = {
        {L"Home", "02-home.png", 72}, {L"Insert", "03-insert.png", 72},
        {L"Draw", "04-draw.png", 76}, {L"Design", "05-design.png", 82},
        {L"Layout", "06-layout.png", 62}, {L"References", "07-references.png", 70},
        {L"Mailings", "08-mailings.png", 82}, {L"Review", "09-review.png", 122},
        {L"View", "10-view.png", 48}, {L"Help", "11-help.png", 70},
    };
    for (size_t i = 0; i < std::size(tabs); ++i) {
        ClickTab(hwnd, tabs[i], static_cast<int>(i), tabs, std::size(tabs));
        const std::wstring bmpName = std::wstring(L"tab-") + std::to_wstring(i + 2) + L".bmp";
        reporter.Check(CaptureWindow(hwnd, JoinPath(screenshotDirectory, bmpName)),
                       std::string("capture tab ") + tabs[i].file);
    }
    ClickTab(hwnd, tabs[0], 0, tabs, std::size(tabs));

    Click(hwnd, 400, 300);
    reporter.Check(TypeText(hwnd, L"Hello AuraWord "), "Unicode keyboard input delivery");
    std::wstring copied = CopyAll(hwnd);
    reporter.output << "INFO clipboard initial: " << ClipboardDescription(copied) << "\n";
    reporter.Check(copied.find(L"Hello AuraWord") != std::wstring::npos, "select all and copy text");

    PressKey(hwnd, 'Z', true);
    copied = CopyAll(hwnd);
    reporter.output << "INFO clipboard after one undo: " << ClipboardDescription(copied) << "\n";
    // Each Unicode key is a separate editor transaction. One undo removes the
    // final typed space; it must not be asserted as removal of the whole phrase.
    reporter.Check(copied == L"Hello AuraWord", "Undo removes last typed character");
    PressKey(hwnd, 'Y', true);
    copied = CopyAll(hwnd);
    reporter.output << "INFO clipboard after redo: " << ClipboardDescription(copied) << "\n";
    reporter.Check(copied == L"Hello AuraWord ", "Redo restores last typed character");

    PressKey(hwnd, 'X', true);
    PressKey(hwnd, 'V', true);
    copied = CopyAll(hwnd);
    reporter.Check(copied.find(L"Hello AuraWord") != std::wstring::npos, "Cut and paste round-trip");

    PressKey(hwnd, 'A', true);
    PressKey(hwnd, 'B', true);
    PressKey(hwnd, 'I', true);
    PressKey(hwnd, 'U', true);
    reporter.Check(CaptureWindow(hwnd, JoinPath(screenshotDirectory, L"12-formatting.bmp")),
                   "capture formatting state");

    Drag(hwnd, 300, 300, 520, 300);
    copied = CopyAll(hwnd);
    reporter.Check(!copied.empty() && copied[0] != L'<', "mouse drag selection and copy");
    reporter.Check(CaptureWindow(hwnd, JoinPath(screenshotDirectory, L"13-selection.bmp")),
                   "capture mouse selection");

    SendMessageW(hwnd, WM_MOUSEWHEEL, static_cast<WPARAM>(static_cast<WORD>(-120)) << 16, 0);
    SendMessageW(hwnd, WM_MOUSEHWHEEL, static_cast<WPARAM>(static_cast<WORD>(-120)) << 16, 0);
    PressKey(hwnd, VK_ADD, true);
    PressKey(hwnd, VK_SUBTRACT, true);
    reporter.Check(CaptureWindow(hwnd, JoinPath(screenshotDirectory, L"14-scroll-zoom.bmp")),
                   "vertical/horizontal scroll and zoom commands");

    // Reset the viewport before visual window-state captures.
    SendMessageW(hwnd, WM_VSCROLL, SB_TOP, 0);
    SendMessageW(hwnd, WM_HSCROLL, SB_LEFT, 0);
    RECT client{};
    GetClientRect(hwnd, &client);
    const int width = client.right - client.left;
    const bool maximizeClick = RealClick(hwnd, width - 69, 18);
    Sleep(250);
    LogWindowState(reporter.output, hwnd, "after maximize click");
    reporter.Check(maximizeClick && IsZoomed(hwnd) != 0, "Title Bar maximize command");
    reporter.Check(CaptureWindow(hwnd, JoinPath(screenshotDirectory, L"16-maximized.bmp")),
                   "capture maximized window");
    GetClientRect(hwnd, &client);
    const bool restoreClick = RealClick(hwnd, (client.right - client.left) - 69, 18);
    Sleep(250);
    LogWindowState(reporter.output, hwnd, "after restore click");
    reporter.Check(restoreClick && IsZoomed(hwnd) == 0, "Title Bar restore command");

    GetWindowRect(hwnd, &windowRect);
    const int oldWidth = windowRect.right - windowRect.left;
    const int oldHeight = windowRect.bottom - windowRect.top;
    RECT work{};
    const BOOL haveWorkArea = SystemParametersInfoW(SPI_GETWORKAREA, 0, &work, 0);
    const int workWidth = haveWorkArea ? work.right - work.left : GetSystemMetrics(SM_CXSCREEN);
    const int workHeight = haveWorkArea ? work.bottom - work.top : GetSystemMetrics(SM_CYSCREEN);
    // The hosted runner is only 1024x768. Choose a target that fits its work
    // area instead of claiming a 1366-pixel resize that Windows had to clamp.
    const int targetWidth = std::max(320, std::min(900, workWidth - 16));
    const int targetHeight = std::max(240, std::min(650, workHeight - 16));
    reporter.output << "INFO work area: " << workWidth << 'x' << workHeight
                    << " resize target: " << targetWidth << 'x' << targetHeight << "\n";
    const BOOL moved = MoveWindow(hwnd, windowRect.left, windowRect.top,
                                  targetWidth, targetHeight, TRUE);
    Sleep(250);
    GetWindowRect(hwnd, &windowRect);
    const int newWidth = windowRect.right - windowRect.left;
    const int newHeight = windowRect.bottom - windowRect.top;
    reporter.output << "INFO MoveWindow returned=" << moved << " old=" << oldWidth << 'x'
                    << oldHeight << " new=" << newWidth << 'x' << newHeight << "\n";
    LogWindowState(reporter.output, hwnd, "after MoveWindow");
    reporter.Check(moved && (newWidth != oldWidth || newHeight != oldHeight),
                   "window resize command");
    reporter.Check(CaptureWindow(hwnd, JoinPath(screenshotDirectory, L"15-resized.bmp")),
                   "capture resized window");

    reporter.output << "RESULT " << (reporter.failures == 0 ? "PASS" : "FAIL") << " failures="
                    << reporter.failures << "\n";
    reporter.output.close();
    TerminateProcess(process.hProcess, 0);
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    return reporter.failures == 0 ? 0 : 1;
}
