"use server";

import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import type { DB } from "@/lib/data/db";
import { createAdminClient } from "@/lib/supabase/admin";
import { CATEGORIES } from "@/lib/money/categories";
import { guessCategory } from "@/lib/money/guess-category";
import { merchantDisplay, merchantKey } from "@/lib/money/merchant";
import { refreshRecurring } from "@/lib/money/sync";
import { errorInfo, logError } from "@/lib/observability/log";
import { isoDate, uuid } from "@/lib/validation/schemas";
import { GENERIC_ERROR, NOT_SIGNED_IN, type ActionResult } from "./result";

/**
 * Money without a linked bank: accounts and balances added by hand, spending
 * and income logged by hand, and a bank's CSV export imported. Everything is
 * written with the person's own session, so the database's row-level rules
 * apply: only rows under their own "Added by you" connection can change, and
 * bank-synced data stays read-only.
 *
 * A logged entry moves its account's balance (spend $12 from Cash and Cash
 * goes down $12). Imported history doesn't: the file is the past, and the
 * balance you typed is today.
 */

const MAX_MANUAL_ACCOUNTS = 30;
const MAX_IMPORT_CHUNK = 1000;
/** What the person picks → the stored type and subtype (the same ones banks report). */
const KINDS = {
  checking: { type: "depository", subtype: "checking" },
  savings: { type: "depository", subtype: "savings" },
  cash: { type: "depository", subtype: "cash" },
  credit: { type: "credit", subtype: "credit card" },
  loan: { type: "loan", subtype: null },
  investment: { type: "investment", subtype: null },
  other: { type: "other", subtype: null },
} as const;
const KIND_KEYS = Object.keys(KINDS) as [keyof typeof KINDS, ...(keyof typeof KINDS)[]];
const CATEGORY_KEYS = Object.keys(CATEGORIES) as [string, ...string[]];

/** Spending on a card or loan raises what you owe; anywhere else it lowers the balance. */
const owes = (type: string) => type === "credit" || type === "loan";
const balanceEffect = (type: string, amount: number) => (owes(type) ? -amount : amount);
const round2 = (n: number) => Math.round(n * 100) / 100;

async function session() {
  const s = await getSessionUser();
  return s ? { db: s.supabase as DB, userId: s.userId } : null;
}

/** The person's one "Added by you" connection, created the first time it's needed. */
async function manualConnection(db: DB, userId: string): Promise<string | null> {
  const find = () => db.from("financial_connections").select("id").eq("user_id", userId).eq("provider", "manual").maybeSingle();
  const { data } = await find();
  if (data) return String(data.id);
  const { error } = await db.from("financial_connections").insert({ user_id: userId, provider: "manual", item_id: `manual:${userId}`, institution_name: "Added by you", history_status: "complete" });
  if (error && error.code !== "23505") {
    logError("money", "manual connection failed", { code: error.code });
    return null;
  }
  const again = await find();
  return again.data ? String(again.data.id) : null;
}

/** Recurring-payment detection runs on hand-kept entries too (best effort; needs the server key). */
async function afterChange(userId: string) {
  revalidatePath("/money", "layout");
  revalidatePath("/dashboard");
  const admin = createAdminClient();
  if (!admin) return;
  try {
    await refreshRecurring(admin, userId);
  } catch (err) {
    logError("money", "recurring refresh failed", { message: errorInfo(err).message });
  }
}

async function adjustBalance(db: DB, userId: string, accountId: string, delta: number) {
  if (!delta) return;
  const { data: a } = await db.from("financial_accounts").select("current_balance").eq("id", accountId).eq("user_id", userId).maybeSingle();
  if (!a || a.current_balance === null) return; // balance not tracked for this account
  await db
    .from("financial_accounts")
    .update({ current_balance: round2(Number(a.current_balance) + delta), last_synced_at: new Date().toISOString() })
    .eq("id", accountId)
    .eq("user_id", userId);
}

// ------------------------------------------------------------------ accounts

const money = z.coerce.number().min(-99_999_999, "That's too large.").max(99_999_999, "That's too large.");
const optionalMoney = z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), money.nullable());

const accountSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "Give the account a name.").max(80),
  kind: z.enum(KIND_KEYS),
  balance: optionalMoney,
  creditLimit: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().positive("Enter a limit above zero.").max(99_999_999).nullable()),
});
export type ManualAccountInput = z.input<typeof accountSchema>;

/** Add an account by hand, or rename it / update its balance. */
export async function saveManualAccount(input: ManualAccountInput): Promise<ActionResult & { id?: string }> {
  const s = await session();
  if (!s) return NOT_SIGNED_IN;
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the account." };
  const a = parsed.data;
  // Cards and loans store what's owed as a positive number, as banks report it.
  const { type, subtype } = KINDS[a.kind];
  const balance = a.balance === null ? null : owes(type) ? Math.abs(a.balance) : a.balance;
  const fields = {
    name: a.name,
    type,
    subtype,
    current_balance: balance,
    credit_limit: type === "credit" ? a.creditLimit : null,
    last_synced_at: new Date().toISOString(),
  };
  if (a.id) {
    const { data, error } = await s.db.from("financial_accounts").update(fields).eq("id", a.id).eq("user_id", s.userId).select("id");
    if (error || !data?.length) return GENERIC_ERROR; // includes a bank-linked account (read-only)
  } else {
    const conn = await manualConnection(s.db, s.userId);
    if (!conn) return GENERIC_ERROR;
    const { count } = await s.db.from("financial_accounts").select("id", { count: "exact", head: true }).eq("connection_id", conn);
    if ((count ?? 0) >= MAX_MANUAL_ACCOUNTS) return { ok: false, error: `You can add up to ${MAX_MANUAL_ACCOUNTS} accounts by hand.` };
    const { data: made, error } = await s.db
      .from("financial_accounts")
      .insert({ ...fields, user_id: s.userId, connection_id: conn, provider_account_id: `manual:${randomUUID()}` })
      .select("id")
      .single();
    if (error || !made) return GENERIC_ERROR;
    a.id = String(made.id);
    revalidatePath("/money", "layout");
    revalidatePath("/dashboard");
    return { ok: true, id: a.id, message: "Account added." };
  }
  revalidatePath("/money", "layout");
  revalidatePath("/dashboard");
  return { ok: true, id: a.id, message: "Account updated." };
}

/** Remove a hand-added account and everything logged or imported into it. */
export async function deleteManualAccount(id: string): Promise<ActionResult> {
  const s = await session();
  if (!s) return NOT_SIGNED_IN;
  if (!uuid.safeParse(id).success) return GENERIC_ERROR;
  const { data, error } = await s.db.from("financial_accounts").delete().eq("id", id).eq("user_id", s.userId).select("id");
  if (error || !data?.length) return GENERIC_ERROR;
  await afterChange(s.userId);
  return { ok: true, message: "Account removed, with its entries." };
}

/** The account a quick log goes to when the person has none: created once, balance not tracked. */
async function everydayAccount(db: DB, userId: string): Promise<string | null> {
  const conn = await manualConnection(db, userId);
  if (!conn) return null;
  const { data } = await db.from("financial_accounts").select("id").eq("connection_id", conn).eq("provider_account_id", "manual:everyday").maybeSingle();
  if (data) return String(data.id);
  const { data: made, error } = await db
    .from("financial_accounts")
    .insert({ user_id: userId, connection_id: conn, provider_account_id: "manual:everyday", name: "Everyday spending", type: "depository", subtype: "spending", current_balance: null })
    .select("id")
    .single();
  if (error || !made) return null;
  return String(made.id);
}

// ------------------------------------------------------------------ entries

const entrySchema = z.object({
  id: uuid.optional(),
  /** Blank: "Everyday spending" (created on first use). */
  accountId: z.preprocess((v) => (v === "" || v == null ? null : v), uuid.nullable()),
  direction: z.enum(["out", "in"]),
  amount: z.coerce.number().positive("Enter an amount above zero.").max(9_999_999, "That's too large."),
  name: z.string().trim().min(1, "Add a short description.").max(120),
  category: z.enum(CATEGORY_KEYS),
  date: isoDate,
});
export type ManualEntryInput = z.input<typeof entrySchema>;

/** Log spending or income by hand (or edit an entry that was logged or imported). */
export async function saveManualEntry(input: ManualEntryInput): Promise<ActionResult> {
  const s = await session();
  if (!s) return NOT_SIGNED_IN;
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the entry." };
  const e = parsed.data;
  const conn = await manualConnection(s.db, s.userId);
  const accountId = e.accountId ?? (await everydayAccount(s.db, s.userId));
  if (!conn || !accountId) return GENERIC_ERROR;
  const { data: account } = await s.db.from("financial_accounts").select("id, type, connection_id").eq("id", accountId).eq("user_id", s.userId).maybeSingle();
  if (!account || account.connection_id !== conn) return { ok: false, error: "Choose one of the accounts you added." };
  const amount = e.direction === "out" ? -e.amount : e.amount;
  const fields = { account_id: accountId, date: e.date, name: e.name, merchant_name: e.name, merchant_key: merchantKey(e.name), amount, category: e.category };

  if (e.id) {
    const { data: old } = await s.db.from("financial_transactions").select("id, amount, account_id, entry_source").eq("id", e.id).eq("user_id", s.userId).maybeSingle();
    if (!old || old.entry_source === "bank") return { ok: false, error: "Entries from a linked bank can't be edited." };
    // An imported row keeps its original statement text; the name shown is what changes.
    const keep = { ...fields, name: undefined };
    const { error } = await s.db
      .from("financial_transactions")
      .update(old.entry_source === "import" ? keep : fields)
      .eq("id", e.id)
      .eq("user_id", s.userId);
    if (error) return GENERIC_ERROR;
    if (old.entry_source === "manual") {
      const { data: oldAccount } = await s.db.from("financial_accounts").select("type").eq("id", String(old.account_id)).maybeSingle();
      if (oldAccount) await adjustBalance(s.db, s.userId, String(old.account_id), -balanceEffect(String(oldAccount.type), Number(old.amount)));
      await adjustBalance(s.db, s.userId, accountId, balanceEffect(String(account.type), amount));
    }
  } else {
    const { error } = await s.db
      .from("financial_transactions")
      .insert({ ...fields, user_id: s.userId, connection_id: conn, provider_transaction_id: `manual:${randomUUID()}`, entry_source: "manual" });
    if (error) return GENERIC_ERROR;
    await adjustBalance(s.db, s.userId, accountId, balanceEffect(String(account.type), amount));
  }
  await afterChange(s.userId);
  return { ok: true, message: e.id ? "Entry updated." : e.direction === "out" ? "Spending logged." : "Income logged." };
}

export async function deleteManualEntry(id: string): Promise<ActionResult> {
  const s = await session();
  if (!s) return NOT_SIGNED_IN;
  if (!uuid.safeParse(id).success) return GENERIC_ERROR;
  const { data, error } = await s.db.from("financial_transactions").delete().eq("id", id).eq("user_id", s.userId).select("amount, account_id, entry_source");
  if (error || !data?.length) return { ok: false, error: "Entries from a linked bank can't be deleted." };
  const row = data[0];
  if (row.entry_source === "manual") {
    const { data: a } = await s.db.from("financial_accounts").select("type").eq("id", String(row.account_id)).maybeSingle();
    if (a) await adjustBalance(s.db, s.userId, String(row.account_id), -balanceEffect(String(a.type), Number(row.amount)));
  }
  await afterChange(s.userId);
  return { ok: true, message: "Entry deleted." };
}

// ------------------------------------------------------------------ CSV import

const importSchema = z.object({
  accountId: uuid,
  rows: z
    .array(
      z.object({
        date: isoDate,
        description: z.string().trim().min(1).max(300),
        amount: z.number().refine((n) => Number.isFinite(n) && n !== 0 && Math.abs(n) < 100_000_000),
        /** Nth identical row in the file (two $5 coffees on one day are two entries). */
        n: z.number().int().min(0).max(MAX_IMPORT_CHUNK * 10),
      }),
    )
    .min(1)
    .max(MAX_IMPORT_CHUNK),
});
export type ImportChunk = z.input<typeof importSchema>;

/**
 * Import one chunk of rows (the browser reads the file and sends up to
 * 1,000 rows at a time). Re-importing the same file, or an overlapping one,
 * skips rows already there: each row's id is a hash of the account, date,
 * amount, description and its position among identical rows.
 */
export async function importTransactions(input: ImportChunk): Promise<ActionResult & { added?: number; duplicates?: number }> {
  const s = await session();
  if (!s) return NOT_SIGNED_IN;
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some rows couldn't be read. Check the columns and try again." };
  const { accountId, rows } = parsed.data;
  const conn = await manualConnection(s.db, s.userId);
  if (!conn) return GENERIC_ERROR;
  const { data: account } = await s.db.from("financial_accounts").select("id, connection_id").eq("id", accountId).eq("user_id", s.userId).maybeSingle();
  if (!account || account.connection_id !== conn) return { ok: false, error: "Choose one of the accounts you added." };
  const records = rows.map((r) => {
    const amount = Math.round(r.amount * 100) / 100;
    const id = createHash("sha256").update([accountId, r.date, amount.toFixed(2), r.description.toLowerCase(), r.n].join("|")).digest("hex").slice(0, 40);
    return {
      user_id: s.userId,
      connection_id: conn,
      account_id: accountId,
      provider_transaction_id: `csv:${id}`,
      date: r.date,
      name: r.description,
      merchant_name: merchantDisplay(r.description),
      merchant_key: merchantKey(r.description),
      amount,
      category: guessCategory(r.description, amount),
      entry_source: "import",
    };
  });
  const { data, error } = await s.db.from("financial_transactions").upsert(records, { onConflict: "connection_id,provider_transaction_id", ignoreDuplicates: true }).select("id");
  if (error) {
    logError("money", "csv import failed", { code: error.code });
    return GENERIC_ERROR;
  }
  const added = data?.length ?? 0;
  return { ok: true, added, duplicates: records.length - added };
}

/** After the last chunk: refresh recurring payments and the screens once. */
export async function finishImport(): Promise<ActionResult> {
  const s = await session();
  if (!s) return NOT_SIGNED_IN;
  await afterChange(s.userId);
  return { ok: true };
}
