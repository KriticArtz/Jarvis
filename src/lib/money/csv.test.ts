import { describe, expect, it } from "vitest";
import { applyMapping, guessMapping, parseAmount, parseCsv, parseDate } from "./csv";
import { guessCategory } from "./guess-category";

describe("parseCsv", () => {
  it("reads quoted fields, doubled quotes, CRLF and a BOM", () => {
    const rows = parseCsv('\uFEFFDate,Description,Amount\r\n12/01/2026,"TRADER JOE\'S #123, OAKLAND",-45.10\r\n12/02/2026,"He said ""hi""",5\r\n\r\n');
    expect(rows).toEqual([
      ["Date", "Description", "Amount"],
      ["12/01/2026", "TRADER JOE'S #123, OAKLAND", "-45.10"],
      ["12/02/2026", 'He said "hi"', "5"],
    ]);
  });
  it("detects semicolon and tab delimiters", () => {
    expect(parseCsv("a;b;c\n1;2;3")[1]).toEqual(["1", "2", "3"]);
    expect(parseCsv("a\tb\n1\t2")[1]).toEqual(["1", "2"]);
  });
});

describe("parseDate", () => {
  it("reads the common formats", () => {
    expect(parseDate("2026-12-28", "mdy")).toBe("2026-12-28");
    expect(parseDate("12/28/2026", "mdy")).toBe("2026-12-28");
    expect(parseDate("28/12/2026", "dmy")).toBe("2026-12-28");
    expect(parseDate("12/28/26", "mdy")).toBe("2026-12-28");
    expect(parseDate("28.12.2026", "dmy")).toBe("2026-12-28");
    expect(parseDate("Dec 28, 2026", "mdy")).toBe("2026-12-28");
    expect(parseDate("28 Dec 2026", "mdy")).toBe("2026-12-28");
    expect(parseDate("20261228", "mdy")).toBe("2026-12-28");
    expect(parseDate("2026-12-28T10:00:00", "mdy")).toBe("2026-12-28");
  });
  it("rejects impossible dates and non-dates", () => {
    expect(parseDate("02/30/2026", "mdy")).toBeNull();
    expect(parseDate("13/13/2026", "mdy")).toBeNull();
    expect(parseDate("Groceries", "mdy")).toBeNull();
    expect(parseDate("45.10", "mdy")).toBeNull();
  });
});

describe("parseAmount", () => {
  it("reads signs, currency, parentheses and CR/DR", () => {
    expect(parseAmount("-12.50")).toBe(-12.5);
    expect(parseAmount("$1,234.56")).toBe(1234.56);
    expect(parseAmount("(12.50)")).toBe(-12.5);
    expect(parseAmount("-$9.99")).toBe(-9.99);
    expect(parseAmount("12.50 DR")).toBe(-12.5);
    expect(parseAmount("12.50 CR")).toBe(12.5);
    expect(parseAmount("1.234,56")).toBe(1234.56);
    expect(parseAmount("12,5")).toBe(12.5);
    expect(parseAmount("12-")).toBe(-12);
  });
  it("returns null for anything else", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("Debit")).toBeNull();
    expect(parseAmount("12/28/2026")).toBeNull();
  });
});

describe("guessMapping + applyMapping", () => {
  it("handles Date, Description, Amount with a balance column", () => {
    const rows = parseCsv("Posting Date,Description,Amount,Type,Balance\n12/01/2026,PAYROLL ACME,2500.00,ACH_CREDIT,3100.00\n12/02/2026,WHOLE FOODS,-82.40,DEBIT_CARD,3017.60\n12/03/2026,NETFLIX.COM,-15.49,DEBIT_CARD,3002.11");
    const m = guessMapping(rows)!;
    expect(m).toMatchObject({ hasHeader: true, date: 0, description: 1, amount: 2, debit: null, credit: null, dateOrder: "mdy" });
    const out = applyMapping(rows, m);
    expect(out.skipped).toBe(0);
    expect(out.rows).toEqual([
      { date: "2026-12-01", description: "PAYROLL ACME", amount: 2500 },
      { date: "2026-12-02", description: "WHOLE FOODS", amount: -82.4 },
      { date: "2026-12-03", description: "NETFLIX.COM", amount: -15.49 },
    ]);
  });
  it("handles separate debit and credit columns", () => {
    const rows = parseCsv("Date,Details,Debit,Credit,Balance\n2026-12-01,Salary,,2500.00,3100\n2026-12-02,Coffee,4.50,,3095.50");
    const m = guessMapping(rows)!;
    expect(m).toMatchObject({ date: 0, description: 1, amount: null, debit: 2, credit: 3, dateOrder: "ymd" });
    expect(applyMapping(rows, m).rows.map((r) => r.amount)).toEqual([2500, -4.5]);
  });
  it("guesses columns with no header, and day-first dates", () => {
    const rows = parseCsv("28/11/2026,-12.00,Tesco Stores\n30/11/2026,-3.20,Pret A Manger\n01/12/2026,1500.00,Salary");
    const m = guessMapping(rows)!;
    expect(m).toMatchObject({ hasHeader: false, date: 0, amount: 1, description: 2, dateOrder: "dmy" });
    expect(applyMapping(rows, m).rows[0]).toEqual({ date: "2026-11-28", description: "Tesco Stores", amount: -12 });
  });
  it("flips cards that show purchases as positive, and skips rows it can't read", () => {
    const rows = parseCsv("Date,Description,Amount\n12/01/2026,AMAZON,25.00\n,Pending,3\n12/02/2026,PAYMENT THANK YOU,-500.00");
    const m = { ...guessMapping(rows)!, flip: true };
    const out = applyMapping(rows, m);
    expect(out.rows.map((r) => r.amount)).toEqual([-25, 500]);
    expect(out.skipped).toBe(1);
  });
  it("gives up when there is no date or amount", () => {
    expect(guessMapping(parseCsv("Name,Note\nA,B"))).toBeNull();
  });
});

describe("guessCategory", () => {
  it("makes a careful first guess", () => {
    expect(guessCategory("WHOLE FOODS MARKET #10", -82.4)).toBe("groceries");
    expect(guessCategory("NETFLIX.COM", -15.49)).toBe("entertainment");
    expect(guessCategory("PAYROLL ACME INC", 2500)).toBe("income");
    expect(guessCategory("PAYMENT THANK YOU", 500)).toBe("credit_card_payment");
    expect(guessCategory("Zelle to Sam", -40)).toBe("transfer");
    expect(guessCategory("SOMETHING ODD", -10)).toBe("other");
    expect(guessCategory("SOMETHING ODD", 10)).toBe("income");
    // A refund from a store stays in the store's category so it nets out.
    expect(guessCategory("TARGET REFUND", 20)).toBe("shopping");
  });
});
