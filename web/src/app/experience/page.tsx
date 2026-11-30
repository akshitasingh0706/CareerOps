"use client";

import { useCallback, useEffect, useState } from "react";
import { DEMO, api, csv, post, type ItemRow } from "@/lib/api";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorBox, demoOff, useAction } from "@/components/ui";

export default function Experience() {
  const [rows, setRows] = useState<ItemRow[]>([]);
  const [text, setText] = useState("");
  const [rejected, setRejected] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const { busy, error, setError, run } = useAction();
  const { toast } = useToast();

  const load = useCallback(async () => {
    try {
      setRows(await api<ItemRow[]>("/experience"));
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

  const afterImport = (r: { items: unknown[]; rejected: string[] }) => {
    setRejected(r.rejected);
    toast(`Found ${r.items.length} highlight${r.items.length === 1 ? "" : "s"} worth bragging about 🏆 Review them below.`);
  };
  const drafts = rows.filter((r) => !r.approved);
  const approved = rows.filter((r) => r.approved);

  return (
    <main className="mx-auto max-w-6xl p-6 text-sm">
      <h1 className="mb-1 text-3xl font-extrabold tracking-tight">📖 My story</h1>
      <p className="mb-4 text-zinc-500">
        Your real accomplishments, in your words. Resumes are built only from the ones you approve,
        so nothing gets made up.
      </p>
      <ErrorBox error={error} />

      <section className="mb-6 grid gap-4 md:grid-cols-2">
        <Card title="Import from a resume file (PDF, .txt, .md)" emoji="📄">
          <input
            type="file"
            accept=".pdf,.txt,.md"
            disabled={busy || DEMO}
            title={demoOff}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const fd = new FormData();
              fd.append("file", f);
              void act(async () => afterImport(await api("/experience/import", { method: "POST", body: fd })));
              e.target.value = "";
            }}
          />
          <p className="mt-2 text-zinc-500">
            {busy ? "Working... imports take a few seconds while the LLM reads the resume." : "Items arrive as drafts for you to review."}
          </p>
        </Card>
        <Card title="Or paste resume text" emoji="📋">
          <textarea
            className="field h-24 w-full"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste resume text"
          />
          <button
            className="btn mt-2"
            disabled={busy || DEMO || !text.trim()}
            title={demoOff}
            onClick={() =>
              void act(async () => {
                afterImport(await post("/experience/import-text", { text }));
                setText("");
              })
            }
          >
            Find my highlights 🔎
          </button>
        </Card>
      </section>

      {rejected.length > 0 && (
        <div className="mb-4 rounded border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <b>Not saved</b> (the extractor produced numbers that are not in your resume):
          <ul className="list-disc pl-5">
            {rejected.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </div>
      )}

      <section className="mb-8">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xl font-extrabold">👀 Awaiting your review ({drafts.length})</h2>
          {drafts.length > 0 && (
            <button className="btn" disabled={busy || DEMO} title={demoOff} onClick={() => void act(() => post("/experience/approve-all"))}>
              Approve all
            </button>
          )}
        </div>
        {drafts.length === 0 && <p className="text-zinc-500">Nothing to review. Import a resume and I&apos;ll pull out your highlights.</p>}
        <ItemList rows={drafts} editing={editing} setEditing={setEditing} busy={busy} act={act} />
      </section>

      <section>
        <h2 className="mb-2 text-xl font-extrabold">✅ Approved ({approved.length})</h2>
        <ItemList rows={approved} editing={editing} setEditing={setEditing} busy={busy} act={act} />
      </section>
    </main>
  );
}

function ItemList({
  rows, editing, setEditing, busy, act,
}: {
  rows: ItemRow[];
  editing: string | null;
  setEditing: (id: string | null) => void;
  busy: boolean;
  act: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  return (
    <ul className="space-y-2">
      {rows.map(({ item, approved }) => (
        <li key={item.id} className="rounded-2xl border border-zinc-200 p-3 dark:border-zinc-800">
          {editing === item.id ? (
            <EditForm
              item={item}
              busy={busy}
              onCancel={() => setEditing(null)}
              onSave={(next) => act(async () => {
                await api(`/experience/${item.id}`, { method: "PUT", body: JSON.stringify(next) });
                setEditing(null);
              })}
            />
          ) : (
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-medium">
                  {item.title}
                  {item.employer && <span className="text-zinc-500"> · {item.employer}</span>}
                  <span className="ml-2 text-xs text-zinc-500">{item.kind}</span>
                </div>
                <p className="mt-1">{item.text}</p>
                {item.metrics.length > 0 && <p className="text-zinc-500">metrics: {item.metrics.join("; ")}</p>}
                {item.skills.length > 0 && <p className="text-zinc-500">skills: {item.skills.join(", ")}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge ok={approved} yes="approved" no="draft" />
                {!approved && (
                  <button className="btn" disabled={busy || DEMO} title={demoOff} onClick={() => void act(() => post(`/experience/${item.id}/approve`))}>
                    Approve
                  </button>
                )}
                <button className="btn-quiet" onClick={() => setEditing(item.id)}>Edit</button>
                <button
                  className="btn-quiet"
                  disabled={busy || DEMO}
                  title={demoOff}
                  onClick={() => void act(() => api(`/experience/${item.id}`, { method: "DELETE" }))}
                >
                  Delete
                </button>
              </div>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function EditForm({
  item, busy, onSave, onCancel,
}: {
  item: ItemRow["item"];
  busy: boolean;
  onSave: (i: ItemRow["item"]) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(item.title);
  const [employer, setEmployer] = useState(item.employer ?? "");
  const [body, setBody] = useState(item.text);
  const [metrics, setMetrics] = useState(item.metrics.join(", "));
  const [skills, setSkills] = useState(item.skills.join(", "));
  return (
    <div className="grid gap-2">
      <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input className="field" placeholder="Employer" value={employer} onChange={(e) => setEmployer(e.target.value)} />
      <textarea className="field h-20" value={body} onChange={(e) => setBody(e.target.value)} />
      <input className="field" placeholder="Metrics, comma separated" value={metrics} onChange={(e) => setMetrics(e.target.value)} />
      <input className="field" placeholder="Skills, comma separated" value={skills} onChange={(e) => setSkills(e.target.value)} />
      <p className="text-zinc-500">Saving an edit sends the item back to draft for re-approval.</p>
      <div className="flex gap-2">
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            onSave({ ...item, title, employer: employer || null, text: body, metrics: csv(metrics), skills: csv(skills) })
          }
        >
          Save
        </button>
        <button className="btn-quiet" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
