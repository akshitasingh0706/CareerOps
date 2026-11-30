"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO, api, post, type Pick } from "@/lib/api";
import { SignalChips, WarmChip } from "@/components/Chips";
import { useToast } from "@/components/Toast";
import { Card, ErrorBox, demoOff, useAction } from "@/components/ui";

const LABELS: Record<string, string> = { skills: "Skills", seniority: "Level", compensation: "Pay", location: "Place", growth: "Growth" };

export default function Picks() {
  const [picks, setPicks] = useState<Pick[]>([]);
  const [idx, setIdx] = useState(0);
  const [moreAfter, setMoreAfter] = useState(0);
  const [maybe, setMaybe] = useState<Pick[]>([]);
  const [loaded, setLoaded] = useState(false);
  const { busy, error, setError, run } = useAction();
  const { toast, celebrate } = useToast();
  const finished = useRef(false);

  const load = useCallback(async () => {
    try {
      const [p, m] = await Promise.all([
        api<{ picks: Pick[]; more_after: number }>("/picks"),
        api<Pick[]>("/maybe"),
      ]);
      setPicks(p.picks);
      setMoreAfter(p.more_after);
      setMaybe(m);
      setIdx(0);
      finished.current = false;
      setLoaded(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [setError]);

  useEffect(() => {
    // Initial data fetch from the API on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const current = picks[idx];
  const done = loaded && idx >= picks.length;

  const decide = useCallback(
    (kind: "save" | "maybe" | "skip") => {
      const pick = picks[idx];
      if (!pick) return;
      const msg = {
        save: "Kept! Nice pick 💛",
        maybe: "Parked in your maybe pile 🤔",
        skip: "Noted. I'll show fewer like this 👋",
      }[kind];
      void run(async () => {
        if (DEMO) toast(`${msg} (In the demo, choices aren't saved.)`);
        else {
          await post(`/jobs/${pick.id}/${kind}`, kind === "skip" ? {} : undefined);
          toast(msg);
        }
        setIdx((i) => i + 1);
      });
    },
    [picks, idx, run, toast],
  );

  useEffect(() => {
    if (done && picks.length > 0 && !finished.current) {
      finished.current = true;
      celebrate("That's today's picks. Nice work! 🎉");
    }
  }, [done, picks.length, celebrate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "TEXTAREA" || (e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight") decide("save");
      else if (e.key === "ArrowDown") decide("maybe");
      else if (e.key === "ArrowLeft") decide("skip");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide]);

  return (
    <main className="mx-auto max-w-3xl p-6 text-sm">
      <h1 className="mb-1 text-3xl font-extrabold tracking-tight">🎯 Today&apos;s picks</h1>
      <p className="mb-4 text-zinc-500">
        A few jobs I think are worth a look. Keep what sparks something, pass on the rest. Every choice teaches me your taste.
      </p>
      <ErrorBox error={error} />

      {loaded && picks.length === 0 && (
        <div className="card text-center text-zinc-500">
          <div className="text-4xl" aria-hidden>🌱</div>
          <p className="mt-2 text-base">No new picks right now. Follow a company or add a job, and I&apos;ll line some up.</p>
          <Link className="btn mt-3" href="/">Back home</Link>
        </div>
      )}

      {current && (
        <>
          <div className="mb-3 flex items-center gap-1.5" aria-label={`Pick ${idx + 1} of ${picks.length}`}>
            {picks.map((p, i) => (
              <span key={p.id} className={`h-2.5 flex-1 rounded-full ${i < idx ? "bg-[var(--mint)]" : i === idx ? "bg-primary" : "bg-zinc-200 dark:bg-zinc-800"}`} />
            ))}
            <span className="ml-2 font-semibold text-zinc-500">{idx + 1} of {picks.length}</span>
          </div>

          <article className="card !p-6">
            {current.wildcard && (
              <p className="mb-2 inline-block rounded-full bg-[var(--lilac-soft)] px-3 py-1 text-xs font-bold">🎲 Wildcard</p>
            )}
            <h2 className="text-2xl font-extrabold">{current.title}</h2>
            <p className="mt-1 text-base text-zinc-500">
              {current.company} · {current.location ?? "location unknown"}
              {current.seniority !== "unknown" && ` · ${current.seniority}`}
              {current.salary_min ? ` · $${current.salary_min.toLocaleString()}+` : ""}
            </p>
            <p className="mt-3 text-base">
              <b>{Math.round(current.score * 100)}% match.</b> {current.reason}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {Object.entries(current.components).map(([k, v]) => (
                <span key={k} className="chip">
                  {LABELS[k] ?? k}
                  <span className="inline-block h-1.5 w-8 overflow-hidden rounded-full bg-zinc-300 dark:bg-zinc-700">
                    <span className="block h-full rounded-full bg-[var(--mint)]" style={{ width: `${Math.round(v * 100)}%` }} />
                  </span>
                </span>
              ))}
              <WarmChip n={current.warm} />
            </div>
            <SignalChips signals={current.signals} />
            <Link href={`/jobs/${current.id}`} className="mt-3 inline-block font-semibold underline">
              Read the full posting →
            </Link>
          </article>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <button className="btn-quiet !py-3 text-base" disabled={busy} onClick={() => decide("skip")}>
              👋 Pass
            </button>
            <button className="btn-quiet !py-3 text-base" disabled={busy} onClick={() => decide("maybe")}>
              🤔 Maybe
            </button>
            <button className="btn !py-3 text-base" disabled={busy} onClick={() => decide("save")}>
              💛 Keep
            </button>
          </div>
          <p className="mt-2 text-center text-xs text-zinc-500">Tip: use the ← ↓ → arrow keys to go faster.</p>
        </>
      )}

      {done && picks.length > 0 && (
        <div className="card text-center">
          <div className="text-5xl" aria-hidden>🎉</div>
          <h2 className="mt-2 text-2xl font-extrabold">That&apos;s today&apos;s picks!</h2>
          <p className="mt-1 text-base text-zinc-500">Every choice you made helps me pick better next time.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {moreAfter > 0 && (
              <button className="btn" disabled={busy || DEMO} title={demoOff} onClick={() => void run(load)}>
                Show me more ({moreAfter} left)
              </button>
            )}
            <Link className="btn-quiet" href="/today">See how today is going ☀️</Link>
            <Link className="btn-quiet" href="/insights">What I&apos;m learning 🧠</Link>
          </div>
        </div>
      )}

      {maybe.length > 0 && (
        <section className="mt-8">
          <Card title={`Your maybe pile (${maybe.length})`} emoji="🤔">
            <p className="mb-2 text-zinc-500">Things you weren&apos;t sure about. They don&apos;t teach me anything until you decide.</p>
            <ul className="space-y-2">
              {maybe.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-900">
                  <Link href={`/jobs/${m.id}`} className="font-bold hover:underline">
                    {m.title} <span className="font-medium text-zinc-500">· {m.company}</span>
                  </Link>
                  <span className="flex gap-2">
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() => void run(async () => {
                        if (DEMO) toast("In the demo, choices aren't saved. 👀");
                        else {
                          await post(`/jobs/${m.id}/save`);
                          toast("Kept! Nice pick 💛");
                          await load();
                        }
                      })}
                    >
                      💛 Keep
                    </button>
                    <button
                      className="btn-quiet"
                      disabled={busy}
                      onClick={() => void run(async () => {
                        if (DEMO) toast("In the demo, choices aren't saved. 👀");
                        else {
                          await post(`/jobs/${m.id}/skip`, {});
                          toast("Noted 👋");
                          await load();
                        }
                      })}
                    >
                      Not for me
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </main>
  );
}
