# AuraWord — визуальный контроль

Сравнение с Microsoft Word Desktop **не проводилось** (Word недоступен). Заявление о «99 % сходстве» не подтверждено и не делается.

## Что сделано
Скриншоты собственного интерфейса (Chromium headless, 1920×1080, 100 %) — `artifacts/ui/`:
`home.png`, `pages.png` (пагинация 4 страниц), `table.png` (контекстные вкладки таблицы), `comments.png` (вкладка «Рецензирование»), `backstage.png`, `options.png`, `dark.png` (тёмная тема).

## Результаты осмотра
- Заголовок 44 px, вкладки 36 px, лента 116 px, линейка 24 px, статус-бар 32 px — соответствуют контрольной сетке задания.
- Светлая/тёмная палитры — по токенам задания; страница остаётся белой в тёмной теме.
- Состояния кнопок: hover, pressed, active (реальное состояние: Bold и выравнивание подсвечиваются), disabled, focus-visible — реализованы.

## Известные отклонения от цели
1. Шрифт интерфейса — Segoe UI, при его отсутствии (Linux) подставляется системный; метрики отличаются.
2. Иконки — набор lucide, а не иконки Word.
3. Геометрия групп Home (X/Y/ширины из раздела 9 задания) не воспроизведена попиксельно: размеры кнопок и групп близки по порядку, но не совпадают с таблицей.
4. Лента не перестраивается в компактные группы при сужении окна (горизонтальная прокрутка).
5. Не проверены 125/150/200 % DPI и ширины 1600/1366/1024.
6. Кнопка «Вставить» — одна большая split-кнопка, Cut/Copy/Format Painter расположены столбцом, как в Word, но без точной подгонки.
7. Нет вертикальной линейки, нет режима чтения.
8. Не просмотрены скриншоты всех диалогов (Font, Paragraph, Page Setup и др.) — их визуальная проверка не выполнялась.


## 2026-12-25 — research-round addendum (master prompt visual parity)
- **No Word screenshots or pixel measurements exist.** This sandbox has no
  installed Word and no browser; `WORD_VISUAL_SPEC.md` is the DOC-class
  baseline (structure, known tokens, [MEASURE] list).
- The measurements above (header 44px, tabs 36px, ribbon 116px, ruler 24px,
  status bar 32px) describe the **web implementation against its own task
  grid**, not against Word. They must not be cited as Word-parity evidence.
- Icons (lucide) and Segoe UI fallback differences remain as listed.
- Desktop shell correction source now contains an adaptive Ribbon, rulers and
  status information, but it has only been cross-compiled in this sandbox.
  No AuraWord runtime screenshots or paired Word images exist. Visual
  acceptance still requires a real Windows launch and the §4.1 screenshot set
  at 1920×1080/100% (+125/150/200%). Until then visual parity = NOT MEASURED.
