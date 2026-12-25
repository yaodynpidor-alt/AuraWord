# AuraWord native C++20 baseline

The user approved **option A: C++20 + Win32 + Direct2D/DirectWrite** on
2026-12-25. This directory contains the portable core and the first Windows
shell implementation. Approval is not evidence of Word compatibility.

## Portable build (Linux/macOS)

```sh
cd native
make test
make cli
```

Current result: **205 checks, 0 failures**. The CLI builds as `build/auraword`.
The Makefile tracks core headers so header edits trigger a rebuild. See
[`CORRECTIONS_2026-12-25.md`](CORRECTIONS_2026-12-25.md) for the current
correction scope, verification evidence, and remaining limitations.

CMake also builds the portable targets on non-Windows systems:

```sh
cmake -S . -B build/core -DCMAKE_BUILD_TYPE=Release
cmake --build build/core --target auraword_core_tests auraword_cli
ctest --test-dir build/core --output-on-failure
```

The core CMake configure/build and one CTest test were run successfully in the
Linux sandbox.

## Windows shell

`desktop/` contains a custom Win32 title bar, adaptive native Ribbon shell,
native open/save dialogs, sibling-temporary-file plus replace saving, DirectWrite measurement,
run-aware Direct2D painting, UTF-8/UTF-16 conversion, keyboard editing, mouse
hit-testing and drag selection state, horizontal/vertical wheel and scrollbar
scrolling, committed IME input, and PerMonitorV2 DPI handling. The layout/model
remains in `core/`; no web view or Rust runtime is used by this shell.

The P0 source scope is intentionally small:

- real DOCX import/export through the portable core;
- text input, Enter, real tab/line-break inlines, Backspace/Delete (including
  adjacent top-level paragraph merge), arrows, visual-line Home/End navigation
  (with Shift selection), undo/redo, and registered formatting/alignment
  commands, including safe top-level multi-paragraph selection deletion;
- DirectWrite `NATURAL` metrics converted explicitly as **15 twips per DIP**
  through the shared `core/layout/units.hpp` boundary;
  Direct2D uses DIP coordinates and the current window DPI;
- a native Win32 title bar, adaptive Ribbon shell, DOCX file menu, clipboard
  commands, page-setup menus, symbol popup, zoom controls, rulers/status bar,
  and real window controls. The shell is painted with GDI; document painting
  remains Direct2D/DirectWrite. Unsupported catalog commands are not exposed
  as working commands.

Not implemented by this P0 slice: complete Word feature parity, native object
rendering, table/cell-spanning deletion, printing/PDF, complete IME composition
UI, full Word pagination, AutoRecover/MRU/conflict detection, and real-Word
validation. Run-aware mixed formatting is implemented, but it is not evidence
of Word pixel or pagination parity. A single visual line taller than its page
content area remains an explicit layout edge case. Unimplemented catalog
commands are not exposed as working commands.

### Build on Windows

With a Windows SDK and MSVC (or a compatible Windows C++ toolchain):

```bat
cd native
cmake -S . -B build/windows -G "Visual Studio 17 2022" -A x64
cmake --build build/windows --config Release --target auraword_desktop
```

The desktop target links `d2d1`, `dwrite`, `comdlg32`, `comctl32`, `gdi32`,
`user32`, `ole32`, and `imm32` (PE inspection also confirms `IMM32.dll`).

### Verification status — keep these gates separate

| Evidence | Status |
|---|---|
| Portable g++ tests | **205 checks, 0 failures** |
| Portable CMake configure/build/CTest | **Passed (1/1)** |
| ASan/UBSan portable tests | **205 checks, 0 failures** |
| Randomized layout fuzz diagnostics | Overflow observations remain; **no clean final 3,000-case result is claimed** |
| Windows cross-compile/link | **Passed with temporary Zig 0.17.1, target `x86_64-windows-gnu`, through CMake 4.5.1** |
| Windows executable imports | System `DWrite.dll`, `d2d1.dll`, `GDI32.dll`, `comdlg32.dll`, `ole32.dll`, `IMM32.dll` confirmed by PE import inspection |
| Windows PE subsystem | **Windows GUI (`0x0002`)** confirmed after explicit Zig linker subsystem flag |
| MSVC build | **Not run** |
| Windows runtime smoke test | **Not run** — no Windows/Wine runtime was used |
| DirectWrite measurement against known font metrics | **Not run** |
| DOCX opened/saved by a real Word-created fixture in the shell | **Not run** |
| Word pagination/parity | **NOT_VERIFIED_IN_WORD** |

The current cross-compiled executable is
`/tmp/auraword-cmake-win/auraword_desktop.exe` (SHA-256
`2c5fbb885ac7364c4622bd9239ccc67f4ac8eb110cecd49af7f86638ba308f90`).
It was produced during verification. It is not a claim that the application
launches or that Word accepts its output. A Windows runtime smoke test and
paired Word-open/pagination tests remain mandatory before P0 can exit.

## Portable Windows deliverable

The desktop target is a standalone x64 PE executable. It does not start or
require Node.js, Python, a browser, `localhost`, or any additional process.
Direct2D, DirectWrite, GDI, and the other imported libraries are Windows
system components on supported Windows 10/11 x64 installations.

For a developer machine with the Windows SDK, the normal build remains:

```bat
cd native
cmake -S . -B build/windows -G "Visual Studio 17 2022" -A x64
cmake --build build/windows --config Release --target auraword_desktop
```

The resulting `auraword_desktop.exe` can be copied next to this README and
launched by double-clicking it. No installation step is required for the
portable deliverable. A Windows runtime smoke test is still required before
calling the binary runtime-verified; cross-compilation and PE inspection are
not substitutes for that test.
