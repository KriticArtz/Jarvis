import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Search } from "lucide-react";
import { Logo } from "@/components/logo";
import { getWaitlistOverview, getWaitlistOwner, type TrendBucket } from "@/lib/waitlist/server";
import { TrendChart } from "./trend-chart";
import styles from "./waitlist.module.css";

export const metadata: Metadata = { title: "Early-access list", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const BUCKETS: { id: TrendBucket; label: string; window: string }[] = [
  { id: "day", label: "Daily", window: "last 30 days" },
  { id: "week", label: "Weekly", window: "last 12 weeks" },
  { id: "month", label: "Monthly", window: "last 12 months" },
];

function one(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

/**
 * Owner-only view of early-access demand. Anyone who isn't a listed owner
 * (signed out, demo, unconfirmed or another account) gets a plain 404.
 */
export default async function WaitlistDashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const owner = await getWaitlistOwner();
  if (!owner) notFound();

  const params = await searchParams;
  const bucket = (BUCKETS.find((b) => b.id === one(params.view))?.id ?? "day") as TrendBucket;
  const q = one(params.q).slice(0, 100);
  const page = Math.max(0, Number.parseInt(one(params.page) || "0", 10) || 0);

  const data = await getWaitlistOverview({ timeZone: owner.timeZone, bucket, search: q, page, pageSize: PAGE_SIZE });
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: owner.timeZone, dateStyle: "medium", timeStyle: "short" });
  const nf = new Intl.NumberFormat("en-US");
  const pages = Math.max(1, Math.ceil(data.matching / PAGE_SIZE));
  const link = (over: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    const merged = { view: bucket, q, page: page || undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "" && v !== 0) sp.set(k, String(v));
    const s = sp.toString();
    return s ? `?${s}` : "?";
  };
  const active = BUCKETS.find((b) => b.id === bucket)!;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Logo href="/dashboard" />
        <span className={styles.ownerTag}>Owner view · times in {owner.timeZone}</span>
      </header>

      <div className={styles.titleRow}>
        <div>
          <h1 className={styles.h1}>Early-access list</h1>
          <p className={styles.sub}>Everyone who asked to hear when Arovenna launches. Private to owners.</p>
        </div>
        <a className={styles.export} href="/owner/waitlist/export" download>
          <Download size={16} aria-hidden /> Export CSV
        </a>
      </div>

      <section className={styles.stats} aria-label="Totals">
        <div className={`${styles.stat} ${styles.statHero}`}>
          <span className={styles.statLabel}>Total registrations</span>
          <span className={styles.statValue}>{nf.format(data.total)}</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Today</span>
          <span className={styles.statValue}>{nf.format(data.today)}</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Last 7 days</span>
          <span className={styles.statValue}>{nf.format(data.last7)}</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Last 30 days</span>
          <span className={styles.statValue}>{nf.format(data.last30)}</span>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="trend-h">
        <div className={styles.panelHead}>
          <div>
            <h2 id="trend-h" className={styles.h2}>New registrations</h2>
            <p className={styles.panelSub}>{active.label} · {active.window}</p>
          </div>
          <nav className={styles.segmented} aria-label="Trend period">
            {BUCKETS.map((b) => (
              <Link key={b.id} href={link({ view: b.id, page: undefined })} aria-current={b.id === bucket ? "page" : undefined} scroll={false}>
                {b.label}
              </Link>
            ))}
          </nav>
        </div>
        {data.total === 0 ? (
          <p className={styles.empty}>No registrations yet. New signups appear here as soon as someone joins.</p>
        ) : (
          <TrendChart bucket={bucket} points={data.trend} />
        )}
      </section>

      <section className={styles.panel} aria-labelledby="list-h">
        <div className={styles.panelHead}>
          <div>
            <h2 id="list-h" className={styles.h2}>Registrations</h2>
            <p className={styles.panelSub}>
              {q ? `${nf.format(data.matching)} matching “${q}”` : `${nf.format(data.matching)} total`}, newest first
            </p>
          </div>
          <form className={styles.search} role="search" action="" method="get">
            <input type="hidden" name="view" value={bucket} />
            <Search size={16} aria-hidden className={styles.searchIcon} />
            <label className={styles.srOnly} htmlFor="q">Search by email or name</label>
            <input id="q" name="q" type="search" defaultValue={q} placeholder="Search email or name" maxLength={100} />
          </form>
        </div>

        {data.rows.length === 0 ? (
          <p className={styles.empty}>{q ? "No registrations match that search." : "No registrations yet."}</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Email</th>
                  <th scope="col">First name</th>
                  <th scope="col">Registered</th>
                  <th scope="col">Joined from</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.id}>
                    <td className={styles.email}>{r.email}</td>
                    <td>{r.first_name ?? <span className={styles.muted}>—</span>}</td>
                    <td className={styles.when}>{fmt.format(new Date(r.created_at))}</td>
                    <td className={styles.muted}>{r.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 && (
          <nav className={styles.pager} aria-label="Pages">
            {page > 0 ? <Link href={link({ page: page - 1 })}>Newer</Link> : <span />}
            <span className={styles.muted}>
              Page {page + 1} of {pages}
            </span>
            {page + 1 < pages ? <Link href={link({ page: page + 1 })}>Older</Link> : <span />}
          </nav>
        )}
      </section>
    </main>
  );
}
