import { DEMO } from "@/lib/api";

const FEEDBACK = process.env.NEXT_PUBLIC_FEEDBACK_URL;

export default function DemoBanner() {
  if (!DEMO) return null;
  return (
    <div className="bg-[var(--sun)] px-3 py-2 text-center text-sm font-semibold text-zinc-900">
      👀 You&apos;re looking at a demo with made-up sample data. Buttons that change things are switched off.
      {FEEDBACK && (
        <>
          {" "}
          <a href={FEEDBACK} target="_blank" rel="noreferrer" className="underline">
            Tell me what you think →
          </a>
        </>
      )}
    </div>
  );
}
