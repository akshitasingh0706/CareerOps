"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type Learning } from "@/lib/api";
import { Card, ErrorBox, useAction } from "@/components/ui";

export default function Insights() {
  const [s, setS] = useState<Learning | null>(null);
  const { error, setError } = useAction();

  const load = useCallback(async () => {
    try {
      setS(await api<Learning>("/learning"));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [setError]);

  useEffect(() => {
    // Initial data fetch from the API on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const f = s?.funnel;
  const tiles = f
    ? [
        ["💡", "Saved", f.saved],
        ["👋", "Passed on", f.skipped],
        ["📨", "Applied", f.applied],
        ["📞", "Got a reply", f.replies],
        ["🎤", "Interviewed", f.interviews],
        ["🎉", "Offers", f.offers],
      ]
    : [];

  return (
    <main className="mx-auto max-w-4xl p-6 text-sm">
      <h1 className="mb-1 text-3xl font-extrabold tracking-tight">🧠 What I&apos;m learning about you</h1>
      <p className="mb-4 text-zinc-500">
        I learn only from your own choices: what you save, pass on, apply to and hear back from. It all stays on your computer, and
        nothing here is a judgment of you.
      </p>
      <ErrorBox error={error} />

      {s && f && (
        <>
          <section className="card mb-6">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {tiles.map(([emoji, label, n]) => (
                <div key={label as string} className="rounded-2xl bg-zinc-50 p-3 text-center dark:bg-zinc-900">
                  <div className="text-xl" aria-hidden>{emoji}</div>
                  <div className="text-2xl font-extrabold">{n}</div>
                  <div className="text-xs font-semibold text-zinc-500">{label}</div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-zinc-500">
              {s.reply_rate === null
                ? "Once you've applied to a few jobs, I'll show how many get a reply."
                : `${Math.round(s.reply_rate * 100)}% of your applications got a reply so far. That number is normal to be low, and it says more about the market than about you.`}
            </p>
          </section>

          <section className="mb-6 grid gap-4 md:grid-cols-2">
            <Card title="Your taste in jobs" emoji="🎯">
              <p className="mb-2">{s.ranking_note}</p>
              {s.likes.length === 0 && s.leans_away.length === 0 && (
                <p className="text-zinc-500">Keep saving and passing on jobs. Patterns show up after a handful of each.</p>
              )}
              <ul className="space-y-1.5">
                {[...s.likes, ...s.leans_away].map((l) => (
                  <li key={l}>• {l}</li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-zinc-500">
                Applying counts for more than saving, and getting an interview counts the most.
              </p>
            </Card>

            <Card title="What's working on your resume" emoji="📄">
              <p className="mb-2">{s.resume_note}</p>
              {s.resume_items.length === 0 ? (
                <p className="text-zinc-500">Nothing to show yet. Record where you applied, and which resume you used.</p>
              ) : (
                <ul className="space-y-2">
                  {s.resume_items.map((it) => (
                    <li key={it.item_id}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{it.title}</span>
                        <span className="text-xs text-zinc-500">
                          on {it.used} resume{it.used === 1 ? "" : "s"} · {it.replies} repl{it.replies === 1 ? "y" : "ies"}
                          {it.votes !== 0 && ` · ${it.votes > 0 ? "+" : ""}${it.votes} 👍`}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                        <div
                          className={`h-full rounded-full ${it.boost >= 0 ? "bg-[var(--mint)]" : "bg-[var(--sun)]"}`}
                          style={{ width: `${Math.max(6, Math.abs(it.boost) * 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>
        </>
      )}
    </main>
  );
}
