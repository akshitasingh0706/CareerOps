"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, post, type TodayView, type Win } from "@/lib/api";
import { useToast } from "@/components/Toast";
import { Card, ErrorBox, useAction } from "@/components/ui";

const SCALES = [
  { key: "mood", label: "Mood", low: "low", high: "good" },
  { key: "energy", label: "Energy", low: "drained", high: "energized" },
  { key: "stress", label: "Stress", low: "calm", high: "very stressed" },
  { key: "confidence", label: "Confidence", low: "shaky", high: "solid" },
] as const;
type Key = (typeof SCALES)[number]["key"];

export default function Today() {
  const [t, setT] = useState<TodayView | null>(null);
  const [wins, setWins] = useState<Win[]>([]);
  const [scores, setScores] = useState<Record<Key, number>>({ mood: 0, energy: 0, stress: 0, confidence: 0 });
  const [note, setNote] = useState("");
  const [win, setWin] = useState("");
  const [kind, setKind] = useState("accomplishment");
  const [target, setTarget] = useState("3");
  const [saved, setSaved] = useState(false);
  const { busy, error, setError, run } = useAction();
  const { toast, celebrate } = useToast();
  const wasEnough = useRef<boolean | null>(null);

  const load = useCallback(async () => {
    try {
      const [today, w] = await Promise.all([api<TodayView>("/today"), api<Win[]>("/wins?limit=3")]);
      if (wasEnough.current === false && today.enough && !today.activity.rest_day) celebrate("That's enough for today. You did it! 🎉");
      wasEnough.current = today.enough;
      setT(today);
      setWins(w);
      setTarget(String(today.target));
      if (today.checkin) {
        const c = today.checkin;
        setScores({ mood: c.mood, energy: c.energy, stress: c.stress, confidence: c.confidence });
        setNote(c.note);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [setError, celebrate]);

  useEffect(() => {
    // Initial data fetch from the API on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const act = (fn: () => Promise<unknown>) =>
    run(async () => {
      await fn();
      await load();
    });

  const a = t?.activity;
  const steps = a ? a.saved + a.skipped + a.applied + a.followups_done + a.wins : 0;
  const complete = Object.values(scores).every((v) => v > 0);

  return (
    <main className="mx-auto max-w-4xl p-6 text-sm">
      <h1 className="mb-1 text-3xl font-extrabold tracking-tight">☀️ Today</h1>
      <p className="mb-4 text-zinc-500">
        Progress here counts what you do, not whether anyone replies. Everything stays on your computer.
      </p>
      <ErrorBox error={error} />

      {t && (
        <div
          className={`mb-6 rounded border p-4 ${
            t.enough
              ? "border-green-300 bg-green-50 dark:border-green-900 dark:bg-green-950"
              : "border-zinc-200 dark:border-zinc-800"
          }`}
        >
          <p className="text-lg font-medium">{t.message}</p>
          <div className="mt-3 flex items-center gap-1">
            {Array.from({ length: Math.max(t.target, steps) }).map((_, i) => (
              <span
                key={i}
                className={`h-3 w-3 rounded-full ${i < steps ? "bg-green-600" : "bg-zinc-300 dark:bg-zinc-700"}`}
              />
            ))}
            <span className="ml-2 text-zinc-500">
              {steps} of {t.target} small steps
            </span>
          </div>
          {a && (
            <p className="mt-2 text-zinc-500">
              saved {a.saved} · skipped {a.skipped} · applied {a.applied} · follow-ups {a.followups_done} · wins {a.wins}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              className="btn-quiet"
              disabled={busy}
              onClick={() => void act(() => post("/rest-day", { rest: !a?.rest_day }))}
            >
              {a?.rest_day ? "Undo rest day" : "Take a rest day"}
            </button>
            <span className="text-zinc-500">A rest day counts as enough.</span>
          </div>
        </div>
      )}

      {t?.support_note && (
        <p className="mb-6 rounded border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {t.support_note}
        </p>
      )}

      <section className="mb-6 grid gap-4 md:grid-cols-2">
        <Card title="How are you today?" emoji="💬">
          <div className="space-y-3">
            {SCALES.map((s) => (
              <div key={s.key}>
                <div className="mb-1 flex justify-between text-zinc-500">
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">{s.label}</span>
                  <span>
                    {s.low} → {s.high}
                  </span>
                </div>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-label={`${s.label} ${n}`}
                      aria-pressed={scores[s.key] === n}
                      className={`h-8 flex-1 rounded border ${
                        scores[s.key] === n
                          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                          : "border-zinc-300 dark:border-zinc-700"
                      }`}
                      onClick={() => {
                        setSaved(false);
                        setScores({ ...scores, [s.key]: n });
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <textarea
              className="field h-16 w-full"
              placeholder="Anything on your mind? (optional, private)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <button
              className="btn"
              disabled={busy || !complete}
              onClick={() =>
                void act(async () => {
                  await api("/checkins/today", { method: "PUT", body: JSON.stringify({ ...scores, note }) });
                  setSaved(true);
                  toast("Thanks for checking in 💛");
                })
              }
            >
              {t?.checkin ? "Update check-in" : "Save check-in"}
            </button>
            {!complete && <span className="ml-2 text-zinc-500">Pick a number for each.</span>}
            {saved && <span className="ml-2 text-green-700 dark:text-green-300">Saved. Thanks for checking in.</span>}
          </div>
        </Card>

        <Card title="Add a win" emoji="🏆">
          <p className="mb-2 text-zinc-500">
            Something you did, something kind someone said, or just that you showed up. Small counts.
          </p>
          <textarea
            className="field h-20 w-full"
            placeholder="e.g. Finished the RAG eval writeup"
            value={win}
            onChange={(e) => setWin(e.target.value)}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <select className="field" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="accomplishment">I did something</option>
              <option value="feedback">Someone said something kind</option>
              <option value="effort">I showed up</option>
              <option value="other">Other</option>
            </select>
            <button
              className="btn"
              disabled={busy || !win.trim()}
              onClick={() =>
                void act(async () => {
                  await post("/wins", { text: win, kind });
                  setWin("");
                  toast("Added to your ledger 🏆");
                })
              }
            >
              Save win
            </button>
          </div>
          {wins.length > 0 && (
            <div className="mt-4">
              <div className="mb-1 text-zinc-500">Latest wins</div>
              <ul className="space-y-1">
                {wins.map((w) => (
                  <li key={w.id}>• {w.text}</li>
                ))}
              </ul>
              <Link href="/progress" className="mt-1 inline-block underline">
                See all wins and your week →
              </Link>
            </div>
          )}
        </Card>
      </section>

      <Card title="What counts as a small step?" emoji="👣">
        <p className="text-zinc-500">
          Saving a job, skipping one you don&apos;t want, recording an application, finishing a follow-up, or writing a win. Your
          target is {t?.target}.
        </p>
        <div className="mt-2 flex items-center gap-2">
          <span>Change the target:</span>
          <input className="field w-16" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} />
          <button
            className="btn-quiet"
            disabled={busy}
            onClick={() => void act(() => api("/settings/daily-target", { method: "PUT", body: JSON.stringify({ target: Number(target) }) }))}
          >
            Save
          </button>
        </div>
      </Card>
    </main>
  );
}
