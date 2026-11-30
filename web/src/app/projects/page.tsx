"use client";

import { useCallback, useEffect, useState } from "react";
import { DEMO, api, post, type Idea, type Project } from "@/lib/api";
import { useToast } from "@/components/Toast";
import { Card, ErrorBox, useAction } from "@/components/ui";

const KIND: Record<string, string> = { build: "🔨 Build", write: "✍️ Write", learn: "📚 Learn", contribute: "🌍 Contribute", teach: "🎓 Teach", volunteer: "🤲 Volunteer" };
const SCOPE: Record<string, string> = { weekend: "A weekend", two_weeks: "About two weeks", month: "About a month" };

export default function Projects() {
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [gaps, setGaps] = useState<{ skill: string; jobs: number }[]>([]);
  const [mine, setMine] = useState<Project[]>([]);
  const [title, setTitle] = useState("");
  const { busy, error, setError, run } = useAction();
  const { toast, celebrate } = useToast();

  const load = useCallback(async () => {
    try {
      setMine(await api<Project[]>("/projects"));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [setError]);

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

  const doing = mine.filter((p) => p.status === "doing");
  const done = mine.filter((p) => p.status === "done");

  return (
    <main className="mx-auto max-w-4xl p-6 text-sm">
      <h1 className="mb-1 text-3xl font-extrabold tracking-tight">🛠️ Things to make while you wait</h1>
      <p className="mb-4 text-zinc-500">
        You don&apos;t have to wait for a job to feel useful. Pick something small, finish it, and you&apos;ll have something real to point to.
      </p>
      <ErrorBox error={error} />

      <section className="card mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold">💡 Ideas for you</h2>
            <p className="text-zinc-500">Based on your skills, your interests and what keeps showing up in jobs you like.</p>
          </div>
          <button
            className="btn"
            disabled={busy}
            onClick={() => void run(async () => {
              const r = await api<{ ideas: Idea[]; gaps: { skill: string; jobs: number }[] }>("/projects/ideas", { method: "POST" });
              setIdeas(r.ideas);
              setGaps(r.gaps);
            })}
          >
            {busy ? "Thinking... 💭" : ideas ? "Give me different ideas" : "Give me ideas"}
          </button>
        </div>
        {gaps.length > 0 && (
          <p className="mt-3 text-zinc-500">
            Skills I keep seeing in your jobs: {gaps.map((g) => `${g.skill} (${g.jobs})`).join(", ")}
          </p>
        )}
        {ideas && ideas.length === 0 && <p className="mt-3 text-zinc-500">Nothing came back this time. Try again.</p>}
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {ideas?.map((i) => (
            <li key={i.title} className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
              <div className="mb-1 flex flex-wrap gap-1.5">
                <span className="chip">{KIND[i.kind] ?? i.kind}</span>
                <span className="chip">⏱ {SCOPE[i.scope] ?? i.scope}</span>
              </div>
              <h3 className="text-base font-extrabold">{i.title}</h3>
              <p className="mt-1">{i.pitch}</p>
              <p className="mt-2 text-zinc-500"><b>Why it helps:</b> {i.why_it_helps}</p>
              <p className="mt-1 text-zinc-500"><b>First step (under 30 min):</b> {i.first_step}</p>
              <p className="mt-1 text-zinc-500"><b>You&apos;ll have:</b> {i.deliverable}</p>
              <button
                className="btn mt-3"
                disabled={busy}
                onClick={() => void act(async () => {
                  await post("/projects", i);
                  setIdeas((cur) => cur?.filter((x) => x.title !== i.title) ?? null);
                  toast("Started! Go do the first step 🛠️");
                })}
              >
                Start this
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-xl font-extrabold">🔨 In progress {doing.length > 0 && `(${doing.length})`}</h2>
        {doing.length === 0 && <p className="text-zinc-500">Nothing in progress. Start one above, or add your own.</p>}
        <ul className="space-y-3">
          {doing.map((p) => (
            <ProjectCard key={p.id} p={p} busy={busy} act={act} celebrate={celebrate} toast={toast} />
          ))}
        </ul>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            void act(async () => {
              await post("/projects", { title: title.trim(), pitch: "", why_it_helps: "", first_step: "", deliverable: "", scope: "weekend", kind: "build", skills: [] });
              setTitle("");
              toast("Started your own. Nice 🛠️");
            });
          }}
        >
          <input className="field flex-1" placeholder="Or start your own, e.g. “Write up my eval harness”" value={title} onChange={(e) => setTitle(e.target.value)} />
          <button className="btn-quiet" disabled={busy}>Add</button>
        </form>
      </section>

      <Card title={`Finished (${done.length})`} emoji="🎉">
        {done.length === 0 ? (
          <p className="text-zinc-500">Your finished projects will live here as proof of what you can do.</p>
        ) : (
          <ul className="space-y-3">
            {done.map((p) => (
              <ProjectCard key={p.id} p={p} busy={busy} act={act} celebrate={celebrate} toast={toast} />
            ))}
          </ul>
        )}
      </Card>
      {DEMO && <p className="mt-3 text-xs text-zinc-500">In the demo, ideas are examples. Starting or finishing a project is turned off.</p>}
    </main>
  );
}

function ProjectCard({
  p, busy, act, celebrate, toast,
}: {
  p: Project;
  busy: boolean;
  act: (fn: () => Promise<unknown>) => Promise<void>;
  celebrate: (m?: string) => void;
  toast: (m: string) => void;
}) {
  const [notes, setNotes] = useState(p.notes);
  return (
    <li className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-extrabold">{p.title}</h3>
        <span className="chip">{KIND[p.kind] ?? p.kind}</span>
        {p.status === "done" && <span className="chip">✅ Done</span>}
      </div>
      {p.pitch && <p className="mt-1">{p.pitch}</p>}
      {p.first_step && p.status === "doing" && <p className="mt-1 text-zinc-500"><b>Next:</b> {p.first_step}</p>}
      <textarea
        className="field mt-2 h-16 w-full"
        placeholder="Notes: what you did, what you learned, links"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <button className="btn-quiet" disabled={busy} onClick={() => void act(() => api(`/projects/${p.id}`, { method: "PUT", body: JSON.stringify({ notes }) }))}>
          Save notes
        </button>
        {p.status === "doing" ? (
          <>
            <button
              className="btn"
              disabled={busy}
              onClick={() => void act(async () => {
                await api(`/projects/${p.id}`, { method: "PUT", body: JSON.stringify({ status: "done", notes }) });
                celebrate("You finished something. That's real. 🎉");
              })}
            >
              Mark done 🎉
            </button>
            <button className="btn-quiet" disabled={busy} onClick={() => void act(() => api(`/projects/${p.id}`, { method: "PUT", body: JSON.stringify({ status: "dropped" }) }))}>
              Let it go
            </button>
          </>
        ) : (
          <button
            className="btn"
            disabled={busy}
            onClick={() => void act(async () => {
              await post(`/projects/${p.id}/to-story`);
              toast("Added to My story as a draft. Review it there 📖");
            })}
          >
            Add to my story 📖
          </button>
        )}
      </div>
    </li>
  );
}
