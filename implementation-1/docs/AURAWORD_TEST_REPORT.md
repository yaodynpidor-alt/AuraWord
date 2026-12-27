# Отчёт о тестировании (фактически запущенное)
- `npx tsc --noEmit` — PASS
- `npm run build` — PASS
- Playwright/Chromium headless (Linux, 1919×945): загрузка без JS-ошибок, ввод текста, Ж, стиль H1, вставка таблицы 3×… , Undo, A↑ (22pt), поиск (найдено 1), Ctrl+S → скачан .docx (ZIP с word/document.xml) — PASS
- Диктовка: в headless Chromium Web Speech API доступен, но живой микрофон не проверялся — NOT TESTED
- cargo fmt/check/test/clippy, Windows CI, EXE, pixel-diff, no-localhost для EXE — НЕ ЗАПУСКАЛИСЬ (нет окружения)
