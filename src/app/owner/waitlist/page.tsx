import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, Download, Minus, Search } from "lucide-react";
import { Logo } from "@/components/logo";
import { getWaitlistOverview, getWaitlistOwner, type TrendBucket } from "@/lib/waitlist/server";
import { initials, nextMilestone, relativeTime, sourceLabel, weekChange } from "@/lib/waitlist/present";
import { TrendChart } from "./trend-chart";
import styles from "./waitlist.module.css";

export const metadata: Metadata = { title: "Early-access list", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const BUCKETS: { id: TrendBucket; label: string; window: string }[] = [
  { id: "day", label: "Daily", window: "Last 30 days" },
  { id: "week", label: "Weekly", window: "Last 12 weeks" },
  { id: "month", label: "Monthly", window: "Last 12 months" },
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
  const now = new Date();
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
  const milestone = nextMilestone(data.total);
  const change = weekChange(data.last7, data.prev7);
  const ChangeIcon = change?.direction === "up" ? ArrowUpRight : change?.direction === "down" ? ArrowDownRight : Minus;
  const sourceMax = Math.max(1, ...data.sources.map((s) => s.signups));
  const ring = 2 * Math.PI * 52;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Logo href="/" />
        <div className={styles.headerRight}>
          <span className={styles.ownerTag}>
            <span className={styles.liveDot} aria-hidden /> Owner view · {owner.timeZone.replace(/_/g, " ")}
          </span>
          <a className={styles.export} href="/owner/waitlist/export" download>
            <Download size={15} aria-hidden /> Export CSV
          </a>
        </div>
      </header>

      {/* Hero: the headline number over the landing page's mountain */}
      <section className={styles.hero} aria-labelledby="hero-h">
        <div className={styles.heroArt} aria-hidden />
        <div className={styles.heroBody}>
          <p className={styles.eyebrow}>Early access</p>
          <h1 id="hero-h" className={styles.heroTitle}>
            <span className={styles.heroNumber}>{nf.format(data.total)}</span>
            <span className={styles.heroCaption}>{data.total === 1 ? "person is" : "people are"} waiting for Arovenna</span>
          </h1>
          <div className={styles.heroStats}>
            <div>
              <span className={styles.heroStatValue}>{nf.format(data.today)}</span>
              <span className={styles.heroStatLabel}>Today</span>
            </div>
            <div>
              <span className={styles.heroStatValue}>{nf.format(data.last7)}</span>
              <span className={styles.heroStatLabel}>Last 7 days</span>
            </div>
            <div>
              <span className={styles.heroStatValue}>{nf.format(data.last30)}</span>
              <span className={styles.heroStatLabel}>Last 30 days</span>
            </div>
          </div>
          {change && (
            <p className={styles.change} data-direction={change.direction}>
              <ChangeIcon size={15} aria-hidden /> {change.text}
            </p>
          )}
        </div>

        <div className={styles.milestone} aria-label={`${nf.format(data.total)} of ${nf.format(milestone.target)} toward the next milestone`}>
          <svg viewBox="0 0 120 120" className={styles.ring} aria-hidden>
            <circle cx="60" cy="60" r="52" className={styles.ringTrack} />
            <circle
              cx="60"
              cy="60"
              r="52"
              className={styles.ringFill}
              strokeDasharray={`${ring * milestone.progress} ${ring}`}
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div className={styles.milestoneText}>
            <span className={styles.milestoneLabel}>Milestone</span>
            <span className={styles.milestoneTarget}>{nf.format(milestone.target)}</span>
            <span className={styles.milestoneLeft}>{nf.format(milestone.target - data.total)} to go</span>
          </div>
        </div>
      </section>

      <div className={styles.grid}>
        <section className={`${styles.panel} ${styles.trendPanel}`} aria-labelledby="trend-h">
          <div className={styles.panelHead}>
            <div>
              <h2 id="trend-h" className={styles.h2}>
                New registrations
              </h2>
              <p className={styles.panelSub}>{active.window}</p>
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
            <p className={styles.empty}>No registrations yet. New sign-ups appear here as soon as someone joins.</p>
          ) : (
            <TrendChart bucket={bucket} points={data.trend} />
          )}
        </section>

        <div className={styles.side}>
          <section className={styles.panel} aria-labelledby="src-h">
            <h2 id="src-h" className={styles.h2}>
              Where people join
            </h2>
            {data.sources.length === 0 ? (
              <p className={styles.emptySmall}>Appears after the first sign-up.</p>
            ) : (
              <ul className={styles.sources}>
                {data.sources.map((s) => (
                  <li key={s.source}>
                    <div className={styles.sourceRow}>
                      <span>{sourceLabel(s.source)}</span>
                      <span className={styles.sourceCount}>
                        {nf.format(s.signups)} <span className={styles.muted}>· {Math.round((s.signups / data.total) * 100)}%</span>
                      </span>
                    </div>
                    <span className={styles.sourceBar} aria-hidden>
                      <span style={{ width: `${(s.signups / sourceMax) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={styles.panel} aria-labelledby="latest-h">
            <h2 id="latest-h" className={styles.h2}>
              Latest sign-ups
            </h2>
            {data.latest.length === 0 ? (
              <p className={styles.emptySmall}>Nobody yet.</p>
            ) : (
              <ul className={styles.feed}>
                {data.latest.map((r) => (
                  <li key={r.id}>
                    <span className={styles.avatar} aria-hidden>
                      {initials(r.first_name, r.email)}
                    </span>
                    <span className={styles.feedText}>
                      <span className={styles.feedName}>{r.first_name ?? r.email}</span>
                      {r.first_name && <span className={styles.feedEmail}>{r.email}</span>}
                    </span>
                    <time className={styles.feedTime} dateTime={r.created_at} title={fmt.format(new Date(r.created_at))}>
                      {relativeTime(r.created_at, now, owner.timeZone)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section className={styles.panel} aria-labelledby="list-h">
        <div className={styles.panelHead}>
          <div>
            <h2 id="list-h" className={styles.h2}>
              Everyone on the list
            </h2>
            <p className={styles.panelSub}>
              {q ? `${nf.format(data.matching)} matching “${q}”` : `${nf.format(data.matching)} total`}, newest first
            </p>
          </div>
          <form className={styles.search} role="search" action="" method="get">
            <input type="hidden" name="view" value={bucket} />
            <Search size={16} aria-hidden className={styles.searchIcon} />
            <label className={styles.srOnly} htmlFor="q">
              Search by email or name
            </label>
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
                  <th scope="col">Person</th>
                  <th scope="col">Joined from</th>
                  <th scope="col">Registered</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className={styles.person}>
                        <span className={styles.avatar} aria-hidden>
                          {initials(r.first_name, r.email)}
                        </span>
                        <span className={styles.feedText}>
                          <span className={styles.feedName}>{r.first_name ?? <span className={styles.muted}>No name given</span>}</span>
                          <span className={styles.feedEmail}>{r.email}</span>
                        </span>
                      </span>
                    </td>
                    <td>
                      <span className={styles.chip}>{sourceLabel(r.source)}</span>
                    </td>
                    <td className={styles.when}>
                      <span>{fmt.format(new Date(r.created_at))}</span>
                      <span className={styles.muted}>{relativeTime(r.created_at, now, owner.timeZone)}</span>
                    </td>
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

      <p className={styles.footnote}>Private to owners. Visitors and other accounts can&apos;t open this page.</p>
    </main>
  );
}
