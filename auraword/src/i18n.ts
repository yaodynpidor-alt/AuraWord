import { createContext, useContext } from "react";
import { EXTRA_PHRASES, type P13 } from "./i18nExtra";
import { PACK_CORE } from "./i18nPackCore";
import { PACK_PANES } from "./i18nPackPanes";
import { PACK_RIBBON } from "./i18nPackRibbon";
import { PACK_AUDIT } from "./i18nPackAudit";

/* Multilingual dictionary for AuraWord (14 languages + RTL support for Arabic).
 * Internal ribbon tab IDs remain Russian so hiddenTabs, switches, and existing handlers stay intact. */
export type UiLang =
  | "ru"
  | "en"
  | "de"
  | "fr"
  | "es"
  | "it"
  | "pt"
  | "uk"
  | "pl"
  | "tr"
  | "zh"
  | "ja"
  | "ko"
  | "ar";

export interface LangMeta {
  code: UiLang;
  short: string;
  label: string;
  docLang: string;
  rtl?: boolean;
}

export const UI_LANG_OPTIONS: LangMeta[] = [
  { code: "ru", short: "RU", label: "Русский", docLang: "ru-RU" },
  { code: "en", short: "EN", label: "English", docLang: "en-US" },
  { code: "de", short: "DE", label: "Deutsch", docLang: "de-DE" },
  { code: "fr", short: "FR", label: "Français", docLang: "fr-FR" },
  { code: "es", short: "ES", label: "Español", docLang: "es-ES" },
  { code: "it", short: "IT", label: "Italiano", docLang: "it-IT" },
  { code: "pt", short: "PT", label: "Português", docLang: "pt-BR" },
  { code: "uk", short: "UK", label: "Українська", docLang: "uk-UA" },
  { code: "pl", short: "PL", label: "Polski", docLang: "pl-PL" },
  { code: "tr", short: "TR", label: "Türkçe", docLang: "tr-TR" },
  { code: "zh", short: "ZH", label: "中文 (简体)", docLang: "zh-CN" },
  { code: "ja", short: "JA", label: "日本語", docLang: "ja-JP" },
  { code: "ko", short: "KO", label: "한국어", docLang: "ko-KR" },
  { code: "ar", short: "AR", label: "العربية", docLang: "ar-SA", rtl: true },
];

export const UI_LANG_CODES = new Set<UiLang>(UI_LANG_OPTIONS.map((o) => o.code));

export function normalizeUiLang(raw: unknown): UiLang {
  return typeof raw === "string" && UI_LANG_CODES.has(raw as UiLang) ? (raw as UiLang) : "ru";
}

export function isRtlLang(lang: UiLang): boolean {
  return !!UI_LANG_OPTIONS.find((o) => o.code === lang)?.rtl;
}

const TAB_LABELS: Record<string, Record<UiLang, string>> = {
  "Файл": { ru: "Файл", en: "File", de: "Datei", fr: "Fichier", es: "Archivo", it: "File", pt: "Arquivo", uk: "Файл", pl: "Plik", tr: "Dosya", zh: "文件", ja: "ファイル", ko: "파일", ar: "ملف" },
  "Главная": { ru: "Главная", en: "Home", de: "Start", fr: "Accueil", es: "Inicio", it: "Home", pt: "Início", uk: "Головна", pl: "Narzędzia główne", tr: "Giriş", zh: "开始", ja: "ホーム", ko: "홈", ar: "الرئيسية" },
  "Вставка": { ru: "Вставка", en: "Insert", de: "Einfügen", fr: "Insertion", es: "Insertar", it: "Inserisci", pt: "Inserir", uk: "Вставка", pl: "Wstawianie", tr: "Ekle", zh: "插入", ja: "挿入", ko: "삽입", ar: "إدراج" },
  "Конструктор": { ru: "Конструктор", en: "Design", de: "Entwurf", fr: "Conception", es: "Diseño", it: "Progettazione", pt: "Design", uk: "Конструктор", pl: "Projektowanie", tr: "Tasarım", zh: "设计", ja: "デザイン", ko: "디자인", ar: "تصميم" },
  "Макет": { ru: "Макет", en: "Layout", de: "Layout", fr: "Mise en page", es: "Disposición", it: "Layout", pt: "Layout", uk: "Макет", pl: "Układ", tr: "Düzen", zh: "布局", ja: "レイアウト", ko: "레이아웃", ar: "تخطيط" },
  "Ссылки": { ru: "Ссылки", en: "References", de: "Referenzen", fr: "Références", es: "Referencias", it: "Riferimenti", pt: "Referências", uk: "Посилання", pl: "Odwołania", tr: "Başvurular", zh: "引用", ja: "参考資料", ko: "참조", ar: "مراجع" },
  "Рассылки": { ru: "Рассылки", en: "Mailings", de: "Sendungen", fr: "Publipostage", es: "Correspondencia", it: "Lettere", pt: "Correspondências", uk: "Розсилки", pl: "Korespondencja", tr: "Postalar", zh: "邮件", ja: "差し込み文書", ko: "편지", ar: "مراسلات" },
  "Рецензирование": { ru: "Рецензирование", en: "Review", de: "Überprüfen", fr: "Révision", es: "Revisar", it: "Revisione", pt: "Revisão", uk: "Рецензування", pl: "Recenzja", tr: "Gözden Geçir", zh: "审阅", ja: "校閲", ko: "검토", ar: "مراجعة" },
  "Вид": { ru: "Вид", en: "View", de: "Ansicht", fr: "Affichage", es: "Vista", it: "Visualizza", pt: "Exibir", uk: "Вигляд", pl: "Widok", tr: "Görünüm", zh: "视图", ja: "表示", ko: "보기", ar: "عرض" },
  "Разработчик": { ru: "Разработчик", en: "Developer", de: "Entwickler", fr: "Développeur", es: "Programador", it: "Sviluppo", pt: "Desenvolvedor", uk: "Розробник", pl: "Deweloper", tr: "Geliştirici", zh: "开发工具", ja: "開発", ko: "개발 도구", ar: "المطور" },
  "Справка": { ru: "Справка", en: "Help", de: "Hilfe", fr: "Aide", es: "Ayuda", it: "Guida", pt: "Ajuda", uk: "Довідка", pl: "Pomoc", tr: "Yardım", zh: "帮助", ja: "ヘルプ", ko: "도움말", ar: "تعليمات" },
  "Колонтитулы": { ru: "Колонтитулы", en: "Header & Footer", de: "Kopf- & Fußzeile", fr: "En-tête et pied", es: "Encabezado y pie", it: "Intestazione e piè", pt: "Cabeçalho e rodapé", uk: "Колонтитули", pl: "Nagłówek i stopka", tr: "Üst ve Alt Bilgi", zh: "页眉和页脚", ja: "ヘッダーとフッター", ko: "머리글/바닥글", ar: "الرأس والتذييل" },
  "Таблица": { ru: "Таблица", en: "Table", de: "Tabelle", fr: "Tableau", es: "Tabla", it: "Tabella", pt: "Tabela", uk: "Таблиця", pl: "Tabela", tr: "Tablo", zh: "表格", ja: "テーブル", ko: "표", ar: "جدول" },
  "Рисунок": { ru: "Рисунок", en: "Picture", de: "Bild", fr: "Image", es: "Imagen", it: "Immagine", pt: "Imagem", uk: "Зображення", pl: "Obraz", tr: "Resim", zh: "图片", ja: "図", ko: "그림", ar: "صورة" },
  "Конструктор SmartArt": { ru: "Конструктор SmartArt", en: "SmartArt Design", de: "SmartArt-Entwurf", fr: "Création SmartArt", es: "Diseño SmartArt", it: "Struttura SmartArt", pt: "Design SmartArt", uk: "Конструктор SmartArt", pl: "Projekt SmartArt", tr: "SmartArt Tasarımı", zh: "SmartArt 设计", ja: "SmartArt デザイン", ko: "SmartArt 디자인", ar: "تصميم SmartArt" },
  "Формат": { ru: "Формат", en: "Format", de: "Format", fr: "Format", es: "Formato", it: "Formato", pt: "Formato", uk: "Формат", pl: "Format", tr: "Biçim", zh: "格式", ja: "書式", ko: "서식", ar: "تنسيق" },
  "Формат фигуры": { ru: "Формат фигуры", en: "Shape Format", de: "Formformat", fr: "Format de forme", es: "Formato de forma", it: "Formato forma", pt: "Formato de forma", uk: "Формат фігури", pl: "Format kształtu", tr: "Şekil Biçimi", zh: "形状格式", ja: "図形の書式", ko: "도형 서식", ar: "تنسيق الشكل" },
};

export function tabLabel(lang: UiLang, id: string): string {
  return TAB_LABELS[id]?.[lang] ?? TAB_LABELS[id]?.en ?? id;
}

type LangMap = Record<UiLang, string>;
const L = (
  ru: string, en: string, de: string, fr: string, es: string, it: string, pt: string,
  uk: string, pl: string, tr: string, zh: string, ja: string, ko: string, ar: string
): LangMap => ({ ru, en, de, fr, es, it, pt, uk, pl, tr, zh, ja, ko, ar });

const STRINGS = {
  // Top bar & chrome
  searchPlaceholder: L(
    "Поиск инструментов, справки и другого (Alt + Q)",
    "Search tools, help, and more (Alt + Q)",
    "Tools, Hilfe und mehr suchen (Alt + Q)",
    "Rechercher des outils, de l'aide… (Alt + Q)",
    "Buscar herramientas, ayuda y más (Alt + Q)",
    "Cerca strumenti, guida e altro (Alt + Q)",
    "Pesquisar ferramentas, ajuda e mais (Alt + Q)",
    "Пошук інструментів, довідки та іншого (Alt + Q)",
    "Szukaj narzędzi, pomocy i więcej (Alt + Q)",
    "Araç, yardım ve daha fazlasını ara (Alt + Q)",
    "搜索工具、帮助及更多内容 (Alt + Q)",
    "ツールやヘルプを検索 (Alt + Q)",
    "도구, 도움말 등 검색 (Alt + Q)",
    "ابحث في الأدوات والمساعدة (Alt + Q)"
  ),
  nothingFound: L("Ничего не найдено", "Nothing found", "Nichts gefunden", "Aucun résultat", "Sin resultados", "Nessun risultato", "Nada encontrado", "Нічого не знайдено", "Nic nie znaleziono", "Sonuç bulunamadı", "未找到结果", "見つかりません", "검색 결과 없음", "لا توجد نتائج"),
  settings: L("Параметры", "Settings", "Einstellungen", "Paramètres", "Configuración", "Impostazioni", "Configurações", "Параметри", "Ustawienia", "Ayarlar", "设置", "設定", "설정", "الإعدادات"),
  uiLanguage: L("Язык интерфейса", "Interface language", "Oberflächensprache", "Langue de l'interface", "Idioma de la interfaz", "Lingua interfaccia", "Idioma da interface", "Мова інтерфейсу", "Język interfejsu", "Arayüz dili", "界面语言", "表示言語", "인터페이스 언어", "لغة الواجهة"),
  docLanguage: L("Язык документа", "Document language", "Dokumentsprache", "Langue du document", "Idioma del documento", "Lingua documento", "Idioma do documento", "Мова документа", "Język dokumentu", "Belge dili", "文档语言", "文書言語", "문서 언어", "لغة المستند"),
  spellCheckTyping: L("Проверка орфографии при вводе", "Check spelling as you type", "Rechtschreibung während der Eingabe", "Vérifier l'orthographe", "Revisar ortografía al escribir", "Controllo ortografico", "Verificar ortografia ao digitar", "Перевірка орфографії під час введення", "Sprawdzaj pisownię podczas pisania", "Yazarken yazımı denetle", "键入时检查拼写", "入力時にスペルチェック", "입력 시 맞춤법 검사", "تدقيق إملائي أثناء الكتابة"),
  formattingMarks: L("Знаки форматирования", "Formatting marks", "Formatierungszeichen", "Marques de mise en forme", "Marcas de formato", "Segni di formattazione", "Marcas de formatação", "Знаки форматування", "Znaki formatowania", "Biçimlendirme işaretleri", "格式标记", "編集記号", "서식 기호", "علامات التنسيق"),
  ruler: L("Линейка", "Ruler", "Lineal", "Règle", "Regla", "Righello", "Régua", "Лінійка", "Linijka", "Cetvel", "标尺", "ルーラー", "눈금자", "المسطرة"),
  vRuler: L("Вертикальная линейка", "Vertical ruler", "Vertikales Lineal", "Règle verticale", "Regla vertical", "Righello verticale", "Régua vertical", "Вертикальна лінійка", "Linijka pionowa", "Dikey cetvel", "垂直标尺", "垂直ルーラー", "세로 눈금자", "المسطرة العمودية"),
  titlePg: L("Особый колонтитул на 1-й стр.", "Different first page", "Erste Seite anders", "Première page différente", "Primera página diferente", "Diverso per prima pagina", "Primeira página diferente", "Особливий колонтитул на 1-й стор.", "Inna pierwsza strona", "Farklı ilk sayfa", "首页不同", "先頭ページのみ別指定", "첫 페이지 다르게", "صفحة أولى مختلفة"),
  evenOddHf: L("Разные для чётных и нечётных", "Different odd & even pages", "Gerade & ungerade unterschiedlich", "Pages paires et impaires", "Pares e impares diferentes", "Pari e dispari diverse", "Pares e ímpares diferentes", "Різні для парних і непарних", "Inne parzyste i nieparzyste", "Tek ve çift sayfalar farklı", "奇偶页不同", "奇数/偶数ページ別指定", "짝수/홀수 페이지 다르게", "صفحات فردية وزوجية مختلفة"),
  autoCorrect: L("Автозамена и автоформат…", "AutoCorrect & AutoFormat…", "AutoKorrektur & AutoFormat…", "Correction automatique…", "Autocorrección y autoformato…", "Correzione automatica…", "Autocorreção e autoformatação…", "Автозаміна й автоформат…", "Autokorekta i autoformatowanie…", "Otomatik Düzeltme…", "自动更正与自动套用格式…", "オートコレクト…", "자동 고침 및 서식…", "تصحيح تلقائي…"),
  moreOptions: L("Все параметры (Рассылки, Разработчик)…", "All options (Mailings, Developer)…", "Alle Optionen (Sendungen, Entwickler)…", "Toutes les options…", "Todas las opciones…", "Tutte le opzioni…", "Todas as opções…", "Усі параметри…", "Wszystkie opcje…", "Tüm seçenekler…", "全部选项（邮件、开发工具）…", "すべてのオプション…", "모든 옵션…", "كل الخيارات…"),
  clearLocalData: L("Очистить локальные данные (автосохранение и версии)", "Clear local data (autosave and versions)", "Lokale Daten löschen", "Effacer les données locales", "Borrar datos locales", "Cancella dati locali", "Limpar dados locais", "Очистити локальні дані", "Wyczyść dane lokalne", "Yerel verileri temizle", "清除本地数据", "ローカルデータを消去", "로컬 데이터 지우기", "مسح البيانات المحلية"),
  localDataCleared: L("Локальные данные удалены", "Local data cleared", "Lokale Daten gelöscht", "Données locales effacées", "Datos locales borrados", "Dati locali cancellati", "Dados locais limpos", "Локальні дані видалено", "Dane lokalne wyczyszczone", "Yerel veriler silindi", "已清除本地数据", "ローカルデータを削除しました", "로컬 데이터 삭제됨", "تم مسح البيانات المحلية"),
  renameTitle: L("Переименовать", "Rename", "Umbenennen", "Renommer", "Renombrar", "Rinomina", "Renomear", "Перейменувати", "Zmień nazwę", "Yeniden adlandır", "重命名", "名前の変更", "이름 바꾸기", "إعادة تسمية"),
  docName: L("Имя документа", "Document name", "Dokumentname", "Nom du document", "Nombre del documento", "Nome documento", "Nome do documento", "Назва документа", "Nazwa dokumentu", "Belge adı", "文档名称", "文書名", "문서 이름", "اسم المستند"),
  unsavedHint: L("Есть несохранённые изменения (Ctrl+S — сохранить)", "Unsaved changes (Ctrl+S to save)", "Ungespeicherte Änderungen (Strg+S)", "Modifications non enregistrées", "Cambios sin guardar", "Modifiche non salvate", "Alterações não salvas", "Є незбережені зміни (Ctrl+S)", "Niezapisane zmiany (Ctrl+S)", "Kaydedilmemiş değişiklikler", "有未保存的更改 (Ctrl+S)", "未保存の変更 (Ctrl+S)", "저장되지 않은 변경 (Ctrl+S)", "تغييرات غير محفوظة"),
  savedFileHint: L("Все изменения сохранены в файл", "All changes saved", "Alle Änderungen gespeichert", "Tout est enregistré", "Todo guardado", "Tutto salvato", "Tudo salvo", "Усі зміни збережено", "Wszystkie zmiany zapisane", "Tüm değişiklikler kaydedildi", "所有更改已保存", "すべて保存済み", "모든 변경 저장됨", "تم حفظ جميع التغييرات"),
  noUnsavedHint: L("Нет несохранённых изменений", "No unsaved changes", "Keine ungespeicherten Änderungen", "Aucune modification en attente", "Sin cambios pendientes", "Nessuna modifica in sospeso", "Sem alterações pendentes", "Немає незбережених змін", "Brak niezapisanych zmian", "Kaydedilmemiş değişiklik yok", "无未保存的更改", "未保存の変更なし", "변경 사항 없음", "لا توجد تغييرات غير محفوظة"),

  // Tabs right pills
  format: L("Формат", "Format", "Format", "Format", "Formato", "Formato", "Formato", "Формат", "Format", "Biçim", "格式", "書式", "서식", "تنسيق"),
  comments: L("Примечания", "Comments", "Kommentare", "Commentaires", "Comentarios", "Commenti", "Comentários", "Коментарі", "Komentarze", "Yorumlar", "批注", "コメント", "메모", "تعليقات"),
  modeEdit: L("Редактирование", "Editing", "Bearbeiten", "Modification", "Edición", "Modifica", "Edição", "Редагування", "Edycja", "Düzenleme", "编辑", "編集", "편집", "تحرير"),
  modeEditDesc: L("Редактирование, форматирование документа", "Edit and format the document", "Dokument bearbeiten und formatieren", "Modifier et mettre en forme", "Editar y dar formato", "Modifica e formatta", "Editar e formatar", "Редагування та форматування", "Edytuj i formatuj dokument", "Belgeyi düzenle ve biçimlendir", "编辑和设置文档格式", "文書の編集と書式設定", "문서 편집 및 서식", "تحرير وتنسيق المستند"),
  modeReview: L("Рецензирование", "Reviewing", "Überprüfen", "Révision", "Revisión", "Revisione", "Revisão", "Рецензування", "Recenzowanie", "Gözden geçirme", "审阅", "校閲", "검토", "مراجعة"),
  modeReviewDesc: L("Предложение правок (исправления вкл.)", "Suggest edits (track changes on)", "Änderungen vorschlagen", "Suggérer des modifications", "Sugerir cambios", "Suggerisci modifiche", "Sugerir alterações", "Пропозиція правок", "Sugeruj zmiany", "Düzenleme öner", "建议修订（开启跟踪）", "変更履歴を有効にして提案", "변경 내용 추적 켜짐", "اقتراح تعديلات"),
  modeView: L("Просмотр", "Viewing", "Anzeigen", "Affichage", "Visualización", "Visualizzazione", "Visualização", "Перегляд", "Podgląd", "Görüntüleme", "查看", "閲覧", "보기", "عرض"),
  modeViewDesc: L("Только чтение", "Read-only", "Schreibgeschützt", "Lecture seule", "Solo lectura", "Sola lettura", "Somente leitura", "Лише читання", "Tylko do odczytu", "Salt okunur", "只读", "読み取り専用", "읽기 전용", "للقراءة فقط"),
  share: L("Поделиться", "Share", "Teilen", "Partager", "Compartir", "Condividi", "Compartilhar", "Поділитися", "Udostępnij", "Paylaş", "共享", "共有", "공유", "مشاركة"),
  downloadDocx: L("Скачать как DOCX", "Download as DOCX", "Als DOCX herunterladen", "Télécharger en DOCX", "Descargar como DOCX", "Scarica come DOCX", "Baixar como DOCX", "Завантажити як DOCX", "Pobierz jako DOCX", "DOCX olarak indir", "下载为 DOCX", "DOCX としてダウンロード", "DOCX로 다운로드", "تنزيل كـ DOCX"),
  downloadHtml: L("Скачать как HTML", "Download as HTML", "Als HTML herunterladen", "Télécharger en HTML", "Descargar como HTML", "Scarica come HTML", "Baixar como HTML", "Завантажити як HTML", "Pobierz jako HTML", "HTML olarak indir", "下载为 HTML", "HTML としてダウンロード", "HTML로 다운로드", "تنزيل كـ HTML"),
  copyText: L("Скопировать текст", "Copy text", "Text kopieren", "Copier le texte", "Copiar texto", "Copia testo", "Copiar texto", "Скопіювати текст", "Kopiuj tekst", "Metni kopyala", "复制文本", "テキストをコピー", "텍스트 복사", "نسخ النص"),
  textCopied: L("Текст скопирован", "Text copied", "Text kopiert", "Texte copié", "Texto copiado", "Testo copiato", "Texto copiado", "Текст скопійовано", "Tekst skopiowany", "Metin kopyalandı", "文本已复制", "コピーしました", "텍스트 복사됨", "تم نسخ النص"),
  printPdf: L("Печать / PDF", "Print / PDF", "Drucken / PDF", "Imprimer / PDF", "Imprimir / PDF", "Stampa / PDF", "Imprimir / PDF", "Друк / PDF", "Drukuj / PDF", "Yazdır / PDF", "打印 / PDF", "印刷 / PDF", "인쇄 / PDF", "طباعة / PDF"),
  collapseRibbon: L("Свернуть ленту", "Collapse ribbon", "Menüband einklappen", "Réduire le ruban", "Contraer cinta", "Comprimi barra", "Recolher faixa", "Згорнути стрічку", "Zwiń wstążkę", "Şeridi daralt", "折叠功能区", "リボンを折りたたむ", "리본 접기", "طي الشريط"),
  expandRibbon: L("Развернуть ленту", "Expand ribbon", "Menüband erweitern", "Développer le ruban", "Expandir cinta", "Espandi barra", "Expandir faixa", "Розгорнути стрічку", "Rozwiń wstążkę", "Şeridi genişlet", "展开功能区", "リボンを展開", "리본 펼치기", "توسيع الشريط"),

  // Navigation pane
  navigation: L("Навигация", "Navigation", "Navigation", "Navigation", "Navegación", "Navigazione", "Navegação", "Навігація", "Nawigacja", "Gezinti", "导航", "ナビゲーション", "탐색", "التنقل"),
  findReplace: L("Поиск и замена", "Find and Replace", "Suchen und Ersetzen", "Rechercher et remplacer", "Buscar y reemplazar", "Trova e sostituisci", "Localizar e substituir", "Пошук і заміна", "Znajdź i zamień", "Bul ve Değiştir", "查找和替换", "検索と置換", "찾기 및 바꾸기", "بحث واستبدال"),
  navHeadings: L("Заголовки", "Headings", "Überschriften", "Titres", "Títulos", "Titoli", "Títulos", "Заголовки", "Nagłówki", "Başlıklar", "标题", "見出し", "제목", "العناوين"),
  navPages: L("Страницы", "Pages", "Seiten", "Pages", "Páginas", "Pagine", "Páginas", "Сторінки", "Strony", "Sayfalar", "页面", "ページ", "페이지", "الصفحات"),
  navResults: L("Результаты", "Results", "Ergebnisse", "Résultats", "Resultados", "Risultati", "Resultados", "Результати", "Wyniki", "Sonuçlar", "结果", "結果", "결과", "النتائج"),
  navSearchPh: L("Поиск в документе…", "Search document…", "Im Dokument suchen…", "Rechercher…", "Buscar en el documento…", "Cerca nel documento…", "Pesquisar no documento…", "Пошук у документі…", "Szukaj w dokumencie…", "Belgede ara…", "在文档中搜索…", "文書内を検索…", "문서 검색…", "بحث في المستند…"),
  navEmptyHeadings: L(
    "Заголовки появятся здесь. Примените стиль «Заголовок 1–3» на вкладке «Главная».",
    "Headings will appear here. Apply Heading 1–3 from the Home tab.",
    "Überschriften erscheinen hier. Wenden Sie Überschrift 1–3 an.",
    "Les titres apparaîtront ici (Titre 1–3).",
    "Los títulos aparecerán aquí (Título 1–3).",
    "I titoli appariranno qui (Titolo 1–3).",
    "Os títulos aparecerão aqui (Título 1–3).",
    "Заголовки з'являться тут. Застосуйте «Заголовок 1–3».",
    "Nagłówki pojawią się tutaj (Nagłówek 1–3).",
    "Başlıklar burada görünür (Başlık 1–3).",
    "标题将显示在此处（请应用“标题 1–3”）。",
    "見出しがここに表示されます（見出し 1–3）。",
    "제목이 여기에 표시됩니다 (제목 1–3).",
    "ستظهر العناوين هنا (العنوان 1–3)."
  ),
  navEmptyResults: L("Введите текст для быстрого перехода.", "Type text to jump between matches.", "Text eingeben, um zu Treffern zu springen.", "Saisissez du texte pour rechercher.", "Escriba texto para buscar.", "Digita per cercare.", "Digite para buscar.", "Введіть текст для пошуку.", "Wpisz tekst, aby wyszukać.", "Aramak için metin girin.", "输入文本以跳转匹配项。", "テキストを入力して検索します。", "검색할 텍스트를 입력하세요.", "أدخل نصًا للبحث."),
  foundCount: L("Найдено", "Matches", "Treffer", "Résultats", "Coincidencias", "Corrispondenze", "Ocorrências", "Знайдено", "Wyniki", "Eşleşme", "匹配", "件", "개", "النتائج"),
  pageShort: L("Стр.", "P.", "S.", "P.", "Pág.", "Pag.", "Pág.", "Стор.", "Str.", "S.", "第", "P.", "쪽", "ص"),
  pageWord: L("Страница", "Page", "Seite", "Page", "Página", "Pagina", "Página", "Сторінка", "Strona", "Sayfa", "页码", "ページ", "페이지", "صفحة"),
  ofWord: L("из", "of", "von", "sur", "de", "di", "de", "з", "z", "/", "/", "/", "/", "من"),
  sectionWord: L("Раздел", "Section", "Abschnitt", "Section", "Sección", "Sezione", "Seção", "Розділ", "Sekcja", "Bölüm", "节", "セクション", "구역", "مقطع"),
  lineWord: L("Строка", "Line", "Zeile", "Ligne", "Línea", "Riga", "Linha", "Рядок", "Wiersz", "Satır", "行", "行", "줄", "سطر"),

  // Status bar
  wordsLabel: L("Число слов", "Words", "Wörter", "Mots", "Palabras", "Parole", "Palavras", "Слів", "Słowa", "Sözcük", "字数", "単語数", "단어 수", "كلمات"),
  charsLabel: L("Знаков", "Characters", "Zeichen", "Caractères", "Caracteres", "Caratteri", "Caracteres", "Символів", "Znaki", "Karakter", "字符", "文字数", "문자", "أحرف"),
  parasLabel: L("Абзацев", "Paragraphs", "Absätze", "Paragraphes", "Párrafos", "Paragrafi", "Parágrafos", "Абзаців", "Akapity", "Paragraf", "段落", "段落", "단락", "فقرات"),
  spellOn: L("Орфография: браузер", "Spelling: on", "Rechtschreibung: ein", "Orthographe : activée", "Ortografía: sí", "Ortografia: sì", "Ortografia: ativada", "Орфографія: увімк.", "Pisownia: wł.", "Yazım: açık", "拼写检查：开", "スペル：オン", "맞춤법: 켜짐", "الإملاء: مفعل"),
  spellOff: L("Орфография: выкл.", "Spelling: off", "Rechtschreibung: aus", "Orthographe : désactivée", "Ortografía: no", "Ortografia: no", "Ortografia: desativada", "Орфографія: вимк.", "Pisownia: wył.", "Yazım: kapalı", "拼写检查：关", "スペル：オフ", "맞춤법: 꺼짐", "الإملاء: متوقف"),
  readability: L("Читаемость", "Readability", "Lesbarkeit", "Lisibilité", "Legibilidad", "Leggibilità", "Legibilidade", "Читабельність", "Czytelność", "Okunabilirlik", "可读性", "読みやすさ", "가독성", "سهولة القراءة"),
  statusBarMenu: L("Строка состояния", "Status bar", "Statusleiste", "Barre d'état", "Barra de estado", "Barra di stato", "Barra de status", "Рядок стану", "Pasek stanu", "Durum çubuğu", "状态栏", "ステータスバー", "상태 표시줄", "شريط الحالة"),
  sbCustomize: L("Настроить строку состояния", "Customize status bar", "Statusleiste anpassen", "Personnaliser la barre d'état", "Personalizar barra de estado", "Personalizza barra", "Personalizar barra", "Налаштувати рядок стану", "Dostosuj pasek stanu", "Durum çubuğunu özelleştir", "自定义状态栏", "ステータスバーの設定", "상태 표시줄 설정", "تخصيص شريط الحالة"),
  sbPage: L("Номер страницы", "Page number", "Seitenzahl", "Numéro de page", "Número de página", "Numero pagina", "Número da página", "Номер сторінки", "Numer strony", "Sayfa numarası", "页码", "ページ番号", "페이지 번호", "رقم الصفحة"),
  sbWords: L("Число слов", "Word count", "Wortzahl", "Nombre de mots", "Recuento de palabras", "Conteggio parole", "Contagem de palavras", "Кількість слів", "Liczba słów", "Sözcük sayısı", "字数统计", "単語数", "단어 수", "عدد الكلمات"),
  sbChars: L("Число знаков", "Character count", "Zeichenzahl", "Caractères", "Caracteres", "Caratteri", "Caracteres", "Кількість символів", "Liczba znaków", "Karakter sayısı", "字符数", "文字数", "문자 수", "عدد الأحرف"),
  sbParas: L("Число абзацев", "Paragraph count", "Absatzzahl", "Paragraphes", "Párrafos", "Paragrafi", "Parágrafos", "Кількість абзаців", "Liczba akapitów", "Paragraf sayısı", "段落数", "段落数", "단락 수", "عدد الفقرات"),
  sbLang: L("Язык", "Language", "Sprache", "Langue", "Idioma", "Lingua", "Idioma", "Мова", "Język", "Dil", "语言", "言語", "언어", "اللغة"),
  sbSpell: L("Орфография", "Spelling", "Rechtschreibung", "Orthographe", "Ortografía", "Ortografia", "Ortografia", "Орфографія", "Pisownia", "Yazım", "拼写", "スペル", "맞춤법", "الإملاء"),
  sbReadability: L("Читаемость", "Readability", "Lesbarkeit", "Lisibilité", "Legibilidad", "Leggibilità", "Legibilidade", "Читабельність", "Czytelność", "Okunabilirlik", "可读性", "読みやすさ", "가독성", "سهولة القراءة"),
  sbViewMode: L("Кнопка режима", "View mode icon", "Ansichtssymbol", "Icône de mode", "Icono de vista", "Icona vista", "Ícone de modo", "Кнопка режиму", "Ikona widoku", "Görünüm simgesi", "视图图标", "表示モード", "보기 아이콘", "أيقونة العرض"),
  zoomIn: L("Увеличить", "Zoom in", "Vergrößern", "Zoom avant", "Acercar", "Ingrandisci", "Aumentar zoom", "Збільшити", "Powiększ", "Yakınlaştır", "放大", "拡大", "확대", "تكبير"),
  zoomOut: L("Уменьшить", "Zoom out", "Verkleinern", "Zoom arrière", "Alejar", "Riduci", "Reduzir zoom", "Зменшити", "Pomniejsz", "Uzaklaştır", "缩小", "縮小", "축소", "تصغير"),
  fitWidth: L("По ширине", "Fit width", "Seitenbreite", "Largeur", "Ajustar ancho", "Adatta larghezza", "Ajustar largura", "За шириною", "Dopasuj szer.", "Genişliğe sığdır", "页宽", "ページ幅", "너비 맞춤", "ملاءمة العرض"),
  localFeedback: L("Локальный отзыв", "Local feedback", "Lokales Feedback", "Retour local", "Comentarios locales", "Feedback locale", "Feedback local", "Локальний відгук", "Opinia lokalna", "Yerel geri bildirim", "本地反馈", "ローカルフィードバック", "로컬 피드백", "ملاحظات محلية"),

  // Dictation
  dictReady: L("Готово", "Ready", "Bereit", "Prêt", "Listo", "Pronto", "Pronto", "Готово", "Gotowy", "Hazır", "就绪", "準備完了", "준비", "جاهز"),
  dictListening: L("Слушаю…", "Listening…", "Hört zu…", "Écoute…", "Escuchando…", "Ascolto…", "Ouvindo…", "Слухаю…", "Słucham…", "Dinleniyor…", "正在听…", "聴いています…", "듣는 중…", "جارٍ الاستماع…"),
  dictProcessing: L("Обработка…", "Processing…", "Verarbeitung…", "Traitement…", "Procesando…", "Elaborazione…", "Processando…", "Обробка…", "Przetwarzanie…", "İşleniyor…", "处理中…", "処理中…", "처리 중…", "جارٍ المعالجة…"),
  dictPaused: L("Пауза", "Paused", "Pausiert", "En pause", "En pausa", "In pausa", "Pausado", "Пауза", "Wstrzymano", "Duraklatıldı", "已暂停", "一時停止", "일시정지", "متوقف مؤقتًا"),
  dictError: L("Ошибка", "Error", "Fehler", "Erreur", "Error", "Errore", "Erro", "Помилка", "Błąd", "Hata", "错误", "エラー", "오류", "خطأ"),
  dictSpeak: L("Говорите…", "Speak…", "Sprechen Sie…", "Parlez…", "Hable…", "Parla…", "Fale…", "Говоріть…", "Mów…", "Konuşun…", "请说话…", "話してください…", "말하세요…", "تحدث…"),
  dictResume: L("Продолжить", "Resume", "Fortsetzen", "Reprendre", "Reanudar", "Riprendi", "Retomar", "Продовжити", "Wznów", "Devam et", "继续", "再開", "계속", "متابعة"),
  dictPause: L("Пауза", "Pause", "Pause", "Pause", "Pausa", "Pausa", "Pausa", "Пауза", "Pauza", "Duraklat", "暂停", "一時停止", "일시정지", "إيقاف مؤقت"),
  dictStop: L("Стоп", "Stop", "Stopp", "Arrêter", "Detener", "Stop", "Parar", "Стоп", "Stop", "Durdur", "停止", "停止", "중지", "إيقاف"),
  dictClose: L("Закрыть", "Close", "Schließen", "Fermer", "Cerrar", "Chiudi", "Fechar", "Закрити", "Zamknij", "Kapat", "关闭", "閉じる", "닫기", "إغلاق"),
  dictNetNote: L(
    "служба речи браузера может передавать аудио в сеть",
    "browser speech service may send audio online",
    "Sprachdienst kann Audio online senden",
    "le service vocal peut envoyer l'audio en ligne",
    "el servicio de voz puede enviar audio en línea",
    "il servizio vocale può inviare audio online",
    "o serviço de voz pode enviar áudio online",
    "служба мовлення може передавати аудіо в мережу",
    "usługa mowy może wysyłać dźwięk do sieci",
    "konuşma hizmeti sesi çevrimiçi gönderebilir",
    "浏览器语音服务可能会将音频发送到网络",
    "音声認識は音声をオンライン送信する場合があります",
    "브라우저 음성 서비스가 오디오를 전송할 수 있습니다",
    "قد ترسل خدمة الصوت الصوت عبر الإنترنت"
  ),

  // Paste options popover
  pasteOptions: L("Параметры вставки", "Paste Options", "Einfügeoptionen", "Options de collage", "Opciones de pegado", "Opzioni incolla", "Opções de colagem", "Параметри вставки", "Opcje wklejania", "Yapıştırma Seçenekleri", "粘贴选项", "貼り付けのオプション", "붙여넣기 옵션", "خيارات اللصق"),
  pasteKeep: L("Сохранить исходное форматирование", "Keep Source Formatting", "Ursprüngliche Formatierung", "Conserver la mise en forme", "Mantener formato de origen", "Mantieni formattazione", "Manter formatação", "Зберегти вихідне форматування", "Zachowaj formatowanie źródłowe", "Kaynak biçimlendirmeyi koru", "保留源格式", "元の書式を保持", "원본 서식 유지", "الاحتفاظ بتنسيق المصدر"),
  pasteMerge: L("Объединить форматирование", "Merge Formatting", "Formatierung zusammenführen", "Fusionner la mise en forme", "Combinar formato", "Unisci formattazione", "Mesclar formatação", "Об'єднати форматування", "Scal formatowanie", "Biçimlendirmeyi birleştir", "合并格式", "書式を結合", "서식 병합", "دمج التنسيق"),
  pasteDest: L("Использовать конечные стили", "Use Destination Styles", "Zielformatvorlagen", "Styles de destination", "Estilos de destino", "Stili di destinazione", "Estilos de destino", "Використати кінцеві стилі", "Style docelowe", "Hedef stilleri kullan", "使用目标样式", "貼り付け先のスタイル", "대상 스타일 사용", "استخدام أنماط الوجهة"),
  pasteText: L("Сохранить только текст", "Keep Text Only", "Nur den Text", "Conserver le texte seul", "Conservar solo texto", "Solo testo", "Manter somente texto", "Зберегти лише текст", "Zachowaj tylko tekst", "Yalnızca metni koru", "只保留文本", "テキストのみ保持", "텍스트만 유지", "الاحتفاظ بالنص فقط"),
  pasteDefaultActive: L("Режим по умолчанию активен", "Default mode active", "Standardmodus aktiv", "Mode par défaut actif", "Modo predeterminado activo", "Modalità predefinita attiva", "Modo padrão ativo", "Режим за замовчуванням активний", "Tryb domyślny aktywny", "Varsayılan mod etkin", "默认模式已启用", "既定モードが有効", "기본 모드 활성", "الوضع الافتراضي نشط"),
  pasteSetDefault: L("Задать как режим по умолчанию", "Set as default mode", "Als Standard festlegen", "Définir par défaut", "Establecer por defecto", "Imposta come predefinito", "Definir como padrão", "Встановити за замовчуванням", "Ustaw jako domyślny", "Varsayılan yap", "设为默认模式", "既定モードに設定", "기본 모드로 설정", "تعيين كافتراضي"),

  // Immersive reader
  immStop: L("■ Остановить", "■ Stop", "■ Stopp", "■ Arrêter", "■ Detener", "■ Stop", "■ Parar", "■ Зупинити", "■ Stop", "■ Durdur", "■ 停止", "■ 停止", "■ 중지", "■ إيقاف"),
  immRead: L("▶ Читать вслух", "▶ Read Aloud", "▶ Laut vorlesen", "▶ Lire à voix haute", "▶ Leer en voz alta", "▶ Leggi ad alta voce", "▶ Ler em voz alta", "▶ Читати вголос", "▶ Czytaj na głos", "▶ Sesli Oku", "▶ 朗读", "▶ 音声で読み上げ", "▶ 소리 내어 읽기", "▶ قراءة بصوت عالٍ"),
  immClose: L("Закрыть средство чтения", "Close Reader", "Lesemodus schließen", "Fermer le lecteur", "Cerrar lector", "Chiudi lettore", "Fechar leitor", "Закрити читач", "Zamknij czytnik", "Okuyucuyu kapat", "关闭阅读模式", "リーダーを閉じる", "리더 닫기", "إغلاق القارئ"),

  // Rulers
  rulerCm: L("см", "cm", "cm", "cm", "cm", "cm", "cm", "см", "cm", "cm", "厘米", "cm", "cm", "سم"),
  rulerIn: L("дюйм", "in", "Zoll", "po", "pulg.", "poll.", "pol.", "дюйм", "cal", "inç", "英寸", "インチ", "인치", "بوصة"),
  rulerHint: L("Линейка — клик ставит табуляцию, двойной клик меняет единицы", "Ruler — click to add tab stop, double-click to switch units", "Lineal — Klick setzt Tabstopp, Doppelklick wechselt Einheiten", "Règle — clic : tabulation, double-clic : unités", "Regla — clic: tabulación, doble clic: unidades", "Righello — clic: tabulazione, doppio clic: unità", "Régua — clique: tabulação, duplo clique: unidades", "Лінійка — клік ставить табуляцію, подвійний клік змінює одиниці", "Linijka — klik: tabulator, podwójny klik: jednostki", "Cetvel — tıklama sekme ekler, çift tık birim değiştirir", "标尺 — 单击添加制表位，双击切换单位", "ルーラー — クリックでタブ、ダブルクリックで単位切替", "눈금자 — 클릭: 탭, 더블클릭: 단위 변경", "المسطرة — انقر للجدولة، نقر مزدوج للوحدات"),
  vrulerHint: L("Вертикальная линейка — перетащите границу для полей, двойной клик меняет единицы", "Vertical ruler — drag seam to resize margins, double-click to switch units", "Vertikales Lineal — Rand ziehen, Doppelklick wechselt Einheiten", "Règle verticale — glisser pour les marges", "Regla vertical — arrastre para los márgenes", "Righello verticale — trascina per i margini", "Régua vertical — arraste para as margens", "Вертикальна лінійка — перетягніть межу для полів", "Linijka pionowa — przeciągnij margines", "Dikey cetvel — kenar boşlukları için sürükleyin", "垂直标尺 — 拖动边界调整页边距", "垂直ルーラー — 境界をドラッグして余白変更", "세로 눈금자 — 여백 조정", "المسطرة العمودية — اسحب لتغيير الهوامش"),
  leftMargin: L("Левое поле", "Left margin", "Linker Rand", "Marge gauche", "Margen izquierdo", "Margine sinistro", "Margem esquerda", "Ліве поле", "Lewy margines", "Sol kenar boşluğu", "左边距", "左余白", "왼쪽 여백", "الهامش الأيسر"),
  rightMargin: L("Правое поле", "Right margin", "Rechter Rand", "Marge droite", "Margen derecho", "Margine destro", "Margem direita", "Праве поле", "Prawy margines", "Sağ kenar boşluğu", "右边距", "右余白", "오른쪽 여백", "الهامش الأيمن"),
  topMargin: L("Верхнее поле", "Top margin", "Oberer Rand", "Marge supérieure", "Margen superior", "Margine superiore", "Margem superior", "Верхнє поле", "Górny margines", "Üst kenar boşluğu", "上边距", "上余白", "위쪽 여백", "الهامش العلوي"),
  bottomMargin: L("Нижнее поле", "Bottom margin", "Unterer Rand", "Marge inférieure", "Margen inferior", "Margine inferiore", "Margem inferior", "Нижнє поле", "Dolny margines", "Alt kenar boşluğu", "下边距", "下余白", "아래쪽 여백", "الهامش السفلي"),
  firstLineIndent: L("Отступ первой строки", "First line indent", "Erstzeileneinzug", "Retrait première ligne", "Sangría primera línea", "Rientro prima riga", "Recuo primeira linha", "Відступ першого рядка", "Wcięcie pierwszego wiersza", "İlk satır girintisi", "首行缩进", "1行目のインデント", "첫 줄 들여쓰기", "مسافة بادئة للسطر الأول"),
  hangingIndent: L("Выступ", "Hanging indent", "Hängender Einzug", "Retrait négatif", "Sangría francesa", "Rientro sporgente", "Recuo deslocado", "Виступ", "Wysunięcie", "Asılı girinti", "悬挂缩进", "ぶら下げインデント", "내어쓰기", "مسافة معلقة"),
  leftIndent: L("Отступ слева", "Left indent", "Einzug links", "Retrait gauche", "Sangría izquierda", "Rientro sinistro", "Recuo esquerdo", "Відступ зліва", "Wcięcie lewe", "Sol girinti", "左缩进", "左インデント", "왼쪽 들여쓰기", "مسافة بادئة يسرى"),
  rightIndent: L("Отступ справа", "Right indent", "Einzug rechts", "Retrait droit", "Sangría derecha", "Rientro destro", "Recuo direito", "Відступ справа", "Wcięcie prawe", "Sağ girinti", "右缩进", "右インデント", "오른쪽 들여쓰기", "مسافة بادئة يمنى"),
  removeTabStop: L("Удалить табуляцию", "Remove tab stop", "Tabstopp entfernen", "Supprimer tabulation", "Eliminar tabulación", "Rimuovi tabulazione", "Remover tabulação", "Видалити табуляцію", "Usuń tabulator", "Sekme durağını kaldır", "删除制表位", "タブ位置を削除", "탭 정지 제거", "إزالة علامة الجدولة"),

  // Backstage
  bsBack: L("Назад", "Back", "Zurück", "Retour", "Atrás", "Indietro", "Voltar", "Назад", "Wstecz", "Geri", "返回", "戻る", "뒤로", "رجوع"),
  bsInfo: L("Сведения", "Info", "Info", "Informations", "Información", "Info", "Informações", "Відомості", "Informacje", "Bilgi", "信息", "情報", "정보", "معلومات"),
  bsNew: L("Создать", "New", "Neu", "Nouveau", "Nuevo", "Nuovo", "Novo", "Створити", "Nowy", "Yeni", "新建", "新規", "새로 만들기", "جديد"),
  bsOpen: L("Открыть", "Open", "Öffnen", "Ouvrir", "Abrir", "Apri", "Abrir", "Відкрити", "Otwórz", "Aç", "打开", "開く", "열기", "فتح"),
  bsSave: L("Сохранить как", "Save As", "Speichern unter", "Enregistrer sous", "Guardar como", "Salva con nome", "Salvar como", "Зберегти як", "Zapisz jako", "Farklı Kaydet", "另存为", "名前を付けて保存", "다른 이름으로 저장", "حفظ باسم"),
  bsPrint: L("Печать", "Print", "Drucken", "Imprimer", "Imprimir", "Stampa", "Imprimir", "Друк", "Drukuj", "Yazdır", "打印", "印刷", "인쇄", "طباعة"),
  bsOptions: L("Параметры", "Options", "Optionen", "Options", "Opciones", "Opzioni", "Opções", "Параметри", "Opcje", "Seçenekler", "选项", "オプション", "옵션", "خيارات"),
  bsTitleNew: L("Создание документа и шаблоны", "New Document & Templates", "Neues Dokument & Vorlagen", "Nouveau document et modèles", "Nuevo documento y plantillas", "Nuovo documento e modelli", "Novo documento e modelos", "Створення документа і шаблони", "Nowy dokument i szablony", "Yeni Belge ve Şablonlar", "新建文档和模板", "新規文書とテンプレート", "새 문서 및 서식 파일", "مستند جديد وقوالب"),
  bsTitleOpen: L("Открытие и восстановление", "Open & Recovery", "Öffnen & Wiederherstellung", "Ouverture et récupération", "Abrir y recuperar", "Apri e ripristina", "Abrir e recuperar", "Відкриття і відновлення", "Otwieranie i odzyskiwanie", "Açma ve Kurtarma", "打开和恢复", "開くと回復", "열기 및 복구", "فتح واسترداد"),
  bsTitleSave: L("Сохранить как и экспорт", "Save As & Export", "Speichern unter & Export", "Enregistrer et exporter", "Guardar como y exportar", "Salva ed esporta", "Salvar e exportar", "Зберегти як і експорт", "Zapisz i eksportuj", "Farklı Kaydet ve Dışa Aktar", "另存为和导出", "保存とエクスポート", "저장 및 내보내기", "حفظ باسم وتصدير"),
  bsTitlePrint: L("Печать и предпросмотр", "Print & Preview", "Drucken & Vorschau", "Impression et aperçu", "Impresión y vista previa", "Stampa e anteprima", "Impressão e visualização", "Друк і перегляд", "Drukowanie i podgląd", "Yazdırma ve Önizleme", "打印和预览", "印刷とプレビュー", "인쇄 및 미리보기", "طباعة ومعاينة"),
  bsTitleInfo: L("Сведения о документе", "Document Info", "Dokumentinformationen", "Informations du document", "Información del documento", "Informazioni documento", "Informações do documento", "Відомості про документ", "Informacje o dokumencie", "Belge Bilgisi", "文档信息", "文書情報", "문서 정보", "معلومات المستند"),
  bsTitleOptions: L("Параметры AuraWord", "AuraWord Options", "AuraWord-Optionen", "Options AuraWord", "Opciones de AuraWord", "Opzioni AuraWord", "Opções do AuraWord", "Параметри AuraWord", "Opcje AuraWord", "AuraWord Seçenekleri", "AuraWord 选项", "AuraWord オプション", "AuraWord 옵션", "خيارات AuraWord"),
  bsOk: L("ОК", "OK", "OK", "OK", "Aceptar", "OK", "OK", "ОК", "OK", "Tamam", "确定", "OK", "확인", "موافق"),
  bsCancel: L("Отмена", "Cancel", "Abbrechen", "Annuler", "Cancelar", "Annulla", "Cancelar", "Скасувати", "Anuluj", "İptal", "取消", "キャンセル", "취소", "إلغاء"),
  bsClose: L("Закрыть", "Close", "Schließen", "Fermer", "Cerrar", "Chiudi", "Fechar", "Закрити", "Zamknij", "Kapat", "关闭", "閉じる", "닫기", "إغلاق"),
  bsSavedToast: L("Параметры сохранены", "Settings saved", "Einstellungen gespeichert", "Paramètres enregistrés", "Configuración guardada", "Impostazioni salvate", "Configurações salvas", "Параметри збережено", "Ustawienia zapisane", "Ayarlar kaydedildi", "设置已保存", "設定を保存しました", "설정 저장됨", "تم حفظ الإعدادات"),
  bsSaveBtn: L("Сохранить", "Save", "Speichern", "Enregistrer", "Guardar", "Salva", "Salvar", "Зберегти", "Zapisz", "Kaydet", "保存", "保存", "저장", "حفظ"),
  bsPrintBtn: L("Печать", "Print", "Drucken", "Imprimer", "Imprimir", "Stampa", "Imprimir", "Друк", "Drukuj", "Yazdır", "打印", "印刷", "인쇄", "طباعة"),
  bsBrowse: L("Обзор файла…", "Browse file…", "Datei durchsuchen…", "Parcourir…", "Examinar…", "Sfoglia…", "Procurar…", "Огляд файлу…", "Przeglądaj…", "Gözat…", "浏览文件…", "ファイルを参照…", "파일 찾아보기…", "تصفح…"),
  bsRecover: L("Восстановить несохранённые…", "Recover unsaved…", "Ungespeicherte wiederherstellen…", "Récupérer…", "Recuperar…", "Ripristina…", "Recuperar…", "Відновити незбережені…", "Odzyskaj niezapisane…", "Kaydedilmemişleri kurtar…", "恢复未保存文档…", "未保存文書を回復…", "복구…", "استرداد…"),
  bsVersions: L("Журнал версий", "Version history", "Versionsverlauf", "Historique des versions", "Historial de versiones", "Cronologia versioni", "Histórico de versões", "Журнал версій", "Historia wersji", "Sürüm geçmişi", "版本历史", "バージョン履歴", "버전 기록", "سجل الإصدارات"),
  bsRecent: L("Недавние документы", "Recent documents", "Zuletzt verwendet", "Documents récents", "Documentos recientes", "Documenti recenti", "Documentos recentes", "Недавні документи", "Ostatnie dokumenty", "Son belgeler", "最近文档", "最近の文書", "최근 문서", "المستندات الأخيرة"),

  // Options tabs
  optGeneral: L("Общие", "General", "Allgemein", "Général", "General", "Generale", "Geral", "Загальні", "Ogólne", "Genel", "常规", "全般", "일반", "عام"),
  optDisplay: L("Экран", "Display", "Anzeige", "Affichage", "Presentación", "Visualizzazione", "Exibir", "Екран", "Wyświetlanie", "Görünüm", "显示", "表示", "표시", "عرض"),
  optProofing: L("Правописание", "Proofing", "Dokumentprüfung", "Vérification", "Revisión", "Strumenti di correzione", "Revisão", "Правопис", "Sprawdzanie", "Yazım Denetleme", "校对", "文章校正", "언어 교정", "التدقيق"),
  optSave: L("Сохранение", "Save", "Speichern", "Enregistrement", "Guardar", "Salvataggio", "Salvar", "Збереження", "Zapisywanie", "Kaydet", "保存", "保存", "저장", "حفظ"),
  optLanguage: L("Язык", "Language", "Sprache", "Langue", "Idioma", "Lingua", "Idioma", "Мова", "Język", "Dil", "语言", "言語", "언어", "اللغة"),
  optAdvanced: L("Дополнительно", "Advanced", "Erweitert", "Options avancées", "Avanzadas", "Impostazioni avanzate", "Avançado", "Додатково", "Zaawansowane", "Gelişmiş", "高级", "詳細設定", "고급", "متقدم"),
  optRibbon: L("Настройка ленты", "Customize Ribbon", "Menüband anpassen", "Personnaliser le ruban", "Personalizar cinta", "Personalizza barra", "Personalizar faixa", "Налаштування стрічки", "Dostosuj wstążkę", "Şeridi Özelleştir", "自定义功能区", "リボンのユーザー設定", "리본 사용자 지정", "تخصيص الشريط"),
  optQat: L("Панель быстрого доступа", "Quick Access Toolbar", "Schnellzugriff", "Accès rapide", "Acceso rápido", "Accesso rapido", "Acesso rápido", "Швидкий доступ", "Szybki dostęp", "Hızlı Erişim", "快速访问工具栏", "クイック アクセス", "빠른 실행", "شريط الوصول السريع"),
  optAddins: L("Надстройки", "Add-ins", "Add-Ins", "Compléments", "Complementos", "Componenti aggiuntivi", "Suplementos", "Надбудови", "Dodatki", "Eklentiler", "加载项", "アドイン", "추가 기능", "وظائف إضافية"),
  optTrust: L("Центр безопасности", "Trust Center", "Sicherheitscenter", "Centre de confidentialité", "Centro de confianza", "Centro protezione", "Central de Confiabilidade", "Центр безпеки", "Centrum zaufania", "Güven Merkezi", "信任中心", "トラスト センター", "보안 센터", "مركز التوثيق"),
  optTools: L("Рассылки и Разработчик", "Mailings & Developer", "Sendungen & Entwickler", "Publipostage & Développeur", "Correspondencia y Programador", "Lettere e Sviluppo", "Correspondências e Dev", "Розсилки та Розробник", "Korespondencja i Deweloper", "Postalar ve Geliştirici", "邮件和开发工具", "差し込み文書と開発", "편지 및 개발 도구", "المراسلات والمطور"),

  // Tools section inside Options
  toolsIntro: L(
    "Разделы «Рассылки» и «Разработчик» перенесены сюда из основной ленты. Запускайте инструменты прямо отсюда или верните вкладки на ленту.",
    "Mailings and Developer tools live here to keep the main ribbon clean. Launch any tool directly or show the tabs on the ribbon.",
    "Sendungen und Entwickler wurden hierher verschoben. Starten Sie Tools direkt oder blenden Sie die Registerkarten ein.",
    "Les outils Publipostage et Développeur sont regroupés ici. Lancez-les ou affichez leurs onglets sur le ruban.",
    "Las herramientas de Correspondencia y Programador están aquí. Ábralas directamente o muestre las pestañas.",
    "Gli strumenti Lettere e Sviluppo sono raccolti qui. Avviali direttamente o mostra le schede.",
    "As ferramentas de Correspondências e Desenvolvedor estão aqui. Inicie-as ou exiba as guias.",
    "Розділи «Розсилки» та «Розробник» перенесено сюди. Запускайте інструменти напряму або поверніть вкладки.",
    "Narzędzia Korespondencja i Deweloper są tutaj. Uruchom je lub przywróć karty na wstążce.",
    "Postalar ve Geliştirici araçları burada toplanır. Doğrudan başlatın veya sekmeleri gösterin.",
    "邮件和开发工具已移至此处，可直接启动或重新显示在功能区上。",
    "差し込み文書と開発ツールはここに移動しました。直接起動するかリボンに表示できます。",
    "편지 및 개발 도구가 여기로 이동되었습니다. 직접 실행하거나 리본에 표시할 수 있습니다.",
    "تم نقل أدوات المراسلات والمطور هنا لتنظيم الشريط الرئيسي."
  ),
  showOnRibbon: L("Показывать вкладку на ленте", "Show tab on ribbon", "Im Menüband anzeigen", "Afficher sur le ruban", "Mostrar en la cinta", "Mostra nella barra", "Mostrar na faixa", "Показувати на стрічці", "Pokaż na wstążce", "Şeritte göster", "在功能区显示", "リボンに表示", "리본에 표시", "عرض في الشريط"),
  mailingsHeading: L("Рассылки", "Mailings", "Sendungen", "Publipostage", "Correspondencia", "Lettere", "Correspondências", "Розсилки", "Korespondencja", "Postalar", "邮件", "差し込み文書", "편지", "المراسلات"),
  developerHeading: L("Разработчик", "Developer", "Entwickler", "Développeur", "Programador", "Sviluppo", "Desenvolvedor", "Розробник", "Deweloper", "Geliştirici", "开发工具", "開発", "개발 도구", "المطور"),
  toolEnvelopes: L("Конверты", "Envelopes", "Umschläge", "Enveloppes", "Sobres", "Buste", "Envelopes", "Конверти", "Koperty", "Zarflar", "信封", "封筒", "봉투", "مغلفات"),
  toolLabels: L("Наклейки", "Labels", "Etiketten", "Étiquettes", "Etiquetas", "Etichette", "Etiquetas", "Наклейки", "Etykiety", "Etiketler", "标签", "ラベル", "레이블", "تسميات"),
  toolRecipients: L("Получатели", "Recipients", "Empfänger", "Destinataires", "Destinatarios", "Destinatari", "Destinatários", "Отримувачі", "Odbiorcy", "Alıcılar", "收件人", "宛先", "받는 사람", "المستلمون"),
  toolRules: L("Правила IF/ELSE", "IF/ELSE Rules", "IF/ELSE-Regeln", "Règles IF/ELSE", "Reglas IF/ELSE", "Regole IF/ELSE", "Regras IF/ELSE", "Правила IF/ELSE", "Reguły IF/ELSE", "IF/ELSE Kuralları", "IF/ELSE 规则", "IF/ELSE ルール", "IF/ELSE 규칙", "قواعد IF/ELSE"),
  toolPreview: L("Предпросмотр результатов", "Preview Results", "Ergebnisvorschau", "Aperçu des résultats", "Vista previa", "Anteprima risultati", "Visualizar resultados", "Перегляд результатів", "Podgląd wyników", "Önizleme", "预览结果", "結果のプレビュー", "결과 미리보기", "معاينة النتائج"),
  toolFinishMerge: L("Найти и объединить", "Finish & Merge", "Fertig stellen", "Terminer & fusionner", "Finalizar y combinar", "Finalizza e unisci", "Concluir e mesclar", "Знайти й об'єднати", "Zakończ i scal", "Bitir ve Birleştir", "完成并合并", "完了と差し込み", "완료 및 병합", "إنهاء ودمج"),
  toolMacros: L("Макросы", "Macros", "Makros", "Macros", "Macros", "Macro", "Macros", "Макроси", "Makra", "Makrolar", "宏", "マクロ", "매크로", "وحدات الماكرو"),
  toolAddins: L("Надстройки", "Add-ins", "Add-Ins", "Compléments", "Complementos", "Componenti aggiuntivi", "Suplementos", "Надбудови", "Dodatki", "Eklentiler", "加载项", "アドイン", "추가 기능", "وظائف إضافية"),
  toolDesignMode: L("Режим конструктора", "Design Mode", "Entwurfsmodus", "Mode Création", "Modo Diseño", "Modalità progettazione", "Modo de Design", "Режим конструктора", "Tryb projektowania", "Tasarım Modu", "设计模式", "デザイン モード", "디자인 모드", "وضع التصميم"),
  toolControlProps: L("Свойства элемента", "Control Properties", "Steuerelementeigenschaften", "Propriétés du contrôle", "Propiedades", "Proprietà controllo", "Propriedades", "Властивості елемента", "Właściwości formantu", "Denetim Özellikleri", "控件属性", "コントロールのプロパティ", "컨트롤 속성", "خصائص عنصر التحكم"),
  toolXmlPane: L("Область XML", "XML Mapping Pane", "XML-Zuordnungsbereich", "Volet mappage XML", "Panel XML", "Riquadro mapping XML", "Painel XML", "Область XML", "Okienko XML", "XML Eşleme", "XML 映射窗格", "XML マッピング", "XML 매핑 창", "جزء تعيين XML"),
  toolOrganizer: L("Организатор", "Organizer", "Organisieren", "Organiser", "Organizador", "Gestione", "Organizador", "Організатор", "Organizator", "Düzenleyici", "管理器", "構成", "구성 도우미", "المنظم"),

  // Common ribbon group & button labels
  rbUndo: L("Отмена", "Undo", "Rückgängig", "Annuler", "Deshacer", "Annulla", "Desfazer", "Скасувати", "Cofnij", "Geri Al", "撤销", "元に戻す", "실행 취소", "تراجع"),
  rbClipboard: L("Буфер обмена", "Clipboard", "Zwischenablage", "Presse-papiers", "Portapapeles", "Appunti", "Área de transf.", "Буфер обміну", "Schowek", "Pano", "剪贴板", "クリップボード", "클립보드", "الحافظة"),
  rbFont: L("Шрифт", "Font", "Schriftart", "Police", "Fuente", "Carattere", "Fonte", "Шрифт", "Czcionka", "Yazı Tipi", "字体", "フォント", "글꼴", "خط"),
  rbParagraph: L("Абзац", "Paragraph", "Absatz", "Paragraphe", "Párrafo", "Paragrafo", "Parágrafo", "Абзац", "Akapit", "Paragraf", "段落", "段落", "단락", "فقرة"),
  rbStyles: L("Стили", "Styles", "Formatvorlagen", "Styles", "Estilos", "Stili", "Estilos", "Стилі", "Style", "Stiller", "样式", "スタイル", "스타일", "الأنماط"),
  rbEditing: L("Редактирование", "Editing", "Bearbeiten", "Modification", "Edición", "Modifica", "Editando", "Редагування", "Edytowanie", "Düzenleme", "编辑", "編集", "편집", "تحرير"),
  rbVoice: L("Голос", "Voice", "Sprache", "Voix", "Voz", "Voce", "Voz", "Голос", "Głos", "Ses", "语音", "音声", "음성", "صوت"),
  rbProofing: L("Проверка правописания", "Proofing", "Rechtschreibung", "Vérification", "Revisión", "Revisione", "Revisão", "Перевірка", "Sprawdzanie", "Yazım", "校对", "校正", "교정", "تدقيق"),
  rbAddins: L("Надстройки", "Add-ins", "Add-Ins", "Compléments", "Complementos", "Componenti", "Suplementos", "Надбудови", "Dodatki", "Eklentiler", "加载项", "アドイン", "추가 기능", "إضافات"),
  rbPaste: L("Вставить", "Paste", "Einfügen", "Coller", "Pegar", "Incolla", "Colar", "Вставити", "Wklej", "Yapıştır", "粘贴", "貼り付け", "붙여넣기", "لصق"),
  rbCut: L("Вырезать", "Cut", "Ausschneiden", "Couper", "Cortar", "Taglia", "Recortar", "Вирізати", "Wytnij", "Kes", "剪切", "切り取り", "잘라내기", "قص"),
  rbCopy: L("Копировать", "Copy", "Kopieren", "Copier", "Copiar", "Copia", "Copiar", "Копіювати", "Kopiuj", "Kopyala", "复制", "コピー", "복사", "نسخ"),
  rbPainter: L("Формат по образцу", "Format Painter", "Format übertragen", "Reproduire la mise en forme", "Copiar formato", "Copia formato", "Pincel de formatação", "Формат за зразком", "Malarz formatów", "Biçim Boyacısı", "格式刷", "書式のコピー", "서식 복사", "نسخ التنسيق"),
  rbDictate: L("Диктовать", "Dictate", "Diktieren", "Dicter", "Dictar", "Detta", "Ditar", "Диктувати", "Dyktuj", "Dikte Et", "听写", "ディクテーション", "받아쓰기", "إملاء"),
  rbEditor: L("Редактор", "Editor", "Editor", "Rédacteur", "Editor", "Editor", "Editor", "Редактор", "Redaktor", "Düzenleyici", "编辑器", "エディター", "편집기", "المحرر"),
  rbFind: L("Найти", "Find", "Suchen", "Rechercher", "Buscar", "Trova", "Localizar", "Знайти", "Znajdź", "Bul", "查找", "検索", "찾기", "بحث"),
  rbReplace: L("Заменить", "Replace", "Ersetzen", "Remplacer", "Reemplazar", "Sostituisci", "Substituir", "Замінити", "Zamień", "Değiştir", "替换", "置換", "바꾸기", "استبدال"),
  rbSelect: L("Выделить", "Select", "Auswählen", "Sélectionner", "Seleccionar", "Seleziona", "Selecionar", "Виділити", "Zaznacz", "Seç", "选择", "選択", "선택", "تحديد"),
  rbPages: L("Страницы", "Pages", "Seiten", "Pages", "Páginas", "Pagine", "Páginas", "Сторінки", "Strony", "Sayfalar", "页面", "ページ", "페이지", "صفحات"),
  rbTables: L("Таблицы", "Tables", "Tabellen", "Tableaux", "Tablas", "Tabelle", "Tabelas", "Таблиці", "Tabele", "Tablolar", "表格", "表", "표", "جداول"),
  rbIllustrations: L("Иллюстрации", "Illustrations", "Illustrationen", "Illustrations", "Ilustraciones", "Illustrazioni", "Ilustrações", "Ілюстрації", "Ilustracje", "Çizimler", "插图", "図", "일러스트레이션", "رسوم توضيحية"),
  rbViews: L("Режимы просмотра", "Views", "Ansichten", "Affichages", "Vistas", "Visualizzazioni", "Modos de exibição", "Режими перегляду", "Widoki", "Görünümler", "视图", "表示", "보기", "طرق العرض"),
  rbShow: L("Отображение", "Show", "Anzeigen", "Afficher", "Mostrar", "Mostra", "Mostrar", "Показати", "Pokazywanie", "Göster", "显示", "表示", "표시", "إظهار"),
  rbZoom: L("Масштаб", "Zoom", "Zoom", "Zoom", "Zoom", "Zoom", "Zoom", "Масштаб", "Powiększenie", "Yakınlaştır", "显示比例", "ズーム", "확대/축소", "تكبير"),
  rbWindow: L("Окно", "Window", "Fenster", "Fenêtre", "Ventana", "Finestra", "Janela", "Вікно", "Okno", "Pencere", "窗口", "ウィンドウ", "창", "نافذة"),
  rbHelp: L("Справка", "Help", "Hilfe", "Aide", "Ayuda", "Guida", "Ajuda", "Довідка", "Pomoc", "Yardım", "帮助", "ヘルプ", "도움말", "تعليمات"),
  rbShowRuler: L("Линейка", "Ruler", "Lineal", "Règle", "Regla", "Righello", "Régua", "Лінійка", "Linijka", "Cetvel", "标尺", "ルーラー", "눈금자", "المسطرة"),
  rbShowVRuler: L("Верт. линейка", "Vertical ruler", "Vert. Lineal", "Règle verticale", "Regla vertical", "Righello vert.", "Régua vertical", "Верт. лінійка", "Linijka pionowa", "Dikey cetvel", "垂直标尺", "垂直ルーラー", "세로 눈금자", "مسطرة عمودية"),
  rbGridlines: L("Сетка", "Gridlines", "Gitternetzlinien", "Quadrillage", "Cuadrícula", "Griglia", "Linhas de grade", "Сітка", "Linie siatki", "Kılavuz çizgileri", "网格线", "グリッド線", "눈금선", "خطوط الشبكة"),
  rbReadAloud: L("Прочитать вслух", "Read Aloud", "Laut vorlesen", "Lire à voix haute", "Leer en voz alta", "Leggi ad alta voce", "Ler em voz alta", "Прочитати вголос", "Czytaj na głos", "Sesli Oku", "朗读", "音声読み上げ", "소리 내어 읽기", "قراءة بصوت عالٍ"),
  rbThesaurus: L("Тезаурус", "Thesaurus", "Thesaurus", "Synonymes", "Sinónimos", "Sinonimi", "Sinônimos", "Тезаурус", "Tezaurus", "Eş Anlamlılar", "同义词库", "類義語辞典", "동의어 사전", "قاموس المرادفات"),
  rbWordCount: L("Статистика", "Word Count", "Wörter zählen", "Statistiques", "Contar palabras", "Conteggio parole", "Contar palavras", "Статистика", "Statystyka wyrazów", "Sözcük Sayımı", "字数统计", "文字カウント", "단어 개수", "عدد الكلمات"),
  rbAccessibility: L("Доступность", "Accessibility", "Barrierefreiheit", "Accessibilité", "Accesibilidad", "Accessibilità", "Acessibilidade", "Доступність", "Dostępność", "Erişilebilirlik", "辅助功能", "アクセシビリティ", "접근성", "إمكانية الوصول"),
  rbToc: L("Оглавление", "Table of Contents", "Inhaltsverzeichnis", "Table des matières", "Tabla de contenido", "Sommario", "Sumário", "Зміст", "Spis treści", "İçindekiler", "目录", "目次", "목차", "جدول المحتويات"),
  rbFootnotes: L("Сноски", "Footnotes", "Fußnoten", "Notes de bas de page", "Notas al pie", "Note a piè di pagina", "Notas de rodapé", "Виноски", "Przypisy", "Dipnotlar", "脚注", "脚注", "각주", "حواشٍ سفلية"),
  rbCitations: L("Ссылки и источники", "Citations & Bibliography", "Zitate & Literatur", "Citations & Bibliographie", "Citas y bibliografía", "Citazioni e bibliografia", "Citações e bibliografia", "Посилання і джерела", "Cytaty i bibliografia", "Alıntılar", "引文与书目", "引用文献と参考文献", "인용 및 참고 문헌", "الاقتباسات والمراجع"),
  rbCaptions: L("Названия", "Captions", "Beschriftungen", "Légendes", "Títulos", "Didascalie", "Legendas", "Підписи", "Podpisy", "Resim Yazıları", "题注", "図表番号", "캡션", "تسميات توضيحية"),
} as const;

export type StringKey = keyof typeof STRINGS;

export function t(lang: UiLang, key: StringKey): string {
  const entry = STRINGS[key];
  return entry ? entry[lang] ?? entry.en ?? entry.ru : key;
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

export const UiLangContext = createContext<UiLang>("ru");
export function useUiLang(): UiLang {
  return useContext(UiLangContext);
}

/** 14-language runtime phrase map (index: en, de, fr, es, it, pt, uk, pl, tr, zh, ja, ko, ar). Russian returns key verbatim. */
const LANG_IDX: Record<Exclude<UiLang, "ru">, number> = {
  en: 0, de: 1, fr: 2, es: 3, it: 4, pt: 5, uk: 6, pl: 7, tr: 8, zh: 9, ja: 10, ko: 11, ar: 12,
};

const PHRASES: Record<string, P13> = {
  // Ribbon groups
  "Абзац": ["Paragraph", "Absatz", "Paragraphe", "Párrafo", "Paragrafo", "Parágrafo", "Абзац", "Akapit", "Paragraf", "段落", "段落", "단락", "فقرة"],
  "Текст": ["Text", "Text", "Texte", "Texto", "Testo", "Texto", "Текст", "Tekst", "Metin", "文本", "テキスト", "텍스트", "نص"],
  "Ссылки": ["Links", "Links", "Liens", "Vínculos", "Collegamenti", "Links", "Посилання", "Linki", "Bağlantılar", "链接", "リンク", "링크", "روابط"],
  "Оглавление": ["Table of Contents", "Inhaltsverzeichnis", "Table des matières", "Tabla de contenido", "Sommario", "Sumário", "Зміст", "Spis treści", "İçindekiler", "目录", "目次", "목차", "جدول المحتويات"],
  "Закладки": ["Bookmarks", "Textmarken", "Signets", "Marcadores", "Segnalibri", "Indicadores", "Закладки", "Zakładki", "Yer İmleri", "书签", "ブックマーク", "책갈피", "إشارات مرجعية"],
  "Носитель": ["Media", "Medien", "Média", "Multimedia", "Elementi multimediali", "Mídia", "Медіа", "Multimedia", "Medya", "媒体", "メディア", "미디어", "وسائط"],
  "Примечания": ["Comments", "Kommentare", "Commentaires", "Comentarios", "Commenti", "Comentários", "Коментарі", "Komentarze", "Yorumlar", "批注", "コメント", "메모", "تعليقات"],
  "Колонтитулы": ["Header & Footer", "Kopf- & Fußzeile", "En-tête et pied", "Encabezado y pie", "Intestazione e piè", "Cabeçalho e rodapé", "Колонтитули", "Nagłówek i stopka", "Üst ve Alt Bilgi", "页眉和页脚", "ヘッダーとフッター", "머리글/바닥글", "الرأس والتذييل"],
  "Символы": ["Symbols", "Symbole", "Symboles", "Símbolos", "Simboli", "Símbolos", "Символи", "Symbole", "Simgeler", "符号", "記号", "기호", "رموز"],
  "Эмодзи": ["Emoji", "Emoji", "Émoji", "Emoji", "Emoji", "Emoji", "Емодзі", "Emoji", "Emoji", "表情", "絵文字", "이모지", "رموز تعبيرية"],
  "Параметры страницы": ["Page Setup", "Seite einrichten", "Mise en page", "Configurar página", "Imposta pagina", "Configurar página", "Параметри сторінки", "Ustawienia strony", "Sayfa Yapısı", "页面设置", "ページ設定", "페이지 설정", "إعداد الصفحة"],
  "Фон страницы": ["Page Background", "Seitenhintergrund", "Arrière-plan", "Fondo de página", "Sfondo pagina", "Plano de fundo", "Фон сторінки", "Tło strony", "Sayfa Arka Planı", "页面背景", "ページの背景", "페이지 배경", "خلفية الصفحة"],
  "Речь и доступность": ["Speech & Accessibility", "Sprache & Barrierefreiheit", "Voix et accessibilité", "Voz y accesibilidad", "Voce e accessibilità", "Fala e acessibilidade", "Мовлення і доступність", "Mowa i dostępność", "Konuşma ve Erişim", "语音和辅助功能", "音声とアクセシビリティ", "음성 및 접근성", "الصوت وإمكانية الوصول"],
  "Перевод": ["Translate", "Übersetzen", "Traduire", "Traducir", "Traduci", "Traduzir", "Переклад", "Tłumacz", "Çeviri", "翻译", "翻訳", "번역", "ترجمة"],
  "Отслеживание": ["Tracking", "Nachverfolgung", "Suivi", "Seguimiento", "Revisioni", "Controle", "Відстеження", "Śledzenie", "İzleme", "跟踪", "変更履歴", "추적", "تعقب"],
  "Изменения": ["Changes", "Änderungen", "Modifications", "Cambios", "Modifiche", "Alterações", "Зміни", "Zmiany", "Değişiklikler", "更改", "変更", "변경 내용", "تغييرات"],
  "Сравнить и защита": ["Compare & Protect", "Vergleichen & Schutz", "Comparer et protéger", "Comparar y proteger", "Confronta e proteggi", "Comparar e proteger", "Порівняти і захист", "Porównaj i chroń", "Karşılaştır ve Koru", "比较和保护", "比較と保護", "비교 및 보호", "مقارنة وحماية"],
  "Темы": ["Themes", "Designs", "Thèmes", "Temas", "Temi", "Temas", "Теми", "Motywy", "Temalar", "主题", "テーマ", "테마", "سمات"],
  "Форматирование документа": ["Document Formatting", "Dokumentformatierung", "Mise en forme", "Formato del documento", "Formattazione", "Formatação", "Форматування документа", "Formatowanie", "Belge Biçimlendirme", "文档格式", "ドキュメントの書式", "문서 서식", "تنسيق المستند"],
  "Параметры темы": ["Theme Options", "Designoptionen", "Options du thème", "Opciones de tema", "Opzioni tema", "Opções de tema", "Параметри теми", "Opcje motywu", "Tema Seçenekleri", "主题选项", "テーマ設定", "테마 옵션", "خيارات السمة"],
  "Создать": ["Create", "Erstellen", "Créer", "Crear", "Crea", "Criar", "Створити", "Utwórz", "Oluştur", "创建", "作成", "만들기", "إنشاء"],
  "Начать слияние": ["Start Mail Merge", "Seriendruck starten", "Démarrer la fusion", "Iniciar combinación", "Inizia stampa unione", "Iniciar mala direta", "Почати злиття", "Rozpocznij korespondencję", "Birleştirmeyi Başlat", "开始邮件合并", "差し込み開始", "병합 시작", "بدء دمج المراسلات"],
  "Составление документа и вставка полей": ["Write & Insert Fields", "Felder einfügen", "Champs de fusion", "Insertar campos", "Inserisci campi", "Inserir campos", "Поля злиття", "Wstaw pola", "Alan Ekle", "编写和插入域", "フィールドの挿入", "필드 삽입", "كتابة وإدراج حقول"],
  "Просмотр результатов": ["Preview Results", "Vorschau Ergebnisse", "Aperçu des résultats", "Vista previa", "Anteprima risultati", "Visualizar resultados", "Перегляд результатів", "Podgląd wyników", "Önizleme", "预览结果", "結果のプレビュー", "결과 미리보기", "معاينة النتائج"],
  "Завершить": ["Finish", "Fertig stellen", "Terminer", "Finalizar", "Fine", "Concluir", "Завершити", "Zakończ", "Tamamla", "完成", "完了", "완료", "إنهاء"],
  "Код и надстройки": ["Code & Add-ins", "Code & Add-Ins", "Code et compléments", "Código y complementos", "Codice e componenti", "Código e suplementos", "Код і надбудови", "Kod i dodatki", "Kod ve Eklentiler", "代码和加载项", "コードとアドイン", "코드 및 추가 기능", "التعليمات والإضافات"],
  "Элементы управления": ["Controls", "Steuerelemente", "Contrôles", "Controles", "Controlli", "Controles", "Елементи керування", "Formanty", "Denetimler", "控件", "コントロール", "컨트롤", "عناصر التحكم"],
  "Шаблоны": ["Templates", "Vorlagen", "Modèles", "Plantillas", "Modelli", "Modelos", "Шаблони", "Szablony", "Şablonlar", "模板", "テンプレート", "서식 파일", "قوالب"],
  "Перемещение страниц": ["Page Movement", "Seitenbewegung", "Déplacement", "Movimiento de página", "Scorrimento", "Movimento de página", "Переміщення сторінок", "Ruch stron", "Sayfa Hareketi", "页面移动", "ページの移動", "페이지 이동", "حركة الصفحة"],
  "Строки и столбцы": ["Rows & Columns", "Zeilen & Spalten", "Lignes et colonnes", "Filas y columnas", "Righe e colonne", "Linhas e colunas", "Рядки і стовпці", "Wiersze i kolumny", "Satır ve Sütunlar", "行和列", "行と列", "행 및 열", "صفوف وأعمدة"],
  "Объединение": ["Merge", "Zusammenführen", "Fusionner", "Combinar", "Unisci", "Mesclar", "Об'єднання", "Scal", "Birleştir", "合并", "結合", "병합", "دمج"],
  "Данные": ["Data", "Daten", "Données", "Datos", "Dati", "Dados", "Дані", "Dane", "Veri", "数据", "データ", "데이터", "بيانات"],
  "Размер и автоподбор": ["Cell Size & AutoFit", "Zellengröße", "Taille et ajustement", "Tamaño y autoajuste", "Dimensioni celle", "Tamanho e ajuste", "Розмір і автопідбір", "Rozmiar i autodopasowanie", "Boyut ve Otomatik Sığdır", "大小和自动调整", "サイズと自動調整", "크기 및 자동 맞춤", "الحجم والاحتواء"],
  "Выравнивание": ["Alignment", "Ausrichtung", "Alignement", "Alineación", "Allineamento", "Alinhamento", "Вирівнювання", "Wyrównanie", "Hizalama", "对齐方式", "配置", "맞춤", "محاذاة"],
  "Параметры стиля": ["Style Options", "Tabellenformatoptionen", "Options de style", "Opciones de estilo", "Opzioni stile", "Opções de estilo", "Параметри стилю", "Opcje stylu", "Stil Seçenekleri", "样式选项", "スタイル オプション", "스타일 옵션", "خيارات النمط"],
  "Стили и границы": ["Styles & Borders", "Formatvorlagen & Rahmen", "Styles et bordures", "Estilos y bordes", "Stili e bordi", "Estilos e bordas", "Стилі і межі", "Style i obramowania", "Stil ve Kenarlıklar", "样式和边框", "スタイルと罫線", "스타일 및 테두리", "الأنماط والحدود"],
  "Стили рисунков": ["Picture Styles", "Bildformatvorlagen", "Styles d'image", "Estilos de imagen", "Stili immagine", "Estilos de imagem", "Стилі зображень", "Style obrazów", "Resim Stilleri", "图片样式", "図のスタイル", "그림 스타일", "أنماط الصورة"],
  "Цветокоррекция": ["Adjust", "Anpassen", "Ajuster", "Ajustar", "Regola", "Ajustar", "Кольорокорекція", "Dopasuj", "Ayarla", "调整", "調整", "조정", "تعديل"],
  "Размер": ["Size", "Größe", "Taille", "Tamaño", "Dimensioni", "Tamanho", "Розмір", "Rozmiar", "Boyut", "大小", "サイズ", "크기", "الحجم"],
  "Положение": ["Arrange", "Anordnen", "Organiser", "Organizar", "Disponi", "Organizar", "Положення", "Rozmieść", "Yerleştir", "排列", "配置", "정렬", "ترتيب"],
  "Формат": ["Format", "Format", "Format", "Formato", "Formato", "Formato", "Формат", "Format", "Biçim", "格式", "書式", "서식", "تنسيق"],
  "Параметры": ["Options", "Optionen", "Options", "Opciones", "Opzioni", "Opções", "Параметри", "Opcje", "Seçenekler", "选项", "オプション", "옵션", "خيارات"],
  "Очистка": ["Clear", "Löschen", "Effacer", "Borrar", "Cancella", "Limpar", "Очищення", "Wyczyść", "Temizle", "清除", "クリア", "지우기", "مسح"],
  "Закрыть": ["Close", "Schließen", "Fermer", "Cerrar", "Chiudi", "Fechar", "Закрити", "Zamknij", "Kapat", "关闭", "閉じる", "닫기", "إغلاق"],

  // Ribbon buttons & common menu items
  "Таблица": ["Table", "Tabelle", "Tableau", "Tabla", "Tabella", "Tabela", "Таблиця", "Tabela", "Tablo", "表格", "表", "표", "جدول"],
  "Рисунки": ["Pictures", "Bilder", "Images", "Imágenes", "Immagini", "Imagens", "Зображення", "Obrazy", "Resimler", "图片", "画像", "그림", "صور"],
  "Фигуры": ["Shapes", "Formen", "Formes", "Formas", "Forme", "Formas", "Фігури", "Kształty", "Şekiller", "形状", "図形", "도형", "أشكال"],
  "Диаграмма": ["Chart", "Diagramm", "Graphique", "Gráfico", "Grafico", "Gráfico", "Діаграма", "Wykres", "Grafik", "图表", "グラフ", "차트", "مخطط"],
  "Значки": ["Icons", "Piktogramme", "Icônes", "Iconos", "Icone", "Ícones", "Значки", "Ikony", "Simgeler", "图标", "アイコン", "아이콘", "أيقونات"],
  "Рисовать": ["Draw", "Zeichnen", "Dessiner", "Dibujar", "Disegna", "Desenhar", "Малювати", "Rysuj", "Çiz", "绘图", "描画", "그리기", "رسم"],
  "Ссылка": ["Link", "Link", "Lien", "Vínculo", "Collegamento", "Link", "Посилання", "Link", "Bağlantı", "链接", "リンク", "링크", "رابط"],
  "Уравнение": ["Equation", "Formel", "Équation", "Ecuación", "Equazione", "Equação", "Рівняння", "Równanie", "Denklem", "公式", "数式", "수식", "معادلة"],
  "Символ": ["Symbol", "Symbol", "Symbole", "Símbolo", "Simbolo", "Símbolo", "Символ", "Symbol", "Simge", "符号", "記号", "기호", "رمز"],
  "Буквица": ["Drop Cap", "Initiale", "Lettrine", "Letra capital", "Capolettera", "Capitular", "Буквиця", "Inicjał", "Başlangıç Büyük Harfi", "首字下沉", "ドロップ キャップ", "단락 첫 문자", "إسقاط الأحرف"],
  "Поля": ["Margins", "Seitenränder", "Marges", "Márgenes", "Margini", "Margens", "Поля", "Marginesy", "Kenar Boşlukları", "页边距", "余白", "여백", "الهوامش"],
  "Ориентация": ["Orientation", "Ausrichtung", "Orientation", "Orientación", "Orientamento", "Orientação", "Орієнтація", "Orientacja", "Yönlendirme", "纸张方向", "印刷の向き", "용지 방향", "الاتجاه"],
  "Колонки": ["Columns", "Spalten", "Colonnes", "Columnas", "Colonne", "Colunas", "Колонки", "Kolumny", "Sütunlar", "分栏", "段組み", "단", "أعمدة"],
  "Разрывы": ["Breaks", "Umbrüche", "Sauts", "Saltos", "Interruzioni", "Quebras", "Розриви", "Podziały", "Kesmeler", "分隔符", "区切り", "나누기", "فواصل"],
  "Подложка": ["Watermark", "Wasserzeichen", "Filigrane", "Marca de agua", "Filigrana", "Marca d'água", "Водяний знак", "Znak wodny", "Filigran", "水印", "透かし", "워터마크", "علامة مائية"],
  "Цвета": ["Colors", "Farben", "Couleurs", "Colores", "Colori", "Cores", "Кольори", "Kolory", "Renkler", "颜色", "配色", "색", "ألوان"],
  "Шрифты": ["Fonts", "Schriftarten", "Polices", "Fuentes", "Tipi di carattere", "Fontes", "Шрифти", "Czcionki", "Yazı Tipleri", "字体", "フォント", "글꼴", "خطوط"],
  "Эффекты": ["Effects", "Effekte", "Effets", "Efectos", "Effetti", "Efeitos", "Ефекти", "Efekty", "Efektler", "效果", "効果", "효과", "تأثيرات"],
  "Конверты": ["Envelopes", "Umschläge", "Enveloppes", "Sobres", "Buste", "Envelopes", "Конверти", "Koperty", "Zarflar", "信封", "封筒", "봉투", "مغلفات"],
  "Наклейки": ["Labels", "Etiketten", "Étiquettes", "Etiquetas", "Etichette", "Etiquetas", "Наклейки", "Etykiety", "Etiketler", "标签", "ラベル", "레이블", "تسميات"],
  "Макросы": ["Macros", "Makros", "Macros", "Macros", "Macro", "Macros", "Макроси", "Makra", "Makrolar", "宏", "マクロ", "매크로", "وحدات الماكرو"],
  "Надстройки": ["Add-ins", "Add-Ins", "Compléments", "Complementos", "Componenti", "Suplementos", "Надбудови", "Dodatki", "Eklentiler", "加载项", "アドイン", "추가 기능", "وظائف إضافية"],
  "Безопасность": ["Security", "Sicherheit", "Sécurité", "Seguridad", "Sicurezza", "Segurança", "Безпека", "Zabezpieczenia", "Güvenlik", "安全", "セキュリティ", "보안", "الأمان"],
  "Флажок": ["Check Box", "Kontrollkästchen", "Case à cocher", "Casilla", "Casella", "Caixa", "Прапорець", "Pole wyboru", "Onay Kutusu", "复选框", "チェック ボックス", "확인란", "خانة اختيار"],
  "Режим конструктора": ["Design Mode", "Entwurfsmodus", "Mode Création", "Modo Diseño", "Modalità progettazione", "Modo Design", "Режим конструктора", "Tryb projektowania", "Tasarım Modu", "设计模式", "デザイン モード", "디자인 모드", "وضع التصميم"],
  "Свойства элемента": ["Properties", "Eigenschaften", "Propriétés", "Propiedades", "Proprietà", "Propriedades", "Властивості", "Właściwości", "Özellikler", "属性", "プロパティ", "속성", "خصائص"],
  "Организатор": ["Organizer", "Organisieren", "Organiser", "Organizador", "Gestione", "Organizador", "Організатор", "Organizator", "Düzenleyici", "管理器", "構成", "구성 도우미", "المنظم"],
  "Структура": ["Outline", "Gliederung", "Plan", "Esquema", "Struttura", "Estrutura", "Структура", "Konspekt", "Anahat", "大纲", "アウトライン", "개요", "مخطط تفصيلي"],
  "Черновик": ["Draft", "Entwurf", "Brouillon", "Borrador", "Bozza", "Rascunho", "Чернетка", "Wersja robocza", "Taslak", "草稿", "下書き", "초안", "مسودة"],
  "Диалог": ["Dialog", "Dialog", "Dialogue", "Diálogo", "Finestra", "Diálogo", "Діалог", "Okno", "İletişim", "对话框", "ダイアログ", "대화 상자", "حوار"],
  "Сноски": ["Footnotes", "Fußnoten", "Notes", "Notas al pie", "Note", "Notas de rodapé", "Виноски", "Przypisy", "Dipnotlar", "脚注", "脚注", "각주", "حواشٍ"],
  "Разделить окно": ["Split", "Teilen", "Fractionner", "Dividir", "Dividi", "Dividir", "Розділити", "Podziel", "Böl", "拆分", "分割", "나누기", "تقسيم"],
  "Рядом (сравнение)": ["Side by Side", "Nebeneinander", "Côte à côte", "En paralelo", "Affiancato", "Lado a lado", "Поруч", "Obok siebie", "Yan Yana", "并排查看", "並べて表示", "나란히 보기", "جنبًا إلى جنب"],
  "Синхр. прокрутка": ["Sync Scroll", "Synchr. Bildlauf", "Défil. synchrone", "Desplaz. sinc.", "Scorr. sincrono", "Rolagem sinc.", "Синхр. прокручування", "Przewijanie synchr.", "Eşz. Kaydırma", "同步滚动", "同期スクロール", "동기 스크롤", "تمرير متزامن"],
  "Предыдущее": ["Previous", "Vorherige", "Précédent", "Anterior", "Precedente", "Anterior", "Попереднє", "Poprzedni", "Önceki", "上一处", "前へ", "이전", "السابق"],
  "Следующее": ["Next", "Nächste", "Suivant", "Siguiente", "Successivo", "Próximo", "Наступне", "Następny", "Sonraki", "下一处", "次へ", "다음", "التالي"],
  "Удалить": ["Delete", "Löschen", "Supprimer", "Eliminar", "Elimina", "Excluir", "Видалити", "Usuń", "Sil", "删除", "削除", "삭제", "حذف"],
  "Принять": ["Accept", "Annehmen", "Accepter", "Aceptar", "Accetta", "Aceitar", "Прийняти", "Zaakceptuj", "Kabul Et", "接受", "承諾", "적용", "قبول"],
  "Отклонить": ["Reject", "Ablehnen", "Refuser", "Rechazar", "Rifiuta", "Rejeitar", "Відхилити", "Odrzuć", "Reddet", "拒绝", "元に戻す", "거부", "رفض"],
  "Назад": ["Previous", "Zurück", "Précédent", "Anterior", "Indietro", "Anterior", "Назад", "Wstecz", "Geri", "上一步", "戻る", "이전", "السابق"],
  "Далее": ["Next", "Weiter", "Suivant", "Siguiente", "Avanti", "Avançar", "Далі", "Dalej", "İleri", "下一步", "次へ", "다음", "التالي"],
  "Строка выше": ["Insert Above", "Darüber einfügen", "Insérer au-dessus", "Insertar arriba", "Inserisci sopra", "Inserir acima", "Рядок вище", "Wstaw powyżej", "Üste Ekle", "在上方插入", "上に挿入", "위에 삽입", "إدراج لأعلى"],
  "Строка ниже": ["Insert Below", "Darunter einfügen", "Insérer en dessous", "Insertar debajo", "Inserisci sotto", "Inserir abaixo", "Рядок нижче", "Wstaw poniżej", "Alta Ekle", "在下方插入", "下に挿入", "아래에 삽입", "إدراج لأسفل"],
  "Удалить строку": ["Delete Row", "Zeile löschen", "Supprimer la ligne", "Eliminar fila", "Elimina riga", "Excluir linha", "Видалити рядок", "Usuń wiersz", "Satırı Sil", "删除行", "行の削除", "행 삭제", "حذف صف"],
  "Столбец слева": ["Insert Left", "Links einfügen", "Insérer à gauche", "Insertar izquierda", "Inserisci a sinistra", "Inserir à esquerda", "Стовпець зліва", "Wstaw z lewej", "Sola Ekle", "在左侧插入", "左に挿入", "왼쪽에 삽입", "إدراج لليسار"],
  "Столбец справа": ["Insert Right", "Rechts einfügen", "Insérer à droite", "Insertar derecha", "Inserisci a destra", "Inserir à direita", "Стовпець справа", "Wstaw z prawej", "Sağa Ekle", "在右侧插入", "右に挿入", "오른쪽에 삽입", "إدراج لليمين"],
  "Удалить столбец": ["Delete Column", "Spalte löschen", "Supprimer colonne", "Eliminar columna", "Elimina colonna", "Excluir coluna", "Видалити стовпець", "Usuń kolumnę", "Sütunu Sil", "删除列", "列の削除", "열 삭제", "حذف عمود"],
  "Объединить ячейки": ["Merge Cells", "Zellen verbinden", "Fusionner cellules", "Combinar celdas", "Unisci celle", "Mesclar células", "Об'єднати клітинки", "Scal komórki", "Hücreleri Birleştir", "合并单元格", "セルの結合", "셀 병합", "دمج الخلايا"],
  "Разделить ячейку": ["Split Cell", "Zelle teilen", "Fractionner cellule", "Dividir celda", "Dividi cella", "Dividir célula", "Розділити клітинку", "Podziel komórkę", "Hücreyi Böl", "拆分单元格", "セルの分割", "셀 분할", "تقسيم خلية"],
  "Разделить таблицу": ["Split Table", "Tabelle teilen", "Fractionner tableau", "Dividir tabla", "Dividi tabella", "Dividir tabela", "Розділити таблицю", "Podziel tabelę", "Tabloyu Böl", "拆分表格", "表の分割", "표 분할", "تقسيم الجدول"],
  "Строка заголовка": ["Header Row", "Überschrift", "Ligne d'en-tête", "Fila de encabezado", "Riga intestazione", "Linha de cabeçalho", "Рядок заголовка", "Wiersz nagłówka", "Üstbilgi Satırı", "标题行", "見出し行", "머리글 행", "صف الرأس"],
  "Не разрывать строку": ["Keep Together", "Nicht trennen", "Insécable", "No dividir", "Non dividere", "Não quebrar", "Не розривати", "Nie dziel wiersza", "Satırı Bölme", "跨页不断行", "改ページしない", "행 나누기 안 함", "عدم تقسيم الصف"],
  "Свойства таблицы…": ["Table Properties…", "Tabelleneigenschaften…", "Propriétés tableau…", "Propiedades tabla…", "Proprietà tabella…", "Propriedades…", "Властивості таблиці…", "Właściwości tabeli…", "Tablo Özellikleri…", "表格属性…", "表のプロパティ…", "표 속성…", "خصائص الجدول…"],
  "Сортировка…": ["Sort…", "Sortieren…", "Trier…", "Ordenar…", "Ordina…", "Classificar…", "Сортування…", "Sortuj…", "Sırala…", "排序…", "並べ替え…", "정렬…", "فرز…"],
  "В текст / из текста…": ["Convert…", "Konvertieren…", "Convertir…", "Convertir…", "Converti…", "Converter…", "У текст / з тексту…", "Konwertuj…", "Dönüştür…", "转换…", "変換…", "변환…", "تحويل…"],
  "Формула…": ["Formula…", "Formel…", "Formule…", "Fórmula…", "Formula…", "Fórmula…", "Формула…", "Formuła…", "Formül…", "公式…", "計算式…", "수식…", "صيغة…"],
  "Границы": ["Borders", "Rahmen", "Bordures", "Bordes", "Bordi", "Bordas", "Межі", "Obramowania", "Kenarlıklar", "边框", "罫線", "테두리", "حدود"],
  "По центру": ["Center", "Zentriert", "Centré", "Centrar", "Centro", "Centralizar", "По центру", "Wyśrodkuj", "Ortala", "居中", "中央揃え", "가운데", "توسيط"],
  "Подпись": ["Caption", "Beschriftung", "Légende", "Título", "Didascalia", "Legenda", "Підпис", "Podpis", "Resim Yazısı", "题注", "図表番号", "캡션", "تسمية"],
  "Граница": ["Border", "Rahmen", "Bordure", "Borde", "Bordo", "Borda", "Межа", "Obramowanie", "Kenarlık", "边框", "枠線", "테두리", "إطار"],
  "Повернуть": ["Rotate", "Drehen", "Pivoter", "Girar", "Ruota", "Girar", "Повернути", "Obróć", "Döndür", "旋转", "回転", "회전", "تدوير"],
  "Параметры оглавления…": ["TOC Options…", "Verzeichnisoptionen…", "Options de table…", "Opciones de tabla…", "Opzioni sommario…", "Opções do sumário…", "Параметри змісту…", "Opcje spisu…", "İçindekiler Seçenekleri…", "目录选项…", "目次オプション…", "목차 옵션…", "خيارات الجدول…"],
  "Обновить все поля (F9)": ["Update Fields (F9)", "Felder aktualisieren (F9)", "Mettre à jour (F9)", "Actualizar campos (F9)", "Aggiorna campi (F9)", "Atualizar campos (F9)", "Оновити всі поля (F9)", "Aktualizuj pola (F9)", "Alanları Güncelle (F9)", "更新域 (F9)", "フィールド更新 (F9)", "필드 업데이트 (F9)", "تحديث الحقول (F9)"],
  "Удалить оглавление": ["Remove TOC", "Verzeichnis entfernen", "Supprimer table", "Quitar tabla", "Rimuovi sommario", "Remover sumário", "Видалити зміст", "Usuń spis", "İçindekileri Kaldır", "删除目录", "目次の削除", "목차 삭제", "إزالة الجدول"],
  "Вставить концевую сноску": ["Insert Endnote", "Endnote einfügen", "Insérer note de fin", "Insertar nota al final", "Nota di chiusura", "Nota de fim", "Кінцева виноска", "Przypis końcowy", "Sonnot Ekle", "插入尾注", "文末脚注の挿入", "미주 삽입", "تعليق ختامي"],
  "Параметры сносок…": ["Footnote Options…", "Fußnotenoptionen…", "Options des notes…", "Opciones de notas…", "Opzioni note…", "Opções de notas…", "Параметри виносок…", "Opcje przypisów…", "Dipnot Seçenekleri…", "脚注选项…", "脚注オプション…", "각주 옵션…", "خيارات الحواشي…"],
  "Перейти к сноскам": ["Next Footnote", "Nächste Fußnote", "Note suivante", "Siguiente nota", "Nota successiva", "Próxima nota", "До виносок", "Następny przypis", "Dipnota Git", "下一条脚注", "次の脚注", "다음 각주", "الحاشية التالية"],
  "Закладки…": ["Bookmarks…", "Textmarken…", "Signets…", "Marcadores…", "Segnalibri…", "Indicadores…", "Закладки…", "Zakładki…", "Yer İmleri…", "书签…", "ブックマーク…", "책갈피…", "إشارات مرجعية…"],
  "Вставить поле…": ["Insert Field…", "Feld einfügen…", "Insérer un champ…", "Insertar campo…", "Inserisci campo…", "Inserir campo…", "Вставити поле…", "Wstaw pole…", "Alan Ekle…", "插入域…", "フィールド挿入…", "필드 삽입…", "إدراج حقل…"],
  "Указатель (XE / INDEX)…": ["Index (XE / INDEX)…", "Index (XE / INDEX)…", "Index (XE / INDEX)…", "Índice (XE / INDEX)…", "Indice (XE / INDEX)…", "Índice (XE / INDEX)…", "Покажчик (XE / INDEX)…", "Indeks (XE / INDEX)…", "Dizin (XE / INDEX)…", "索引 (XE / INDEX)…", "索引 (XE / INDEX)…", "색인 (XE / INDEX)…", "فهرس (XE / INDEX)…"],
  "Таблица ссылок (TA / TOA)…": ["Table of Authorities…", "Rechtsquellen…", "Table de références…", "Tabla de autoridades…", "Tabella riferimenti…", "Tabela de autoridades…", "Таблиця посилань…", "Spis źródeł…", "Kaynakça Tablosu…", "引文目录…", "引用一覧…", "인용 목록…", "جدول المراجع…"],
  "Вставить номер страницы": ["Page Number", "Seitenzahl", "Numéro de page", "Número de página", "Numero pagina", "Número da página", "Номер сторінки", "Numer strony", "Sayfa Numarası", "页码", "ページ番号", "페이지 번호", "رقم الصفحة"],
  "Вставить число страниц": ["Page Count", "Seitenzahl gesamt", "Nombre de pages", "Total de páginas", "Numero di pagine", "Total de páginas", "Кількість сторінок", "Liczba stron", "Sayfa Sayısı", "总页数", "総ページ数", "총 페이지 수", "عدد الصفحات"],
  "Вставить дату": ["Date", "Datum", "Date", "Fecha", "Data", "Data", "Дата", "Data", "Tarih", "日期", "日付", "날짜", "التاريخ"],
  "Очистить верхний": ["Clear Header", "Kopfzeile leeren", "Effacer en-tête", "Borrar encabezado", "Svuota intestazione", "Limpar cabeçalho", "Очистити верхній", "Wyczyść nagłówek", "Üst Bilgiyi Temizle", "清除页眉", "ヘッダー消去", "머리글 지우기", "مسح الرأس"],
  "Очистить нижний": ["Clear Footer", "Fußzeile leeren", "Effacer pied", "Borrar pie", "Svuota piè", "Limpar rodapé", "Очистити нижній", "Wyczyść stopkę", "Alt Bilgiyi Temizle", "清除页脚", "フッター消去", "바닥글 지우기", "مسح التذييل"],
  "Параметры группы": ["Group options", "Gruppenoptionen", "Options du groupe", "Opciones del grupo", "Opzioni gruppo", "Opções do grupo", "Параметри групи", "Opcje grupy", "Grup seçenekleri", "组选项", "グループ設定", "그룹 옵션", "خيارات المجموعة"],
  "Больше параметров": ["More options", "Weitere Optionen", "Plus d'options", "Más opciones", "Altre opzioni", "Mais opções", "Більше параметрів", "Więcej opcji", "Daha fazla seçenek", "更多选项", "その他のオプション", "옵션 더 보기", "المزيد من الخيارات"],
};

const ALL_PHRASES: Record<string, P13> = {
  ...PHRASES,
  ...EXTRA_PHRASES,
  ...PACK_CORE,
  ...PACK_PANES,
  ...PACK_RIBBON,
  ...PACK_AUDIT,
};

const normKey = (s: string): string => s.replace(/\s+/g, " ").replace(/-\s+/g, "-").trim();

const NORM_PHRASES = new Map<string, P13>();
for (const [k, v] of Object.entries(ALL_PHRASES)) {
  const nk = normKey(k);
  if (nk && !NORM_PHRASES.has(nk)) NORM_PHRASES.set(nk, v);
}

/** Non-silent missing-key tracker for automated i18n audits and QA diagnostics. */
let auditMode = false;
const missingKeys = new Map<string, { lang: UiLang; key: string }>();

export function setI18nAuditMode(on: boolean): void {
  auditMode = on;
}

export function getMissingI18nKeys(): Array<{ lang: UiLang; key: string }> {
  return Array.from(missingKeys.values());
}

export function clearMissingI18nKeys(): void {
  missingKeys.clear();
}

export function recordMissingI18nKey(lang: UiLang, key: string): void {
  if (!auditMode || lang === "ru") return;
  const id = `${lang}\0${key}`;
  if (!missingKeys.has(id)) missingKeys.set(id, { lang, key });
}

export function getPhrasePackStats(): { totalKeys: number; normalizedKeys: number } {
  return { totalKeys: Object.keys(ALL_PHRASES).length, normalizedKeys: NORM_PHRASES.size };
}

function pick(key: string, idx: number): string | undefined {
  const row = ALL_PHRASES[key] ?? NORM_PHRASES.get(normKey(key));
  return row ? (row[idx] ?? row[0]) : undefined;
}

const CYR_CHECK = /[А-Яа-яЁё]/;
const T13 = (arr: readonly string[], idx: number): string => arr[idx] ?? arr[0];

function translateDynamic(s: string, idx: number): string | undefined {
  let m: RegExpMatchArray | null;

  // Page X of Y / Page X
  if ((m = s.match(/^Страница\s+(\d+)\s+из\s+(\d+)$/i))) {
    const p = pick("Страница", idx) ?? "Page";
    const of = T13(["of", "von", "sur", "de", "di", "de", "з", "z", "/", "/", "/", "/", "من"], idx);
    return `${p} ${m[1]} ${of} ${m[2]}`;
  }
  if ((m = s.match(/^Страница\s+(\d+)$/i))) {
    return `${pick("Страница", idx) ?? "Page"} ${m[1]}`;
  }
  if ((m = s.match(/^Стр\.\s*(\d+)$/i))) {
    return `${T13(["P.", "S.", "P.", "P.", "P.", "P.", "Стор.", "Str.", "S.", "页", "P.", "p.", "ص"], idx)} ${m[1]}`;
  }

  // Found / Replaced / Words counts
  if ((m = s.match(/^Найдено:\s*(\d+)$/))) {
    return `${pick("Найдено", idx) ?? T13(["Found", "Gefunden", "Trouvé", "Encontrado", "Trovati", "Encontrados", "Знайдено", "Znaleziono", "Bulunan", "已找到", "一致", "찾음", "النتائج"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^Заменено:\s*(\d+)$/))) {
    return `${T13(["Replaced", "Ersetzt", "Remplacé", "Reemplazado", "Sostituiti", "Substituídos", "Замінено", "Zamieniono", "Değiştirilen", "已替换", "置換済み", "바꿈", "تم الاستبدال"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^слов:\s*(\d+)$/i))) {
    return `${(pick("Слов", idx) ?? "words").toLowerCase()}: ${m[1]}`;
  }

  // Unsaved changes prompt
  if ((m = s.match(/^Сохранить изменения в документе «(.+)»\?$/))) {
    return T13([
      `Save changes to "${m[1]}"?`,
      `Änderungen in „${m[1]}“ speichern?`,
      `Enregistrer les modifications dans « ${m[1]} » ?`,
      `¿Guardar cambios en «${m[1]}»?`,
      `Salvare le modifiche in «${m[1]}»?`,
      `Salvar alterações em «${m[1]}»?`,
      `Зберегти зміни у документі «${m[1]}»?`,
      `Zapisać zmiany w dokumencie „${m[1]}”?`,
      `"${m[1]}" içindeki değişiklikler kaydedilsin mi?`,
      `是否保存对“${m[1]}”的更改？`,
      `「${m[1]}」への変更を保存しますか？`,
      `"${m[1]}"의 변경 내용을 저장하시겠습니까?`,
      `هل تريد حفظ التغييرات في «${m[1]}»؟`,
    ], idx);
  }

  // Mail merge preview
  if ((m = s.match(/^Предпросмотр слияния\s+[—-]\s+запись\s+(\d+)\s+из\s+(\d+)$/))) {
    return T13([
      `Mail Merge Preview — Record ${m[1]} of ${m[2]}`,
      `Seriendruck-Vorschau — Datensatz ${m[1]} von ${m[2]}`,
      `Aperçu du publipostage — enregistrement ${m[1]} sur ${m[2]}`,
      `Vista previa — registro ${m[1]} de ${m[2]}`,
      `Anteprima stampa unione — record ${m[1]} di ${m[2]}`,
      `Visualização — registro ${m[1]} de ${m[2]}`,
      `Попередній перегляд злиття — запис ${m[1]} з ${m[2]}`,
      `Podgląd korespondencji — rekord ${m[1]} z ${m[2]}`,
      `Adres Mektup Önizleme — kayıt ${m[1]} / ${m[2]}`,
      `邮件合并预览 — 第 ${m[1]} / ${m[2]} 条记录`,
      `差し込み印刷プレビュー — ${m[1]} / ${m[2]} 件目`,
      `편지 병합 미리 보기 — ${m[1]} / ${m[2]}`,
      `معاينة دمج المراسلات — السجل ${m[1]} من ${m[2]}`,
    ], idx);
  }

  // Version history / Compare / Assigned / Protected View / Restriction
  if ((m = s.match(/^Журнал версий\s+[—-]\s+(.+)$/))) {
    return `${pick("Журнал версий", idx) ?? "Version History"} — ${m[1]}`;
  }
  if ((m = s.match(/^Сравнение:\s+(.+)$/))) {
    return `${T13(["Compare", "Vergleich", "Comparaison", "Comparación", "Confronto", "Comparação", "Порівняння", "Porównanie", "Karşılaştırma", "比较", "比較", "비교", "مقارنة"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^Назначено:\s*@(.+)$/))) {
    return `${T13(["Assigned to", "Zugewiesen an", "Attribué à", "Asignado a", "Assegnato a", "Atribuído a", "Призначено", "Przypisano do", "Atandı", "已分配给", "担当者", "담당자", "مُعين لـ"], idx)}: @${m[1]}`;
  }
  if ((m = s.match(/^Защищённый просмотр:\s*(.+)$/))) {
    const r = translateSingle(m[1], idx);
    return `${T13(["Protected View", "Geschützte Ansicht", "Mode protégé", "Vista protegida", "Visualizzazione protetta", "Modo de Exibição Protegido", "Захищений перегляд", "Widok chroniony", "Korumalı Görünüm", "受保护的视图", "保護ビュー", "제한된 보기", "طريقة العرض المحمية"], idx)}: ${r}`;
  }
  if ((m = s.match(/^Ограничение редактирования:\s*(.+?)\.?$/))) {
    const r = translateSingle(m[1], idx);
    return `${T13(["Editing restricted", "Bearbeitung eingeschränkt", "Modification restreinte", "Edición restringida", "Modifica limitata", "Edição restrita", "Обмеження редагування", "Edycja ograniczona", "Düzenleme kısıtlı", "编辑受限", "編集が制限されています", "편집 제한됨", "التحرير مقيد"], idx)}: ${r}.`;
  }

  // Ruler & margins
  if ((m = s.match(/^Верхнее\s+([\d.,]+)\s*см\s*·\s*Нижнее\s+([\d.,]+)\s*см\s*·\s*Левое\s+([\d.,]+)\s*см\s*·\s*Правое\s+([\d.,]+)\s*см$/))) {
    const cm = pick("см", idx) ?? "cm";
    const labels = [
      ["Top", "Bottom", "Left", "Right"],
      ["Oben", "Unten", "Links", "Rechts"],
      ["Haut", "Bas", "Gauche", "Droite"],
      ["Sup.", "Inf.", "Izq.", "Der."],
      ["Sup.", "Inf.", "Sin.", "Des."],
      ["Sup.", "Inf.", "Esq.", "Dir."],
      ["Верхнє", "Нижнє", "Ліве", "Праве"],
      ["Górny", "Dolny", "Lewy", "Prawy"],
      ["Üst", "Alt", "Sol", "Sağ"],
      ["上", "下", "左", "右"],
      ["上", "下", "左", "右"],
      ["위쪽", "아래쪽", "왼쪽", "오른쪽"],
      ["أعلى", "أسفل", "يسار", "يمين"],
    ][idx] ?? ["Top", "Bottom", "Left", "Right"];
    return `${labels[0]} ${m[1]} ${cm} · ${labels[1]} ${m[2]} ${cm} · ${labels[2]} ${m[3]} ${cm} · ${labels[3]} ${m[4]} ${cm}`;
  }
  if ((m = s.match(/^Тип табуляции:\s*(.+)$/))) {
    return `${pick("Тип табуляции", idx) ?? "Tab Stop Type"}: ${translateSingle(m[1], idx)}`;
  }
  if ((m = s.match(/^Табуляция\s+([\d.,]+)\s*см\s*\((.+)\)$/))) {
    const cm = pick("см", idx) ?? "cm";
    return `${T13(["Tab", "Tab", "Tab", "Tab", "Tab", "Tab", "Таб", "Tab", "Sekme", "制表符", "タブ", "탭", "جدولة"], idx)} ${m[1]} ${cm} (${translateSingle(m[2], idx)})`;
  }

  // Styles / SmartArt / Shapes / DOCX mode
  if ((m = s.match(/^Фигуры\s*\((\d+)\)$/))) {
    return `${pick("Фигуры", idx) ?? "Shapes"} (${m[1]})`;
  }
  if ((m = s.match(/^SmartArt:\s*фигуры\s*\((\d+)\)$/))) {
    return `SmartArt: ${pick("Фигуры", idx) ?? "Shapes"} (${m[1]})`;
  }
  if ((m = s.match(/^Фигура:\s*(.+)$/))) {
    return `${T13(["Shape", "Form", "Forme", "Forma", "Forma", "Forma", "Фігура", "Kształt", "Şekil", "形状", "図形", "도형", "شكل"], idx)}: ${translateSingle(m[1], idx)}`;
  }
  if ((m = s.match(/^Фильтр:\s*(.+)$/))) {
    return `${T13(["Filter", "Filter", "Filtre", "Filtro", "Filtro", "Filtro", "Фільтр", "Filtr", "Filtre", "滤镜", "フィルター", "필터", "مرشح"], idx)}: ${translateSingle(m[1], idx)}`;
  }
  if ((m = s.match(/^Тема:\s*(.+)$/))) {
    return `${T13(["Theme", "Design", "Thème", "Tema", "Tema", "Tema", "Тема", "Motyw", "Tema", "主题", "テーマ", "테마", "سمة"], idx)}: ${translateSingle(m[1], idx)}`;
  }
  if ((m = s.match(/^Стиль\s+(\d+)$/))) {
    return `${pick("Стиль", idx) ?? "Style"} ${m[1]}`;
  }
  if ((m = s.match(/^Кат\.\s*(\d+)$/))) {
    return `${T13(["Cat.", "Kat.", "Cat.", "Cat.", "Cat.", "Cat.", "Кат.", "Kat.", "Kat.", "类别", "分類", "범주", "فئة"], idx)} ${m[1]}`;
  }
  if ((m = s.match(/^Серия\s+(\d+)$/))) {
    return `${T13(["Series", "Reihe", "Série", "Serie", "Serie", "Série", "Серія", "Seria", "Seri", "系列", "系列", "계열", "سلسلة"], idx)} ${m[1]}`;
  }
  if ((m = s.match(/^Режим DOCX SmartArt:\s*(.+)$/))) {
    return `DOCX SmartArt: ${m[1]}`;
  }
  if ((m = s.match(/^Применён стиль «(.+)»$/))) {
    return `${T13(["Applied style", "Vorlage angewendet", "Style appliqué", "Estilo aplicado", "Stile applicato", "Estilo aplicado", "Застосовано стиль", "Zastosowano styl", "Uygulanan stil", "已应用样式", "スタイルを適用", "적용된 스타일", "النمط المطبق"], idx)} "${m[1]}"`;
  }
  if ((m = s.match(/^Стиль «(.+)» обновлён по выделению$/))) {
    return T13([
      `Style "${m[1]}" updated from selection`,
      `Vorlage „${m[1]}“ aus Auswahl aktualisiert`,
      `Style « ${m[1]} » mis à jour selon la sélection`,
      `Estilo «${m[1]}» actualizado según la selección`,
      `Stile «${m[1]}» aggiornato dalla selezione`,
      `Estilo «${m[1]}» atualizado pela seleção`,
      `Стиль «${m[1]}» оновлено за виділенням`,
      `Styl „${m[1]}” zaktualizowany na podstawie zaznaczenia`,
      `"${m[1]}" stili seçime göre güncellendi`,
      `样式“${m[1]}”已按所选内容更新`,
      `選択範囲でスタイル「${m[1]}」を更新しました`,
      `선택 내용으로 "${m[1]}" 스타일이 업데이트됨`,
      `تم تحديث النمط «${m[1]}» من التحديد`,
    ], idx);
  }
  if ((m = s.match(/^Стиль «(.+)»\s+(создан|удалён|обновлён)$/))) {
    const actMap: Record<string, string[]> = {
      "создан": ["created", "erstellt", "créé", "creado", "creato", "criado", "створено", "utworzony", "oluşturuldu", "已创建", "作成しました", "생성됨", "تم الإنشاء"],
      "удалён": ["deleted", "gelöscht", "supprimé", "eliminado", "eliminato", "excluído", "видалено", "usunięty", "silindi", "已删除", "削除しました", "삭제됨", "تم الحذف"],
      "обновлён": ["updated", "aktualisiert", "mis à jour", "actualizado", "aggiornato", "atualizado", "оновлено", "zaktualizowany", "güncellendi", "已更新", "更新しました", "업데이트됨", "تم التحديث"],
    };
    const act = actMap[m[2]]?.[idx] ?? m[2];
    return `${pick("Стиль", idx) ?? "Style"} "${m[1]}" ${act}`;
  }
  if ((m = s.match(/^Переименовано в «(.+)»$/))) {
    return `${T13(["Renamed to", "Umbenannt in", "Renommé en", "Renombrado a", "Rinominato in", "Renomeado para", "Перейменовано на", "Zmieniono nazwę na", "Yeniden adlandırıldı", "已重命名为", "名前を変更:", "이름 변경:", "أُعيدت التسمية إلى"], idx)} "${m[1]}"`;
  }

  // Bookmarks, Templates, Series/Category removal, Media labels, External translation
  if ((m = s.match(/^Удалить закладку «(.+)»$/))) {
    return `${T13(["Delete bookmark", "Textmarke löschen", "Supprimer le signet", "Eliminar marcador", "Elimina segnalibro", "Excluir indicador", "Видалити закладку", "Usuń zakładkę", "Yer imini sil", "删除书签", "ブックマークを削除", "책갈피 삭제", "حذف الإشارة المرجعية"], idx)} "${m[1]}"`;
  }
  if ((m = s.match(/^Удалить закладку\s+(.+)$/))) {
    return `${T13(["Delete bookmark", "Textmarke löschen", "Supprimer le signet", "Eliminar marcador", "Elimina segnalibro", "Excluir indicador", "Видалити закладку", "Usuń zakładkę", "Yer imini sil", "删除书签", "ブックマークを削除", "책갈피 삭제", "حذف الإشارة المرجعية"], idx)} ${m[1]}`;
  }
  if ((m = s.match(/^Удалить серию\s+(.+)$/))) {
    return `${T13(["Delete series", "Reihe löschen", "Supprimer la série", "Eliminar serie", "Elimina serie", "Excluir série", "Видалити серію", "Usuń serię", "Seriyi sil", "删除系列", "系列を削除", "계열 삭제", "حذف السلسلة"], idx)} ${m[1]}`;
  }
  if ((m = s.match(/^Удалить категорию\s+(.+)$/))) {
    return `${T13(["Delete category", "Kategorie löschen", "Supprimer la catégorie", "Eliminar categoría", "Elimina categoria", "Excluir categoria", "Видалити категорію", "Usuń kategorię", "Kategoriyi sil", "删除类别", "カテゴリーを削除", "범주 삭제", "حذف الفئة"], idx)} ${m[1]}`;
  }
  if ((m = s.match(/^Создан документ по шаблону «(.+)»$/))) {
    return `${T13(["Created document from template", "Dokument aus Vorlage erstellt", "Document créé depuis le modèle", "Documento creado desde plantilla", "Documento creato dal modello", "Documento criado do modelo", "Створено документ за шаблоном", "Utworzono dokument z szablonu", "Şablondan belge oluşturuldu", "已根据模板创建文档", "テンプレートから文書を作成しました", "서식 파일로 문서 생성됨", "تم إنشاء مستند من القالب"], idx)} "${m[1]}"`;
  }
  if ((m = s.match(/^Шаблон «(.+)» сохранён$/))) {
    return `${T13(["Template saved", "Vorlage gespeichert", "Modèle enregistré", "Plantilla guardada", "Modello salvato", "Modelo salvo", "Шаблон збережено", "Szablon zapisany", "Şablon kaydedildi", "模板已保存", "テンプレートを保存しました", "서식 파일 저장됨", "تم حفظ القالب"], idx)}: "${m[1]}"`;
  }
  if ((m = s.match(/^Видео (YouTube|Vimeo) \(([^)]+)\)$/))) {
    return `${pick("Видео", idx) ?? "Video"} ${m[1]} (${m[2]})`;
  }
  if ((m = s.match(/^(Видео|Аудио):\s*(.+?)\s*\(([\d.,]+)\s*МБ\)$/))) {
    const media = pick(m[1], idx) ?? (m[1] === "Видео" ? "Video" : "Audio");
    const mb = T13(["MB", "MB", "Mo", "MB", "MB", "MB", "МБ", "MB", "MB", "MB", "MB", "MB", "ميجابايت"], idx);
    return `${media}: ${m[2]} (${m[3]} ${mb})`;
  }
  if ((m = s.match(/^Добавлена метка медиафайла «(.+)»\.\s*В DOCX сохраняется как текстовая ссылка-заполнитель\.$/))) {
    return T13([
      `Media placeholder "${m[1]}" added. Saved in DOCX as a text link placeholder.`,
      `Medien-Platzhalter „${m[1]}“ eingefügt. Wird in DOCX als Link-Platzhalter gespeichert.`,
      `Espace réservé média « ${m[1]} » ajouté. Enregistré en DOCX comme lien texte.`,
      `Marcador multimedia «${m[1]}» añadido. Se guarda en DOCX como enlace de texto.`,
      `Segnaposto multimediale «${m[1]}» aggiunto. Salvato in DOCX come link di testo.`,
      `Marcador de mídia «${m[1]}» adicionado. Salvo no DOCX como link de texto.`,
      `Додано мітку медіафайлу «${m[1]}». У DOCX зберігається як текстове посилання-заповнювач.`,
      `Dodano znacznik multimediów „${m[1]}”. Zapisywany w DOCX jako link tekstowy.`,
      `"${m[1]}" medya yer tutucusu eklendi. DOCX içinde metin bağlantısı olarak kaydedilir.`,
      `已添加媒体占位符“${m[1]}”。在 DOCX 中将保存为文本链接占位符。`,
      `メディア プレースホルダー「${m[1]}」を追加しました。DOCX ではテキスト リンクとして保存されます。`,
      `미디어 자리 표시자 "${m[1]}" 추가됨. DOCX에 텍스트 링크로 저장됩니다.`,
      `تمت إضافة عنصر نائب للوسائط «${m[1]}». يُحفظ في DOCX كرابط نصي.`,
    ], idx);
  }
  if ((m = s.match(/^(Выделенный фрагмент|Текст)\s*\((\d+)\s*симв\.\)\s*будет передан во внешнюю службу\s+(\S+)\.\s*Продолжить\?$/))) {
    return T13([
      `Selected text (${m[2]} chars) will be sent to external service ${m[3]}. Continue?`,
      `Text (${m[2]} Zeichen) wird an den externen Dienst ${m[3]} gesendet. Fortfahren?`,
      `Le texte (${m[2]} car.) sera envoyé au service externe ${m[3]}. Continuer ?`,
      `El texto (${m[2]} car.) se enviará al servicio externo ${m[3]}. ¿Continuar?`,
      `Il testo (${m[2]} car.) verrà inviato al servizio esterno ${m[3]}. Continuare?`,
      `O texto (${m[2]} car.) será enviado ao serviço externo ${m[3]}. Continuar?`,
      `Текст (${m[2]} симв.) буде передано до зовнішньої служби ${m[3]}. Продовжити?`,
      `Tekst (${m[2]} zn.) zostanie wysłany do usługi zewnętrznej ${m[3]}. Kontynuować?`,
      `Metin (${m[2]} kar.) harici ${m[3]} hizmetine gönderilecek. Devam edilsin mi?`,
      `文本（${m[2]} 个字符）将发送至外部服务 ${m[3]}。是否继续？`,
      `テキスト（${m[2]} 文字）を外部サービス ${m[3]} に送信します。続行しますか？`,
      `텍스트(${m[2]}자)가 외부 서비스 ${m[3]}(으)로 전송됩니다. 계속하시겠습니까?`,
      `سيُرسل النص (${m[2]} حرفًا) إلى الخدمة الخارجية ${m[3]}. هل تريد المتابعة؟`,
    ], idx);
  }

  // Image size, compression, replacement
  if ((m = s.match(/^Текущий размер:\s*~?(\d+)\s*КБ$/))) {
    const kb = T13(["KB", "KB", "Ko", "KB", "KB", "KB", "КБ", "KB", "KB", "KB", "KB", "KB", "كيلوبايت"], idx);
    return `${T13(["Current size", "Aktuelle Größe", "Taille actuelle", "Tamaño actual", "Dimensione attuale", "Tamanho atual", "Поточний розмір", "Obecny rozmiar", "Geçerli boyut", "当前大小", "現在のサイズ", "현재 크기", "الحجم الحالي"], idx)}: ~${m[1]} ${kb}`;
  }
  if ((m = s.match(/^Сжато:\s*(?:(\d+)\s*КБ\s*→\s*)?(\d+)\s*КБ\s*\((\d+)×(\d+)(,\s*PNG с прозрачностью)?\)$/))) {
    const kb = T13(["KB", "KB", "Ko", "KB", "KB", "KB", "КБ", "KB", "KB", "KB", "KB", "KB", "كيلوبايت"], idx);
    const alpha = m[5] ? T13([", PNG with transparency", ", PNG mit Transparenz", ", PNG transparent", ", PNG transparente", ", PNG trasparente", ", PNG transparente", ", PNG із прозорістю", ", PNG z przezroczystością", ", saydam PNG", "，带透明通道的 PNG", "、透過 PNG", ", 투명 PNG", "، PNG شفاف"], idx) : "";
    const arrow = m[1] ? `${m[1]} ${kb} → ` : "";
    return `${T13(["Compressed", "Komprimiert", "Compressé", "Comprimido", "Compresso", "Compactado", "Стиснуто", "Skompresowano", "Sıkıştırıldı", "已压缩", "圧縮済み", "압축됨", "تم الضغط"], idx)}: ${arrow}${m[2]} ${kb} (${m[3]}×${m[4]}${alpha})`;
  }
  if ((m = s.match(/^Рисунок сжат до\s*(\d+)\s*КБ$/))) {
    const kb = T13(["KB", "KB", "Ko", "KB", "KB", "KB", "КБ", "KB", "KB", "KB", "KB", "KB", "كيلوبايت"], idx);
    return `${T13(["Image compressed to", "Bild komprimiert auf", "Image compressée à", "Imagen comprimida a", "Immagine compressa a", "Imagem compactada para", "Зображення стиснуто до", "Obraz skompresowany do", "Resim sıkıştırıldı:", "图片已压缩至", "画像を圧縮しました:", "이미지 압축됨:", "تم ضغط الصورة إلى"], idx)} ${m[1]} ${kb}`;
  }
  if ((m = s.match(/^Заменено:\s*(\d+)\s*КБ$/))) {
    const kb = T13(["KB", "KB", "Ko", "KB", "KB", "KB", "КБ", "KB", "KB", "KB", "KB", "KB", "كيلوبايت"], idx);
    return `${T13(["Replaced", "Ersetzt", "Remplacé", "Reemplazado", "Sostituito", "Substituído", "Замінено", "Zastąpiono", "Değiştirildi", "已替换", "置換済み", "교체됨", "تم الاستبدال"], idx)}: ${m[1]} ${kb}`;
  }

  // F9 Update summary
  if ((m = s.match(/^Обновлено \(F9\):\s*полей\s+(\d+),\s*оглавлений\s+(\d+),\s*подписей\s+(\d+),\s*ссылок\s+(\d+),\s*цитат\s+(\d+)$/))) {
    return T13([
      `Updated (F9): ${m[1]} fields, ${m[2]} TOCs, ${m[3]} captions, ${m[4]} cross-refs, ${m[5]} citations`,
      `Aktualisiert (F9): ${m[1]} Felder, ${m[2]} Verzeichnisse, ${m[3]} Beschriftungen, ${m[4]} Verweise, ${m[5]} Zitate`,
      `Mis à jour (F9) : ${m[1]} champs, ${m[2]} tables, ${m[3]} légendes, ${m[4]} renvois, ${m[5]} citations`,
      `Actualizado (F9): ${m[1]} campos, ${m[2]} índices, ${m[3]} títulos, ${m[4]} refs., ${m[5]} citas`,
      `Aggiornato (F9): ${m[1]} campi, ${m[2]} sommari, ${m[3]} didascalie, ${m[4]} rif., ${m[5]} citazioni`,
      `Atualizado (F9): ${m[1]} campos, ${m[2]} sumários, ${m[3]} legendas, ${m[4]} refs., ${m[5]} citações`,
      `Оновлено (F9): полів ${m[1]}, змістів ${m[2]}, підписів ${m[3]}, посилань ${m[4]}, цитат ${m[5]}`,
      `Zaktualizowano (F9): pola ${m[1]}, spisy ${m[2]}, podpisy ${m[3]}, odsyłacze ${m[4]}, cytaty ${m[5]}`,
      `Güncellendi (F9): ${m[1]} alan, ${m[2]} içindekiler, ${m[3]} resim yazısı, ${m[4]} başvuru, ${m[5]} alıntı`,
      `已更新 (F9)：域 ${m[1]}，目录 ${m[2]}，题注 ${m[3]}，交叉引用 ${m[4]}，引文 ${m[5]}`,
      `更新完了 (F9): フィールド ${m[1]}、目次 ${m[2]}、図表番号 ${m[3]}、参照 ${m[4]}、引用 ${m[5]}`,
      `업데이트됨 (F9): 필드 ${m[1]}, 목차 ${m[2]}, 캡션 ${m[3]}, 참조 ${m[4]}, 인용 ${m[5]}`,
      `تم التحديث (F9): ${m[1]} حقول، ${m[2]} جداول، ${m[3]} تسميات، ${m[4]} مراجع، ${m[5]} اقتباسات`,
    ], idx);
  }

  // Open / Import / Insert / Export / DOCX warnings / Recovery
  if ((m = s.match(/^Открыто; объектов без поддержки \(формулы, надписи, сноски и т\. п\.\):\s*(\d+)$/))) {
    return `${T13(["Opened; unsupported objects (equations, text boxes, footnotes, etc.)", "Geöffnet; nicht unterstützte Objekte", "Ouvert ; objets non pris en charge", "Abierto; objetos no compatibles", "Aperto; oggetti non supportati", "Aberto; objetos não suportados", "Відкрито; непідтримуваних об'єктів", "Otwarto; nieobsługiwane obiekty", "Açıldı; desteklenmeyen nesneler", "已打开；不支持的对象", "開きました（未対応オブジェクト）", "열림; 지원되지 않는 개체", "تم الفتح؛ كائنات غير مدعومة"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^Открыто с предупреждениями:\s*(\d+)\s*\(часть форматирования может быть утрачена\)$/))) {
    return T13([
      `Opened with ${m[1]} warning(s) (some formatting may be lost)`,
      `Mit ${m[1]} Warnung(en) geöffnet (Formatierung kann verloren gehen)`,
      `Ouvert avec ${m[1]} avertissement(s) (mise en forme partielle)`,
      `Abierto con ${m[1]} advertencia(s) (puede perderse formato)`,
      `Aperto con ${m[1]} avviso/i (parte della formattazione potrebbe andare persa)`,
      `Aberto com ${m[1]} aviso(s) (parte da formatação pode ser perdida)`,
      `Відкрито з попередженнями: ${m[1]} (частина форматування може бути втрачена)`,
      `Otwarto z ostrzeżeniami: ${m[1]} (część formatowania może zniknąć)`,
      `${m[1]} uyarıyla açıldı (bazı biçimlendirmeler kaybolabilir)`,
      `已打开，存在 ${m[1]} 条警告（部分格式可能丢失）`,
      `${m[1]} 件の警告付きで開きました（一部書式が失われる可能性）`,
      `경고 ${m[1]}개와 함께 열림(일부 서식 손실 가능)`,
      `تم الفتح مع ${m[1]} تحذير (قد يُفقد جزء من التنسيق)`,
    ], idx);
  }
  if ((m = s.match(/^Открыт файл; SmartArt импортирован как редактируемые объекты:\s*(\d+)$/))) {
    return `${T13(["File opened; SmartArt imported as editable objects", "Datei geöffnet; SmartArt als bearbeitbare Objekte importiert", "Fichier ouvert ; SmartArt importé comme objets modifiables", "Archivo abierto; SmartArt importado como objetos editables", "File aperto; SmartArt importato come oggetti modificabili", "Arquivo aberto; SmartArt importado como objetos editáveis", "Файл відкрито; SmartArt імпортовано як редаговані об'єкти", "Plik otwarty; SmartArt zaimportowany jako obiekty edytowalne", "Dosya açıldı; SmartArt düzenlenebilir nesne olarak içe aktarıldı", "文件已打开；SmartArt 已作为可编辑对象导入", "ファイルを開きました。SmartArt を編集可能な図形として読み込みました", "파일 열림; SmartArt를 편집 가능한 개체로 가져옴", "تم فتح الملف؛ استُورد SmartArt ككائنات قابلة للتحرير"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^Файл\s+(.+?)\s+открыт из внешнего формата в защищённом просмотре\.?$/))) {
    return T13([
      `File ${m[1]} opened from an external format in Protected View.`,
      `Datei ${m[1]} aus externem Format in geschützter Ansicht geöffnet.`,
      `Fichier ${m[1]} ouvert depuis un format externe en mode protégé.`,
      `Archivo ${m[1]} abierto desde formato externo en Vista protegida.`,
      `File ${m[1]} aperto da formato esterno in Visualizzazione protetta.`,
      `Arquivo ${m[1]} aberto de formato externo no Modo Protegido.`,
      `Файл ${m[1]} відкрито із зовнішнього формату в захищеному перегляді.`,
      `Plik ${m[1]} otwarty z formatu zewnętrznego w widoku chronionym.`,
      `${m[1]} dosyası harici biçimden Korumalı Görünüm'de açıldı.`,
      `文件 ${m[1]} 已以外部格式在受保护视图中打开。`,
      `外部形式の ${m[1]} を保護ビューで開きました。`,
      `외부 형식 파일 ${m[1]}이(가) 제한된 보기로 열렸습니다.`,
      `تم فتح الملف ${m[1]} من تنسيق خارجي في طريقة العرض المحمية.`,
    ], idx);
  }
  if ((m = s.match(/^В импортированном файле найдены внешние изображения\s*\((\d+)\)\.\s*Автозагрузка отключена для приватности\.$/))) {
    return T13([
      `External images found in imported file (${m[1]}). Auto-loading is disabled for privacy.`,
      `Externe Bilder in importierter Datei gefunden (${m[1]}). Auto-Laden aus Datenschutzgründen deaktiviert.`,
      `Images externes trouvées (${m[1]}). Chargement auto désactivé pour la confidentialité.`,
      `Se encontraron imágenes externas (${m[1]}). Carga automática desactivada por privacidad.`,
      `Immagini esterne trovate (${m[1]}). Caricamento automatico disabilitato per privacy.`,
      `Imagens externas encontradas (${m[1]}). Carregamento automático desativado por privacidade.`,
      `В імпортованому файлі знайдено зовнішні зображення (${m[1]}). Автозавантаження вимкнено для приватності.`,
      `Znaleziono obrazy zewnętrzne (${m[1]}). Automatyczne ładowanie wyłączone.`,
      `İçe aktarılan dosyada harici resimler bulundu (${m[1]}). Gizlilik için otomatik yükleme kapatıldı.`,
      `导入的文件包含外部图片 (${m[1]})。出于隐私考虑已禁用自动加载。`,
      `読み込んだファイルに外部画像 (${m[1]}) があります。プライバシー保護のため自動読み込みは無効です。`,
      `가져온 파일에 외부 이미지(${m[1]})가 있습니다. 개인정보 보호를 위해 자동 로드가 해제되었습니다.`,
      `تم العثور على صور خارجية (${m[1]}). تم تعطيل التحميل التلقائي للخصوصية.`,
    ], idx);
  }
  if ((m = s.match(/^Импортировано из\s+(.+?)\.\s*«Сохранить» запишет документ в новый \.docx\.$/))) {
    return T13([
      `Imported from ${m[1]}. "Save" will write a new .docx file.`,
      `Aus ${m[1]} importiert. „Speichern“ erzeugt eine neue .docx-Datei.`,
      `Importé depuis ${m[1]}. « Enregistrer » créera un nouveau .docx.`,
      `Importado desde ${m[1]}. «Guardar» creará un nuevo .docx.`,
      `Importato da ${m[1]}. «Salva» creerà un nuovo .docx.`,
      `Importado de ${m[1]}. «Salvar» gravará um novo .docx.`,
      `Імпортовано з ${m[1]}. «Зберегти» запише документ у новий .docx.`,
      `Zaimportowano z ${m[1]}. „Zapisz” utworzy nowy plik .docx.`,
      `${m[1]} dosyasından içe aktarıldı. "Kaydet" yeni bir .docx oluşturur.`,
      `已从 ${m[1]} 导入。“保存”将生成新的 .docx 文件。`,
      `${m[1]} から読み込みました。「保存」で新しい .docx を作成します。`,
      `${m[1]}에서 가져왔습니다. "저장"은 새 .docx 파일로 기록합니다.`,
      `تم الاستيراد من ${m[1]}. سيؤدي «حفظ» إلى إنشاء ملف .docx جديد.`,
    ], idx);
  }
  if ((m = s.match(/^Открыт\s+(.+?)\s*\(OOXML-пакет\)\.\s*«Сохранить» запишет новый \.docx\.$/))) {
    return T13([
      `Opened ${m[1]} (OOXML package). "Save" will write a new .docx.`,
      `${m[1]} (OOXML-Paket) geöffnet. „Speichern“ erzeugt eine neue .docx-Datei.`,
      `${m[1]} (paquet OOXML) ouvert. « Enregistrer » créera un nouveau .docx.`,
      `Abierto ${m[1]} (paquete OOXML). «Guardar» creará un nuevo .docx.`,
      `Aperto ${m[1]} (pacchetto OOXML). «Salva» creerà un nuovo .docx.`,
      `Aberto ${m[1]} (pacote OOXML). «Salvar» gravará um novo .docx.`,
      `Відкрито ${m[1]} (пакет OOXML). «Зберегти» запише новий .docx.`,
      `Otwarto ${m[1]} (pakiet OOXML). „Zapisz” utworzy nowy .docx.`,
      `${m[1]} (OOXML paketi) açıldı. "Kaydet" yeni bir .docx yazar.`,
      `已打开 ${m[1]}（OOXML 包）。“保存”将生成新的 .docx。`,
      `${m[1]}（OOXML パッケージ）を開きました。「保存」で新しい .docx を作成します。`,
      `${m[1]}(OOXML 패키지) 열림. "저장"은 새 .docx를 생성합니다.`,
      `تم فتح ${m[1]} (حزمة OOXML). سيؤدي «حفظ» إلى إنشاء ملف .docx جديد.`,
    ], idx);
  }
  if ((m = s.match(/^Вставлен текст из\s+(.+?)(?:\s*\(OOXML-пакет\))?$/))) {
    const suffix = s.includes("OOXML-пакет") ? " (OOXML)" : "";
    return `${T13(["Inserted text from", "Text eingefügt aus", "Texte inséré depuis", "Texto insertado desde", "Testo inserito da", "Texto inserido de", "Вставлено текст із", "Wstawiono tekst z", "Şuradan metin eklendi:", "已插入来自以下文件的文本：", "テキストを挿入しました:", "텍스트 삽입됨:", "تم إدراج النص من"], idx)} ${m[1]}${suffix}`;
  }
  if ((m = s.match(/^Вставлено из\s+(.+?)\s*\((.+)\)$/))) {
    return `${T13(["Inserted from", "Eingefügt aus", "Inséré depuis", "Insertado desde", "Inserito da", "Inserido de", "Вставлено з", "Wstawiono z", "Şuradan eklendi:", "已从以下位置插入：", "挿入しました:", "삽입됨:", "تم الإدراج من"], idx)} ${m[1]} (${translateSingle(m[2], idx)})`;
  }
  if ((m = s.match(/^примечания пропущены:\s*(\d+)$/))) {
    return `${T13(["comments skipped", "Kommentare übersprungen", "commentaires ignorés", "comentarios omitidos", "commenti saltati", "comentários ignorados", "примітки пропущено", "pominięto komentarze", "atlanan yorumlar", "已跳过批注", "スキップされたコメント", "건너뛴 메모", "تعليقات متخطاة"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^неподдерживаемых объектов:\s*(\d+)$/))) {
    return `${T13(["unsupported objects", "nicht unterstützte Objekte", "objets non pris en charge", "objetos no compatibles", "oggetti non supportati", "objetos não suportados", "непідтримуваних об'єктів", "nieobsługiwane obiekty", "desteklenmeyen nesneler", "不支持的对象", "未対応オブジェクト", "지원되지 않는 개체", "كائنات غير مدعومة"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^не сохраняемые части:\s*(.+)$/))) {
    return `${T13(["unsaved parts", "nicht gespeicherte Teile", "parties non enregistrées", "partes no guardadas", "parti non salvate", "partes não salvas", "не збережені частини", "niezapisane części", "kaydedilmeyen parçalar", "未保存部件", "未保存のパーツ", "저장되지 않은 부분", "أجزاء غير محفوظة"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^элементов без точного аналога в Word \(упрощены\):\s*(\d+)$/))) {
    return `${T13(["simplified items without exact Word equivalent", "vereinfachte Elemente ohne exakte Word-Entsprechung", "éléments simplifiés sans équivalent Word exact", "elementos simplificados sin equivalente exacto en Word", "elementi semplificati senza equivalente Word esatto", "elementos simplificados sem equivalente exato no Word", "спрощені елементи без точного аналога в Word", "uproszczone elementy bez odpowiednika w Word", "tam Word karşılığı olmayan basitleştirilmiş öğeler", "Word 中无精确对应的简化元素", "Word に完全対応しない簡易要素", "정확한 Word 대응이 없는 단순화 요소", "عناصر مبسطة بلا مقابل دقيق في Word"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^не удалось встроить изображений:\s*(\d+)(.*)$/))) {
    return `${T13(["failed to embed images", "Bilder konnten nicht eingebettet werden", "échec d'intégration d'images", "error al incrustar imágenes", "impossibile incorporare immagini", "falha ao incorporar imagens", "не вдалося вбудувати зображень", "nie udało się osadzić obrazów", "gömülemeyen resimler", "未能嵌入图片", "画像を埋め込めませんでした", "이미지 포함 실패", "فشل تضمين الصور"], idx)}: ${m[1]}${m[2]}`;
  }
  if ((m = s.match(/^не записаны части исходного пакета:\s*(.+)$/))) {
    return `${T13(["source package parts not written", "Teile des Quellpakets nicht geschrieben", "parties du paquet source non écrites", "partes del paquete origen no escritas", "parti del pacchetto sorgente non scritte", "partes do pacote original não gravadas", "частини вихідного пакета не записано", "nie zapisano części pakietu źródłowego", "kaynak paket parçaları yazılmadı", "未写入源包部件", "元パッケージの一部が未書き込み", "원본 패키지 일부 미기록", "لم تُكتب أجزاء الحزمة الأصلية"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^Сохранено\s+(.+?)\s+С ПОТЕРЯМИ:\s*(.+)$/))) {
    return `${T13(["Saved", "Gespeichert", "Enregistré", "Guardado", "Salvato", "Salvo", "Збережено", "Zapisano", "Kaydedildi", "已保存", "保存しました", "저장됨", "تم الحفظ"], idx)} ${m[1]} ${T13(["WITH LOSSES", "MIT VERLUSTEN", "AVEC PERTES", "CON PÉRDIDAS", "CON PERDITE", "COM PERDAS", "ІЗ ВТРАТАМИ", "ZE STRATAMI", "KAYIPLARLA", "存在损失", "一部欠落あり", "손실 포함", "مع فقدان"], idx)}: ${translateSingle(m[2], idx)}`;
  }
  if ((m = s.match(/^(Документ сохранён|Копия сохранена):\s*(.+)$/))) {
    const verb = m[1] === "Копия сохранена"
      ? T13(["Copy saved", "Kopie gespeichert", "Copie enregistrée", "Copia guardada", "Copia salvata", "Cópia salva", "Копію збережено", "Kopia zapisana", "Kopya kaydedildi", "副本已保存", "コピーを保存しました", "사본 저장됨", "تم حفظ النسخة"], idx)
      : T13(["Document saved", "Dokument gespeichert", "Document enregistré", "Documento guardado", "Documento salvato", "Documento salvo", "Документ збережено", "Dokument zapisany", "Belge kaydedildi", "文档已保存", "文書を保存しました", "문서 저장됨", "تم حفظ المستند"], idx);
    return `${verb}: ${m[2]}`;
  }
  if ((m = s.match(/^Открыто в упрощённом режиме:\s*(.+)$/))) {
    return `${T13(["Opened in simplified mode", "Im vereinfachten Modus geöffnet", "Ouvert en mode simplifié", "Abierto en modo simplificado", "Aperto in modalità semplificata", "Aberto em modo simplificado", "Відкрито у спрощеному режимі", "Otwarto w trybie uproszczonym", "Basitleştirilmiş modda açıldı", "已在简化模式下打开", "簡易モードで開きました", "간단 모드로 열림", "فُتح بالوضع المبسط"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^Экспортировано:\s*(.+)$/))) {
    return `${T13(["Exported", "Exportiert", "Exporté", "Exportado", "Esportato", "Exportado", "Експортовано", "Wyeksportowano", "Dışa aktarıldı", "已导出", "エクスポート済み", "내보냄", "تم التصدير"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^Обнаружено повреждённых копий восстановления:\s*(\d+)\s*\(не удалены автоматически — сохранены для осмотра\)$/))) {
    return T13([
      `Corrupted recovery copies detected: ${m[1]} (kept for inspection, not deleted automatically)`,
      `Beschädigte Wiederherstellungskopien: ${m[1]} (zur Prüfung behalten)`,
      `Copies de récupération endommagées : ${m[1]} (conservées pour inspection)`,
      `Copias de recuperación dañadas: ${m[1]} (conservadas para revisión)`,
      `Copie di ripristino danneggiate: ${m[1]} (conservate per controllo)`,
      `Cópias de recuperação corrompidas: ${m[1]} (mantidas para inspeção)`,
      `Виявлено пошкоджених копій відновлення: ${m[1]} (не видалено автоматично)`,
      `Wykryto uszkodzone kopie odzyskiwania: ${m[1]} (zachowano do wglądu)`,
      `Bozuk kurtarma kopyaları bulundu: ${m[1]} (inceleme için korundu)`,
      `检测到损坏的恢复副本：${m[1]}（未自动删除，已保留供检查）`,
      `破損した回復用コピーを検出: ${m[1]} 件（確認のため保持）`,
      `손상된 복구 사본 발견: ${m[1]}개(검토를 위해 보존됨)`,
      `تم اكتشاف نسخ استرداد تالفة: ${m[1]} (تم الاحتفاظ بها للفحص)`,
    ], idx);
  }
  if ((m = s.match(/^Ошибка (чтения файла|экспорта|шифрования|распознавания):\s*(.+)$/))) {
    const labelMap: Record<string, string[]> = {
      "чтения файла": ["File read error", "Dateilesefehler", "Erreur de lecture", "Error al leer archivo", "Errore di lettura file", "Erro ao ler arquivo", "Помилка читання файлу", "Błąd odczytu pliku", "Dosya okuma hatası", "文件读取错误", "ファイル読み込みエラー", "파일 읽기 오류", "خطأ في قراءة الملف"],
      "экспорта": ["Export error", "Exportfehler", "Erreur d'exportation", "Error de exportación", "Errore di esportazione", "Erro de exportação", "Помилка експорту", "Błąd eksportu", "Dışa aktarma hatası", "导出错误", "エクスポート エラー", "내보내기 오류", "خطأ في التصدير"],
      "шифрования": ["Encryption error", "Verschlüsselungsfehler", "Erreur de chiffrement", "Error de cifrado", "Errore di crittografia", "Erro de criptografia", "Помилка шифрування", "Błąd szyfrowania", "Şifreleme hatası", "加密错误", "暗号化エラー", "암호화 오류", "خطأ في التشفير"],
      "распознавания": ["Recognition error", "Erkennungsfehler", "Erreur de reconnaissance", "Error de reconocimiento", "Errore di riconoscimento", "Erro de reconhecimento", "Помилка розпізнавання", "Błąd rozpoznawania", "Tanıma hatası", "识别错误", "認識エラー", "인식 오류", "خطأ في التعرف"],
    };
    return `${T13(labelMap[m[1]] ?? labelMap["чтения файла"], idx)}: ${m[2]}`;
  }
  if ((m = s.match(/^Не удалось проверить копии автовосстановления:\s*(.+)$/))) {
    return `${T13(["Failed to check AutoRecover copies", "Wiederherstellungskopien konnten nicht geprüft werden", "Échec de vérification des copies automatiques", "No se pudieron comprobar copias de recuperación", "Impossibile verificare le copie di ripristino", "Falha ao verificar cópias de recuperação", "Не вдалося перевірити копії автовідновлення", "Nie udało się sprawdzić kopii odzyskiwania", "Otomatik kurtarma kopyaları denetlenemedi", "无法检查自动恢复副本", "自動回復コピーの確認に失敗しました", "자동 복구 사본을 확인하지 못했습니다", "فشل التحقق من نسخ الاسترداد التلقائي"], idx)}: ${m[1]}`;
  }
  if ((m = s.match(/^Автовосстановление не сохранено:\s*(.+)$/))) {
    return `${T13(["AutoRecover not saved", "Wiederherstellung nicht gespeichert", "Récupération auto non enregistrée", "Autorrecuperación no guardada", "Ripristino automatico non salvato", "Recuperação automática não salva", "Автовідновлення не збережено", "Nie zapisano kopii odzyskiwania", "Otomatik kurtarma kaydedilemedi", "未保存自动恢复", "自動回復を保存できませんでした", "자동 복구가 저장되지 않음", "لم يتم حفظ الاسترداد التلقائي"], idx)}: ${m[1]}`;
  }

  // Backstage Inspector & Compatibility
  if ((m = s.match(/^Задано\s+(\d+)\s+колонок:\s*проверьте читаемость при печати\.$/))) {
    return T13([
      `${m[1]} columns configured: check readability when printing.`,
      `${m[1]} Spalten konfiguriert: Lesbarkeit beim Druck prüfen.`,
      `${m[1]} colonnes définies : vérifiez la lisibilité à l'impression.`,
      `${m[1]} columnas configuradas: verifique la legibilidad al imprimir.`,
      `${m[1]} colonne configurate: verifica la leggibilità in stampa.`,
      `${m[1]} colunas configuradas: verifique a legibilidade ao imprimir.`,
      `Задано ${m[1]} колонок: перевірте читабельність під час друку.`,
      `Ustawiono ${m[1]} kolumn: sprawdź czytelność przy druku.`,
      `${m[1]} sütun ayarlandı: yazdırmada okunabilirliği kontrol edin.`,
      `已设置 ${m[1]} 栏：请检查打印可读性。`,
      `${m[1]} 段組みに設定されています。印刷時の可読性を確認してください。`,
      `${m[1]}단으로 설정됨: 인쇄 시 가독성을 확인하세요.`,
      `تم تعيين ${m[1]} أعمدة: تحقق من سهولة القراءة عند الطباعة.`,
    ], idx);
  }
  if ((m = s.match(/^(Примечания и комментарии|Исправления \(Track Changes\)|Пользовательские свойства|Закладки|Скрытые элементы):\s*(\d+)$/))) {
    const kMap: Record<string, string[]> = {
      "Примечания и комментарии": ["Comments", "Kommentare", "Commentaires", "Comentarios", "Commenti", "Comentários", "Примітки і коментарі", "Komentarze", "Yorumlar", "批注", "コメント", "메모", "التعليقات"],
      "Исправления (Track Changes)": ["Tracked changes", "Änderungen (Track Changes)", "Modifications suivies", "Cambios rastreados", "Revisioni", "Alterações controladas", "Виправлення (Track Changes)", "Śledzone zmiany", "İzlenen değişiklikler", "修订 (Track Changes)", "変更履歴", "변경 내용 추적", "التغييرات المتعقبة"],
      "Пользовательские свойства": ["Custom properties", "Benutzerdefinierte Eigenschaften", "Propriétés personnalisées", "Propiedades personalizadas", "Proprietà personalizzate", "Propriedades personalizadas", "Користувацькі властивості", "Właściwości niestandardowe", "Özel özellikler", "自定义属性", "カスタム プロパティ", "사용자 지정 속성", "خصائص مخصصة"],
      "Закладки": ["Bookmarks", "Textmarken", "Signets", "Marcadores", "Segnalibri", "Indicadores", "Закладки", "Zakładki", "Yer imleri", "书签", "ブックマーク", "책갈피", "الإشارات المرجعية"],
      "Скрытые элементы": ["Hidden elements", "Ausgeblendete Elemente", "Éléments masqués", "Elementos ocultos", "Elementi nascosti", "Elementos ocultos", "Приховані елементи", "Ukryte elementy", "Gizli öğeler", "隐藏元素", "非表示の要素", "숨겨진 요소", "العناصر المخفية"],
    };
    return `${T13(kMap[m[1]], idx)}: ${m[2]}`;
  }
  if ((m = s.match(/^Персональные метаданные \(автор, компания, руководитель\):\s*(найдены|нет)$/))) {
    const status = m[1] === "найдены"
      ? T13(["found", "gefunden", "trouvées", "encontrados", "trovati", "encontrados", "знайдено", "znaleziono", "bulundu", "已找到", "検出", "발견됨", "تم العثور"], idx)
      : T13(["none", "keine", "aucune", "ninguno", "nessuno", "nenhum", "немає", "brak", "yok", "无", "なし", "없음", "لا يوجد"], idx);
    return `${T13(["Personal metadata (author, company, manager)", "Persönliche Metadaten (Autor, Firma, Leiter)", "Métadonnées personnelles (auteur, société, responsable)", "Metadatos personales (autor, empresa, responsable)", "Metadati personali (autore, società, responsabile)", "Metadados pessoais (autor, empresa, gerente)", "Персональні метадані (автор, компанія, керівник)", "Dane osobowe (autor, firma, kierownik)", "Kişisel üst veriler (yazar, şirket, yönetici)", "个人元数据（作者、公司、经理）", "個人メタデータ（作成者、会社、管理者）", "개인 메타데이터(작성자, 회사, 관리자)", "البيانات الشخصية (المؤلف، الشركة، المدير)"], idx)}: ${status}`;
  }

  // Units
  if ((m = s.match(/^([\d.,]+)\s*(см|пт|мм|КБ|МБ)$/))) {
    const unitMap: Record<string, string[]> = {
      "см": ["cm", "cm", "cm", "cm", "cm", "cm", "см", "cm", "cm", "厘米", "cm", "cm", "سم"],
      "пт": ["pt", "pt", "pt", "pt", "pt", "pt", "пт", "pt", "nk", "磅", "pt", "pt", "نقطة"],
      "мм": ["mm", "mm", "mm", "mm", "mm", "mm", "мм", "mm", "mm", "毫米", "mm", "mm", "مم"],
      "КБ": ["KB", "KB", "Ko", "KB", "KB", "KB", "КБ", "KB", "KB", "KB", "KB", "KB", "كيلوبايت"],
      "МБ": ["MB", "MB", "Mo", "MB", "MB", "MB", "МБ", "MB", "MB", "MB", "MB", "MB", "ميجابايت"],
    };
    return `${m[1]} ${T13(unitMap[m[2]], idx)}`;
  }

  return undefined;
}

function translateSingle(raw: string, idx: number): string {
  const direct = pick(raw, idx);
  if (direct) return direct;

  // Dynamic patterns
  const dyn = translateDynamic(raw, idx);
  if (dyn) return dyn;

  // Strip trailing shortcut suffix "(Ctrl+...)" and retry
  const scMatch = raw.match(/^(.*?)\s*\(((?:Ctrl|Strg|Alt|Shift|F\d+|Esc|Enter|Delete|Del|Backspace)[^)]*)\)$/);
  if (scMatch && scMatch[1]) {
    const base = pick(scMatch[1], idx) ?? translateDynamic(scMatch[1], idx);
    if (base) return `${base} (${scMatch[2]})`;
  }

  // Strip trailing colon / ellipsis / question mark and retry
  const pMatch = raw.match(/^(.+?)(:|…|\.\.\.|\?)$/);
  if (pMatch && pMatch[1]) {
    const base = pick(pMatch[1], idx) ?? pick(pMatch[1] + "…", idx) ?? translateDynamic(pMatch[1], idx);
    if (base) {
      const cleaned = base.replace(/(:|…|\.\.\.|\?)$/, "");
      return cleaned + pMatch[2];
    }
  }

  // Compound separators (" — ", " · ", " / ", "; ")
  for (const sep of [" — ", " · ", " / ", "; "]) {
    if (raw.includes(sep)) {
      const parts = raw.split(sep);
      const translated = parts.map((p) => (CYR_CHECK.test(p) ? translateSingle(p.trim(), idx) : p.trim()));
      if (translated.some((tp, i) => tp !== parts[i].trim())) {
        return translated.join(sep);
      }
    }
  }
  const colonIdx = raw.indexOf(": ");
  if (colonIdx > 1) {
    const left = raw.slice(0, colonIdx);
    const right = raw.slice(colonIdx + 2);
    const tl = pick(left + ":", idx) ?? (pick(left, idx) ? `${pick(left, idx)}:` : undefined);
    if (tl) {
      const trRight = CYR_CHECK.test(right) ? translateSingle(right, idx) : right;
      return `${tl} ${trRight}`;
    }
  }

  return raw;
}

/** Parameterized template translator: translates `key` and substitutes `{name}` placeholders. */
export function trf(lang: UiLang, key: string, params: Record<string, string | number>): string {
  const tpl = tr(lang, key);
  return tpl.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`));
}

export function tr(lang: UiLang, raw: string): string {
  if (lang === "ru" || !raw) return raw;
  const idx = LANG_IDX[lang];
  if (idx === undefined) return raw;
  if (!CYR_CHECK.test(raw)) return raw;

  const direct = pick(raw, idx);
  if (direct) return direct;

  // Preserve leading and trailing whitespace
  const mWs = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!mWs) return raw;
  const [, lead, core, trail] = mWs;
  if (!core) return raw;

  // Collapse internal newlines/extra spaces and hyphen breaks for lookup
  const norm = normKey(core);
  const res = translateSingle(core, idx);
  if (res !== core) return lead + res + trail;
  if (norm !== core) {
    const resNorm = translateSingle(norm, idx);
    if (resNorm !== norm) return lead + resNorm + trail;
  }
  recordMissingI18nKey(lang, norm);
  return raw;
}


