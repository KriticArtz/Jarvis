import { redirect } from "next/navigation";

/** Finances lives at /money (overview, transactions, recurring); this is its friendly alias. */
export default function FinancesPage() {
  redirect("/money");
}
