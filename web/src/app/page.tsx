"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DEMO, api, csv, type Signal, type TodayView } from "@/lib/api";
import { SignalChips, WarmChip } from "@/components/Chips";
import { DemoReadOnly } from "@/lib/demo-data";
import { useToast } from "@/components/Toast";
import { Card, ErrorBox, Label, demoOff } from "@/components/ui";


type RankedJob = {
  id: string;
  title: string;
  company: string;
  location: string | null;
  remote: boolean | null;
  url: string;
  source: string;
  seniority: string;
  salary_min: number | null;
  salary_max: number | null;
  score: number;
  components: Record<string, number>;
  unknown_filters: string[];
  failed_filters: string[];
  signals?: Signal[];
  warm?: number;
};

type Ranked = {
  ranked: RankedJob[];
  filtered_out: RankedJob[];
  personalization: { status: string; needed?: string };
};

type Profile = {
  target_titles: string[];
  locations: string[];
  remote_ok: boolean;
  min_salary: number | null;
  must_have_skills: string[];
  avoid_companies: string[];
  interests: string[];
  min_seniority: string;
  max_seniority: string;
  salary_currency: string;
};

type AppRow = {
  application: { id: string; stage: string };
  job: { title: string; company_name: string; url: string } | null;
};

const SENIORITY = [
  "unknown", "intern", "junior", "mid", "senior", "staff", "principal", "manager",
];
const STAGES = ["saved", "preparing", "applied", "screen", "interview", "offer", "rejected", "withdrawn"];

const STAGE_LOOK: Record<string, { emoji: string; label: string; tone: string }> = {
  saved: { emoji: "💡", label: "Interested", tone: "bg-[var(--sun)]/30" },
  preparing: { emoji: "🛠️", label: "Preparing", tone: "bg-[var(--lilac-soft)]" },
  applied: { emoji: "📨", label: "Applied", tone: "bg-[var(--primary-soft)]" },
  screen: { emoji: "📞", label: "Screening", tone: "bg-[var(--mint-soft)]" },
  interview: { emoji: "🎤", label: "Interviewing", tone: "bg-[var(--rose-soft)]" },
  offer: { emoji: "🎉", label: "Offer", tone: "bg-[var(--sun)]/50" },
  rejected: { emoji: "💛", label: "Not this time", tone: "bg-zinc-100 dark:bg-zinc-800" },
  withdrawn: { emoji: "🚪", label: "Withdrawn", tone: "bg-zinc-100 dark:bg-zinc-800" },
};

const STAGE_TOAST: Record<string, string> = {
  preparing: "Getting ready. Good call 🛠️",
  applied: "Applied! That took courage 🙌",
  screen: "A screen! That's real progress 📞",
  interview: "Interview time. You've got this 🎤",
  rejected: "That one's not it. You did the work. On to the next 💛",
  withdrawn: "Closed that door. Space for better ones 🚪",
};

const FIT_LABELS: Record<string, string> = {
  skills: "Skills",
  seniority: "Level",
  compensation: "Pay",
  location: "Place",
  growth: "Growth",
};

function fit(score: number) {
  if (score >= 0.75) return { label: "Great fit", tone: "bg-[var(--mint-soft)] text-emerald-800 dark:text-emerald-200" };
  if (score >= 0.6) return { label: "Good fit", tone: "bg-[var(--sun)]/30 text-amber-900 dark:text-amber-200" };
  return { label: "Worth a look", tone: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300" };
}

function greeting(hour: number) {
  if (hour < 5) return "Still up? Take it easy ☕";
  if (hour < 12) return "Good morning ☀️";
  if (hour < 18) return "Good afternoon 🌤️";
  return "Good evening 🌇";
}

export default function Home() {
  const [ranked, setRanked] = useState<Ranked | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [apps, setApps] = useState<AppRow[]>([]);
  const [pipeline, setPipeline] = useState<Record<string, number>>({});
  const [today, setToday] = useState<TodayView | null>(null);
  const [due, setDue] = useState<{ kind: string; due_on: string; note: string; application_id: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ats, setAts] = useState("greenhouse");
  const [token, setToken] = useState("");
  const [hello, setHello] = useState("Hello 👋");
  const { toast, celebrate } = useToast();

  const load = useCallback(async () => {
    try {
      const [r, p, a, pl, dueItems, td] = await Promise.all([
        api<Ranked>("/jobs/ranked?limit=40"),
        api<Profile>("/profile"),
        api<AppRow[]>("/applications"),
        api<Record<string, number>>("/pipeline"),
        api<typeof due>("/followups/due"),
        api<TodayView>("/today"),
      ]);
      setDue(dueItems);
      setToday(td);
      setRanked(r);
      setProfile(p);
      setApps(a);
      setPipeline(pl);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    // Initial data fetch and time-of-day greeting, both on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHello(greeting(new Date().getHours()));
    void load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    try {
      await fn();
      await load();
      if (success) toast(success);
    } catch (e) {
      if (e instanceof DemoReadOnly) toast("👀 This is a read-only demo. Look around, but nothing here changes.");
      else setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const steps = today
    ? today.activity.saved + today.activity.skipped + today.activity.applied + today.activity.followups_done + today.activity.wins
    : 0;
  const total = Object.values(pipeline).reduce((a, b) => a + b, 0);

  return (
    <main className="mx-auto max-w-6xl p-6 text-sm">
      {DEMO && <Welcome />}

      <header className="card mb-6 bg-gradient-to-br from-[var(--primary-soft)] via-[var(--lilac-soft)] to-[var(--surface)]">
        <h1 className="text-3xl font-extrabold tracking-tight">{hello}</h1>
        <p className="mt-1 text-base text-zinc-600 dark:text-zinc-300">
          {today?.message ?? "Warming up..."}
        </p>
        {today && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.max(today.target, steps) }).map((_, i) => (
                <span key={i} className={`h-3.5 w-3.5 rounded-full ${i < steps ? "bg-[var(--mint)]" : "bg-zinc-300 dark:bg-zinc-700"}`} />
              ))}
              <span className="ml-2 font-semibold text-zinc-500">
                {steps} of {today.target} small steps
              </span>
            </div>
            <Link className="btn" href="/picks">
              Today&apos;s picks 🎯
            </Link>
            <Link className="btn-quiet" href="/today">
              Check in or add a win 💛
            </Link>
          </div>
        )}
        <p className="mt-2 text-xs text-zinc-500">
          {ranked ? `Ranking: ${ranked.personalization.status === "insufficient_data" ? "still learning what you like. Save and skip a few jobs to teach it" : ranked.personalization.status}` : ""}
        </p>
      </header>

      <ErrorBox error={error} />

      <section className="mb-6 card">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-base font-extrabold">🧭 Your journey {total > 0 && <span className="font-semibold text-zinc-500">· {total} in motion</span>}</h2>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {STAGES.map((s) => (
            <div key={s} className={`rounded-2xl p-3 text-center ${STAGE_LOOK[s].tone}`}>
              <div className="text-xl" aria-hidden>{STAGE_LOOK[s].emoji}</div>
              <div className="text-2xl font-extrabold">{pipeline[s] ?? 0}</div>
              <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">{STAGE_LOOK[s].label}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-6 grid gap-4 md:grid-cols-2">
        <Card title="Little nudges" emoji="🔔">
          {due.length === 0 ? (
            <p className="text-zinc-500">Nothing waiting on you. Enjoy that. 🎈</p>
          ) : (
            <ul className="space-y-1">
              {due.map((d, n) => (
                <li key={n}>
                  <Link className="font-semibold underline" href={`/applications/${d.application_id}`}>
                    {d.due_on}
                  </Link>
                  <span className="text-zinc-500"> · {d.note}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Follow a company" emoji="🔭">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!token.trim()) return;
              void run(async () => {
                await api("/companies", { method: "POST", body: JSON.stringify({ ats, token: token.trim() }) });
                setToken("");
              }, "Following! I'll watch for new roles 🔭");
            }}
          >
            <select className="field" value={ats} onChange={(e) => setAts(e.target.value)} disabled={DEMO}>
              <option>greenhouse</option>
              <option>lever</option>
              <option>ashby</option>
            </select>
            <input
              className="field flex-1"
              placeholder="company board, e.g. anthropic"
              value={token}
              disabled={DEMO}
              title={demoOff}
              onChange={(e) => setToken(e.target.value)}
            />
            <button className="btn" disabled={busy || DEMO} title={demoOff}>Follow</button>
          </form>
          <button
            className="btn-quiet mt-3"
            disabled={busy || DEMO}
            title={demoOff}
            onClick={() => void run(async () => {
              const r = await api<{ new_jobs: number }>("/poll", { method: "POST" });
              toast(r.new_jobs ? `Found ${r.new_jobs} new job${r.new_jobs === 1 ? "" : "s"} 🎯` : "No new jobs right now. Check back soon 🌤️");
            })}
          >
            {busy ? "Looking around..." : "Find new jobs 🔎"}
          </button>
        </Card>
      </section>

      {profile && (
        <ProfileForm
          profile={profile}
          busy={busy}
          onSave={(p) => run(() => api("/profile", { method: "PUT", body: JSON.stringify(p) }), "Got it. Re-ranking for you 🎯")}
        />
      )}

      <section className="mb-6">
        <h2 className="mb-1 text-xl font-extrabold">🎯 Jobs picked for you {ranked && <span className="text-base font-semibold text-zinc-500">({ranked.ranked.length})</span>}</h2>
        <p className="mb-3 text-zinc-500">Save the ones that spark something. Skip the rest, and I&apos;ll learn your taste.</p>
        {ranked?.ranked.length === 0 && (
          <div className="card text-center text-zinc-500">
            <div className="text-3xl" aria-hidden>🌱</div>
            <p className="mt-1">No jobs yet. Follow a company, then find new jobs. Or paste one you spotted.</p>
          </div>
        )}
        <ul className="space-y-3">
          {ranked?.ranked.map((j) => {
            const f = fit(j.score);
            return (
              <li key={j.id} className="card transition hover:-translate-y-0.5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/jobs/${j.id}`} className="text-lg font-extrabold hover:underline">
                        {j.title}
                      </Link>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${f.tone}`}>
                        {f.label} · {Math.round(j.score * 100)}%
                      </span>
                    </div>
                    <div className="mt-1 text-zinc-500">
                      {j.company} · {j.location ?? "location unknown"}
                      {j.seniority !== "unknown" && ` · ${j.seniority}`}
                      {j.salary_min ? ` · $${j.salary_min.toLocaleString()}+` : ""}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {Object.entries(j.components).map(([k, v]) => (
                        <span key={k} className="chip" title={`${FIT_LABELS[k] ?? k}: ${Math.round(v * 100)}%`}>
                          {FIT_LABELS[k] ?? k}
                          <span className="inline-block h-1.5 w-8 overflow-hidden rounded-full bg-zinc-300 dark:bg-zinc-700">
                            <span className="block h-full rounded-full bg-[var(--mint)]" style={{ width: `${Math.round(v * 100)}%` }} />
                          </span>
                        </span>
                      ))}
                    </div>
                    <SignalChips signals={j.signals ?? []} />
                    {(j.warm ?? 0) > 0 && <div className="mt-2"><WarmChip n={j.warm ?? 0} /></div>}
                    {j.unknown_filters.length > 0 && (
                      <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                        🤔 Not sure about: {j.unknown_filters.join(", ")}. Worth checking the posting.
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() => void run(() => api(`/jobs/${j.id}/save`, { method: "POST" }), "Saved! Nice pick 💛")}
                    >
                      💛 Save
                    </button>
                    <Link className="btn-quiet" href={`/jobs/${j.id}`}>Take a look</Link>
                    <button
                      className="btn-quiet"
                      disabled={busy}
                      onClick={() => void run(() => api(`/jobs/${j.id}/skip`, { method: "POST", body: "{}" }), "Noted. I'll show fewer like this 👍")}
                    >
                      Not for me
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-extrabold">📋 Your applications</h2>
        {apps.length === 0 && (
          <div className="card text-center text-zinc-500">
            <div className="text-3xl" aria-hidden>💡</div>
            <p className="mt-1">Nothing saved yet. Save a job above and it will show up here.</p>
          </div>
        )}
        <ul className="space-y-2">
          {apps.map((a) => {
            const look = STAGE_LOOK[a.application.stage];
            return (
              <li key={a.application.id} className="card flex flex-wrap items-center justify-between gap-3 !p-4">
                <Link href={`/applications/${a.application.id}`} className="font-bold hover:underline">
                  {a.job?.title ?? "Unknown job"}
                  <span className="font-medium text-zinc-500"> · {a.job?.company_name}</span>
                </Link>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${look?.tone}`}>
                    {look?.emoji} {look?.label}
                  </span>
                  <select
                    className="field"
                    aria-label="Change stage"
                    value={a.application.stage}
                    disabled={busy}
                    onChange={(e) => {
                      const stage = e.target.value;
                      void run(
                        () => api(`/applications/${a.application.id}/advance`, { method: "POST", body: JSON.stringify({ stage }) }),
                        stage === "offer" ? undefined : STAGE_TOAST[stage],
                      ).then(() => {
                        if (stage === "offer") celebrate("An OFFER! You did that. 🎉");
                      });
                    }}
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>{STAGE_LOOK[s].label}</option>
                    ))}
                  </select>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}

function Welcome() {
  return (
    <section className="card mb-6 border-2 border-dashed border-[var(--primary)] bg-[var(--primary-soft)]/40">
      <h2 className="text-xl font-extrabold">Welcome! 👋</h2>
      <p className="mt-1 text-base">
        CareerOps is a friendly co-pilot for job hunting. It finds roles, shows why they fit, writes a resume from facts
        you&apos;ve approved, tracks every application, and looks after you along the way.
      </p>
      <p className="mt-3 font-bold">Try this in about two minutes:</p>
      <ol className="mt-1 list-decimal space-y-1 pl-5">
        <li>
          Open <b>Take a look</b> on the first job, then press <b>Tailor a resume</b> and see which requirements are covered (and which aren&apos;t).
        </li>
        <li>
          Peek at <Link className="font-bold underline" href="/today">Today ☀️</Link> for a gentle check-in, and at{" "}
          <Link className="font-bold underline" href="/progress">Progress &amp; wins 🌱</Link>.
        </li>
        <li>
          Open an application to see its timeline, contacts and follow-ups.
        </li>
      </ol>
      <p className="mt-3 text-xs text-zinc-500">Everything here is made up, and buttons that change data are switched off.</p>
    </section>
  );
}

function ProfileForm({
  profile,
  busy,
  onSave,
}: {
  profile: Profile;
  busy: boolean;
  onSave: (p: Profile) => void;
}) {
  const [titles, setTitles] = useState(profile.target_titles.join(", "));
  const [locations, setLocations] = useState(profile.locations.join(", "));
  const [skills, setSkills] = useState(profile.must_have_skills.join(", "));
  const [interests, setInterests] = useState(profile.interests.join(", "));
  const [avoid, setAvoid] = useState(profile.avoid_companies.join(", "));
  const [remote, setRemote] = useState(profile.remote_ok);
  const [minSalary, setMinSalary] = useState(profile.min_salary?.toString() ?? "");
  const [minSen, setMinSen] = useState(profile.min_seniority);
  const [maxSen, setMaxSen] = useState(profile.max_seniority);

  return (
    <details className="mb-6 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800" open={!profile.target_titles.length}>
      <summary className="cursor-pointer font-medium">🎯 What you&apos;re looking for (this shapes your picks)</summary>
      <form
        className="mt-3 grid gap-3 md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            ...profile,
            target_titles: csv(titles),
            locations: csv(locations),
            must_have_skills: csv(skills),
            interests: csv(interests),
            avoid_companies: csv(avoid),
            remote_ok: remote,
            min_salary: minSalary ? Number(minSalary) : null,
            min_seniority: minSen,
            max_seniority: maxSen,
          });
        }}
      >
        <Label text="Target titles (comma separated)">
          <input className="field w-full" value={titles} onChange={(e) => setTitles(e.target.value)} />
        </Label>
        <Label text="Locations">
          <input className="field w-full" value={locations} onChange={(e) => setLocations(e.target.value)} />
        </Label>
        <Label text="Must-have skills">
          <input className="field w-full" value={skills} onChange={(e) => setSkills(e.target.value)} />
        </Label>
        <Label text="Interests (used for growth fit)">
          <input className="field w-full" value={interests} onChange={(e) => setInterests(e.target.value)} />
        </Label>
        <Label text="Avoid companies">
          <input className="field w-full" value={avoid} onChange={(e) => setAvoid(e.target.value)} />
        </Label>
        <Label text="Minimum salary (USD)">
          <input className="field w-full" inputMode="numeric" value={minSalary} onChange={(e) => setMinSalary(e.target.value)} />
        </Label>
        <Label text="Seniority from">
          <select className="field w-full" value={minSen} onChange={(e) => setMinSen(e.target.value)}>
            {SENIORITY.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Label>
        <Label text="Seniority to">
          <select className="field w-full" value={maxSen} onChange={(e) => setMaxSen(e.target.value)}>
            {SENIORITY.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={remote} onChange={(e) => setRemote(e.target.checked)} />
          Remote is fine
        </label>
        <div className="md:col-span-2">
          <button className="btn" disabled={busy}>Save and re-pick my jobs</button>
        </div>
      </form>
    </details>
  );
}
