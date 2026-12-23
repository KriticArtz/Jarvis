/**
 * CSV helpers for the waitlist export. Cells are RFC 4180 quoted, and any cell
 * that a spreadsheet would treat as a formula (=, +, -, @, tab, CR) is prefixed
 * with an apostrophe so an exported email or name can never run as a formula.
 */
export function csvCell(value: string | null | undefined): string {
  let v = value ?? "";
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\r\n]/.test(v) || v !== v.trim() ? `"${v.replace(/"/g, '""')}"` : v;
}

export function toCsv(header: string[], rows: (string | null | undefined)[][]): string {
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
