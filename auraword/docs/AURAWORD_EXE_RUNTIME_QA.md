# AuraWord — приёмка реального Windows EXE / NSIS / MSI / Portable

Рабочая ветка: `fix/auraword-full-audit-windows-docx-smartart`, база `9eae5b595284bf1f65a78ca2bf1be1c0fa8b945f`, версия AuraWord 0.2.0. Дата: 2026-12-28.

**Итог: РАБОТАЕТ — 0 строк, НЕ РАБОТАЕТ — все.** В среде выполнения нет Windows, WebView2 и доступа к GitHub Actions (push невозможен), поэтому ни один запуск EXE на текущей ревизии не выполнен. Единственный известный зелёный Windows-run (52270988666) относится к другому SHA `618632d…` и приёмкой текущей ревизии не является; run 52359623892 на `9eae5b5` собрал EXE/NSIS/MSI, но smoke был SKIPPED.

Тесты в Chromium (`test:e2e`, `test:shell` с mocked Tauri IPC), `dist/index.html` и Vite — это не Windows-приёмка и сюда не засчитываются.

> **Обновление AW-003 (2026-12-29, HEAD `2013a01790f1f94e2b1a7fff782947aca745684e`):** Усилены `scripts/build-exe.mjs`, `scripts/lib/build-exe-lib.mjs` (content-hash fingerprint, build provenance, проверка `engines.node` по `package-lock.json`, целостность `node_modules`, структурный парсер PE `RT_VERSION`/`VS_VERSIONINFO`), `FULL_QA.bat` (различение `BLOCKED` exit `2` и `FAIL` exit `1`) и CI (`test:build-exe`, `test:xsd`). Все строки Windows runtime ниже остаются **НЕ РАБОТАЕТ / BLOCKED**, так как реальной Windows-сборки и запуска в этой среде не было. См. [AURAWORD_PATCH_AW003_REPORT.md](AURAWORD_PATCH_AW003_REPORT.md).

Что подготовлено для получения доказательств (после первого Windows-run на новом SHA каждая строка получает ссылку на run, `smoke-report-*.json`, `install-test-*.json`, скриншоты и логи из артефакта `AuraWord-Diagnostics`): см. AURAWORD_WINDOWS_BUILD_FIXES.md §2.3.

| ID | Сценарий | Среда / цель | Ожидаемый результат | Автоматизирован в | Факт | Статус | Причина отказа |
|---|---|---|---|---|---|---|---|
| RT-01 | Валидность `AuraWord.exe` (PE, x64, Version Info, подпись, SHA-256) | windows-latest, build `target/release` | PE x64, ProductName/Version согласованы, Unsigned/Valid | `validate-artifacts.mjs` | не запускался | НЕ РАБОТАЕТ | нет Windows-run на новом SHA |
| RT-02 | Запуск EXE: окно не падает, WebView2 поднимается, загружен UI AuraWord (не шаблон) | windows-latest | `.ribbon`, `.editor` в живом DOM | `exe-smoke.mjs` | не запускался | НЕ РАБОТАЕТ | то же |
| RT-03 | Открытие DOCX из командной строки (Rust `read_file` + `inspect_docx`) | то же | текст документа в редакторе | `exe-smoke.mjs` | не запускался | НЕ РАБОТАЕТ | то же |
| RT-04 | Ввод RU, Bold, Ctrl+S атомарная запись, перезапуск, повторное открытие | то же | файл содержит исходный и набранный текст | `exe-smoke.mjs` | не запускался | НЕ РАБОТАЕТ | то же |
| RT-05 | Кнопки окна Minimize/Maximize/Restore (через Tauri window API) | то же | состояние окна меняется | `exe-smoke.mjs` (Maximize/Restore) | не запускался | НЕ РАБОТАЕТ | то же; Minimize/Close/дабл-клик/перетаскивание/resize мышью/Snap/Alt+F4 не автоматизированы |
| RT-06 | Portable ZIP: целостность, состав, VERSION.txt, запуск из каталога с пробелами и не-ASCII | то же | smoke зелёный | `validate-artifacts.mjs`, workflow-шаг | не запускался | НЕ РАБОТАЕТ | то же |
| RT-07 | NSIS: чистая установка, запуск, хеш установленного EXE, ассоциация .docx, ярлыки, деинсталляция, сохранность данных | то же | все проверки PASS | `install-test.ps1 -Kind nsis` | не запускался | НЕ РАБОТАЕТ | то же |
| RT-08 | NSIS: повторная установка той же версии поверх | то же | успех, EXE идентичен | `install-test.ps1` | не запускался | НЕ РАБОТАЕТ | то же |
| RT-09 | MSI: установка `msiexec`, запуск, деинсталляция, свойства БД MSI | то же | все проверки PASS | `install-test.ps1 -Kind msi`, `validate-artifacts.mjs` | не запускался | НЕ РАБОТАЕТ | то же |
| RT-10 | **Upgrade** NSIS/MSI с предыдущей версии | — | сохранение данных, одна копия | не реализовано | — | НЕ РАБОТАЕТ | нет baseline-релиза и сценария (WIN-004) |
| RT-11 | MSI rollback при ошибке | — | откат без остатков | не реализовано | — | НЕ РАБОТАЕТ | WIN-004 |
| RT-12 | Открытие файла двойным кликом / Open with из Explorer | — | файл открыт, 1 процесс | не реализовано | — | НЕ РАБОТАЕТ | нет теста; плагин single-instance не подключён (WIN-003) |
| RT-13 | Single-instance: второй запуск передаёт файл первому | — | 1 процесс | не реализовано | — | НЕ РАБОТАЕТ | **функция отсутствует** (WIN-003) |
| RT-14 | Dirty state и предупреждение при закрытии в EXE | — | диалог | не реализовано на уровне EXE | — | НЕ РАБОТАЕТ | проверено только в Chromium-E2E (не засчитывается) |
| RT-15 | AutoRecover после принудительного завершения процесса | — | восстановление | не реализовано на уровне EXE | — | НЕ РАБОТАЕТ | то же |
| RT-16 | Несколько документов / переключение; ошибки read-only/locked | — | корректные сообщения | не реализовано на уровне EXE | — | НЕ РАБОТАЕТ | то же |
| RT-17 | DPI 100–200 %, разрешения 1280×720…3840×2160, multi-monitor, восстановление положения окна | — | корректная вёрстка | не реализовано | — | НЕ РАБОТАЕТ | нет теста/среды |
| RT-18 | Скриншоты настоящего EXE для всех состояний Word-parity | — | набор PNG | smoke делает `window.png` и по одному на вкладку Ribbon | не запускался | НЕ РАБОТАЕТ | нет запуска; диалоги, контекстные вкладки, меню не снимаются |
| RT-19 | Документ с таблицей/рисунком/фигурой/формулой/SmartArt/комментарием/несколькими страницами в EXE | — | открыт и сохранён без потерь | не реализовано на уровне EXE | — | НЕ РАБОТАЕТ | нет теста |

Среда последнего реального Windows-прогона на этой ревизии: **отсутствует**. Windows edition/build, версия WebView2 и версии toolchain будут записаны `diagnostics/environment.json` при первом прогоне.
