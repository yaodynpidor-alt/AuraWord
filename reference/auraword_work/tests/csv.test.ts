// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/app/doc';
import { documentRevision, markDirty } from '../src/app/editor';
import { getState, setState } from '../src/app/store';
import { mergeFieldMarkup } from '../src/app/commands';

describe('CSV import', () => {
  it('parses semicolon-delimited records, quoted delimiters and escaped quotes', () => {
    const parsed = parseCsv('\uFEFFName;Email;Note\r\n"Иван; Петров";ivan@example.test;"Сказал ""привет"""');
    expect(parsed.fields).toEqual(['Name', 'Email', 'Note']);
    expect(parsed.rows).toEqual([{ Name: 'Иван; Петров', Email: 'ivan@example.test', Note: 'Сказал "привет"' }]);
  });

  it('preserves newlines inside quoted fields and trailing empty cells', () => {
    const parsed = parseCsv('Name,Note,Empty\nAnna,"Первая строка\nВторая строка",');
    expect(parsed.rows[0]).toEqual({ Name: 'Anna', Note: 'Первая строка\nВторая строка', Empty: '' });
  });

  it('detects malformed quotes and inconsistent row widths', () => {
    expect(() => parseCsv('Name,Email\n"Anna,anna@example.test')).toThrow(/незакрытая кавычка/);
    expect(() => parseCsv('Name,Email\nAnna,anna@example.test,extra')).toThrow(/ожидалось 2 полей/);
    expect(() => parseCsv('Name,Email\nAnna,ann"a@example.test')).toThrow(/кавычка внутри/);
  });

  it('rejects duplicate headers case-insensitively', () => {
    expect(() => parseCsv('Name,name\nAnna,Anna')).toThrow(/уникальными/);
  });
});

describe('document save revision tracking', () => {
  it('increments the revision even after the dirty flag is already set', () => {
    const id = 'revision-test-document';
    setState({ doc: { ...getState().doc, id, dirty: false } });
    const before = documentRevision(id);
    markDirty();
    markDirty();
    expect(documentRevision(id)).toBe(before + 2);
    expect(getState().doc.dirty).toBe(true);

    const otherId = 'revision-test-other-document';
    setState({ doc: { ...getState().doc, id: otherId, dirty: false } });
    markDirty();
    expect(documentRevision(id)).toBe(before + 2);
    expect(documentRevision(otherId)).toBe(1);
  });
});

describe('mail-merge field escaping', () => {
  it('escapes untrusted CSV field names in attributes and visible text', () => {
    const markup = mergeFieldMarkup('First" onclick="alert(1)&<last>');
    expect(markup).toContain('First&quot; onclick=&quot;alert(1)&amp;&lt;last&gt;');
    expect(markup).not.toContain('data-instr="MERGEFIELD First" onclick=');
    expect(markup).not.toContain('<last>');
  });
});
