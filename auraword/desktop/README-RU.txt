AuraWord 0.2.0 — настольный текстовый редактор для Windows 10/11 (x64)

ЗАПУСК
 • Портативная версия: распакуйте AuraWord-Windows-Portable.zip в любую папку и запустите AuraWord.exe.
 • Установка: запустите AuraWord-Setup.exe (установка для текущего пользователя, права администратора не нужны).
 Node.js, Rust, npm и браузер НЕ нужны.

ТРЕБОВАНИЯ
 • Windows 10 (1809+) или Windows 11, x64.
 • Microsoft Edge WebView2 Runtime. В Windows 11 и в актуальной Windows 10 он уже установлен. Установщик AuraWord загружает его
   автоматически (нужен интернет только при установке). Для портативной версии при отсутствии WebView2 скачайте
   «Evergreen Bootstrapper» с https://developer.microsoft.com/microsoft-edge/webview2/ и запустите его один раз.
 • Для обычного редактирования интернет не нужен.

ФАЙЛЫ
 • Открытие/сохранение через системные диалоги Windows. DOCX открывается после проверки пакета (защита от Zip Slip/Zip Bomb); макросы не выполняются.
 • При сохранении предыдущая версия остаётся рядом как .docx.bak; запись атомарная (временный файл + переименование).
 • Резервные копии автосохранения: %APPDATA%\app.auraword.desktop\autosave

ПРОВЕРКА ЦЕЛОСТНОСТИ: SHA256SUMS.txt (PowerShell: Get-FileHash AuraWord.exe -Algorithm SHA256). Версия и сборка: VERSION.txt.
Подробности и известные ограничения: docs/AURAWORD_FINAL_QA_REPORT.md
