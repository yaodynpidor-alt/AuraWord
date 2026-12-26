# AuraWord — реализация Desktop и диктовки

## Сделано
* Electron-оболочка сохранена; добавлены: схема `aura-model:`, `setPermissionCheckHandler`, `auraDesktop.modelUrl`, модели в `resources/models` (Portable ZIP и `extraResources` electron-builder).
* Диктовка: `src/app/dictation.ts` (движок, состояния, ошибки), `src/ui/Dictation.tsx` (кнопка ленты и плавающая панель: микрофон, пауза/продолжить, индикатор уровня, язык RU/DE/EN, настройки, справка, закрыть), вставка через `Editor.type` (Undo/Redo, режим «Просмотр» блокирует), освобождение микрофона при закрытии.
* Артефакты: `release/AuraWord-win-x64-portable.zip` (≈240 МБ: Electron 33.4.11 win32-x64 + `dist/index.html` + модели). Сборка: `npm run build && node scripts/make-portable.mjs` (модели: `models/{ru,de,en}.tar.gz` — Vosk small-ru-0.22, small-de-0.15, small-en-us-0.15, переупакованы в tar.gz).

## Проверено (Linux, Chromium 161 + Electron 33 Linux, фейковый микрофон из WAV)
| Проверка | Результат |
|---|---|
| Диктовка RU/DE/EN → текст в документе, Undo/Redo | PASS (`tests/dictation.e2e.mjs`): «Привет мир это проверка диктовку…», «Hallo welt das ist ein test», английский — частично (тестовый WAV с цифрами) |
| Пауза/продолжить, закрытие страницы во время диктовки | PASS |
| Нет микрофона / отказ в разрешении → объяснение | PASS |
| Electron: loadFile, кнопки окна управляют окном ОС (max/restore/min), `aura-model://` 200/403, http/localhost отменяются, русская диктовка внутри Electron, закрытие во время диктовки завершает процесс | PASS (`tests/electron.e2e.mjs`, Linux-сборка Electron) |
| Статически нет localhost/сервера | PASS (`tests/no-localhost.mjs`) |
| 104 кнопки ленты кликнуты, ошибок страницы 0 | PASS (`tests/buttons.e2e.mjs`) |
| SmartArt, DOCX, `tsc`, `npm run build` | PASS |

Качество small-моделей ограничено (WER ru ≈ 12–22 %); без знаков препинания (кроме голосовых команд).

## НЕ проверено / не выполнено (честно)
* **Windows**: запуск `AuraWord.exe`, Win10/11, DPI 100/125/150/200 %, несколько мониторов, Snap, Alt+F4, реальное разрешение микрофона Windows — не проверялись. Linux-тесты ≠ подтверждение Windows.
* Установщик NSIS не собран (нужна Windows/Wine); конфиг `electron/package.json` подготовлен.
* Фейковый микрофон — не живая речь; живое распознавание человеком не тестировалось.
* **Rust**: в проекте его никогда не было; требование «Rust — ядро» НЕ выполнено. Рекомендованный путь: Tauri 2 + WebView2, ядро (файлы, DOCX-IO, диктовка через crate `vosk`/`cpal`) в Rust, UI без изменений. Не начато: это переписывание оболочки и невозможно проверить без Windows.
* Вкладка «Макет»: нет «Нумерация строк»; RTL-кнопки отключены (движок не поддерживает) — причина в подсказке.
