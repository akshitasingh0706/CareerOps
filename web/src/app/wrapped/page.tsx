"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type WrappedView } from "@/lib/api";
import { useToast } from "@/components/Toast";
import { ErrorBox, useAction } from "@/components/ui";

export default function Wrapped() {
  const [days, setDays] = useState(30);
  const [w, setW] = useState<WrappedView | null>(null);
  const { error, setError } = useAction();
  const { toast } = useToast();

  const load = useCallback(async (d: number) => {
    try {
      setW(await api<WrappedView>(`/wrapped?days=${d}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [setError]);

  useEffect(() => {
    // Initial data fetch from the API on mount, and again when the period changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(days);
  }, [load, days]);

  const copy = async () => {
    if (!w) return;
    const text = [w.headline, ...w.cards.map((c) => `${c.emoji} ${c.title}: ${c.value}`), "", w.closing].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied. Share it only if you want to 💛");
    } catch {
      toast("Couldn't copy. You can select the text instead.");
    }
  };

  return (
    <main className="mx-auto max-w-3xl p-6 text-sm">
      <h1 className="mb-1 text-3xl font-extrabold tracking-tight">🎁 Your search, wrapped</h1>
      <p className="mb-4 text-zinc-500">A kind look back at what you actually did. Private unless you choose to share it.</p>
      <ErrorBox error={error} />

      <div className="mb-4 flex gap-2" role="group" aria-label="Time period">
        {[7, 30, 90].map((d) => (
          <button key={d} className={d === days ? "btn" : "btn-quiet"} onClick={() => setDays(d)}>
            Last {d} days
          </button>
        ))}
      </div>

      {w && (
        <>
          <section className="card mb-4 bg-gradient-to-br from-[var(--primary-soft)] via-[var(--lilac-soft)] to-[var(--rose-soft)] !p-8">
            <p className="text-2xl font-extrabold leading-snug sm:text-3xl">{w.headline}</p>
          </section>

          <section className="mb-4 grid gap-3 sm:grid-cols-2">
            {w.cards.map((c) => (
              <div key={c.title} className="card !p-4">
                <div className="text-2xl" aria-hidden>{c.emoji}</div>
                <div className="mt-1 text-xs font-bold uppercase tracking-wide text-zinc-500">{c.title}</div>
                <div className="text-2xl font-extrabold">{c.value}</div>
                {c.note && <div className="mt-1 text-zinc-500">{c.note}</div>}
              </div>
            ))}
          </section>

          {w.wins.length > 0 && (
            <section className="card mb-4">
              <h2 className="mb-2 font-extrabold">🏆 Wins worth rereading</h2>
              <ul className="space-y-1">
                {w.wins.map((x) => (
                  <li key={x.id}>• {x.text}</li>
                ))}
              </ul>
            </section>
          )}

          <p className="mb-4 text-center text-lg font-semibold">{w.closing}</p>
          <div className="text-center">
            <button className="btn-quiet" onClick={() => void copy()}>Copy as text</button>
          </div>
        </>
      )}
    </main>
  );
}
