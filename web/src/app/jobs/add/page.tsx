"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { DEMO, api, post, type Job } from "@/lib/api";
import { useToast } from "@/components/Toast";
import { Card, ErrorBox, demoOff, useAction } from "@/components/ui";

type Cluster = {
  canonical_id: string;
  jobs: { id: string; title: string; company: string; source: string; url: string; location: string | null; canonical: boolean }[];
};

export default function AddJob() {
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [alert, setAlert] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const [clusters, setClusters] = useState<Cluster[] | null>(null);
  const { busy, error, setError, run } = useAction();
  const { toast } = useToast();

  const loadDupes = useCallback(async () => {
    try {
      setClusters(await api<Cluster[]>("/jobs/duplicates"));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [setError]);

  useEffect(() => {
    // Initial data fetch from the API on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDupes();
  }, [loadDupes]);

  return (
    <main className="mx-auto max-w-6xl p-6 text-sm">
      <h1 className="mb-1 text-3xl font-extrabold tracking-tight">➕ Add a job you spotted</h1>
      <p className="mb-4 text-zinc-500">Found something interesting somewhere else? Paste it here and I&apos;ll add it to your list.</p>
      <ErrorBox error={error} />
      <section className="mb-6 grid gap-4 md:grid-cols-2">
        <Card title="Paste a job posting" emoji="📎">
          <input className="field mb-2 w-full" placeholder="Posting URL (optional)" value={url} onChange={(e) => setUrl(e.target.value)} />
          <textarea className="field h-40 w-full" placeholder="Paste the posting text. The LLM extracts title, company, location, salary." value={text} onChange={(e) => setText(e.target.value)} />
          <button
            className="btn mt-2"
            disabled={busy || DEMO || !text.trim()}
            title={demoOff}
            onClick={() =>
              void run(async () => {
                const j = await post<Job>("/jobs/paste", { text, url: url || null });
                setAdded([`${j.id}|${j.title} at ${j.company_name}`]);
                toast("Added! Nice find 🔎");
                setText(""); setUrl("");
                await loadDupes();
              })
            }
          >
            {busy ? "Reading it..." : "Add this job"}
          </button>
        </Card>
        <Card title="Paste a job-alert email" emoji="📬">
          <textarea className="field h-40 w-full" placeholder="Paste a LinkedIn, Indeed or Wellfound alert email (raw .eml, HTML or text)." value={alert} onChange={(e) => setAlert(e.target.value)} />
          <button
            className="btn mt-2"
            disabled={busy || DEMO || !alert.trim()}
            title={demoOff}
            onClick={() =>
              void run(async () => {
                const r = await post<{ jobs: { id: string; title: string; company: string }[] }>("/jobs/alert", { text: alert });
                setAdded(r.jobs.map((j) => `${j.id}|${j.title} at ${j.company}`));
                toast(`Found ${r.jobs.length} job${r.jobs.length === 1 ? "" : "s"} in that email 📬`);
                setAlert("");
                await loadDupes();
              })
            }
          >
            Parse alert
          </button>
        </Card>
      </section>

      {added.length > 0 && (
        <div className="mb-6 rounded border border-green-300 bg-green-50 p-3 text-green-900 dark:bg-green-950 dark:text-green-200">
          Added {added.length} job{added.length === 1 ? "" : "s"}:
          <ul className="list-disc pl-5">
            {added.map((a) => {
              const [id, label] = a.split("|");
              return <li key={id}><Link className="underline" href={`/jobs/${id}`}>{label}</Link></li>;
            })}
          </ul>
        </div>
      )}

      <section>
        <h2 className="mb-1 text-xl font-extrabold">👯 Same job, spotted twice</h2>
        <p className="mb-2 text-zinc-500">When one job shows up in several places, I merge them so you only see it once. The starred one is the copy I keep.</p>
        {clusters?.length === 0 && <p className="text-zinc-500">No doubles. Your list is tidy 🧹</p>}
        <div className="space-y-3">
          {clusters?.map((c) => (
            <ul key={c.canonical_id} className="rounded-2xl border border-zinc-200 p-3 dark:border-zinc-800">
              {c.jobs.map((j) => (
                <li key={j.id}>
                  {j.canonical ? "★ " : "· "}
                  <Link className="underline" href={`/jobs/${j.id}`}>{j.title}</Link> at {j.company}
                  <span className="text-zinc-500"> · {j.source}{j.location ? ` · ${j.location}` : ""}</span>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </section>
    </main>
  );
}
