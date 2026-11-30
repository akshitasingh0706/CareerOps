"use client";

import { useCallback, useEffect, useState } from "react";
import { DEMO, api } from "@/lib/api";
import { useToast } from "@/components/Toast";
import { Card, ErrorBox, demoOff, useAction } from "@/components/ui";

export default function Network() {
  const [count, setCount] = useState<number | null>(null);
  const { busy, error, setError, run } = useAction();
  const { toast } = useToast();

  const load = useCallback(async () => {
    try {
      setCount((await api<{ count: number }>("/connections")).count);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [setError]);

  useEffect(() => {
    // Initial data fetch from the API on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <main className="mx-auto max-w-3xl p-6 text-sm">
      <h1 className="mb-1 text-3xl font-extrabold tracking-tight">🤝 People I know</h1>
      <p className="mb-4 text-zinc-500">
        Most jobs are found through people. Import your own LinkedIn connections and I&apos;ll show who you already know at each company.
      </p>
      <ErrorBox error={error} />

      <section className="mb-4 rounded-2xl bg-[var(--lilac-soft)] p-4">
        🔒 <b>Private by design.</b> The file stays on this computer. I never log in to LinkedIn, scrape anything, or message anyone. I write
        drafts; you read them, change them and send them yourself.
      </section>

      <section className="mb-4 grid gap-4 md:grid-cols-2">
        <Card title="Get your connections file" emoji="📥">
          <ol className="list-decimal space-y-1 pl-5">
            <li>On LinkedIn, open <b>Settings &amp; Privacy → Data privacy → Get a copy of your data</b>.</li>
            <li>Choose <b>Connections</b> and request the archive.</li>
            <li>When it arrives, unzip it and find <b>Connections.csv</b>.</li>
          </ol>
        </Card>
        <Card title="Import it" emoji="📤">
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={busy || DEMO}
            title={demoOff}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const fd = new FormData();
              fd.append("file", f);
              void run(async () => {
                const r = await api<{ imported: number }>("/connections/import", { method: "POST", body: fd });
                toast(`Imported ${r.imported} connections 🤝`);
                await load();
              });
              e.target.value = "";
            }}
          />
          <p className="mt-3 text-zinc-500">
            {count === null ? "" : count === 0 ? "Nothing imported yet." : `${count.toLocaleString()} connections imported.`}
          </p>
          {count ? (
            <button
              className="btn-quiet mt-2"
              disabled={busy || DEMO}
              title={demoOff}
              onClick={() =>
                void run(async () => {
                  const r = await api<{ deleted: number }>("/connections", { method: "DELETE" });
                  toast(`Deleted ${r.deleted} connections`);
                  await load();
                })
              }
            >
              Delete all my imported connections
            </button>
          ) : null}
        </Card>
      </section>

      <p className="text-zinc-500">
        After importing, you&apos;ll see a 👋 badge on jobs at companies where you know someone, and a warm, low-pressure draft message on each job page.
      </p>
    </main>
  );
}
