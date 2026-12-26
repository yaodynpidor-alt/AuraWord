# AuraWord — аудит Desktop-архитектуры (по коду, не по README)

## Состояние репозитория на входе
* Стек: React 19 + Vite + Tailwind 4, собственный движок документа (`src/engine`), Fluent-иконки; сборка в один `dist/index.html`.
* **Rust в репозитории отсутствует полностью** (`*.rs`, `Cargo.toml`, `src-tauri` — нет ни в текущем состоянии, ни в истории из 5 коммитов). Требование «Rust — основа» **не выполняется и не выполнялось**; восстанавливать нечего. Фиксируется как архитектурная проблема (см. AURAWORD_DESKTOP_IMPLEMENTATION.md, раздел «Rust»).
* Desktop: Electron 33 (`electron/main.cjs`, `preload.cjs`), безрамочное окно (`frame:false, thickFrame:true`), `loadFile` (без localhost), сетевой фильтр `onBeforeRequest`, собственные кнопки окна (`Header.tsx`), сохранение размеров окна, single-instance, защита от потери данных через `beforeunload`.
* Portable ZIP собирался `scripts/make-portable.mjs` (официальный Electron win32-x64 + dist). Не запускался на Windows.

## Что на входе только «описано», но не работало
| Заявлено | Факт в коде |
|---|---|
| Диктовка | только `webkitSpeechRecognition`; в Electron нет ключей Google → ошибка `network`, а при отсутствии API — тост. Выбор языка: ru/en/uk без связи с движком |
| Кнопка Dictate активна | `initialUI.dictation=true` → `on={ui.listening \|\| ui.dictation}` → класс `.on` (серая заливка #e0e0e0) **всегда**. Это и есть причина «серой» кнопки. `disabled` не задан, обработчика-клика у большой кнопки не было (только меню) |
| Права микрофона | `setPermissionRequestHandler` разрешал `media`, но не было `setPermissionCheckHandler`; ошибки показывались коротким тостом |
| Закрытие при диктовке | микрофон не освобождался явно |

## Выбор технологии распознавания (Windows 10/11)
| Вариант | Оценка |
|---|---|
| Web Speech API в Electron | не работает (нет API-ключей), онлайн — **отклонён** как основной |
| `System.Speech` / SAPI через PowerShell | локально, но зависит от установленных языковых пакетов распознавания (ru/de часто отсутствуют), дикт.-грамматика устаревшая, нельзя проверить без Windows |
| WinRT `Windows.Media.SpeechRecognition` | для диктовки требует онлайн-распознавания Windows («Речь» в конфиденциальности); нельзя проверить без Windows |
| Whisper (transformers.js/whisper.cpp) | высокое качество, но модели 75–500 МБ + тяжёлый рантайм |
| **Vosk (Kaldi) WASM, `vosk-browser`** | **выбран**: офлайн, Apache-2.0, small-модели ru 45 МБ / de 45 МБ / en 40 МБ, работает в Chromium-рендерере Electron на любой версии Windows, **проверяем на Linux** тем же Chromium |

## Что добавлено
`aura-model:` (приватная схема Electron, не HTTP) отдаёт `resources/models/{ru,de,en}.tar.gz`; `setPermissionCheckHandler`; `auraDesktop.modelUrl()`; освобождение микрофона/AudioContext/worker при `pagehide`/`beforeunload`/закрытии.

## Не проверено (нет Windows)
Запуск `AuraWord.exe`, Windows 10/11, DPI 100–200 %, несколько мониторов, Aero Snap, Alt+F4, диалог закрытия с несохранёнными изменениями на реальном окне, установщик NSIS (не собирался), SmartScreen/подпись.
