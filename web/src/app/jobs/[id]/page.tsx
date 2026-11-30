"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { api, post, type Coverage, type Item, type ItemRow, type Job, type Resume } from "@/lib/api";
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
  const { busy, error, setError, run } = useAction();
  const { toast } = useToast();

  const load = useCallback(async () => {
    try {
      const [j, r, items] = await Promise.all([
        api<Job>(`/jobs/${id}`),
        api<Resume[]>(`/jobs/${id}/resumes`),
        api<ItemRow[]>("/experience"),
      ]);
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
          <h1 className="mt-2 text-2xl font-semibold">{job.title}</h1>
          <p className="mb-3 text-zinc-500">
            {job.company_name} · {job.location ?? "location unknown"} · {job.seniority} · {job.source}
            {job.url && (
              <> · <a className="underline" href={job.url} target="_blank" rel="noreferrer">posting</a></>
            )}
          </p>
          <div className="mb-4 flex gap-2">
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
                    <div className="mt-1 text-xs text-zinc-500">
                      from:{" "}
                      {b.source_item_ids.length === 0
                        ? "no source cited"
                        : b.source_item_ids.map((s) => bank[s]?.title ?? s).join(" · ")}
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

          <details className="mt-6">
            <summary className="cursor-pointer font-medium">Job description</summary>
            <p className="mt-2 whitespace-pre-wrap">{job.description}</p>
          </details>
        </>
      )}
    </main>
  );
}
