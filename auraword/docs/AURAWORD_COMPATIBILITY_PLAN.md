> **УСТАРЕЛО (проверено 2026-12-28).** Документ написан до аудита и местами не соответствует коду (например, говорит об отсутствии Rust-ядра/нативного DOCX, хотя они есть). Актуальные документы: [FULL_WORD_AUDIT](AURAWORD_FULL_WORD_AUDIT.md), [FEATURE_MATRIX](AURAWORD_WORD_FEATURE_MATRIX.md), [ARCHITECTURE_AUDIT](AURAWORD_ARCHITECTURE_AUDIT.md), [IMPLEMENTATION_PLAN](AURAWORD_IMPLEMENTATION_PLAN.md), [TEST_MATRIX](AURAWORD_TEST_MATRIX.md), [SMARTART_FULL_AUDIT](AURAWORD_SMARTART_FULL_AUDIT.md), [DOCX_COMPATIBILITY_AUDIT](AURAWORD_DOCX_COMPATIBILITY_AUDIT.md).

# Совместимость DOCX
Что пишется (проверено XML-тестами `shapes-docx-test.ts`, `docx-roundtrip-test.ts` и повторным импортом):
`wp:anchor`/`wp:inline` + `a:graphicData uri=…wordprocessingShape` → `wps:wsp` (`a:prstGeom`/`a:custGeom`, `a:solidFill`/`noFill`, `a:ln` с `prstDash`, `headEnd/tailEnd`, `a:effectLst/outerShdw`, `a:scene3d`, `a:sp3d`, `wps:txbx/w:txbxContent`, `wps:bodyPr`), группы `wpg:wgp` (`chOff/chExt`), формулы `m:oMath`/`m:oMathPara` (`m:f m:rad m:nary m:d m:m m:func m:limLow m:acc m:eqArr m:sSup/sSub/sSubSup`), SmartArt (data/layout/quickStyle/colors/drawing), таблицы, списки, гиперссылки, `w:ins/w:del`.
Читается: wps/wpg (в т. ч. внутри `mc:AlternateContent`/Choice), позиции `margin/page/column` + `align`, OMML (нераспознанные конструкции сохраняются сырым XML в `data-omml` и пишутся обратно без изменений).

## НЕ проверено (важно)
* Открытие в Microsoft Word Desktop, LibreOffice Writer, ONLYOFFICE — **не выполнялось** (в среде нет этих программ). XML-корректность и повторный импорт AuraWord ≠ доказательство корректного отображения в Word.
* Open XML SDK Validator / XSD (`scripts/validate-xsd.sh`) — не запускался.
* Порядок дочерних элементов `wp:anchor`, `a:spPr` соблюдён по схеме ECMA-376 по памяти автора; `mc:AlternateContent` с VML-запасным вариантом для Word 2007 не пишется.
## Известные потери при round-trip
Неизвестные части пакета (`customXml`, `glossary`, `charts`, `am3d`, VML/`w:pict`, поля, сноски, comments.xml, несколько разделов) **не сохраняются** — при импорте считаются в `stats.unsupported`, при сохранении пользователю показывается предупреждение «С ПОТЕРЯМИ». Универсальное «сохранение неизвестных частей» (passthrough) — в плане, не реализовано.
Изображения в группах, привязка к абзацу/символу (`relativeFrom=paragraph/character`) при импорте приближаются положением от поля.
