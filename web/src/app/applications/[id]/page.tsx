"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { api, post, type Job, type Resume } from "@/lib/api";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorBox, useAction } from "@/components/ui";

const STAGES = ["saved", "preparing", "applied", "screen", "interview", "offer", "rejected", "withdrawn"];

type Detail = {
  application: { id: string; stage: string; deadline: string | null; submission_channel: string | null };
  job: Job | null;
  submissions: { channel: string; resume_version_id: string | null; at: string }[];
  contacts: { id: string; name: string; role: string | null; email: string | null; linkedin_url: string | null }[];
  followups: { id: string; due_on: string; note: string; done: boolean }[];
  timeline: { at: string; kind: string; summary: string }[];
  resumes: Resume[];
};

export default function Page() {
  return (
    <Suspense>
      <ApplicationPage />
    </Suspense>
  );
}

function ApplicationPage() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<Detail | null>(null);
  const { busy, error, setError, run } = useAction();
  const { toast, celebrate } = useToast();
  const [channel, setChannel] = useState("company site");
  const [resumeId, setResumeId] = useState("");
  const [cName, setCName] = useState("");
  const [cRole, setCRole] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [fNote, setFNote] = useState("");
  const [fDate, setFDate] = useState("");

  const load = useCallback(async () => {
    try {
      setD(await api<Detail>(`/applications/${id}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [id, setError]);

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

  if (!d) return <main className="mx-auto max-w-4xl p-6 text-sm"><ErrorBox error={error} /></main>;
  const a = d.application;

  return (
    <main className="mx-auto max-w-4xl p-6 text-sm">
      <Link href="/" className="text-zinc-500 underline">← Dashboard</Link>
      <ErrorBox error={error} />
      <h1 className="mt-2 text-2xl font-semibold">{d.job?.title ?? "Unknown job"}</h1>
      <p className="mb-4 text-zinc-500">
        {d.job?.company_name}
        {d.job && <> · <Link className="underline" href={`/jobs/${d.job.id}`}>job and resume tailoring</Link></>}
      </p>

      {a.stage === "rejected" && (
        <Link
          href={`/applications/${id}/reframe`}
          className="mb-4 block rounded-2xl bg-[var(--sun)]/30 p-4 font-semibold hover:underline"
        >
          💛 That one didn&apos;t work out. Want to talk it through? Take a few minutes to separate the facts from the story →
        </Link>
      )}
      {(a.stage === "screen" || a.stage === "interview") && d.job && (
        <Link
          href={`/jobs/${d.job.id}`}
          className="mb-4 block rounded-2xl bg-[var(--mint-soft)] p-4 font-semibold hover:underline"
        >
          🎤 Getting ready for the conversation? Make a prep plan from your own stories →
        </Link>
      )}
      <section className="mb-4 grid gap-4 md:grid-cols-2">
        <Card title="Where things stand" emoji="📍">
          <select
            className="field"
            value={a.stage}
            disabled={busy}
            onChange={(e) => {
              const stage = e.target.value;
              void act(async () => {
                await post(`/applications/${id}/advance`, { stage });
                if (stage === "offer") celebrate("An OFFER! You did that. 🎉");
                else if (stage === "screen" || stage === "interview") toast("Real progress! 🎉");
                else if (stage === "rejected") toast("That one's not it. You did the work. On to the next 💛");
              });
            }}
          >
            {STAGES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <div className="mt-3 flex items-center gap-2">
            <span className="text-zinc-500">Deadline</span>
            <input
              type="date"
              className="field"
              value={a.deadline ?? ""}
              onChange={(e) =>
                void act(() => api(`/applications/${id}/deadline`, {
                  method: "PUT",
                  body: JSON.stringify({ deadline: e.target.value || null }),
                }))
              }
            />
          </div>
        </Card>

        <Card title="Submission" emoji="📨">
          {d.submissions.map((s, n) => (
            <p key={n}>
              Applied via <b>{s.channel}</b> on {s.at.slice(0, 10)}
              {s.resume_version_id && <span className="text-zinc-500"> · resume {s.resume_version_id}</span>}
            </p>
          ))}
          <form
            className="mt-2 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                await post(`/applications/${id}/submit`, { channel, resume_version_id: resumeId || null });
                toast("Applied! That took courage 🙌");
              });
            }}
          >
            <input className="field" value={channel} onChange={(e) => setChannel(e.target.value)} placeholder="Where (company site, referral...)" />
            <select className="field" value={resumeId} onChange={(e) => setResumeId(e.target.value)}>
              <option value="">no resume attached</option>
              {d.resumes.map((r) => (
                <option key={r.id} value={r.id}>{r.id}{r.verified ? " (verified)" : " (unverified)"}</option>
              ))}
            </select>
            <button className="btn" disabled={busy}>Record submission</button>
          </form>
          <p className="mt-2 text-zinc-500">Recording a submission moves the stage to applied and schedules default follow-ups.</p>
        </Card>
      </section>

      <section className="mb-4 grid gap-4 md:grid-cols-2">
        <Card title="People" emoji="🤝">
          {d.contacts.length === 0 && <p className="text-zinc-500">None yet.</p>}
          <ul className="mb-2 space-y-1">
            {d.contacts.map((c) => (
              <li key={c.id}>
                <b>{c.name}</b> {c.role && <span className="text-zinc-500">· {c.role}</span>}
                {c.email && <span className="text-zinc-500"> · {c.email}</span>}
              </li>
            ))}
          </ul>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!cName.trim()) return;
              void act(async () => {
                await post(`/applications/${id}/contacts`, { name: cName, role: cRole || null, email: cEmail || null });
                setCName(""); setCRole(""); setCEmail("");
              });
            }}
          >
            <input className="field" placeholder="Name" value={cName} onChange={(e) => setCName(e.target.value)} />
            <input className="field" placeholder="Role" value={cRole} onChange={(e) => setCRole(e.target.value)} />
            <input className="field" placeholder="Email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} />
            <button className="btn" disabled={busy}>Add</button>
          </form>
        </Card>

        <Card title="Follow-ups" emoji="🔔">
          {d.followups.length === 0 && <p className="text-zinc-500">None yet.</p>}
          <ul className="mb-2 space-y-1">
            {d.followups.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2">
                <span className={f.done ? "text-zinc-400 line-through" : ""}>{f.due_on} · {f.note}</span>
                {f.done ? <Badge ok yes="done" no="" /> : (
                  <span className="flex gap-1">
                    <button className="btn-quiet" disabled={busy} onClick={() => void act(async () => {
                      await post(`/followups/${f.id}/complete`);
                      toast("One less thing ✅");
                    })}>Done</button>
                    <button className="btn-quiet" disabled={busy} onClick={() => void act(() => post(`/followups/${f.id}/snooze`, { days: 3 }))}>+3d</button>
                  </span>
                )}
              </li>
            ))}
          </ul>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!fNote.trim() || !fDate) return;
              void act(async () => {
                await post(`/applications/${id}/followups`, { due_on: fDate, note: fNote });
                setFNote(""); setFDate("");
              });
            }}
          >
            <input type="date" className="field" value={fDate} onChange={(e) => setFDate(e.target.value)} />
            <input className="field flex-1" placeholder="Note" value={fNote} onChange={(e) => setFNote(e.target.value)} />
            <button className="btn" disabled={busy}>Add</button>
          </form>
        </Card>
      </section>

      <Card title="The story so far" emoji="🗓️">
        <ul className="space-y-1">
          {[...d.timeline].reverse().map((t, n) => (
            <li key={n}><span className="text-zinc-500">{t.at.slice(0, 16).replace("T", " ")}</span> · {t.kind} · {t.summary}</li>
          ))}
        </ul>
      </Card>
    </main>
  );
}
