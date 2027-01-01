import { lstatSync, readFileSync } from "node:fs";

// These files can contain private data. Callers must never print input, a
// path, a parser exception or a stack trace. Only accept regular local files.
export function readLocal(file) {
  const stat = lstatSync(file);
  if (!stat.isFile() || !stat.size || stat.size > 64 * 1024 * 1024) throw Error();
  const text = new globalThis.TextDecoder("utf-8", { fatal: true }).decode(readFileSync(file));
  if (text.includes("\0")) throw Error();
  return text;
}

// Spreadsheet downloads can contain quoted delimiters, newlines and escaped
// quotes. An unclosed quote or a ragged row must not shift a birth or price.
export function readTable(text, delimiter) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  let closed = false;
  const endField = () => {
    row.push(field);
    field = "";
    closed = false;
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') { field += char; i++; }
      else { quoted = false; closed = true; }
    } else if (char === delimiter) {
      endField();
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      endField();
      rows.push(row);
      row = [];
    } else if (closed) throw Error();
    else if (char === '"' && !field) quoted = true;
    else field += char;
  }
  if (quoted) throw Error();
  if (row.length || field || closed) { endField(); rows.push(row); }
  while (rows.length && rows.at(-1).every(value => value === "")) rows.pop();
  if (rows.length < 2 || rows.some(r => r.length !== rows[0].length)) throw Error();
  return rows;
}

export function readRecords(file) {
  const input = readLocal(file);
  if (/\.json$/i.test(file)) return JSON.parse(input);
  if (!/\.[ct]sv$/i.test(file)) throw Error();
  const [headers, ...rows] = readTable(input, /\.tsv$/i.test(file) ? "\t" : ",");
  if (headers.some(h => !h.trim() || h !== h.trim()) || new Set(headers).size !== headers.length) throw Error();
  return rows.map(row => Object.fromEntries(headers.map((h, i) => [h, row[i]])));
}
