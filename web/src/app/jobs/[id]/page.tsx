"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { DEMO, api, post, type Coverage, type Item, type ItemRow, type Job, type PrepView, type Resume, type Signal, type WarmView } from "@/lib/api";
import { SignalChips } from "@/components/Chips";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorBox, useAction } from "@/components/ui";

type Tailored = {
  resume: Resume;
  coverage: Coverage;
  items: { id: string; title: string; score: number; matched_skills: string[] }[];
};

export default function Page() {
  return (
    <Suspense>
      <JobPage />
    </Suspense>
  );
}

function JobPage() {
  const { id } = useParams<{ id: string }>();
  const [job, setJob] = useState<Job | null>(null);
  const [past, setPast] = useState<Resume[]>([]);
  const [result, setResult] = useState<Tailored | null>(null);
  const [bank, setBank] = useState<Record<string, Item>>({});
  const [savedApp, setSavedApp] = useState<string | null>(null);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [warm, setWarm] = useState<WarmView | null>(null);
  const [prep, setPrep] = useState<PrepView>(null);
  const [voted, setVoted] = useState<Record<string, number>>({});
  const { busy, error, setError, run } = useAction();
  const { toast } = useToast();

  const load = useCallback(async () => {
    try {
      const [j, r, items, sig, w, pr] = await Promise.all([
        api<Job>(`/jobs/${id}`),
        api<Resume[]>(`/jobs/${id}/resumes`),
        api<ItemRow[]>("/experience"),
        api<Signal[]>(`/jobs/${id}/signals`),
        api<WarmView>(`/jobs/${id}/warm`),
        api<PrepView>(`/jobs/${id}/prep`),
      ]);
      setSignals(sig);
      setWarm(w);
      setPrep(pr);
      setJob(j);
      setPast(r);
      setBank(Object.fromEntries(items.map((x) => [x.item.id, x.item])));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [id, setError]);

  useEffect(() => {
    // Initial data fetch from the API on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const shown = result?.resume ?? past[0] ?? null;

  return (
    <main className="mx-auto max-w-4xl p-6 text-sm">
      <Link href="/" className="text-zinc-500 underline">← Dashboard</Link>
      <ErrorBox error={error} />
      {job && (
        <>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{job.title}</h1>
          <p className="mb-3 text-zinc-500">
            {job.company_name} · {job.location ?? "location unknown"} · {job.seniority} · {job.source}
            {job.url && (
              <> · <a className="underline" href={job.url} target="_blank" rel="noreferrer">posting</a></>
            )}
          </p>
          <SignalChips signals={signals} />
          <div className="mb-4 mt-3 flex flex-wrap gap-2">
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  setResult(await post<Tailored>(`/jobs/${id}/tailor`));
                  toast("Your tailored resume is ready 📄 Give it a read");
                  await load();
                })
              }
            >
              {busy ? "Writing and fact-checking... ✍️" : "Tailor a resume for this job 📄"}
            </button>
            <button
              className="btn-quiet"
              disabled={busy}
              onClick={() => void run(async () => {
                setSavedApp((await post<{ id: string }>(`/jobs/${id}/save`)).id);
                toast("Saved! Nice pick 💛");
              })}
            >
              💛 Save to my pipeline
            </button>
            {savedApp && (
              <Link className="btn-quiet" href={`/applications/${savedApp}`}>Open application →</Link>
            )}
          </div>

          {shown ? (
            <Card title="Tailored resume" emoji="📄">
              <div className="mb-3 flex items-center gap-2">
                <Badge ok={shown.verified} yes="Fact-checked: every bullet traces back to your story" no="NOT verified" />
                <span className="text-zinc-500">version {shown.id}</span>
              </div>
              <ul className="space-y-2">
                {shown.bullets.map((b, n) => (
                  <li key={n} className="rounded-xl bg-zinc-50 p-2 dark:bg-zinc-900">
                    <div>{b.text}</div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                      <span>
                        from:{" "}
                        {b.source_item_ids.length === 0
                          ? "no source cited"
                          : b.source_item_ids.map((s) => bank[s]?.title ?? s).join(" · ")}
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="mr-1">Useful?</span>
                        {[1, -1].map((v) => (
                          <button
                            key={v}
                            aria-label={v === 1 ? "More like this" : "Less like this"}
                            aria-pressed={voted[`${shown.id}:${n}`] === v}
                            className={`rounded-full border px-2 py-0.5 ${voted[`${shown.id}:${n}`] === v ? "border-primary bg-[var(--primary-soft)]" : "border-zinc-300 dark:border-zinc-700"}`}
                            disabled={busy}
                            onClick={() => void run(async () => {
                              if (!DEMO) await post(`/resumes/${shown.id}/bullets/${n}/vote`, { vote: v });
                              setVoted((cur) => ({ ...cur, [`${shown.id}:${n}`]: v }));
                              toast(v === 1 ? "Got it. I'll lean on this story more 👍" : "Got it. I'll use this one less 👌");
                            })}
                          >
                            {v === 1 ? "👍" : "👎"}
                          </button>
                        ))}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              {shown.verification_notes.length > 0 && (
                <ul className="mt-3 list-disc pl-5 text-red-700 dark:text-red-300">
                  {shown.verification_notes.map((n) => <li key={n}>{n}</li>)}
                </ul>
              )}
            </Card>
          ) : (
            <p className="mb-4 text-zinc-500">
              No resume yet. You need approved items in the <Link className="underline" href="/experience">experience bank</Link>.
            </p>
          )}

          {result && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Card title={`Requirement coverage: ${Math.round(result.coverage.coverage_ratio * 100)}%`}>
                <ul className="space-y-1">
                  {result.coverage.requirements.map((r) => (
                    <li key={r.requirement}>
                      <span className={r.covered ? "text-green-700 dark:text-green-300" : "text-red-700 dark:text-red-300"}>
                        {r.covered ? "covered" : "gap"}
                      </span>{" "}
                      {r.requirement}
                      {r.evidence && <span className="text-zinc-500"> — “{r.evidence}”</span>}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-zinc-500">Gaps stay gaps. I never invent experience to cover them.</p>
              </Card>
              <Card title="Experience items used">
                <ul className="space-y-1">
                  {result.items.map((i) => (
                    <li key={i.id}>
                      {i.title} <span className="text-zinc-500">score {i.score}
                        {i.matched_skills.length > 0 && ` · ${i.matched_skills.join(", ")}`}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          )}

          <section className="mt-6 grid gap-4">
            <Card title="People you know here" emoji="👋">
              {warm && !warm.have_connections && (
                <p className="text-zinc-500">
                  Import your LinkedIn connections and I&apos;ll show who you know at {job.company_name}.{" "}
                  <Link className="font-bold underline" href="/network">Set that up →</Link>
                </p>
              )}
              {warm && warm.have_connections && warm.people.length === 0 && (
                <p className="text-zinc-500">You don&apos;t know anyone at {job.company_name} yet. A friend of a friend might. It&apos;s worth asking around.</p>
              )}
              <ul className="space-y-3">
                {warm?.people.map((p) => (
                  <li key={p.id} className="rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-900">
                    <div className="font-bold">{p.name} <span className="font-medium text-zinc-500">· {p.position}</span></div>
                    <textarea className="field mt-2 h-40 w-full" defaultValue={p.draft} aria-label={`Draft message to ${p.name}`} />
                    <p className="mt-1 text-xs text-zinc-500">A starting point. Make it yours, then send it yourself. I never send anything.</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        className="btn-quiet"
                        onClick={(e) => {
                          const ta = (e.currentTarget.parentElement?.parentElement?.querySelector("textarea") as HTMLTextAreaElement | null);
                          void navigator.clipboard.writeText(ta?.value ?? p.draft).then(() => toast("Copied. Make it yours, then send 💌"));
                        }}
                      >
                        Copy message
                      </button>
                      <button
                        className="btn-quiet"
                        disabled={busy}
                        onClick={() => void run(async () => {
                          const appId = savedApp ?? (await post<{ id: string }>(`/jobs/${id}/save`)).id;
                          setSavedApp(appId);
                          await post(`/applications/${appId}/contacts/from-connection`, { connection_id: p.id });
                          toast(`${p.name} added to this application 🤝`);
                        })}
                      >
                        Add as a contact
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>

            <Card title="Prep for the interview" emoji="🎤">
              {!prep ? (
                <>
                  <p className="mb-2 text-zinc-500">
                    I&apos;ll read this job and your story, then suggest likely questions with the stories that answer them, and an honest plan for any gaps.
                  </p>
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => void run(async () => {
                      setPrep(await post<PrepView>(`/jobs/${id}/prep`));
                      toast("Your prep plan is ready 🎤");
                    })}
                  >
                    {busy ? "Preparing... 🎒" : "Make my prep plan"}
                  </button>
                </>
              ) : (
                <div className="space-y-4">
                  {prep.plan.opening_pitch && (
                    <div>
                      <h3 className="font-extrabold">Your 30-second opening</h3>
                      <p className="mt-1">{prep.plan.opening_pitch}</p>
                    </div>
                  )}
                  <div>
                    <h3 className="font-extrabold">Likely questions</h3>
                    <ul className="mt-1 space-y-2">
                      {prep.plan.likely_questions.map((q) => (
                        <li key={q.question} className="rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-900">
                          <b>{q.question}</b>
                          {q.why_they_ask && <div className="text-zinc-500">Why they ask: {q.why_they_ask}</div>}
                          <div className="mt-1">
                            {q.story_item_ids.length > 0 ? (
                              <>📖 Use: {q.story_item_ids.map((i) => prep.items[i] ?? i).join(" · ")}</>
                            ) : (
                              <span className="text-amber-700 dark:text-amber-300">No story yet. Worth preparing one.</span>
                            )}
                          </div>
                          {q.tip && <div className="text-zinc-500">Tip: {q.tip}</div>}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {prep.plan.gaps.length > 0 && (
                    <div>
                      <h3 className="font-extrabold">Gaps, and what to do about them</h3>
                      <ul className="mt-1 space-y-2">
                        {prep.plan.gaps.map((g) => (
                          <li key={g.gap} className="rounded-2xl bg-[var(--lilac-soft)] p-3">
                            <b>{g.gap}</b> {g.why_it_matters && <span className="text-zinc-600 dark:text-zinc-300">· {g.why_it_matters}</span>}
                            <ul className="mt-1 list-disc pl-5">{g.steps.map((st) => <li key={st}>{st}</li>)}</ul>
                            {g.honest_framing && <div className="mt-1">How to say it honestly: <i>{g.honest_framing}</i></div>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {prep.plan.questions_to_ask.length > 0 && (
                    <div>
                      <h3 className="font-extrabold">Questions you can ask them</h3>
                      <ul className="mt-1 list-disc pl-5">{prep.plan.questions_to_ask.map((q) => <li key={q}>{q}</li>)}</ul>
                    </div>
                  )}
                  {prep.plan.notes.map((n) => <p key={n} className="text-xs text-amber-700 dark:text-amber-300">Note: {n}</p>)}
                  <button
                    className="btn-quiet"
                    disabled={busy}
                    onClick={() => void run(async () => {
                      setPrep(await post<PrepView>(`/jobs/${id}/prep`, { regenerate: true }));
                      toast("Fresh plan ready 🎤");
                    })}
                  >
                    Write a fresh plan
                  </button>
                </div>
              )}
            </Card>
          </section>

          <details className="mt-6">
            <summary className="cursor-pointer font-medium">Job description</summary>
            <p className="mt-2 whitespace-pre-wrap">{job.description}</p>
          </details>
        </>
      )}
    </main>
  );
}
