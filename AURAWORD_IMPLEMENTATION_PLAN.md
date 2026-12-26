# AuraWord — план и принятые решения

| Проблема | Как в Reference | Почему отличалось | Решение | Альтернативы | Побочные эффекты | Проверка |
|---|---|---|---|---|---|---|
| Dictate серая | split-кнопка, активная только при записи | `ui.dictation=true` по умолчанию → класс `.on` | состояние берётся из `DictationController` (ready/listening/processing/paused/error), у каждого свой стиль; панель по умолчанию скрыта | просто перекрасить — отклонено | панель диктовки появляется только после нажатия | `dictation.e2e.mjs`: фон idle = transparent |
| Нет движка диктовки | — | Web Speech не работает в Electron | `src/app/dictation.ts`: Vosk WASM, fallback Web Speech только в браузере; ru/de/en; голосовые знаки препинания; автоверхний регистр; каждая фраза = отдельный шаг Undo | System.Speech/WinRT/Whisper (см. DESKTOP_AUDIT) | +≈6 МБ к `dist/index.html`, модели +130 МБ в Portable | e2e RU/DE/EN, Electron e2e |
| Ошибки микрофона | — | тост «Ошибка» | `explain()`: что/почему/как исправить, карточка в панели, кнопка «Повторить» | — | — | no-mic, denied |
| Clipboard | колонка иконок 26 px | перебитое выравнивание | `.rb-sm{justify-content:flex-start;width:100%}` | `!important` в классах — отклонено | затрагивает все малые кнопки (улучшает) | скриншоты Home |
| Split-кнопки | Вставить/Диктовать | только триггеры меню | `RB` big split: верх = команда, chevron = меню | — | `aria-label` меню «… : меню» | buttons e2e |
| Dropdown | иконки, подменю, галочка в колонке | список одинаковых строк | `MenuItem` (иконка 20 px, hint, selected), `SubMenu`, `Popup side=right` + позиционирование у краёв, ARIA | — | вложенные меню не закрывают родителя | `menu-*.png` |
| «Файл» | выпадающее меню | Backstage на весь экран | `FileMenu.tsx` | оставить Backstage — отклонено | `Backstage.tsx` больше не открывается (код оставлен) | `menu-file.png` |
| Вкладки/Status bar | см. REFERENCE_ANALYSIS | | резерв ширины bold; 28 px, разделители, кастомный slider, индикатор диктовки | | | `full.png` |
| Disabled без причины | — | `disabled` без пояснения | tooltip «— причина» для всех `RB` | | | код |
| Rust | — | Rust не было | **не решено** | Tauri+Rust миграция (см. DESKTOP_IMPLEMENTATION) | | — |

Порядок: Desktop/диктовка (P0) → примитивы кнопок/меню → Home → заголовок/статус → «Файл» → аудит кнопок → документы. Критерии: сборка, `tsc`, e2e диктовки, e2e Electron, автоклик 100+ кнопок без ошибок, no-localhost.
