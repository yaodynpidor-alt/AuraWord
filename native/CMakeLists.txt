cmake_minimum_required(VERSION 3.20)
project(AuraWordNative LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(auraword_core STATIC
    core/ooxml/zip.cpp
    core/ooxml/xml.cpp
    core/ooxml/read.cpp
    core/ooxml/write.cpp
    core/commands/commands.cpp
)
target_include_directories(auraword_core PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/core)
target_compile_features(auraword_core PUBLIC cxx_std_20)

if(MSVC)
    target_compile_options(auraword_core PRIVATE /W4 /permissive- /EHsc)
else()
    target_compile_options(auraword_core PRIVATE -Wall -Wextra -Wpedantic)
endif()

add_executable(auraword_cli core/cli.cpp)
target_link_libraries(auraword_cli PRIVATE auraword_core)

add_executable(auraword_core_tests tests/test_main.cpp)
target_link_libraries(auraword_core_tests PRIVATE auraword_core)

# Portable fixture generator used only by the Windows GUI verification job.
# It keeps complex OOXML fixtures reproducible without hand-written ZIP/XML in
# the workflow or any runtime dependency in AuraWord.exe.
add_executable(auraword_runtime_fixture tests/runtime_fixture.cpp)
target_link_libraries(auraword_runtime_fixture PRIVATE auraword_core)

enable_testing()
add_test(NAME auraword_core_tests COMMAND auraword_core_tests)

if(WIN32)
    add_executable(auraword_desktop WIN32
        desktop/main.cpp
        desktop/app.cpp
        desktop/canvas.cpp
        desktop/shell.cpp
        desktop/directwrite_measurer.cpp
    )
    target_link_libraries(auraword_desktop PRIVATE
        auraword_core
        d2d1
        dwrite
        comdlg32
        comctl32
        shell32
        gdi32
        user32
        ole32
        imm32
    )
    # Zig's clang driver does not honor CMake's MinGW -mwindows flag. Set the
    # PE subsystem explicitly so a double-click opens a GUI window, not a console.
    if(NOT MSVC)
        target_link_options(auraword_desktop PRIVATE "LINKER:--subsystem,windows")
    endif()
    target_compile_definitions(auraword_desktop PRIVATE
        UNICODE
        _UNICODE
        NOMINMAX
        WIN32_LEAN_AND_MEAN
        _WIN32_WINNT=0x0A00
        WINVER=0x0A00
    )
    if(MSVC)
        target_compile_options(auraword_desktop PRIVATE /W4 /permissive- /EHsc /utf-8)
    elseif(CMAKE_CXX_COMPILER_ID MATCHES "Clang")
        # Zig/mingw predefines the same Windows target version as these
        # explicit definitions; keep the cross-build warning-free.
        target_compile_options(auraword_desktop PRIVATE
            -Wall -Wextra -Wpedantic -Wno-macro-redefined)
    else()
        target_compile_options(auraword_desktop PRIVATE -Wall -Wextra -Wpedantic)
    endif()

    # Native Win32 smoke harness. It is a test executable, not part of the
    # shipped AuraWord.exe, and exercises a real window on a Windows runner.
    add_executable(auraword_windows_smoke windows/smoke.cpp)
    target_link_libraries(auraword_windows_smoke PRIVATE user32 gdi32)
    target_compile_definitions(auraword_windows_smoke PRIVATE
        UNICODE
        _UNICODE
        NOMINMAX
        WIN32_LEAN_AND_MEAN
        _WIN32_WINNT=0x0A00
        WINVER=0x0A00
    )
    if(MSVC)
        target_compile_options(auraword_windows_smoke PRIVATE /W4 /permissive- /EHsc /utf-8)
    elseif(CMAKE_CXX_COMPILER_ID MATCHES "Clang")
        # MinGW's Unicode entry point needs its Unicode CRT startup object.
        target_link_options(auraword_windows_smoke PRIVATE -municode)
        target_compile_options(auraword_windows_smoke PRIVATE -Wall -Wextra -Wpedantic -Wno-macro-redefined)
    endif()
else()
    message(STATUS "auraword_desktop requires Windows; portable core and tests remain available")
endif()
