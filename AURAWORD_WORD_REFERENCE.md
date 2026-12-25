# AuraWord — референс Microsoft Word

**Исследование оригинального Word не проводилось.**

- Среда: Linux (Debian 12), без Microsoft Word, без Windows, без доступа к лицензионному ПО.
- Версия/сборка/канал/DPI/язык интерфейса Word — **не зафиксированы**, так как Word не был запущен.
- Расположение групп, кнопок и категорий Options воспроизведено **по памяти и по общеизвестной структуре Word** (вкладки File/Home/Insert/Design/Layout/References/Review/View/Help; порядок групп Home: Clipboard → Font → Paragraph → Styles → Editing; категории Options: General, Display, Proofing, Save, Language, Accessibility, Advanced, Customize Ribbon, QAT, Add-ins, Trust Center).
- Это **не** сверенная с оригиналом копия. Заявлять 99 % визуального сходства или 100 % сходства Options нельзя.
- Размеры контролов — из контрольной сетки задания (1920×1080, 100 % DPI: Title 44, Tabs 36, Ribbon 116, Ruler 24, Status 32), а не измерения Word.
- Источники Microsoft (документация, скриншоты) в рамках этой работы не загружались и не сопоставлялись.

Для настоящей сверки необходимо: установить Word, зафиксировать версию (File → Account), снять эталонные скриншоты в `artifacts/ui/word_reference/`, составить попиксельное сравнение.
