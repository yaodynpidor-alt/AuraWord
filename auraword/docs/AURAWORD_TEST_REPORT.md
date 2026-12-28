> **УСТАРЕЛО (проверено 2026-12-28).** Документ написан до аудита и местами не соответствует коду (например, говорит об отсутствии Rust-ядра/нативного DOCX, хотя они есть). Актуальные документы: [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md), [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md), [ARCHITECTURE_AUDIT](AURAWORD_ARCHITECTURE_AUDIT.md), [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md), [TEST_MATRIX](AURAWORD_TEST_MATRIX.md), [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md), [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md).

# Отчёт о тестировании (фактически запущенное)
- `npx tsc --noEmit` — PASS
- `npm run build` — PASS
- Playwright/Chromium headless (Linux, 1919×945): загрузка без JS-ошибок, ввод текста, Ж, стиль H1, вставка таблицы 3×… , Undo, A↑ (22pt), поиск (найдено 1), Ctrl+S → скачан .docx (ZIP с word/document.xml) — PASS
- Диктовка: в headless Chromium Web Speech API доступен, но живой микрофон не проверялся — NOT TESTED
- cargo fmt/check/test/clippy, Windows CI, EXE, pixel-diff, no-localhost для EXE — НЕ ЗАПУСКАЛИСЬ (нет окружения)
