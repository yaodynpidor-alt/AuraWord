# AuraWord — Security / Privacy / Accessibility (итерация 1, ЧАСТИЧНЫЙ аудит)

База `9eae5b5` + ветка `fix/auraword-full-audit-windows-docx-smartart`, 2026-12-28. Метод: чтение `tauri.conf.json`, `capabilities`, `main.rs` (список команд), grep по `src/`. Динамических проверок (WebView2, фаззинг, UI Automation) **не было**.

## Security
| ID | Проверка | Факт | Статус |
|---|---|---|---|
| SEC-A1 | Tauri capability — минимальные права | `capabilities/*.json`: `core:default`, `dialog:allow-open/save/message`, набор `core:window:*`. Плагины fs/shell/http отсутствуют. Права файловой системы даются только собственными командами `read_file/write_file/…` | прочитано; достаточность ограничений путей в этих командах **не проверена** → НЕ РАБОТАЕТ (нет доказательства) |
| SEC-A2 | Валидация входа IPC-команд (`read_file(path)`, `write_file(path, data)`, `recovery_*`) | код команд не прочитан построчно; в `auraword-core` есть `is_safe_entry_name` (Zip Slip) и атомарная запись | НЕ РАБОТАЕТ (нет доказательства) |
| SEC-A3 | Удалённая отладка WebView2 только в тест-процессе | в `src/` и `src-tauri/` нет `remote-debugging-port`/`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`; переменная задаётся только в `exe-smoke.mjs` в окружении дочернего процесса, на свободном loopback-порту | по исходникам — выполнено; в собранном EXE не проверялось → НЕ РАБОТАЕТ |
| SEC-A4 | CSP | `default-src 'self'; … connect-src 'self' ipc: http://ipc.localhost https:` — разрешён любой https-хост; `script-src 'unsafe-inline'`, `style-src 'unsafe-inline'` | дефект P1 (SEC-003) |
| SEC-A5 | Вставка HTML: allowlist-санитайзер для paste/контекстного меню/Markdown | `sanitize.ts`, SEC-001 DONE (тесты `sanitize-test.ts`, в `test:unit`) | автотест проходит; путь в реальном EXE не проверен |
| SEC-A6 | Разделение trusted/external `insertHTML` (SEC-002) | `useEditor.ts:321` `insertHTML = exec("insertHTML", html)` — единый вход; вызовов с динамическими данными ≥ 12 (Ribbon, App, ContextMenu). Разделения API нет | **TODO, не закрыт** |
| SEC-A7 | Валидация схемы URL гиперссылок из диалогов | **Исправлено в этой итерации (SEC-004):** `linkHref()` в `sanitize.ts` применён в Ctrl+K (`App.tsx`), Ribbon «Вставить ссылку» и «Видео из Интернета», контекстном меню (вставка и изменение). Автотесты `sanitize-test.ts`: 4 теста `linkHref` + lint-проверка исходников. Ссылки, уже существующие в открытом DOCX, этим не затрагиваются (их цель при импорте проходит `sanitizeExternal`/`safeUrl`) | unit-уровень PASS; в реальном EXE и записанном DOCX не проверялось → НЕ РАБОТАЕТ на уровне приёмки |
| SEC-A8 | Внешние ресурсы без согласия | «Рисунок по URL» → `<img src=…>`; iframe YouTube → `<iframe …youtube.com/embed/…>`; `images.ts` `fetch` с `credentials: "omit"`, `referrerPolicy: no-referrer` | дефект P1 (SEC-003): нет явного согласия, iframe в документе недопустим |
| SEC-A9 | Макросы/ActiveX/OLE не исполняются | WebView2-приложение не содержит VBA-хоста; хранение vbaProject.bin/ActiveX как неизвестных частей — не проверялось | НЕ РАБОТАЕТ (нет доказательства) |
| SEC-A10 | Zip Slip / Zip Bomb | реализовано в Rust (`inspect_docx`), тесты `cargo test`; дубликаты записей, DTD/XXE, число частей, внешние relationships — не проверены | частично; НЕ РАБОТАЕТ в части непроверенного |
| SEC-A11 | Отправка содержимого на внешние сервисы | «Перевести выделенный фрагмент» открывает `translate.google.com/?text=…` через `window.open` **по действию пользователя** (выделенный текст уходит в URL), без предупреждения | дефект P2: нужно явное согласие |

## Accessibility
Проверялось только наличие разметки: в `src/*.tsx` ≈ 33 использования `aria-*`/`role=` на ≈ 190 интерактивных обработчиков Ribbon и ≈ 110 пунктов контекстного меню. Клавиатурная навигация по Ribbon, KeyTips, порядок фокуса, высокий контраст, видимый фокус, UI Automation, имена объектов (SmartArt/фигуры/рисунки/диаграммы), скринридер — **не проверялись** → все НЕ РАБОТАЕТ (нет доказательства). Задачи: A11Y-001, RIBBON-001, UI-001.

## Новые задачи
SEC-003 (CSP, внешние ресурсы), SEC-004 (валидация схем URL — код исправлен, приёмка на уровне EXE не выполнена), SEC-002 (trusted/external API, открыт).
