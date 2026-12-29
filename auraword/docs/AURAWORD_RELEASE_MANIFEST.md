# AuraWord — манифест релиза

Состояние: ветка `fix/auraword-full-audit-windows-docx-smartart` (база `9eae5b595284bf1f65a78ca2bf1be1c0fa8b945f`), версия 0.2.0, дата 2026-12-28.

**Релизных артефактов для этой ревизии нет.** В среде выполнения нет Windows и нет доступа к GitHub Actions, поэтому EXE, NSIS, MSI и Portable ZIP на этом коммите не собирались и не проверялись. SHA-256 не существуют, подписывать/публиковать нечего. Старые хеши с других SHA сюда не переносятся.

Как манифест будет получен: workflow `windows-build.yml` после полного успеха (сборка → валидация по содержимому → smoke EXE → Portable → NSIS install/uninstall → MSI install/uninstall) формирует `ARTIFACT-MANIFEST.json` и `SHA256SUMS.txt` (имя, размер, SHA-256, версия, commit, target, состояние подписи — Unsigned/Valid) и публикует их только в артефакте `AuraWord-Windows-Release`. При любой ошибке публикуется лишь `AuraWord-Diagnostics` со `status.json`.

| Артефакт | SHA-256 | Подпись | Статус |
|---|---|---|---|
| AuraWord.exe | — | — | НЕ РАБОТАЕТ (не собирался) |
| AuraWord-Setup.exe (NSIS) | — | — | НЕ РАБОТАЕТ (не собирался) |
| AuraWord.msi | — | — | НЕ РАБОТАЕТ (не собирался) |
| AuraWord-Windows-Portable.zip | — | n/a | НЕ РАБОТАЕТ (не собирался) |
