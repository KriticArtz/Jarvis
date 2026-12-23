import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand";
import { Logo } from "@/components/logo";
import { EarlyAccessForm } from "@/components/early-access/early-access-form";
import { EARLY_ACCESS_COPY } from "@/lib/waitlist/shared";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: EARLY_ACCESS_COPY.title,
  description: EARLY_ACCESS_COPY.body,
  alternates: { canonical: "/early-access" },
};

/** Standalone early-access page; the landing page opens the same form in a dialog. */
export default function EarlyAccessPage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Logo className={styles.logo} />
        <Link href="/demo" className={styles.demo}>
          Try the Demo
        </Link>
      </header>
      <section className={styles.card}>
        <EarlyAccessForm source="page" headingLevel={1} />
      </section>
      <p className={styles.tagline}>{brand.name} · Your Life. In Alignment.</p>
    </main>
  );
}
