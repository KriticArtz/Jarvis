/**
 * Bank CSV import (pure, unit-tested). Every bank exports a slightly
 * different file, so this reads the common shapes and guesses the columns,
 * and the person can correct the guess before anything is saved:
 *
 *   Date, Description, Amount                (one signed amount column)
 *   Date, Description, Debit, Credit         (money out / money in columns)
 *   no header row at all                     (columns guessed from the values)
 *
 * Dates: 2026-12-28, 12/28/2026, 28/12/2026, 12/28/26, 28.12.2026, "Dec 28, 2026".
 * Amounts: -12.50, (12.50), $1,234.56, 12.50 CR / DR, "1.234,56" (comma decimals).
 * Result: amount > 0 is money in, < 0 is money out (the app's convention).
 */

export const MAX_IMPORT_ROWS = 5000;
export const MAX_IMPORT_BYTES = 2_000_000;

export type DateOrder = "ymd" | "mdy" | "dmy";
export interface CsvMapping {
  hasHeader: boolean;
  date: number;
  description: number;
  /** One signed amount column… */
  amount: number | null;
  /** …or separate money-out / money-in columns. */
  debit: number | null;
  credit: number | null;
  dateOrder: DateOrder;
  /** Purchases show as positive numbers (common in credit card exports): flip the sign. */
  flip: boolean;
}
export interface ImportRow {
  date: string;
  description: string;
  amount: number;
}

// ------------------------------------------------------------------ parsing

function detectDelimiter(text: string): string {
  const firstLines = text.split(/\r?\n/).slice(0, 5).join("\n");
  const count = (d: string) => firstLines.split(d).length - 1;
  const options = [",", ";", "\t", "|"].map((d) => ({ d, n: count(d) }));
  options.sort((a, b) => b.n - a.n);
  return options[0].n > 0 ? options[0].d : ",";
}

/** RFC 4180-ish: quoted fields, doubled quotes, CRLF/LF, a BOM, blank lines dropped. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const delim = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field.trim() === "") {
      quoted = true;
      field = "";
    } else if (ch === delim) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  row.push(field.trim());
  if (row.some((f) => f !== "")) rows.push(row);
  return rows;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += y >= 70 ? 1900 : 2000;
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return dt.toISOString().slice(0, 10);
}

/** A date cell → YYYY-MM-DD, or null. `order` settles 03/04/2026 (March 4 or 3 April). */
export function parseDate(raw: string, order: DateOrder): string | null {
  const s = raw.trim().replace(/[T ]\d{1,2}:\d{2}(:\d{2})?.*$/, "");
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);
  if (m) return order === "dmy" ? iso(+m[3], +m[2], +m[1]) : iso(+m[3], +m[1], +m[2]);
  // "Dec 28, 2026", "28 Dec 2026", "28-Dec-2026"
  m = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{2,4})$/i);
  if (m && MONTHS.includes(m[1].toLowerCase())) return iso(+m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
  m = s.match(/^(\d{1,2})[\s-]([a-z]{3})[a-z]*\.?[\s-](\d{2,4})$/i);
  if (m && MONTHS.includes(m[2].toLowerCase())) return iso(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  return null;
}

/** A money cell → number (negative for money out when the file says so), or null. */
export function parseAmount(raw: string): number | null {
  let s = raw.trim();
  if (!s) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(s)) {
    sign = -1;
    s = s.slice(1, -1);
  }
  const cr = /\s*(cr|dr)\.?$/i.exec(s);
  if (cr) {
    if (cr[1].toLowerCase() === "dr") sign *= -1;
    s = s.slice(0, cr.index);
  }
  s = s.replace(/[$€£¥\s]|usd|eur|gbp|cad|aud/gi, "");
  if (s.startsWith("-")) {
    sign *= -1;
    s = s.slice(1);
  } else if (s.endsWith("-")) {
    sign *= -1;
    s = s.slice(0, -1);
  } else if (s.startsWith("+")) s = s.slice(1);
  if (!/^[\d.,']+$/.test(s) || !/\d/.test(s)) return null;
  // "1.234,56" or "12,50": comma is the decimal mark. Otherwise commas group thousands.
  if (/,\d{1,2}$/.test(s) && !/\.\d{1,2}$/.test(s)) s = s.replace(/[.']/g, "").replace(",", ".");
  else s = s.replace(/[,']/g, "");
  const n = Number(s);
  if (!Number.isFinite(n) || n >= 100_000_000) return null;
  return Math.round(sign * n * 100) / 100;
}

// ------------------------------------------------------------------ column guessing

const H_DATE = /date|posted|posting|day|datum|fecha/i;
const H_DATE_PREFER = /^(transaction|trans\.?|posted|posting)?\s*date$/i;
const H_DESC = /description|payee|merchant|name|memo|details|narrative|particulars|reference|transaction$/i;
const H_DEBIT = /debit|withdrawal|money out|paid out|spent|outflow|charge/i;
const H_CREDIT = /credit|deposit|money in|paid in|received|inflow/i;
const H_AMOUNT = /amount|value|sum|total/i;
const H_SKIP = /balance|running|type|status|category|check|card|account/i;

function guessDateOrder(values: string[]): DateOrder {
  let dmy = 0;
  let mdy = 0;
  let ymd = 0;
  for (const v of values) {
    const m = v.trim().match(/^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})/);
    if (!m) continue;
    if (m[1].length === 4) ymd++;
    else if (+m[1] > 12) dmy++;
    else if (+m[2] > 12) mdy++;
  }
  if (ymd && !dmy && !mdy) return "ymd";
  return dmy > mdy ? "dmy" : "mdy";
}

const share = (values: string[], ok: (v: string) => boolean) => (values.length ? values.filter(ok).length / values.length : 0);

/** Best guess at which column is which. The person can change it before importing. */
export function guessMapping(rows: string[][]): CsvMapping | null {
  if (!rows.length) return null;
  const width = Math.max(...rows.slice(0, 20).map((r) => r.length));
  const first = rows[0];
  const hasHeader = first.every((c) => parseAmount(c) === null && parseDate(c, "mdy") === null) && first.some((c) => /[a-z]/i.test(c));
  const body = rows.slice(hasHeader ? 1 : 0, (hasHeader ? 1 : 0) + 50);
  const col = (i: number) => body.map((r) => r[i] ?? "").filter((v) => v !== "");
  const header = hasHeader ? first.map((h) => h.trim()) : [];
  const dateOrder = (i: number) => guessDateOrder(col(i));
  const isDateCol = (i: number) => share(col(i), (v) => parseDate(v, "mdy") !== null || parseDate(v, "dmy") !== null) > 0.8;
  const isNumCol = (i: number) => share(col(i), (v) => parseAmount(v) !== null) > 0.8 && !isDateCol(i);
  const cols = [...Array(width).keys()];
  const byHeader = (re: RegExp, pred: (i: number) => boolean, avoid?: RegExp) => cols.find((i) => re.test(header[i] ?? "") && !(avoid && avoid.test(header[i] ?? "")) && pred(i));

  let date = hasHeader ? (cols.find((i) => H_DATE_PREFER.test(header[i] ?? "") && isDateCol(i)) ?? byHeader(H_DATE, isDateCol)) : undefined;
  date ??= cols.find(isDateCol);
  if (date === undefined) return null;

  let amount: number | undefined;
  let debit: number | undefined;
  let credit: number | undefined;
  if (hasHeader) {
    const loose = (i: number) => share(col(i), (v) => parseAmount(v) !== null) > 0.3 || col(i).length < body.length * 0.7;
    debit = byHeader(H_DEBIT, loose, /balance/i);
    credit = byHeader(H_CREDIT, loose, /balance/i);
    if (debit === undefined || credit === undefined || debit === credit) {
      debit = credit = undefined;
      amount = byHeader(H_AMOUNT, isNumCol, H_SKIP) ?? byHeader(H_AMOUNT, isNumCol);
    }
  }
  if (amount === undefined && debit === undefined) amount = cols.find((i) => i !== date && isNumCol(i) && !H_SKIP.test(header[i] ?? ""));
  if (amount === undefined && debit === undefined) return null;

  const used = new Set([date, amount, debit, credit].filter((v): v is number => v !== undefined));
  const textScore = (i: number) => col(i).reduce((sum, v) => sum + (parseAmount(v) === null && parseDate(v, "mdy") === null ? v.length : 0), 0);
  let description = hasHeader ? byHeader(H_DESC, (i) => !used.has(i), /category|type/i) : undefined;
  description ??= cols.filter((i) => !used.has(i)).sort((a, b) => textScore(b) - textScore(a))[0];
  if (description === undefined) return null;

  return { hasHeader, date, description, amount: amount ?? null, debit: debit ?? null, credit: credit ?? null, dateOrder: dateOrder(date), flip: false };
}

// ------------------------------------------------------------------ rows

/** Apply a mapping. Rows without a readable date or amount are counted, not guessed. */
export function applyMapping(rows: string[][], m: CsvMapping): { rows: ImportRow[]; skipped: number } {
  const out: ImportRow[] = [];
  let skipped = 0;
  for (const r of rows.slice(m.hasHeader ? 1 : 0)) {
    const date = parseDate(r[m.date] ?? "", m.dateOrder);
    let amount: number | null = null;
    if (m.amount !== null) amount = parseAmount(r[m.amount] ?? "");
    else if (m.debit !== null && m.credit !== null) {
      const out_ = parseAmount(r[m.debit] ?? "");
      const in_ = parseAmount(r[m.credit] ?? "");
      if (out_ !== null || in_ !== null) amount = Math.round((Math.abs(in_ ?? 0) - Math.abs(out_ ?? 0)) * 100) / 100;
    }
    const description = (r[m.description] ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (!date || amount === null || amount === 0) {
      skipped++;
      continue;
    }
    out.push({ date, description: description || "Transaction", amount: m.flip ? -amount : amount });
  }
  return { rows: out, skipped };
}
