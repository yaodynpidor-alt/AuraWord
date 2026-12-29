# AuraWord — инвентаризация проекта и аудит кода (итерация 1)

База: `9eae5b595284bf1f65a78ca2bf1be1c0fa8b945f` (main = origin/main на момент начала; `git fetch` подтвердил), ветка `fix/auraword-full-audit-windows-docx-smartart`. Дата: 2026-12-28. Версия AuraWord 0.2.0.

**Полнота аудита: ЧАСТИЧНАЯ.** Раздел 2 перечисляет, что реально прочитано целиком, что — выборочно (grep/структура), что не читалось. Это не «полный анализ кода».

## 1. Состояние репозитория (baseline)
* `git status` чистый, submodules и LFS отсутствуют, 133 отслеживаемых файла (в формулировке задачи — «156 элементов дерева» считались вместе с каталогами). Манифест SHA-256 всех 133 файлов снят до изменений (`git ls-files -z | xargs -0 sha256sum`, хранится вне репозитория как `/tmp/manifest-baseline.sha256`; воспроизводится командой на коммите `9eae5b5`).
* Контрольные запуски на Linux до изменений: `tsc --noEmit` — 0 ошибок; `npm run test:unit` — ALL PASSED (в т.ч. SmartArt 78 макетов / 12 708 проверок, compat 706, format 419); `npm run build` — успешно (`dist/index.html` ≈ 1.15 МБ, один файл).
* `auraword/SESSION.patch` (895 КБ, 39 файлов): патч предыдущей сессии (workflow'ы, docs, `App/Ribbon/ContextMenu/comments/docx*/opcKeep/sanitize/types`, audit-data, тесты, 2 qa-docx). **Уже применён к дереву**: `git apply --check -R SESSION.patch` успешен. Это журнал изменений, а не ожидающее изменение; не применялся, не удалялся. Рекомендация: убрать из корня проекта в `docs/history/` отдельным коммитом после согласования.
* Рабочая ветка создана от актуального main; `main` не менялась; force-push не выполнялся. **Push в origin невозможен из этой среды** (нет credentials), PR не открыт.

## 2. Что прочитано
| Область | Глубина |
|---|---|
| `.github/workflows/ci.yml`, `windows-build.yml` | прочитаны целиком |
| `scripts/exe-smoke.mjs`, `smartart-audit.ts`, `gen-audit-docs.ts` (частично: шапка, генерация матрицы, проверки) | прочитаны |
| `src-tauri/tauri.conf.json`, `capabilities/*.json`, `Cargo.toml` (оба), `main.rs` (список команд) | прочитаны/просмотрены |
| `crates/auraword-core/src/lib.rs` (сигнатуры) | просмотрены: только `Report`, `is_safe_entry_name`, `inspect_docx`, `fileio.rs` |
| `src/smartart/layouts.ts` (интерфейс, 5 макетов) | выборочно |
| `App.tsx` (1320 строк), `Ribbon.tsx` (1024), `useEditor.ts` (855), `ContextMenu.tsx` (562), `docxRead.ts`, `docxWrite.ts`, `opcKeep.ts`, `math/`, `shapes/` | **НЕ читались построчно**; анализ — только grep по шаблонам (insertHTML, innerHTML, altChunk, fetch, TODO, no-op) |
| Реестр интерактивных controls «control → handler → command → model → DOCX → test» | **НЕ составлен** (в Ribbon.tsx ≈192, ContextMenu.tsx ≈107, App.tsx ≈80 `onClick`-мест; каждое требует ручной трассировки) |

## 3. Инвентаризация (git ls-files)
| Тип | Файлов |
|---|---|
| `.rs` | 4 (`auraword-core`: lib.rs, fileio.rs; `src-tauri`: main.rs, build.rs) ≈ 806 строк |
| `.ts` / `.tsx` | 51 / 12 (≈ 12 170 строк в `auraword/src`; крупнейшие: App.tsx 1320, Ribbon.tsx 1024, useEditor.ts 855, smartart/layouts.ts 668, docxWrite.ts 592, ContextMenu.tsx 562, docxRead.ts 525) |
| `.css` / `.html` | 1 (`index.css`, 665 строк) / 2 |
| `.json` / `.toml` | 10 / 3 (Cargo workspace: `auraword-core`, `src-tauri`) |
| `.mjs` / `.ps1` / `.yml` | 13 / 2 / 2 |
| `.md` | 23 |
| `.png` | 3 в `docs/visual-parity` + 8 в `Reference/` (происхождение не подтверждено; эталонами Word не считаются) |

Корневая оболочка (`package.json`, `package-lock.json`, `scripts/build-root.mjs`) делегирует в `auraword/`; сохранена.

## 4. Подтверждённые находки (новые и перепроверенные)
| № | Находка | Доказательство | Приоритет | Задача |
|---|---|---|---|---|
| F-01 | CI guard ловил собственный тест | воспроизведено; исправлено, см. WINDOWS_BUILD_FIXES | P0 | CI-001 (PARTIAL: не запускалось в Actions) |
| F-02 | Пороги размера EXE/NSIS/MSI | исправлено, см. WINDOWS_BUILD_FIXES | P0 | WINBUILD-001 (PARTIAL) |
| F-03 | Нет single-instance: `Cargo.toml` не содержит `tauri-plugin-single-instance`, `main.rs` его не регистрирует | чтение файлов | P0 | WIN-003 |
| F-04 | Rust-ядро — не документный движок: ≈ 806 строк, одна структурная функция `inspect_docx`, безопасная запись/AutoRecover; модели, транзакций, layout нет | чтение `lib.rs` | P0 | RUST-001…005 |
| F-05 | Документ — живой DOM/contentEditable; Undo — снимки `innerHTML` (`useEditor.ts:161,182`); 11 вызовов `execCommand` в `useEditor.ts`, 2 в `App.tsx` | grep | P0 | RUST-*, HOME-* |
| F-06 | `docx.ts` содержит устаревший altChunk-экспорт; нативный путь помечен «никогда не деградирует молча», legacy — `@deprecated`. Что в приложении вызывается только нативный путь — по комментариям и grep (altChunk встречается лишь в `docx.ts`/комментарии `docxWrite.ts`), **не доказано трассировкой всех вызовов** | grep | P1 | DOCX-001 |
| F-07 | Аудит SmartArt скрывал дефекты: regex `OVERLAP_OK` по имени, переполнение лишь при шрифте ≤ 5.5 px, `--strict` падал только на «hard», **текст ролей `label` вообще не измерялся** (LinedList, timeline, contArrow, target1, picCaption… показывали шрифт «0/0»). Исправлено, см. §5 | чтение + воспроизведение | P0 | SA-005 |
| F-08 | Ссылки, вставляемые диалогами (Ctrl+K, Ribbon, контекстное меню), идут через `insertHTML('<a href="${esc(url)}">')`; схема URL (`javascript:` и др.) в этих путях не валидируется — санитайзер применяется к вставке/Markdown, а не к диалогам. Эксплуатируемость в WebView2 не проверялась; в DOCX может записаться опасная цель | grep `sanitize.ts`, `Ribbon.tsx:547`, `App.tsx:772` | P1 | SEC-004 — **исправлено в коде** (`linkHref`), unit-тесты PASS |
| F-09 | `tauri.conf.json` CSP: `connect-src … https:` — любой https-хост; рисунок «по URL» и iframe YouTube вставляются без явного согласия | чтение | P1 | SEC-003 |
| F-10 | `smartart-test.ts` при каждом прогоне переписывает отслеживаемый `docs/smartart/contact-sheet.html` с недетерминированными ID — рабочее дерево грязнится | `git status` после `test:unit` | P2 | TEST-002 |
| F-11 | В `exe-smoke.mjs` порт отладки был фиксирован (9222) и второй запуск использовал `PORT+1`; завершение процесса не гарантировалось | чтение | P1 | исправлено (WINBUILD-001) |
| F-12 | Удалённый `main` не защищён (по условию задачи); настроить нельзя без прав | — | P1 | см. WINDOWS_BUILD_FIXES §4.6 |

## 5. Что изменено в этой итерации (коммиты ветки)
1. `ci: replace self-matching grep guard…` — guard + regression-тест, `npm run guard / test:guard`.
2. `windows: content-based artifact validation…` — валидатор артефактов, PowerShell-сценарии установки, раздельные diagnostics/release.
3. `smartart-audit: …` (два коммита) — поимённые допуски пересечений, переполнение при любом размере, пересечение текстовых блоков, измерение текста всех ролей, ratchet-baseline (`scripts/audit-data/smartart-known-defects.json`), подключено к `npm run test:unit`.
4. Документация: матрица (бинарная колонка), backlog (+7 задач), per-layout SmartArt, этот отчёт, отчёты Windows/EXE/Security/Release, баннеры SUPERSEDED.

SmartArt-аудит теперь: **56 из 78 макетов имеют дефекты модельной геометрии** (раньше отчёт показывал 38 из-за слепых зон). Ни один дефект в коде макетов в этой итерации не исправлялся — baseline зафиксирован как отправная точка, он может только сокращаться.

## 6. Реестр устаревших документов
| Документ | Статус | Заменён |
|---|---|---|
| `AURAWORD_FULL_CODE_AUDIT.md`, `AURAWORD_ARCHITECTURE.md`, `AURAWORD_MISSING_FEATURES.md`, `AURAWORD_COMPATIBILITY_PLAN.md`, `AURAWORD_DESKTOP_PLAN.md`, `AURAWORD_FINAL_QA_REPORT.md`, `AURAWORD_PROGRESS.md`, `AURAWORD_TEST_REPORT.md`, `AURAWORD_WORK_LOG.md` | уже помечены «УСТАРЕЛО» | этот документ, `AURAWORD_ARCHITECTURE_AUDIT.md`, матрица |
| `AURAWORD_RESTORATION_REPORT.md`, `AURAWORD_VISUAL_AUDIT.md`, `AURAWORD_VISUAL_TEST_REPORT.md` | **SUPERSEDED баннером в этой итерации** (описывают другие SHA / Chromium-проверки, а не Windows EXE) | `AURAWORD_EXE_RUNTIME_QA.md`, `AURAWORD_WINDOWS_BUILD_FIXES.md` |
| Текущие источники истины | `AURAWORD_WORD_FEATURE_MATRIX.md`, `AURAWORD_IMPLEMENTATION_PLAN.md`, `AURAWORD_FULL_WORD_AUDIT.md`, `AURAWORD_TEST_MATRIX.md`, `AURAWORD_SMARTART_*`, `AURAWORD_DOCX_COMPATIBILITY_AUDIT.md` (генерируются `scripts/gen-audit-docs.ts` из `scripts/audit-data/`) | — |

## 7. Что НЕ сделано в этой итерации (остаток, без смягчений)
Rust-модель документа, транзакции и пагинация; перенос DOCX I/O; секции/колонтитулы/поля; стили/нумерация/settings; floating-картинки; ChartML; OMML на реальных Word-файлах; независимые Word/LibreOffice/ONLYOFFICE fixtures и корпус; кросс-редакторные round-trip'ы; визуальное сравнение с настоящим Word; исправление дефектов SmartArt; перечень всех Word-функций сверх 191 (каталог не расширен); реестр controls; accessibility/UI Automation; нагрузочные тесты; Windows-приёмка. Каждый пункт имеет статус НЕ РАБОТАЕТ в соответствующей матрице.
