"use client";

import { useCallback, useState } from "react";
import { DEMO } from "@/lib/api";
import { DemoReadOnly } from "@/lib/demo-data";
import { useToast } from "@/components/Toast";

export function Card({ title, children, emoji }: { title: string; children: React.ReactNode; emoji?: string }) {
  return (
    <div className="card">
      <h2 className="mb-3 text-base font-extrabold">
        {emoji && <span aria-hidden>{emoji} </span>}
        {title}
      </h2>
      {children}
    </div>
  );
}

export function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-semibold text-zinc-500">{text}</span>
      {children}
    </label>
  );
}

export function Badge({ ok, yes, no }: { ok: boolean; yes: string; no: string }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
        ok
          ? "bg-[var(--mint-soft)] text-emerald-800 dark:text-emerald-200"
          : "bg-[var(--sun)]/30 text-amber-900 dark:text-amber-200"
      }`}
    >
      {ok ? yes : no}
    </span>
  );
}

/** Tracks a busy flag and the last error for async actions. In the demo, blocked writes become a friendly toast. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();
  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      try {
        await fn();
      } catch (e) {
        if (e instanceof DemoReadOnly) toast("👀 This is a read-only demo. Look around, but nothing here changes.");
        else setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { busy, error, setError, run };
}

export function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="mb-4 rounded-2xl border border-red-300 bg-red-50 p-3 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
      {error}
    </p>
  );
}

/** Title for controls that do nothing in the demo. */
export const demoOff = DEMO ? "Not available in the demo" : undefined;
