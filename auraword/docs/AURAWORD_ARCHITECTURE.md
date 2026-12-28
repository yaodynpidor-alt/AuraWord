> **УСТАРЕЛО (проверено 2026-12-28).** Документ написан до аудита и местами не соответствует коду (например, говорит об отсутствии Rust-ядра/нативного DOCX, хотя они есть). Актуальные документы: [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md), [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md), [ARCHITECTURE_AUDIT](AURAWORD_ARCHITECTURE_AUDIT.md), [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md), [TEST_MATRIX](AURAWORD_TEST_MATRIX.md), [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md), [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md).

# Архитектура (фактическая и целевая)

## Фактическая (после этой сессии)
```
React UI (Ribbon, диалоги, меню)  ── единый контекст AppCtx ──►  useEditor (снимочная история innerHTML)
        │                                   │
        │ DOM = модель документа            ├─ shapes/  (модель aw-shape в data-*, useShapes: рисование/перемещение/…)
        │ (contentEditable)                 ├─ math/    (AST формулы ⇄ LaTeX | линейная | MathML | OMML)
        │                                   └─ smartart/
        ▼
docxWrite.ts / docxRead.ts (JSZip) — OOXML ⇄ DOM         Tauri 2 shell: src-tauri (команды read_file / write_file / autosave / inspect_docx)
                                                          crates/auraword-core (Rust): безопасная проверка DOCX-пакета, отчёт
```
Единый механизм команд: операции над фигурами/линейкой/формулами завершаются `ed.bump()` → одна операция = один шаг Undo (проверено в тестах). Командная шина «Ribbon = меню = горячие клавиши» реализована только для новых объектов (ShapesApi); для старых команд форматирования единая модель не аудировалась.

## Целевая (не реализована)
Rust-модель документа (секции/абзацы/объекты), транзакции и Undo в Rust, пагинация в Rust, DOCX I/O в Rust (`quick-xml`), React как тонкий слой. Миграция по этапам — `AURAWORD_IMPLEMENTATION_PLAN.md`. **Сейчас в Rust находится только проверка пакета и файловые операции.**
