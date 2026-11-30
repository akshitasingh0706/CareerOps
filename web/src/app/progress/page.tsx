"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, type CheckIn, type WeekView, type Win } from "@/lib/api";
import { Card, ErrorBox, useAction } from "@/components/ui";

const dayName = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" });

const METRICS: { key: keyof CheckIn; label: string }[] = [
  { key: "mood", label: "Mood" },
  { key: "energy", label: "Energy" },
  { key: "stress", label: "Stress" },
  { key: "confidence", label: "Confidence" },
];

export default function Progress() {
  const [week, setWeek] = useState<WeekView | null>(null);
  const [wins, setWins] = useState<Win[]>([]);
  const [checkins, setCheckins] = useState<CheckIn[]>([]);
  const { busy, error, setError, run } = useAction();

  const load = useCallback(async () => {
    try {
      const [w, all, c] = await Promise.all([
        api<WeekView>("/week"),
        api<Win[]>("/wins"),
        api<CheckIn[]>("/checkins?days=14"),
      ]);
      setWeek(w);
      setWins(all);
      setCheckins(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [setError]);

  useEffect(() => {
    // Initial data fetch from the API on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const max = Math.max(1, ...(week?.daily.map((d) => d.saved + d.skipped + d.applied + d.followups_done + d.wins) ?? [1]));
  const byDay = Object.fromEntries(checkins.map((c) => [c.day, c]));
  // The axis is built from the server's date so the browser's clock and timezone never disagree with it.
  const days14 = week
    ? Array.from({ length: 14 }, (_, i) => {
        const d = new Date(`${week.end}T12:00:00`);
        d.setDate(d.getDate() - (13 - i));
        return d.toLocaleDateString("en-CA");
      })
    : [];

  return (
    <main className="mx-auto max-w-4xl p-6 text-sm">
      <h1 className="mb-1 text-3xl font-extrabold tracking-tight">🌱 Progress &amp; wins</h1>
      <p className="mb-4 text-zinc-500">Your last 7 days, measured by effort you control. No streaks, no scores.</p>
      <ErrorBox error={error} />

      <div className="mb-4 flex flex-wrap gap-2">
        <Link className="btn" href="/wrapped">🎁 See your search, wrapped</Link>
        <Link className="btn-quiet" href="/insights">🧠 What I&apos;m learning about you</Link>
      </div>

      {week && (
        <>
          <Card title={`Your week · showed up on ${week.days_active} of 7 days`} emoji="📈">
            <div className="mb-3 flex h-24 items-end gap-2">
              {week.daily.map((d) => {
                const n = d.saved + d.skipped + d.applied + d.followups_done + d.wins;
                return (
                  <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex h-16 w-full items-end">
                      <div
                        title={`${n} steps`}
                        className={`w-full rounded-t ${d.rest_day ? "bg-sky-400" : "bg-green-600"}`}
                        style={{ height: `${d.rest_day ? 30 : Math.max(4, (n / max) * 100)}%`, opacity: n || d.rest_day ? 1 : 0.2 }}
                      />
                    </div>
                    <span className="text-xs text-zinc-500">{dayName(d.day)}</span>
                    <span className="text-xs">{d.rest_day ? "rest" : n}</span>
                  </div>
                );
              })}
            </div>
            <ul className="space-y-1">
              {week.observations.map((o) => (
                <li key={o}>• {o}</li>
              ))}
            </ul>
            <p className="mt-3 text-zinc-500">
              saved {week.totals.saved} · skipped {week.totals.skipped} · applied {week.totals.applied} · follow-ups{" "}
              {week.totals.followups_done} · moved forward {week.totals.progressed} · rejections {week.totals.rejected}
            </p>
          </Card>

          <section className="my-6">
            <Card title="How you've been feeling (last 14 days)" emoji="💬">
              {checkins.length === 0 ? (
                <p className="text-zinc-500">No check-ins yet. A 30-second check-in on the Today page makes trends visible.</p>
              ) : (
                <div className="space-y-2">
                  {METRICS.map((m) => (
                    <div key={m.key} className="flex items-center gap-2">
                      <span className="w-20 text-zinc-500">{m.label}</span>
                      <div className="flex flex-1 gap-1">
                        {days14.map((d) => {
                          const v = byDay[d]?.[m.key] as number | undefined;
                          return (
                            <div
                              key={d}
                              title={`${d}: ${v ?? "no check-in"}`}
                              className="h-6 flex-1 rounded bg-zinc-200 dark:bg-zinc-800"
                              style={v ? { backgroundColor: `rgba(37, 99, 235, ${0.15 + (v / 5) * 0.85})` } : undefined}
                            />
                          );
                        })}
                      </div>
                      <span className="w-10 text-right">{week.averages[m.key as string] ?? "–"}</span>
                    </div>
                  ))}
                  <p className="text-xs text-zinc-500">Darker is higher. For stress, darker means more stressed. Right column is this week&apos;s average.</p>
                </div>
              )}
            </Card>
          </section>
        </>
      )}

      <Card title={`Confidence ledger (${wins.length})`} emoji="🏆">
        <p className="mb-2 text-zinc-500">Reread this when the search feels heavy. It is evidence, not opinion.</p>
        {wins.length === 0 && <p className="text-zinc-500">Nothing here yet. Add your first win on the Today page.</p>}
        <ul className="space-y-2">
          {wins.map((w) => (
            <li key={w.id} className="flex items-start justify-between gap-3 rounded-xl bg-zinc-50 p-2 dark:bg-zinc-900">
              <span>
                {w.text}
                <span className="ml-2 text-xs text-zinc-500">
                  {w.day} · {w.kind}
                </span>
              </span>
              <button
                className="btn-quiet"
                disabled={busy}
                onClick={() => void run(async () => {
                  await api(`/wins/${w.id}`, { method: "DELETE" });
                  await load();
                })}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}
