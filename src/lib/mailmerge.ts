/**
 * Minimal Mail Merge support: CSV parsing (comma or semicolon, quoted
 * fields allowed) and `{{Поле}}` / `«Поле»` placeholder substitution
 * in an HTML template. Pure functions — unit-tested without a DOM.
 */

export function escapeHtmlText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function parseCsv(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const input = text.replace(/^\uFEFF/, "");
  if (!input.trim()) return { headers: [], rows: [] };
  const firstLine = input.split(/\r?\n/, 1)[0];
  const delimiter = countOutsideQuotes(firstLine, ";") > countOutsideQuotes(firstLine, ",") ? ";" : ",";
  const grid = parseCsvGrid(input, delimiter).filter((r) => r.some((c) => c.trim() !== ""));
  if (!grid.length) return { headers: [], rows: [] };
  const headers = grid[0].map((h) => h.trim());
  const rows = grid.slice(1).map((cells) => {
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = (cells[i] ?? "").trim(); });
    return row;
  });
  return { headers, rows };
}

function countOutsideQuotes(line: string, ch: string): number {
  let inQ = false;
  let n = 0;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQ = !inQ;
    else if (!inQ && c === ch) n++;
  }
  return n;
}

function parseCsvGrid(input: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQ = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (inQ) {
      if (c === '"') {
        if (input[i + 1] === '"') { cell += '"'; i++; }
        else inQ = false;
      } else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === delimiter) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && input[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      rows.push(row); row = [];
    } else cell += c;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}

export function mergeTemplate(html: string, row: Record<string, string>): string {
  let out = html;
  for (const [key, value] of Object.entries(row)) {
    const v = escapeHtmlText(value);
    out = out.split(`{{${key}}}`).join(v);
    out = out.split(`«${key}»`).join(v);
  }
  return out;
}

export function mergeFieldName(header: string): string {
  return `{{${header}}}`;
}
