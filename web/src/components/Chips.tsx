import type { Signal } from "@/lib/api";

const TONE: Record<Signal["kind"], string> = {
  good: "bg-[var(--mint-soft)] text-emerald-800 dark:text-emerald-200",
  warn: "bg-[var(--sun)]/40 text-amber-900 dark:text-amber-100",
  info: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
};
const ICON: Record<Signal["kind"], string> = { good: "🌱", warn: "⚠️", info: "ℹ️" };

export function SignalChips({ signals }: { signals: Signal[] }) {
  if (!signals?.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {signals.map((s) => (
        <span key={s.text} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[s.kind]}`} title={s.text}>
          <span aria-hidden>{ICON[s.kind]}</span> {s.text}
        </span>
      ))}
    </div>
  );
}

export function WarmChip({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="rounded-full bg-[var(--lilac-soft)] px-2.5 py-0.5 text-xs font-bold">
      👋 You know {n} {n === 1 ? "person" : "people"} here
    </span>
  );
}
