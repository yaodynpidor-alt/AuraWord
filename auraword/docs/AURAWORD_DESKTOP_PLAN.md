> **УСТАРЕЛО (проверено 2026-12-28).** Документ написан до аудита и местами не соответствует коду (например, говорит об отсутствии Rust-ядра/нативного DOCX, хотя они есть). Актуальные документы: [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md), [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md), [ARCHITECTURE_AUDIT](AURAWORD_ARCHITECTURE_AUDIT.md), [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md), [TEST_MATRIX](AURAWORD_TEST_MATRIX.md), [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md), [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md).

# Windows Desktop
Реализовано в исходниках: Tauri 2 (`src-tauri`), CSP, минимальные capabilities (`dialog:open/save`), команды Rust (`inspect_docx`, `read_file`, `write_file` с атомарной записью и `.bak`, `autosave`), мост `src/desktop.ts` (в браузере — запасной путь через `<input>`/скачивание), CI `.github/workflows/windows-build.yml` (tsc, rustfmt, clippy, cargo test, TS-тесты, `tauri build`, сборка `AuraWord.exe`, `AuraWord-Setup.exe` (NSIS), MSI, `AuraWord-Windows-Portable.zip`, `SHA256SUMS.txt`, `VERSION.txt`, **smoke-тест запуска EXE из распакованного ZIP**), `desktop/README-RU.txt`.
## Чего нет
* **`AuraWord.exe`, установщик и ZIP в этой сессии НЕ собраны**: среда — Linux без WebKitGTK/Windows SDK, нет доступа к Windows-раннеру. Артефакты появятся только после успешного запуска workflow на GitHub. До этого утверждать «EXE готов» нельзя.
* Крейт `src-tauri` не компилировался ни разу (проверен только `auraword-core`). Возможны ошибки сборки Tauri (версии плагинов, `dragDropEnabled`, права).
* Кастомная строка заголовка, Snap, мультимонитор: используются системные рамки окна (`decorations: true`) — это сознательно, чтобы не ломать Snap.
* Иконка — программная заглушка (`desktop/make-icon.mjs`).
* Подписи кода нет → SmartScreen покажет предупреждение.
