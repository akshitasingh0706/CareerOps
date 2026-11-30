"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { api, post, type Reframe } from "@/lib/api";
import { useToast } from "@/components/Toast";
import { Card, ErrorBox, useAction } from "@/components/ui";

export default function Page() {
  return (
    <Suspense>
      <ReframePage />
    </Suspense>
  );
}

function ReframePage() {
  const { id } = useParams<{ id: string }>();
  const [ctx, setCtx] = useState<Reframe | null>(null);
  const [story, setStory] = useState("");
  const [truth, setTruth] = useState("");
  const [next, setNext] = useState("");
  const [alsoWin, setAlsoWin] = useState(true);
  const [saved, setSaved] = useState(false);
  const { busy, error, setError, run } = useAction();
  const { toast } = useToast();

  const load = useCallback(async () => {
    try {
      setCtx(await api<Reframe>(`/applications/${id}/reframe`));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [id, setError]);

  useEffect(() => {
    // Initial data fetch from the API on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <main className="mx-auto max-w-3xl p-6 text-sm">
      <Link href={`/applications/${id}`} className="text-zinc-500 underline">← Back to the application</Link>
      <ErrorBox error={error} />
      {ctx && (
        <>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">💛 Let&apos;s take a breath</h1>
          <p className="mb-4 text-base text-zinc-500">
            <b>{ctx.title}</b>{ctx.company && ` at ${ctx.company}`} didn&apos;t work out. That stings, and it makes sense that it does.
            Let&apos;s separate what happened from the story your brain might be telling.
          </p>

          <section className="mb-4 grid gap-4 md:grid-cols-2">
            <Card title="What's factually true" emoji="🧾">
              <ul className="space-y-1.5">{ctx.facts.map((x) => <li key={x}>• {x}</li>)}</ul>
            </Card>
            <Card title="Worth remembering" emoji="🌤️">
              <ul className="space-y-1.5">{ctx.perspective.map((x) => <li key={x}>• {x}</li>)}</ul>
            </Card>
          </section>

          <Card title="Your own evidence" emoji="🏆">
            <ul className="space-y-1.5">{ctx.evidence.map((x) => <li key={x}>• {x}</li>)}</ul>
          </Card>

          <section className="card mt-4">
            <h2 className="mb-1 text-base font-extrabold">✍️ Write it out</h2>
            <p className="mb-3 text-zinc-500">Getting it out of your head and onto the page makes it smaller. This stays on your computer.</p>
            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block font-semibold">{ctx.prompts[0]}</span>
                <textarea className="field h-20 w-full" value={story} onChange={(e) => setStory(e.target.value)} placeholder="e.g. I'm not good enough for these roles." />
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold">{ctx.prompts[1]}</span>
                <textarea className="field h-20 w-full" value={truth} onChange={(e) => setTruth(e.target.value)} placeholder="e.g. I reached a screen at two other companies. One team made one decision." />
              </label>
              <label className="block">
                <span className="mb-1 block font-semibold">{ctx.prompts[2]}</span>
                <input className="field w-full" value={next} onChange={(e) => setNext(e.target.value)} placeholder="e.g. Message one friend. Apply to one job I like." />
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={alsoWin} onChange={(e) => setAlsoWin(e.target.checked)} />
                Add &quot;I faced a rejection and wrote it out&quot; to my wins
              </label>
              <button
                className="btn"
                disabled={busy || !story.trim() || !truth.trim()}
                onClick={() =>
                  void run(async () => {
                    await post(`/applications/${id}/reflection`, { story, truth, next_step: next, also_win: alsoWin });
                    setSaved(true);
                    toast("That took courage. Saved 💛");
                  })
                }
              >
                Save this
              </button>
              {saved && (
                <p className="rounded-2xl bg-[var(--mint-soft)] p-3">
                  Saved. You don&apos;t have to carry this alone. Consider telling someone you trust, and take a break before the next
                  application. <Link className="font-bold underline" href="/today">Check in with yourself →</Link>
                </p>
              )}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
