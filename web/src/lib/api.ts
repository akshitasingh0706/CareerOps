export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** True in the shared read-only demo: sample data, no backend, no LLM. Set at build time. */
export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (DEMO) {
    const { demoApi } = await import("./demo-data");
    return demoApi(path, init?.method ?? "GET") as T;
  }
  const isForm = init?.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      headers: isForm ? init?.headers : { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new Error(
      `Cannot reach the API at ${API}. Start it from the project folder with: .venv/bin/uvicorn careerops.api:app --port 8010`,
    );
  }
  if (!res.ok) {
    let msg = await res.text();
    try {
      const j = JSON.parse(msg);
      msg = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail ?? j);
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export const csv = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
export const post = <T,>(path: string, body?: unknown) =>
  api<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export type Item = {
  id: string;
  kind: string;
  title: string;
  employer: string | null;
  text: string;
  metrics: string[];
  skills: string[];
};
export type ItemRow = { item: Item; approved: boolean };

export type Job = {
  id: string;
  title: string;
  company_name: string;
  location: string | null;
  remote: boolean | null;
  url: string;
  source: string;
  seniority: string;
  description: string;
  salary_min: number | null;
  salary_max: number | null;
};

export type Bullet = { text: string; source_item_ids: string[] };
export type Resume = {
  id: string;
  created_at: string;
  bullets: Bullet[];
  verified: boolean;
  verification_notes: string[];
};
export type Coverage = {
  coverage_ratio: number;
  gaps: string[];
  requirements: { requirement: string; covered: boolean; evidence: string | null }[];
};

export type DayActivity = {
  day: string;
  saved: number;
  skipped: number;
  applied: number;
  followups_done: number;
  progressed: number;
  wins: number;
  rejected: number;
  checked_in: boolean;
  rest_day: boolean;
};
export type CheckIn = {
  day: string;
  mood: number;
  energy: number;
  stress: number;
  confidence: number;
  note: string;
};
export type Win = { id: string; day: string; text: string; kind: string; created_at: string };
export type TodayView = {
  day: string;
  activity: DayActivity;
  target: number;
  enough: boolean;
  message: string;
  checkin: CheckIn | null;
  support_note: string | null;
};
export type WeekView = {
  start: string;
  end: string;
  days_active: number;
  totals: Record<string, number>;
  averages: Record<string, number | null>;
  wins: Win[];
  observations: string[];
  daily: DayActivity[];
};

export type Signal = { kind: "good" | "warn" | "info"; text: string };
export type Pick = {
  id: string;
  title: string;
  company: string;
  location: string | null;
  remote: boolean | null;
  url: string;
  seniority: string;
  salary_min: number | null;
  salary_max: number | null;
  score: number;
  components: Record<string, number>;
  reason: string;
  wildcard: boolean;
  signals: Signal[];
  warm: number;
};
export type Funnel = { saved: number; skipped: number; applied: number; replies: number; interviews: number; offers: number; rejected: number };
export type ItemStat = { item_id: string; title: string; used: number; replies: number; votes: number; boost: number };
export type Learning = {
  funnel: Funnel;
  reply_rate: number | null;
  ranking_status: string;
  ranking_note: string;
  likes: string[];
  leans_away: string[];
  resume_items: ItemStat[];
  resume_note: string;
};
export type WrappedView = {
  start: string;
  end: string;
  days: number;
  headline: string;
  cards: { emoji: string; title: string; value: string; note: string }[];
  wins: Win[];
  closing: string;
};
export type Reframe = {
  application_id: string;
  title: string;
  company: string;
  facts: string[];
  perspective: string[];
  evidence: string[];
  prompts: string[];
};
export type Person = { id: string; name: string; position: string; company: string; connected_on: string; draft: string };
export type WarmView = { have_connections: boolean; people: Person[] };
export type PrepView = {
  plan: {
    opening_pitch: string;
    likely_questions: { question: string; why_they_ask: string; story_item_ids: string[]; tip: string }[];
    gaps: { gap: string; why_it_matters: string; steps: string[]; honest_framing: string }[];
    questions_to_ask: string[];
    notes: string[];
  };
  items: Record<string, string>;
} | null;
export type Idea = {
  title: string;
  pitch: string;
  why_it_helps: string;
  scope: string;
  kind: string;
  first_step: string;
  deliverable: string;
  skills: string[];
};
export type Project = Idea & { id: string; status: string; notes: string; created_at: string; done_at: string | null };
