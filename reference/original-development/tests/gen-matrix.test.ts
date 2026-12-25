// @vitest-environment jsdom
import { it } from 'vitest';
import { writeFileSync } from 'fs';
import { TABS } from '../src/ui/ribbonDef';
import { registry } from '../src/app/commands';

const VERIFIED: Record<string, string> = {
  bold: 'e2e.mjs: Ctrl+B, active state, undo, redo', undo: 'e2e.mjs', redo: 'e2e.mjs', insertTable: 'e2e.mjs', tblRowBelow: 'e2e.mjs', save: 'e2e.mjs buildDocx + tests/docx.test.ts', open: 'e2e.mjs reopen (openBlob)', toc: 'e2e2.mjs', insertFootnote: 'e2e2.mjs + docx.test.ts', newComment: 'e2e2.mjs (comment pane)', toggleTrack: 'e2e2.mjs ins/del', rejectAll: 'e2e2.mjs', sectionBreak: 'e2e2.mjs', orientation: 'e2e2.mjs', pageNumber: 'e2e2.mjs', replace: 'e2e2.mjs replace all', chart: 'e2e2.mjs + round trip', equation: 'e2e2.mjs + docx.test.ts', pageBreak: 'e2e2.mjs', toggleTheme: 'e2e.mjs screenshot',
};
const PRI: Record<string, string> = { File: 'P0', Edit: 'P0', Clipboard: 'P0', Font: 'P0', Paragraph: 'P0', Styles: 'P1', Editing: 'P0', Pages: 'P1', Tables: 'P1', Table: 'P1', Illustrations: 'P1', Links: 'P1', Comments: 'P3', 'Header & Footer': 'P1', Text: 'P2', Symbols: 'P2', Draw: 'P2', Design: 'P2', 'Page Setup': 'P1', Arrange: 'P1', References: 'P2', Footnotes: 'P2', Citations: 'P2', Captions: 'P2', Index: 'P2', Authorities: 'P2', Mailings: 'P4', Create: 'P4', Proofing: 'P2', Language: 'P2', Tracking: 'P3', Changes: 'P3', Compare: 'P3', Protect: 'P3', Views: 'P1', Immersive: 'P1', 'Page Movement': 'P1', Show: 'P1', Zoom: 'P1', Window: 'P4', Macros: 'P4', Help: 'P5', Picture: 'P1', Controls: 'P4', Developer: 'P4' };
const DOCX: Record<string, string> = { Font: 'Full (rPr)', Paragraph: 'Full (pPr, numbering)', Styles: 'Full (styles.xml)', Tables: 'Full (tbl, gridSpan, vMerge)', Table: 'Full', Illustrations: 'Pictures/shapes native; chart & SmartArt as picture + data', 'Page Setup': 'Full (sectPr)', 'Header & Footer': 'Full (header/footer parts)', Footnotes: 'Full (footnotes.xml)', Comments: 'Full (comments.xml, commentsExtended)', Tracking: 'ins/del only', Changes: 'ins/del only', Symbols: 'OMML equations', References: 'TOC/fields as complex fields', Picture: 'Full (a:srcRect, rot, anchor)', Design: 'Styles only (watermark/page border not saved)', Draw: 'Not saved (ink → inline picture)' };
const loc: Record<string, string> = {}; TABS.forEach((t) => t.groups.forEach((g) => g.blocks.forEach((b) => (Array.isArray(b) ? b.flat() : [b]).forEach((it: any) => { const walk = (m: any[]) => m?.forEach((x) => { if (x.cmd && !loc[x.cmd]) loc[x.cmd] = `${t.title} → ${g.title}`; if (x.sub) walk(x.sub); }); if (it.cmd && !loc[it.cmd]) loc[it.cmd] = `${t.title} → ${g.title}`; if (Array.isArray(it.menu)) walk(it.menu); }))));
it('generates feature matrix', () => {
  const rows = Object.values(registry); const cnt = { impl: 0, part: 0, uns: 0 };
  const lines = rows.map((c, i) => {
    const v = VERIFIED[c.id]; let status: string, lim = '';
    if (c.status === 'unsupported') { status = 'Unsupported'; lim = c.reason || ''; cnt.uns++; }
    else if (c.status === 'partial') { status = 'Partially Implemented'; lim = c.desc; cnt.part++; }
    else if (v) { status = 'Implemented'; cnt.impl++; }
    else { status = 'Partially Implemented'; lim = 'Код реализован, автоматической проверки сценария пока нет'; cnt.part++; }
    const undo = /^(File|Help|Window|Views|Show|Zoom)$/.test(c.cat) || /^(zoom|view|nav|find|goto|backstage|print|help|about|shortcuts|options|save|open|new|close|exit|export)/i.test(c.id) ? 'Нет' : 'Да (снимок документа)';
    return `| F${String(i + 1).padStart(3, '0')} | ${c.title.replace(/\|/g, '/')} (\`${c.id}\`) | ${PRI[c.cat] || 'P2'} | ${loc[c.id] || '— (меню/контекст/QAT)'} | ${c.key || '—'} | ${status} | src/app/commands.ts → ops.ts / editor.ts / doc.ts | ${c.id.startsWith('tbl') ? 'курсор в таблице' : c.id.startsWith('img') || c.cat === 'Picture' ? 'выбран объект' : 'документ открыт, редактирование не запрещено'} | ${c.desc.replace(/\|/g, '/')} | ${undo} | ${DOCX[c.cat] || '—'} | ${v ? 'tests/' + v : '—'} | ${v ? 'Автотест + скриншот (Playwright, Chromium)' : 'Не верифицировано'} | ${lim.replace(/\|/g, '/')} |`;
  });
  const head = `# AuraWord — Feature Matrix\n\nСгенерировано из реестра команд (\`tests/gen-matrix.test.ts\`). Всего команд: **${rows.length}**. Implemented (подтверждено автотестом): **${cnt.impl}**; Partially Implemented: **${cnt.part}**; Unsupported: **${cnt.uns}**.\n\nПравило присвоения статуса: «Implemented» — только если сценарий проверен автоматическим тестом (Playwright/Vitest); без теста — «Partially Implemented». Категории: A — Native Offline (все команды, кроме перечисленных ниже); B — OS Integrated: печать, диалоги файлов, шрифты, буфер обмена, речь; C — Cloud Dependent: Share, Online Pictures, Translate, Co-authoring (Unsupported — сервиса нет); D — Proprietary: VBA, OLE, XML mapping, SmartArt-формат Office (Unsupported/Partial).\n\n| ID | Feature | Priority | Ribbon Location | Shortcut | Status | Implementation | Preconditions | Result | Undo/Redo | DOCX Support | Tests | Verification | Limitations |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
  writeFileSync('AURAWORD_FEATURE_MATRIX.md', head + lines.join('\n') + '\n');
  console.log(JSON.stringify(cnt), rows.length);
});
