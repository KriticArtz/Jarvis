"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LEGAL_PAGES } from "@/components/legal/legal-links";

/** The list of policies beside the one being read, with the current page marked. */
export function PolicyIndex() {
  const pathname = usePathname();
  return (
    <nav className="site-index" aria-label="Policies">
      <span className="site-index-h">Policies</span>
      <ul>
        {LEGAL_PAGES.map((p) => (
          <li key={p.href}>
            <Link href={p.href} aria-current={pathname === p.href ? "page" : undefined}>
              {p.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
