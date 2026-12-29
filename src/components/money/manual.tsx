"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Plus, Trash2 } from "lucide-react";
import { deleteManualAccount, deleteManualEntry, finishImport, importTransactions, saveManualAccount, saveManualEntry, type ImportChunk } from "@/lib/actions/money-manual";
import { BUDGET_CATEGORIES, CATEGORIES, type CategoryKey } from "@/lib/money/categories";
import { applyMapping, guessMapping, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, parseCsv, type CsvMapping, type ImportRow } from "@/lib/money/csv";
import { guessCategory } from "@/lib/money/guess-category";
import { categoryLabel } from "@/lib/money/categories";
import { money, shortDate } from "@/lib/money/format";
import type { MoneyAccount } from "@/lib/money/summary";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, Select } from "@/components/ui/field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { Amount } from "./amount";

/**
 * Money kept by hand: add an account and its balance, log spending or
 * income, import a bank's CSV export. Works with no bank linked, for
 * everyone, and feeds the same overview, budget, goals and recurring views.
 */

export type ManualAccount = Pick<MoneyAccount, "id" | "name" | "type" | "subtype" | "currentBalance" | "creditLimit">;

export const ACCOUNT_KINDS = [
  { value: "checking", label: "Checking" },
  { value: "savings", label: "Savings" },
  { value: "cash", label: "Cash" },
  { value: "credit", label: "Credit card" },
  { value: "loan", label: "Loan" },
  { value: "investment", label: "Investments" },
  { value: "other", label: "Other asset" },
] as const;
type Kind = (typeof ACCOUNT_KINDS)[number]["value"];

export function kindOf(a: Pick<MoneyAccount, "type" | "subtype">): Kind {
  if (a.type === "depository") return a.subtype === "savings" ? "savings" : a.subtype === "cash" ? "cash" : "checking";
  return a.type;
}
const owes = (k: Kind) => k === "credit" || k === "loan";

// ------------------------------------------------------------------ account

export function AccountSheet({ account, onClose, onSaved }: { account: ManualAccount | null; onClose: () => void; onSaved?: (id: string) => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<Kind>(account ? kindOf(account) : "checking");
  const [name, setName] = useState(account?.name ?? "");
  const [balance, setBalance] = useState(account?.currentBalance != null ? String(account.currentBalance) : "");
  const [limit, setLimit] = useState(account?.creditLimit != null ? String(account.creditLimit) : "");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isEveryday = account?.subtype === "spending";

  const save = () =>
    start(async () => {
      setError(null);
      const res = await saveManualAccount({ id: account?.id, name: name || ACCOUNT_KINDS.find((k) => k.value === kind)!.label, kind, balance, creditLimit: kind === "credit" ? limit : null });
      if (!res.ok) return setError(res.error ?? "Couldn't save that.");
      toast({ title: res.message ?? "Saved", tone: "success" });
      if (res.id) onSaved?.(res.id);
      onClose();
      router.refresh();
    });
  const remove = () =>
    start(async () => {
      if (!account) return;
      const res = await deleteManualAccount(account.id);
      toast({ title: res.ok ? (res.message ?? "Removed") : "Couldn't remove it", description: res.ok ? undefined : res.error, tone: res.ok ? "neutral" : "danger" });
      if (res.ok) {
        onClose();
        router.refresh();
      }
    });

  return (
    <Sheet
      open
      onClose={onClose}
      title={account ? `Edit ${account.name}` : "Add an account"}
      description={account ? undefined : "Type the balance from your banking app. Update it whenever you like."}
      footer={
        confirmDelete ? (
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Keep it
            </Button>
            <Button variant="danger" onClick={remove} disabled={pending}>
              {pending ? "Removing…" : "Remove account and its entries"}
            </Button>
          </>
        ) : (
          <>
            {account ? (
              <Button variant="ghost" onClick={() => setConfirmDelete(true)} className="sm:mr-auto">
                <Trash2 className="size-4" aria-hidden /> Remove
              </Button>
            ) : null}
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="gold" onClick={save} disabled={pending}>
              {pending ? "Saving…" : account ? "Save" : "Add account"}
            </Button>
          </>
        )
      }
    >
      {confirmDelete ? (
        <p className="text-[15px] leading-relaxed text-muted">Everything you logged or imported into {account?.name} is removed too. Your real bank account isn’t affected.</p>
      ) : (
        <div className="flex flex-col gap-5">
          <Field label="Type" htmlFor="acct-kind">
            <Select id="acct-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)} disabled={isEveryday}>
              {ACCOUNT_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Name" htmlFor="acct-name">
            <Input id="acct-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={ACCOUNT_KINDS.find((k) => k.value === kind)!.label} autoComplete="off" />
          </Field>
          <Field
            label={owes(kind) ? "Amount owed" : "Current balance"}
            htmlFor="acct-balance"
            hint={isEveryday ? "Optional. Leave blank to just track spending." : owes(kind) ? "What you owe today, as a positive number." : "Logging spending here moves this balance for you."}
          >
            <Input id="acct-balance" inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="0.00" autoComplete="off" />
          </Field>
          {kind === "credit" ? (
            <Field label="Credit limit" htmlFor="acct-limit" hint="Optional.">
              <Input id="acct-limit" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="0.00" autoComplete="off" />
            </Field>
          ) : null}
          <FormMessage>{error}</FormMessage>
        </div>
      )}
    </Sheet>
  );
}

// ------------------------------------------------------------------ entry

export interface EditableEntry {
  id: string;
  name: string;
  amount: number;
  category: string;
  date: string;
  accountId: string;
}

const SPEND_CATEGORIES = BUDGET_CATEGORIES;
const IN_CATEGORIES: CategoryKey[] = ["income", "transfer", "credit_card_payment", "other"];

export function EntrySheet({ entry, accounts, today, onClose }: { entry: EditableEntry | null; accounts: ManualAccount[]; today: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [direction, setDirection] = useState<"out" | "in">(entry && entry.amount > 0 ? "in" : "out");
  const [amount, setAmount] = useState(entry ? String(Math.abs(entry.amount)) : "");
  const [name, setName] = useState(entry?.name ?? "");
  const [category, setCategory] = useState<string>(entry?.category ?? "groceries");
  const [date, setDate] = useState(entry?.date ?? today);
  const [accountId, setAccountId] = useState(entry?.accountId ?? accounts.find((a) => a.type === "depository" && a.subtype !== "spending")?.id ?? accounts[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const categories = direction === "out" ? SPEND_CATEGORIES : IN_CATEGORIES;
  const pickDirection = (d: "out" | "in") => {
    setDirection(d);
    setCategory(d === "in" ? "income" : "groceries");
  };

  const save = () =>
    start(async () => {
      setError(null);
      const res = await saveManualEntry({ id: entry?.id, accountId, direction, amount, name: name || categoryLabel(category), category, date });
      if (!res.ok) return setError(res.error ?? "Couldn't save that.");
      toast({ title: res.message ?? "Saved", tone: "success" });
      onClose();
      router.refresh();
    });
  const remove = () =>
    start(async () => {
      if (!entry) return;
      const res = await deleteManualEntry(entry.id);
      toast({ title: res.ok ? "Entry deleted" : "Couldn't delete it", description: res.ok ? undefined : res.error, tone: res.ok ? "neutral" : "danger" });
      if (res.ok) {
        onClose();
        router.refresh();
      }
    });

  return (
    <Sheet
      open
      onClose={onClose}
      title={entry ? "Edit entry" : direction === "out" ? "Log spending" : "Log income"}
      footer={
        <>
          {entry ? (
            <Button variant="ghost" onClick={remove} disabled={pending} className="sm:mr-auto">
              <Trash2 className="size-4" aria-hidden /> Delete
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="gold" onClick={save} disabled={pending}>
            {pending ? "Saving…" : entry ? "Save" : "Log it"}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <SegmentedControl
          aria-label="Money out or in"
          options={[
            { value: "out", label: "Spent" },
            { value: "in", label: "Received" },
          ]}
          value={direction}
          onChange={pickDirection}
        />
        <Field label="Amount" htmlFor="entry-amount">
          <Input id="entry-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" autoComplete="off" autoFocus={!entry} className="type-num text-[22px]" />
        </Field>
        <Field label="What for" htmlFor="entry-name">
          <Input id="entry-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder={direction === "out" ? "Groceries at Trader Joe’s" : "Paycheck"} autoComplete="off" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category" htmlFor="entry-category">
            <Select id="entry-category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {(categories.includes(category as CategoryKey) ? categories : [category as CategoryKey, ...categories]).map((c) => (
                <option key={c} value={c}>
                  {CATEGORIES[c]?.label ?? "Other"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date" htmlFor="entry-date">
            <Input id="entry-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {accounts.length ? (
          <Field label="Account" htmlFor="entry-account">
            <Select id="entry-account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <FormMessage>{error}</FormMessage>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

// ------------------------------------------------------------------ CSV import

const colName = (header: string[], i: number) => (header[i] ? header[i] : `Column ${i + 1}`);

export function ImportSheet({ accounts, onClose, today }: { accounts: ManualAccount[]; onClose: () => void; today: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const importable = accounts.filter((a) => a.subtype !== "spending");
  const [accountId, setAccountId] = useState(importable[0]?.id ?? "");
  const [adding, setAdding] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [table, setTable] = useState<string[][] | null>(null);
  const [mapping, setMapping] = useState<CsvMapping | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  const result = useMemo(() => (table && mapping ? applyMapping(table, mapping) : null), [table, mapping]);
  const header = table && mapping?.hasHeader ? table[0] : [];
  const width = table ? Math.max(...table.slice(0, 20).map((r) => r.length)) : 0;

  async function readFile(file: File) {
    setError(null);
    setTable(null);
    setMapping(null);
    setFileName(file.name);
    if (file.size > MAX_IMPORT_BYTES) return setError("That file is over 2 MB. Export a shorter date range and try again.");
    const rows = parseCsv(await file.text());
    if (rows.length > MAX_IMPORT_ROWS + 1) return setError(`That file has more than ${MAX_IMPORT_ROWS.toLocaleString()} rows. Export a shorter date range and try again.`);
    const m = guessMapping(rows);
    if (!m) return setError("We couldn’t find a date and an amount column. Is this the CSV export from your bank?");
    setTable(rows);
    setMapping(m);
  }

  const run = () =>
    start(async () => {
      if (!result?.rows.length || !accountId) return;
      setError(null);
      // Identical rows (two $5 coffees on one day) are numbered, so they stay two entries and a re-import skips both.
      const seen = new Map<string, number>();
      const rows: ImportChunk["rows"] = result.rows.map((r) => {
        const key = `${r.date}|${r.amount}|${r.description.toLowerCase()}`;
        const n = seen.get(key) ?? 0;
        seen.set(key, n + 1);
        return { ...r, n };
      });
      let added = 0;
      let duplicates = 0;
      for (let i = 0; i < rows.length; i += 1000) {
        setProgress(`Importing ${Math.min(i + 1000, rows.length).toLocaleString()} of ${rows.length.toLocaleString()}…`);
        const res = await importTransactions({ accountId, rows: rows.slice(i, i + 1000) });
        if (!res.ok) {
          setProgress(null);
          setError(res.error ?? "The import stopped. Nothing after this point was saved; importing again is safe.");
          return;
        }
        added += res.added ?? 0;
        duplicates += res.duplicates ?? 0;
      }
      await finishImport();
      setProgress(null);
      toast({
        title: added ? `${added.toLocaleString()} transaction${added === 1 ? "" : "s"} imported` : "Nothing new to import",
        description: duplicates ? `${duplicates.toLocaleString()} were already here and were skipped.` : "Categories are a first guess. Tap any entry to change it.",
        tone: "success",
      });
      onClose();
      router.refresh();
    });

  const set = (patch: Partial<CsvMapping>) => setMapping((m) => (m ? { ...m, ...patch } : m));
  const columns = [...Array(width).keys()];
  const amountMode = mapping?.amount !== null ? String(mapping?.amount) : "split";

  if (adding) return <AccountSheet account={null} onClose={() => setAdding(false)} onSaved={(id) => setAccountId(id)} />;

  return (
    <Sheet
      open
      onClose={onClose}
      size="lg"
      title="Import a bank CSV"
      description="In your bank’s website, download transactions as CSV, then choose the file here. It’s read in your browser; only the rows go to your account."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="gold" onClick={run} disabled={pending || !result?.rows.length || !accountId}>
            {progress ?? (result?.rows.length ? `Import ${result.rows.length.toLocaleString()} transactions` : "Import")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="Into account" htmlFor="import-account">
          <div className="flex gap-2">
            <Select id="import-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className="flex-1">
              {importable.length ? null : <option value="">Add an account first</option>}
              {importable.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
            <Button variant="secondary" onClick={() => setAdding(true)} className="h-12">
              <Plus className="size-4" aria-hidden /> New
            </Button>
          </div>
        </Field>

        <label
          className={cn(
            "flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-panel border border-dashed border-hairline bg-surface-2/50 px-4 py-5 text-center transition-colors hover:bg-surface-2 focus-within:ring-4 focus-within:ring-ring",
          )}
        >
          <FileUp className="size-5 text-muted" aria-hidden />
          <span className="text-[15px] font-medium">{fileName ?? "Choose a CSV file"}</span>
          <span className="text-[13px] text-muted">{fileName ? "Choose a different file" : "Up to 5,000 rows"}</span>
          <input type="file" accept=".csv,text/csv,.txt" className="sr-only" onChange={(e) => e.target.files?.[0] && void readFile(e.target.files[0])} />
        </label>

        <FormMessage>{error}</FormMessage>

        {mapping && table ? (
          <>
            <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <legend className="mb-2 text-[14px] font-medium">Columns (we guessed; change any that are wrong)</legend>
              <Field label="Date" htmlFor="map-date">
                <Select id="map-date" value={mapping.date} onChange={(e) => set({ date: Number(e.target.value) })}>
                  {columns.map((i) => (
                    <option key={i} value={i}>
                      {colName(header, i)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Description" htmlFor="map-desc">
                <Select id="map-desc" value={mapping.description} onChange={(e) => set({ description: Number(e.target.value) })}>
                  {columns.map((i) => (
                    <option key={i} value={i}>
                      {colName(header, i)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Amount" htmlFor="map-amount">
                <Select
                  id="map-amount"
                  value={amountMode}
                  onChange={(e) =>
                    e.target.value === "split"
                      ? set({ amount: null, debit: mapping.debit ?? columns.find((i) => i !== mapping.date && i !== mapping.description) ?? 0, credit: mapping.credit ?? columns.findLast((i) => i !== mapping.date && i !== mapping.description) ?? 0 })
                      : set({ amount: Number(e.target.value), debit: null, credit: null })
                  }
                >
                  {columns.map((i) => (
                    <option key={i} value={i}>
                      {colName(header, i)}
                    </option>
                  ))}
                  <option value="split">Two columns (out / in)</option>
                </Select>
              </Field>
              <Field label="Date format" htmlFor="map-order">
                <Select id="map-order" value={mapping.dateOrder} onChange={(e) => set({ dateOrder: e.target.value as CsvMapping["dateOrder"] })}>
                  <option value="mdy">Month first (12/28)</option>
                  <option value="dmy">Day first (28/12)</option>
                  <option value="ymd">Year first (2026-12-28)</option>
                </Select>
              </Field>
              {mapping.amount === null ? (
                <>
                  <Field label="Money out" htmlFor="map-debit">
                    <Select id="map-debit" value={mapping.debit ?? 0} onChange={(e) => set({ debit: Number(e.target.value) })}>
                      {columns.map((i) => (
                        <option key={i} value={i}>
                          {colName(header, i)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Money in" htmlFor="map-credit">
                    <Select id="map-credit" value={mapping.credit ?? 0} onChange={(e) => set({ credit: Number(e.target.value) })}>
                      {columns.map((i) => (
                        <option key={i} value={i}>
                          {colName(header, i)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </>
              ) : null}
            </fieldset>
            <label className="flex min-h-11 items-center gap-3 text-[14px]">
              <input type="checkbox" checked={mapping.flip} onChange={(e) => set({ flip: e.target.checked })} className="size-5 accent-[var(--accent)]" />
              Purchases show as positive numbers in this file (common for credit cards)
            </label>
            {result ? <Preview rows={result.rows} skipped={result.skipped} today={today} /> : null}
          </>
        ) : null}
      </div>
    </Sheet>
  );
}

function Preview({ rows, skipped, today }: { rows: ImportRow[]; skipped: number; today: string }) {
  const out = rows.filter((r) => r.amount < 0).reduce((s, r) => s - r.amount, 0);
  const inn = rows.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0);
  const span = rows.length ? [rows.reduce((m, r) => (r.date < m ? r.date : m), rows[0].date), rows.reduce((m, r) => (r.date > m ? r.date : m), rows[0].date)] : null;
  return (
    <div>
      <p className="text-[14px] text-muted" aria-live="polite">
        <span className="font-medium text-foreground">{rows.length.toLocaleString()} transactions</span>
        {span ? ` from ${shortDate(span[0], today)} to ${shortDate(span[1], today)}` : ""} · {money(out)} out · {money(inn)} in
        {skipped ? ` · ${skipped} row${skipped === 1 ? "" : "s"} without a date or amount skipped` : ""}
      </p>
      <ul className="mt-3 divide-y divide-hairline border-y border-hairline">
        {rows.slice(0, 6).map((r, i) => (
          <li key={i} className="flex min-h-12 items-center gap-3 py-2">
            <span className="type-num w-14 shrink-0 text-[13px] text-muted">{shortDate(r.date, today)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px]">{r.description}</span>
              <span className="block text-[12px] text-muted">{categoryLabel(guessCategory(r.description, r.amount))}</span>
            </span>
            <Amount value={r.amount} className="text-[14px]" />
          </li>
        ))}
      </ul>
      {rows.length > 6 ? <p className="mt-2 text-[13px] text-muted">…and {(rows.length - 6).toLocaleString()} more.</p> : null}
    </div>
  );
}

// ------------------------------------------------------------------ actions

/** The three hand-kept actions, with their sheets. `hero` is the empty-state layout. */
export function ManualActions({ accounts, today, layout = "row" }: { accounts: ManualAccount[]; today: string; layout?: "row" | "hero" }) {
  const [open, setOpen] = useState<"account" | "entry" | "import" | null>(null);
  return (
    <>
      <div className={cn("flex flex-wrap items-center gap-2", layout === "hero" && "gap-3")}>
        {layout === "hero" ? (
          <>
            <Button variant="gold" size="lg" onClick={() => setOpen("account")}>
              <Plus className="size-4" aria-hidden /> Add an account
            </Button>
            <Button variant="secondary" size="lg" onClick={() => setOpen("entry")}>
              Log spending
            </Button>
            <Button variant="secondary" size="lg" onClick={() => setOpen("import")}>
              <FileUp className="size-4" aria-hidden /> Import a bank CSV
            </Button>
          </>
        ) : (
          <>
            <Button variant="gold" onClick={() => setOpen("entry")}>
              <Plus className="size-4" aria-hidden /> Log
            </Button>
            <Button variant="secondary" onClick={() => setOpen("import")}>
              <FileUp className="size-4" aria-hidden /> Import CSV
            </Button>
          </>
        )}
      </div>
      {open === "account" ? <AccountSheet account={null} onClose={() => setOpen(null)} /> : null}
      {open === "entry" ? <EntrySheet entry={null} accounts={accounts} today={today} onClose={() => setOpen(null)} /> : null}
      {open === "import" ? <ImportSheet accounts={accounts} today={today} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
