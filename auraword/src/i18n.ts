/* Lightweight multilingual dictionary for AuraWord (RU / EN / DE).
 * Internal ribbon tab IDs remain Russian so hiddenTabs, switches, and existing handlers stay intact. */
export type UiLang = "ru" | "en" | "de";

export const UI_LANG_OPTIONS: { code: UiLang; short: string; label: string }[] = [
  { code: "ru", short: "RU", label: "Русский" },
  { code: "en", short: "EN", label: "English" },
  { code: "de", short: "DE", label: "Deutsch" },
];

const TAB_LABELS: Record<string, Record<UiLang, string>> = {
  "Файл": { ru: "Файл", en: "File", de: "Datei" },
  "Главная": { ru: "Главная", en: "Home", de: "Start" },
  "Вставка": { ru: "Вставка", en: "Insert", de: "Einfügen" },
  "Конструктор": { ru: "Конструктор", en: "Design", de: "Entwurf" },
  "Макет": { ru: "Макет", en: "Layout", de: "Layout" },
  "Ссылки": { ru: "Ссылки", en: "References", de: "Referenzen" },
  "Рассылки": { ru: "Рассылки", en: "Mailings", de: "Sendungen" },
  "Рецензирование": { ru: "Рецензирование", en: "Review", de: "Überprüfen" },
  "Вид": { ru: "Вид", en: "View", de: "Ansicht" },
  "Разработчик": { ru: "Разработчик", en: "Developer", de: "Entwickler" },
  "Справка": { ru: "Справка", en: "Help", de: "Hilfe" },
  "Колонтитулы": { ru: "Колонтитулы", en: "Header & Footer", de: "Kopf- & Fußzeile" },
  "Таблица": { ru: "Таблица", en: "Table", de: "Tabelle" },
  "Рисунок": { ru: "Рисунок", en: "Picture", de: "Bild" },
  "Конструктор SmartArt": { ru: "Конструктор SmartArt", en: "SmartArt Design", de: "SmartArt-Entwurf" },
  "Формат": { ru: "Формат", en: "Format", de: "Format" },
  "Формат фигуры": { ru: "Формат фигуры", en: "Shape Format", de: "Formformat" },
};

export function tabLabel(lang: UiLang, id: string): string {
  return TAB_LABELS[id]?.[lang] ?? id;
}

const STRINGS = {
  // Top bar & chrome
  searchPlaceholder: {
    ru: "Поиск инструментов, справки и другого (Alt + Q)",
    en: "Search tools, help, and more (Alt + Q)",
    de: "Tools, Hilfe und mehr suchen (Alt + Q)",
  },
  nothingFound: { ru: "Ничего не найдено", en: "Nothing found", de: "Nichts gefunden" },
  settings: { ru: "Параметры", en: "Settings", de: "Einstellungen" },
  uiLanguage: { ru: "Язык интерфейса", en: "Interface language", de: "Oberflächensprache" },
  docLanguage: { ru: "Язык документа", en: "Document language", de: "Dokumentsprache" },
  spellCheckTyping: {
    ru: "Проверка орфографии при вводе",
    en: "Check spelling as you type",
    de: "Rechtschreibung während der Eingabe prüfen",
  },
  formattingMarks: { ru: "Знаки форматирования", en: "Formatting marks", de: "Formatierungszeichen" },
  ruler: { ru: "Линейка", en: "Ruler", de: "Lineal" },
  vRuler: { ru: "Вертикальная линейка", en: "Vertical ruler", de: "Vertikales Lineal" },
  titlePg: {
    ru: "Особый колонтитул на 1-й стр.",
    en: "Different first page header/footer",
    de: "Erste Seite anders",
  },
  evenOddHf: {
    ru: "Разные для чётных и нечётных",
    en: "Different odd & even pages",
    de: "Gerade & ungerade Seiten unterschiedlich",
  },
  autoCorrect: {
    ru: "Автозамена и автоформат…",
    en: "AutoCorrect & AutoFormat…",
    de: "AutoKorrektur & AutoFormat…",
  },
  moreOptions: {
    ru: "Все параметры (Рассылки, Разработчик)…",
    en: "All options (Mailings, Developer)…",
    de: "Alle Optionen (Sendungen, Entwickler)…",
  },
  clearLocalData: {
    ru: "Очистить локальные данные (автосохранение и версии)",
    en: "Clear local data (autosave and versions)",
    de: "Lokale Daten löschen (AutoSpeichern & Versionen)",
  },
  localDataCleared: { ru: "Локальные данные удалены", en: "Local data cleared", de: "Lokale Daten gelöscht" },
  renameTitle: { ru: "Переименовать", en: "Rename", de: "Umbenennen" },
  docName: { ru: "Имя документа", en: "Document name", de: "Dokumentname" },
  unsavedHint: {
    ru: "Есть несохранённые изменения (копия автовосстановления обновляется автоматически). Ctrl+S — сохранить",
    en: "Unsaved changes (auto-recovery updates automatically). Ctrl+S to save",
    de: "Ungespeicherte Änderungen (AutoWiederherstellen aktiv). Strg+S zum Speichern",
  },
  savedFileHint: {
    ru: "Все изменения сохранены в файл",
    en: "All changes saved to file",
    de: "Alle Änderungen gespeichert",
  },
  noUnsavedHint: {
    ru: "Нет несохранённых изменений",
    en: "No unsaved changes",
    de: "Keine ungespeicherten Änderungen",
  },

  // Tabs right pills
  format: { ru: "Формат", en: "Format", de: "Format" },
  comments: { ru: "Примечания", en: "Comments", de: "Kommentare" },
  modeEdit: { ru: "Редактирование", en: "Editing", de: "Bearbeiten" },
  modeEditDesc: {
    ru: "Редактирование, форматирование документа",
    en: "Edit and format the document",
    de: "Dokument bearbeiten und formatieren",
  },
  modeReview: { ru: "Рецензирование", en: "Reviewing", de: "Überprüfen" },
  modeReviewDesc: {
    ru: "Предложение правок (исправления вкл.)",
    en: "Suggest edits (track changes on)",
    de: "Änderungen vorschlagen (Nachverfolgung ein)",
  },
  modeView: { ru: "Просмотр", en: "Viewing", de: "Anzeigen" },
  modeViewDesc: { ru: "Только чтение", en: "Read-only", de: "Schreibgeschützt" },
  share: { ru: "Поделиться", en: "Share", de: "Teilen" },
  downloadDocx: { ru: "Скачать как DOCX", en: "Download as DOCX", de: "Als DOCX herunterladen" },
  downloadHtml: { ru: "Скачать как HTML", en: "Download as HTML", de: "Als HTML herunterladen" },
  copyText: { ru: "Скопировать текст", en: "Copy text", de: "Text kopieren" },
  textCopied: { ru: "Текст скопирован", en: "Text copied", de: "Text kopiert" },
  printPdf: { ru: "Печать / PDF", en: "Print / PDF", de: "Drucken / PDF" },
  collapseRibbon: { ru: "Свернуть ленту", en: "Collapse ribbon", de: "Menüband einklappen" },
  expandRibbon: { ru: "Развернуть ленту", en: "Expand ribbon", de: "Menüband erweitern" },

  // Navigation pane
  navigation: { ru: "Навигация", en: "Navigation", de: "Navigation" },
  findReplace: { ru: "Поиск и замена", en: "Find and Replace", de: "Suchen und Ersetzen" },
  navHeadings: { ru: "Заголовки", en: "Headings", de: "Überschriften" },
  navPages: { ru: "Страницы", en: "Pages", de: "Seiten" },
  navResults: { ru: "Результаты", en: "Results", de: "Ergebnisse" },
  navSearchPh: { ru: "Поиск в документе…", en: "Search document…", de: "Im Dokument suchen…" },
  navEmptyHeadings: {
    ru: "Заголовки появятся здесь. Примените стиль «Заголовок 1–3» на вкладке «Главная».",
    en: "Headings will appear here. Apply Heading 1–3 from the Home tab.",
    de: "Überschriften erscheinen hier. Wenden Sie Überschrift 1–3 unter Start an.",
  },
  navEmptyResults: {
    ru: "Введите текст для быстрого перехода по результатам.",
    en: "Type text to jump between matches.",
    de: "Text eingeben, um zu Treffern zu springen.",
  },
  foundCount: { ru: "Найдено", en: "Matches", de: "Treffer" },
  pageShort: { ru: "Стр.", en: "P.", de: "S." },
  pageWord: { ru: "Страница", en: "Page", de: "Seite" },
  ofWord: { ru: "из", en: "of", de: "von" },
  sectionWord: { ru: "Раздел", en: "Section", de: "Abschnitt" },
  lineWord: { ru: "Строка", en: "Line", de: "Zeile" },

  // Status bar
  wordsLabel: { ru: "Число слов", en: "Words", de: "Wörter" },
  charsLabel: { ru: "Знаков", en: "Characters", de: "Zeichen" },
  parasLabel: { ru: "Абзацев", en: "Paragraphs", de: "Absätze" },
  spellOn: { ru: "Орфография: браузер", en: "Spelling: browser", de: "Rechtschreibung: Browser" },
  spellOff: { ru: "Орфография: выкл.", en: "Spelling: off", de: "Rechtschreibung: aus" },
  readability: { ru: "Читаемость", en: "Readability", de: "Lesbarkeit" },
  statusBarMenu: { ru: "Строка состояния", en: "Status bar", de: "Statusleiste" },
  sbCustomize: { ru: "Настроить строку состояния", en: "Customize status bar", de: "Statusleiste anpassen" },
  sbPage: { ru: "Номер страницы", en: "Page number", de: "Seitenzahl" },
  sbWords: { ru: "Число слов", en: "Word count", de: "Wortzahl" },
  sbChars: { ru: "Число знаков", en: "Character count", de: "Zeichenzahl" },
  sbParas: { ru: "Число абзацев", en: "Paragraph count", de: "Absatzzahl" },
  sbLang: { ru: "Язык", en: "Language", de: "Sprache" },
  sbSpell: { ru: "Орфография", en: "Spelling", de: "Rechtschreibung" },
  sbReadability: { ru: "Читаемость", en: "Readability", de: "Lesbarkeit" },
  sbViewMode: { ru: "Кнопка режима", en: "View mode icon", de: "Ansichtssymbol" },
  zoomIn: { ru: "Увеличить", en: "Zoom in", de: "Vergrößern" },
  zoomOut: { ru: "Уменьшить", en: "Zoom out", de: "Verkleinern" },
  fitWidth: { ru: "По ширине", en: "Fit width", de: "Seitenbreite" },
  localFeedback: { ru: "Локальный отзыв", en: "Local feedback", de: "Lokales Feedback" },

  // Dictation
  dictReady: { ru: "Готово", en: "Ready", de: "Bereit" },
  dictListening: { ru: "Слушаю…", en: "Listening…", de: "Hört zu…" },
  dictProcessing: { ru: "Обработка…", en: "Processing…", de: "Verarbeitung…" },
  dictPaused: { ru: "Пауза", en: "Paused", de: "Pausiert" },
  dictError: { ru: "Ошибка", en: "Error", de: "Fehler" },
  dictSpeak: { ru: "Говорите…", en: "Speak…", de: "Sprechen Sie…" },
  dictResume: { ru: "Продолжить", en: "Resume", de: "Fortsetzen" },
  dictPause: { ru: "Пауза", en: "Pause", de: "Pause" },
  dictStop: { ru: "Стоп", en: "Stop", de: "Stopp" },
  dictClose: { ru: "Закрыть", en: "Close", de: "Schließen" },
  dictNetNote: {
    ru: "служба речи браузера может передавать аудио в сеть",
    en: "browser speech service may send audio online",
    de: "Sprachdienst des Browsers kann Audio online senden",
  },

  // Paste options popover
  pasteOptions: { ru: "Параметры вставки", en: "Paste Options", de: "Einfügeoptionen" },
  pasteKeep: {
    ru: "Сохранить исходное форматирование",
    en: "Keep Source Formatting",
    de: "Ursprüngliche Formatierung beibehalten",
  },
  pasteMerge: {
    ru: "Объединить форматирование",
    en: "Merge Formatting",
    de: "Formatierung zusammenführen",
  },
  pasteDest: {
    ru: "Использовать конечные стили",
    en: "Use Destination Styles",
    de: "Zielformatvorlagen verwenden",
  },
  pasteText: {
    ru: "Сохранить только текст",
    en: "Keep Text Only",
    de: "Nur den Text übernehmen",
  },
  pasteDefaultActive: {
    ru: "Режим по умолчанию активен",
    en: "Default mode active",
    de: "Standardmodus aktiv",
  },
  pasteSetDefault: {
    ru: "Задать как режим по умолчанию",
    en: "Set as default mode",
    de: "Als Standard festlegen",
  },

  // Immersive reader
  immStop: { ru: "■ Остановить", en: "■ Stop", de: "■ Stopp" },
  immRead: { ru: "▶ Читать вслух", en: "▶ Read Aloud", de: "▶ Laut vorlesen" },
  immClose: { ru: "Закрыть средство чтения", en: "Close Reader", de: "Lesemodus schließen" },

  // Rulers
  rulerCm: { ru: "см", en: "cm", de: "cm" },
  rulerIn: { ru: "дюйм", en: "in", de: "Zoll" },
  rulerHint: {
    ru: "Линейка — клик ставит табуляцию, двойной клик меняет единицы",
    en: "Ruler — click to add tab stop, double-click to switch units",
    de: "Lineal — Klick setzt Tabstopp, Doppelklick wechselt Einheiten",
  },
  vrulerHint: {
    ru: "Вертикальная линейка — перетащите границу для полей, двойной клик меняет единицы",
    en: "Vertical ruler — drag seam to resize margins, double-click to switch units",
    de: "Vertikales Lineal — Rand ziehen, Doppelklick wechselt Einheiten",
  },
  leftMargin: { ru: "Левое поле", en: "Left margin", de: "Linker Rand" },
  rightMargin: { ru: "Правое поле", en: "Right margin", de: "Rechter Rand" },
  topMargin: { ru: "Верхнее поле", en: "Top margin", de: "Oberer Rand" },
  bottomMargin: { ru: "Нижнее поле", en: "Bottom margin", de: "Unterer Rand" },
  firstLineIndent: { ru: "Отступ первой строки", en: "First line indent", de: "Erstzeileneinzug" },
  hangingIndent: { ru: "Выступ", en: "Hanging indent", de: "Hängender Einzug" },
  leftIndent: { ru: "Отступ слева", en: "Left indent", de: "Einzug links" },
  rightIndent: { ru: "Отступ справа", en: "Right indent", de: "Einzug rechts" },
  removeTabStop: { ru: "Удалить табуляцию", en: "Remove tab stop", de: "Tabstopp entfernen" },

  // Backstage
  bsBack: { ru: "Назад", en: "Back", de: "Zurück" },
  bsInfo: { ru: "Сведения", en: "Info", de: "Info" },
  bsNew: { ru: "Создать", en: "New", de: "Neu" },
  bsOpen: { ru: "Открыть", en: "Open", de: "Öffnen" },
  bsSave: { ru: "Сохранить как", en: "Save As", de: "Speichern unter" },
  bsPrint: { ru: "Печать", en: "Print", de: "Drucken" },
  bsOptions: { ru: "Параметры", en: "Options", de: "Optionen" },
  bsTitleNew: { ru: "Создание документа и шаблоны", en: "New Document & Templates", de: "Neues Dokument & Vorlagen" },
  bsTitleOpen: { ru: "Открытие и восстановление", en: "Open & Recovery", de: "Öffnen & Wiederherstellung" },
  bsTitleSave: { ru: "Сохранить как и экспорт", en: "Save As & Export", de: "Speichern unter & Export" },
  bsTitlePrint: { ru: "Печать и предпросмотр", en: "Print & Preview", de: "Drucken & Vorschau" },
  bsTitleInfo: { ru: "Сведения о документе", en: "Document Info", de: "Dokumentinformationen" },
  bsTitleOptions: { ru: "Параметры AuraWord", en: "AuraWord Options", de: "AuraWord-Optionen" },
  bsOk: { ru: "ОК", en: "OK", de: "OK" },
  bsCancel: { ru: "Отмена", en: "Cancel", de: "Abbrechen" },
  bsClose: { ru: "Закрыть", en: "Close", de: "Schließen" },
  bsSavedToast: { ru: "Параметры сохранены", en: "Settings saved", de: "Einstellungen gespeichert" },
  bsSaveBtn: { ru: "Сохранить", en: "Save", de: "Speichern" },
  bsPrintBtn: { ru: "Печать", en: "Print", de: "Drucken" },
  bsBrowse: { ru: "Обзор файла…", en: "Browse file…", de: "Datei durchsuchen…" },
  bsRecover: { ru: "Восстановить несохранённые…", en: "Recover unsaved…", de: "Ungespeicherte wiederherstellen…" },
  bsVersions: { ru: "Журнал версий", en: "Version history", de: "Versionsverlauf" },
  bsRecent: { ru: "Недавние документы", en: "Recent documents", de: "Zuletzt verwendet" },

  // Options tabs
  optGeneral: { ru: "Общие", en: "General", de: "Allgemein" },
  optDisplay: { ru: "Экран", en: "Display", de: "Anzeige" },
  optProofing: { ru: "Правописание", en: "Proofing", de: "Dokumentprüfung" },
  optSave: { ru: "Сохранение", en: "Save", de: "Speichern" },
  optLanguage: { ru: "Язык", en: "Language", de: "Sprache" },
  optAdvanced: { ru: "Дополнительно", en: "Advanced", de: "Erweitert" },
  optRibbon: { ru: "Настройка ленты", en: "Customize Ribbon", de: "Menüband anpassen" },
  optQat: { ru: "Панель быстрого доступа", en: "Quick Access Toolbar", de: "Symbolleiste für den Schnellzugriff" },
  optAddins: { ru: "Надстройки", en: "Add-ins", de: "Add-Ins" },
  optTrust: { ru: "Центр безопасности", en: "Trust Center", de: "Sicherheitscenter" },
  optTools: { ru: "Рассылки и Разработчик", en: "Mailings & Developer", de: "Sendungen & Entwickler" },

  // Tools section inside Options (moved from default ribbon)
  toolsIntro: {
    ru: "Разделы «Рассылки» и «Разработчик» перенесены сюда из основной ленты, чтобы не перегружать интерфейс. Вы можете запускать инструменты прямо отсюда или вернуть вкладки на ленту.",
    en: "Mailings and Developer tools live here to keep the main ribbon clean. Launch any tool directly or show the tabs on the ribbon.",
    de: "Sendungen und Entwickler wurden hierher verschoben, um das Menüband aufgeräumt zu halten. Starten Sie Tools direkt oder blenden Sie die Registerkarten wieder ein.",
  },
  showOnRibbon: {
    ru: "Показывать вкладку на ленте",
    en: "Show tab on ribbon",
    de: "Registerkarte im Menüband anzeigen",
  },
  mailingsHeading: { ru: "Рассылки", en: "Mailings", de: "Sendungen" },
  developerHeading: { ru: "Разработчик", en: "Developer", de: "Entwickler" },
  toolEnvelopes: { ru: "Конверты", en: "Envelopes", de: "Umschläge" },
  toolLabels: { ru: "Наклейки", en: "Labels", de: "Etiketten" },
  toolRecipients: { ru: "Получатели", en: "Recipients", de: "Empfänger" },
  toolRules: { ru: "Правила IF/ELSE", en: "IF/ELSE Rules", de: "IF/ELSE-Regeln" },
  toolPreview: { ru: "Предпросмотр результатов", en: "Preview Results", de: "Ergebnisvorschau" },
  toolFinishMerge: { ru: "Найти и объединить", en: "Finish & Merge", de: "Fertig stellen & zusammenführen" },
  toolMacros: { ru: "Макросы", en: "Macros", de: "Makros" },
  toolAddins: { ru: "Надстройки", en: "Add-ins", de: "Add-Ins" },
  toolDesignMode: { ru: "Режим конструктора", en: "Design Mode", de: "Entwurfsmodus" },
  toolControlProps: { ru: "Свойства элемента", en: "Control Properties", de: "Steuerelementeigenschaften" },
  toolXmlPane: { ru: "Область XML", en: "XML Mapping Pane", de: "XML-Zuordnungsbereich" },
  toolOrganizer: { ru: "Организатор", en: "Organizer", de: "Organisieren" },

  // Common ribbon group/button labels
  rbUndo: { ru: "Отмена", en: "Undo", de: "Rückgängig" },
  rbClipboard: { ru: "Буфер обмена", en: "Clipboard", de: "Zwischenablage" },
  rbFont: { ru: "Шрифт", en: "Font", de: "Schriftart" },
  rbParagraph: { ru: "Абзац", en: "Paragraph", de: "Absatz" },
  rbStyles: { ru: "Стили", en: "Styles", de: "Formatvorlagen" },
  rbEditing: { ru: "Редактирование", en: "Editing", de: "Bearbeiten" },
  rbVoice: { ru: "Голос", en: "Voice", de: "Sprache" },
  rbProofing: { ru: "Проверка правописания", en: "Proofing", de: "Rechtschreibung" },
  rbAddins: { ru: "Надстройки", en: "Add-ins", de: "Add-Ins" },
  rbPaste: { ru: "Вставить", en: "Paste", de: "Einfügen" },
  rbCut: { ru: "Вырезать", en: "Cut", de: "Ausschneiden" },
  rbCopy: { ru: "Копировать", en: "Copy", de: "Kopieren" },
  rbPainter: { ru: "Формат по образцу", en: "Format Painter", de: "Format übertragen" },
  rbDictate: { ru: "Диктовать", en: "Dictate", de: "Diktieren" },
  rbEditor: { ru: "Редактор", en: "Editor", de: "Editor" },
  rbFind: { ru: "Найти", en: "Find", de: "Suchen" },
  rbReplace: { ru: "Заменить", en: "Replace", de: "Ersetzen" },
  rbSelect: { ru: "Выделить", en: "Select", de: "Auswählen" },
  rbPages: { ru: "Страницы", en: "Pages", de: "Seiten" },
  rbTables: { ru: "Таблицы", en: "Tables", de: "Tabellen" },
  rbIllustrations: { ru: "Иллюстрации", en: "Illustrations", de: "Illustrationen" },
  rbLinks: { ru: "Ссылки", en: "Links", de: "Links" },
  rbComments: { ru: "Примечания", en: "Comments", de: "Kommentare" },
  rbHeaderFooter: { ru: "Колонтитулы", en: "Header & Footer", de: "Kopf- und Fußzeile" },
  rbText: { ru: "Текст", en: "Text", de: "Text" },
  rbSymbols: { ru: "Символы", en: "Symbols", de: "Symbole" },
  rbViews: { ru: "Режимы просмотра", en: "Views", de: "Ansichten" },
  rbShow: { ru: "Отображение", en: "Show", de: "Anzeigen" },
  rbZoom: { ru: "Масштаб", en: "Zoom", de: "Zoom" },
  rbWindow: { ru: "Окно", en: "Window", de: "Fenster" },
  rbHelp: { ru: "Справка", en: "Help", de: "Hilfe" },
  rbShowRuler: { ru: "Линейка", en: "Ruler", de: "Lineal" },
  rbShowVRuler: { ru: "Верт. линейка", en: "Vert. ruler", de: "Vert. Lineal" },
  rbGridlines: { ru: "Сетка", en: "Gridlines", de: "Gitternetzlinien" },
  rbNavPane: { ru: "Область навигации", en: "Navigation Pane", de: "Navigationsbereich" },
  rbMarks: { ru: "Знаки (¶)", en: "Marks (¶)", de: "Marken (¶)" },
  rbTrackChanges: { ru: "Исправления", en: "Track Changes", de: "Nachverfolgung" },
  rbProtect: { ru: "Защита", en: "Protect", de: "Schützen" },
  rbReadAloud: { ru: "Прочитать вслух", en: "Read Aloud", de: "Laut vorlesen" },
  rbThesaurus: { ru: "Тезаурус", en: "Thesaurus", de: "Thesaurus" },
  rbWordCount: { ru: "Статистика", en: "Word Count", de: "Wörter zählen" },
  rbCompare: { ru: "Сравнить", en: "Compare", de: "Vergleichen" },
  rbRestrict: { ru: "Ограничить", en: "Restrict", de: "Einschränken" },
  rbAccessibility: { ru: "Доступность", en: "Accessibility", de: "Barrierefreiheit" },
  rbPageSetup: { ru: "Параметры страницы", en: "Page Setup", de: "Seite einrichten" },
  rbMargins: { ru: "Поля", en: "Margins", de: "Seitenränder" },
  rbOrientation: { ru: "Ориентация", en: "Orientation", de: "Ausrichtung" },
  rbSize: { ru: "Размер", en: "Size", de: "Format" },
  rbColumns: { ru: "Колонки", en: "Columns", de: "Spalten" },
  rbBreaks: { ru: "Разрывы", en: "Breaks", de: "Umbrüche" },
  rbThemes: { ru: "Темы", en: "Themes", de: "Designs" },
  rbPageBg: { ru: "Фон страницы", en: "Page Background", de: "Seitenhintergrund" },
  rbWatermark: { ru: "Подложка", en: "Watermark", de: "Wasserzeichen" },
  rbPageColor: { ru: "Цвет страницы", en: "Page Color", de: "Seitenfarbe" },
  rbPageBorders: { ru: "Границы страниц", en: "Page Borders", de: "Seitenränder" },
  rbToc: { ru: "Оглавление", en: "Table of Contents", de: "Inhaltsverzeichnis" },
  rbFootnotes: { ru: "Сноски", en: "Footnotes", de: "Fußnoten" },
  rbCitations: { ru: "Ссылки и источники", en: "Citations & Bibliography", de: "Zitate & Literatur" },
  rbCaptions: { ru: "Названия", en: "Captions", de: "Beschriftungen" },
  rbIndex: { ru: "Предметный указатель", en: "Index", de: "Index" },
} as const;

export type StringKey = keyof typeof STRINGS;

export function t(lang: UiLang, key: StringKey): string {
  const entry = STRINGS[key];
  return entry ? entry[lang] ?? entry.ru : key;
}

export function unitSuffix(lang: UiLang, u: "cm" | "in"): string {
  return u === "cm" ? t(lang, "rulerCm") : t(lang, "rulerIn");
}

export function dictStateLabel(lang: UiLang, state: "ready" | "listening" | "processing" | "paused" | "error"): string {
  const map: Record<typeof state, StringKey> = {
    ready: "dictReady",
    listening: "dictListening",
    processing: "dictProcessing",
    paused: "dictPaused",
    error: "dictError",
  };
  return t(lang, map[state]);
}
