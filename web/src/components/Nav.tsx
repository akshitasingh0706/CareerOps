import Link from "next/link";

const links = [
  ["/", "Dashboard"],
  ["/today", "Today"],
  ["/progress", "Progress & wins"],
  ["/experience", "Experience bank"],
  ["/jobs/add", "Add job & duplicates"],
];

export default function Nav() {
  return (
    <nav className="border-b border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto flex max-w-6xl flex-wrap gap-x-5 gap-y-1 p-3 text-sm">
        <span className="font-semibold">CareerOps</span>
        {links.map(([href, label]) => (
          <Link key={href} href={href} className="text-zinc-600 hover:underline dark:text-zinc-300">
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
