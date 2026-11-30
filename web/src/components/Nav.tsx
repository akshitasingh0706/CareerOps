"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  ["/", "Home", "🏠"],
  ["/today", "Today", "☀️"],
  ["/progress", "Progress & wins", "🌱"],
  ["/experience", "My story", "📖"],
  ["/jobs/add", "Add a job", "➕"],
] as const;

export default function Nav() {
  const path = usePathname();
  return (
    <nav className="border-b border-zinc-200 bg-[var(--surface)]/70 backdrop-blur dark:border-zinc-800">
      <div aria-hidden className="h-1 bg-gradient-to-r from-[#7fd8d0] via-[#b9a7f5] to-[#f8b5d0]" />
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 p-3 text-sm">
        <Link href="/" className="mr-3 text-lg font-extrabold tracking-tight">
          <span aria-hidden className="mr-1 inline-block h-3 w-3 rounded-full bg-primary align-baseline" /> CareerOps
        </Link>
        {links.map(([href, label, icon]) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`rounded-full px-3 py-1 font-semibold transition ${
                active
                  ? "bg-[var(--primary-soft)] text-primary"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              <span aria-hidden>{icon}</span> {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
