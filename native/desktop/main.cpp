#include "app.hpp"

#ifdef _WIN32

#include <windows.h>
#include <windowsx.h>
#include <objbase.h>
#include <imm.h>
#include <shellapi.h>

#include <vector>

namespace {

class ComScope {
public:
    ComScope() : hr_(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED)) {}
    ~ComScope() { if (SUCCEEDED(hr_)) CoUninitialize(); }
    bool ok() const { return SUCCEEDED(hr_); }
private:
    HRESULT hr_;
};

void commit_ime(HWND hwnd, aw::desktop::DesktopApplication* app) {
    HIMC context = ImmGetContext(hwnd);
    if (!context) return;
    const LONG bytes = ImmGetCompositionStringW(context, GCS_RESULTSTR, nullptr, 0);
    if (bytes > 0) {
        std::vector<wchar_t> buffer(static_cast<size_t>(bytes) / sizeof(wchar_t) + 1, L'\0');
        (void)ImmGetCompositionStringW(context, GCS_RESULTSTR, buffer.data(),
                                       static_cast<DWORD>(bytes));
        app->ime_input(std::wstring(buffer.data()));
    }
    ImmReleaseContext(hwnd, context);
}

LRESULT CALLBACK WindowProc(HWND hwnd, UINT message, WPARAM wparam, LPARAM lparam) {
    if (message == WM_NCCALCSIZE) {
        // Leave the proposed rectangles untouched. For wParam=TRUE this is
        // the Win32 frameless-window form: the client area covers the proposed
        // window rectangle and the standard caption/frame is not retained.
        // Copying rgrc[2] into rgrc[0] would preserve the old client/frame and
        // produce a second, conventional title bar above AuraWord's chrome.
        return 0;
    }
    auto* app = reinterpret_cast<aw::desktop::DesktopApplication*>(
        GetWindowLongPtrW(hwnd, GWLP_USERDATA));
    if (!app) return DefWindowProcW(hwnd, message, wparam, lparam);

    switch (message) {
        case WM_PAINT: {
            PAINTSTRUCT paint{};
            BeginPaint(hwnd, &paint);
            app->paint();
            EndPaint(hwnd, &paint);
            return 0;
        }
        case WM_ERASEBKGND: return 1;
        case WM_KEYDOWN:
        case WM_SYSKEYDOWN:
            app->key_down(wparam, lparam);
            return 0;
        case WM_CHAR:
        case WM_IME_CHAR:
            app->char_input(static_cast<WCHAR>(wparam));
            return 0;
        case WM_IME_COMPOSITION:
            if ((lparam & GCS_RESULTSTR) != 0) {
                commit_ime(hwnd, app);
                return 0;
            }
            break;
        case WM_DPICHANGED: {
            const RECT* suggested = reinterpret_cast<const RECT*>(lparam);
            if (suggested)
                SetWindowPos(hwnd, nullptr, suggested->left, suggested->top,
                             suggested->right - suggested->left,
                             suggested->bottom - suggested->top,
                             SWP_NOZORDER | SWP_NOACTIVATE);
            app->dpi_changed();
            return 0;
        }
        case WM_LBUTTONDOWN: {
            const POINT point{GET_X_LPARAM(lparam), GET_Y_LPARAM(lparam)};
            if (app->title_bar_hit(point)) {
                (void)SendMessageW(hwnd, WM_NCLBUTTONDOWN, HTCAPTION, 0);
                return 0;
            }
            SetCapture(hwnd);
            app->mouse_down(point, (wparam & MK_SHIFT) != 0);
            return 0;
        }
        case WM_MOUSEMOVE:
            app->mouse_move(POINT{GET_X_LPARAM(lparam), GET_Y_LPARAM(lparam)});
            return 0;
        case WM_LBUTTONUP:
            app->mouse_up();
            if (GetCapture() == hwnd) ReleaseCapture();
            return 0;
        case WM_MOUSEWHEEL:
            app->wheel(GET_WHEEL_DELTA_WPARAM(wparam));
            return 0;
        case WM_MOUSEHWHEEL:
            app->horizontal_wheel(GET_WHEEL_DELTA_WPARAM(wparam));
            return 0;
        case WM_HSCROLL:
            app->horizontal_scroll(LOWORD(wparam), static_cast<short>(HIWORD(wparam)));
            return 0;
        case WM_VSCROLL:
            app->vertical_scroll(LOWORD(wparam), static_cast<short>(HIWORD(wparam)));
            return 0;
        case WM_SIZE:
            app->size_changed();
            return 0;
        case WM_COMMAND:
            app->command(LOWORD(wparam));
            return 0;
        case WM_CLOSE:
            app->close_requested();
            return 0;
        case WM_DESTROY:
            PostQuitMessage(0);
            return 0;
        case WM_NCDESTROY:
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            break;
        default: break;
    }
    return DefWindowProcW(hwnd, message, wparam, lparam);
}

} // namespace

int WINAPI WinMain(HINSTANCE instance, HINSTANCE, LPSTR, int show_command) {
    // Per-monitor DPI awareness makes the pixel-to-DIP conversion explicit and
    // prevents the shell from being scaled as a bitmap by Windows.
    if (!SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2))
        (void)SetProcessDPIAware();
    ComScope com;
    if (!com.ok()) {
        MessageBoxW(nullptr, L"COM initialization failed.", L"AuraWord", MB_OK | MB_ICONERROR);
        return 1;
    }

    const wchar_t class_name[] = L"AuraWordNativeWindow";
    WNDCLASSEXW window_class{};
    window_class.cbSize = sizeof(window_class);
    window_class.lpfnWndProc = WindowProc;
    window_class.hInstance = instance;
    window_class.hCursor = LoadCursorW(nullptr, IDC_IBEAM);
    window_class.hIcon = LoadIconW(nullptr, IDI_APPLICATION);
    window_class.lpszClassName = class_name;
    if (!RegisterClassExW(&window_class)) return 1;

    HWND hwnd = CreateWindowExW(0, class_name, L"AuraWord",
                                WS_OVERLAPPEDWINDOW | WS_VSCROLL | WS_HSCROLL,
                                CW_USEDEFAULT, CW_USEDEFAULT, 1920, 1080,
                                nullptr, nullptr, instance, nullptr);
    if (!hwnd) return 1;
    aw::desktop::DesktopApplication app(instance, hwnd);
    SetWindowLongPtrW(hwnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(&app));
    if (!app.initialize()) {
        DestroyWindow(hwnd);
        return 1;
    }
    int argument_count = 0;
    LPWSTR* arguments = CommandLineToArgvW(GetCommandLineW(), &argument_count);
    if (arguments) {
        if (argument_count > 1 && !app.load_path(arguments[1])) {
            LocalFree(arguments);
            DestroyWindow(hwnd);
            return 1;
        }
        LocalFree(arguments);
    }
    ShowWindow(hwnd, show_command);
    UpdateWindow(hwnd);

    MSG message{};
    while (GetMessageW(&message, nullptr, 0, 0) > 0) {
        TranslateMessage(&message);
        DispatchMessageW(&message);
    }
    return static_cast<int>(message.wParam);
}

#endif // _WIN32
