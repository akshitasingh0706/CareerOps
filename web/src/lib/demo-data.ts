/**
 * Sample data for the shared read-only demo (NEXT_PUBLIC_DEMO=1).
 * Everything here is invented: a made-up person and fictional companies. No real resume,
 * no backend and no LLM is involved, so the demo cannot leak data or spend credits.
 */

export class DemoReadOnly extends Error {
  constructor() {
    super("This is a read-only demo with sample data. Run CareerOps locally to use it for real.");
  }
}

const iso = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString("en-CA");
};
const stamp = (offset: number, hh = "10:00:00") => `${iso(offset)}T${hh}`;

const DESC = {
  northwind:
    "Northwind AI builds evaluation tooling for teams shipping LLM agents. You will design eval harnesses in Python, own retrieval (RAG) quality, and work with customers on production rollouts. Requirements: 4+ years Python, LLM evaluation, RAG, Kubernetes, clear written communication.",
  lumen:
    "Lumen Labs is hiring an ML Engineer to improve search relevance. Build ranking models and offline evaluations, partner with product, and ship to millions of users. Requirements: 3+ years Python, ranking or recommender systems, experiment design.",
  fieldstone:
    "Fieldstone Health needs an AI Engineer to build clinical-note summarization with strong safety checks. Requirements: Python, LLM applications, evaluation, experience with sensitive data.",
  orbit:
    "Orbit Systems is looking for a Research Engineer to prototype agent frameworks and publish internal benchmarks. Requirements: Python, agents, reproducible experiments.",
  tern:
    "Tern is hiring a Staff Machine Learning Engineer to lead the platform team. Requirements: 8+ years ML, people leadership, MLOps.",
};

const JOBS = [
  { id: "demo-northwind", title: "Senior AI Engineer, Evaluation", company_name: "Northwind AI", location: "Remote (US)", remote: true, seniority: "senior", source: "greenhouse", url: "#", salary_min: 170000, salary_max: 210000, description: DESC.northwind },
  { id: "demo-lumen", title: "Machine Learning Engineer, Search", company_name: "Lumen Labs", location: "New York, NY", remote: false, seniority: "mid", source: "lever", url: "#", salary_min: 160000, salary_max: 195000, description: DESC.lumen },
  { id: "demo-fieldstone", title: "AI Engineer, Clinical Summaries", company_name: "Fieldstone Health", location: "Remote (US)", remote: true, seniority: "mid", source: "ashby", url: "#", salary_min: 150000, salary_max: 185000, description: DESC.fieldstone },
  { id: "demo-orbit", title: "Research Engineer, Agents", company_name: "Orbit Systems", location: "Austin, TX", remote: null, seniority: "unknown", source: "email_alert", url: "#", salary_min: null, salary_max: null, description: DESC.orbit },
  { id: "demo-tern", title: "Staff Machine Learning Engineer", company_name: "Tern", location: "Remote (US)", remote: true, seniority: "staff", source: "greenhouse", url: "#", salary_min: 220000, salary_max: 260000, description: DESC.tern },
];

const RANKED_RAW = [
  { ...JOBS[0], score: 0.86, components: { skills: 0.92, seniority: 1.0, compensation: 0.9, location: 1.0, growth: 0.78 }, unknown_filters: [], failed_filters: [] },
  { ...JOBS[2], score: 0.78, components: { skills: 0.85, seniority: 0.9, compensation: 0.7, location: 1.0, growth: 0.7 }, unknown_filters: [], failed_filters: [] },
  { ...JOBS[1], score: 0.71, components: { skills: 0.74, seniority: 0.9, compensation: 0.8, location: 0.4, growth: 0.65 }, unknown_filters: [], failed_filters: [] },
  { ...JOBS[3], score: 0.62, components: { skills: 0.7, seniority: 0.5, compensation: 0.5, location: 0.5, growth: 0.8 }, unknown_filters: ["seniority", "compensation"], failed_filters: [] },
];

// The real API sends `company`, not `company_name`, in the ranked list.
const RANKED = RANKED_RAW.map((r) => ({ ...r, company: r.company_name }));

const PROFILE = {
  target_titles: ["AI Engineer", "Machine Learning Engineer", "Research Engineer"],
  min_seniority: "mid", max_seniority: "senior", locations: ["Remote", "New York"], remote_ok: true,
  min_salary: 150000, salary_currency: "USD", must_have_skills: ["Python", "LLM"], avoid_companies: [],
  interests: ["LLM evaluation", "agents", "developer tools"],
};

const ITEMS = [
  { id: "i1", kind: "accomplishment", title: "Built an evaluation harness for LLM features", employer: "Brightwave", text: "Built a Python evaluation harness that scores LLM answers against labeled cases and cut model review time by 40%.", metrics: ["cut review time by 40%"], skills: ["Python", "evaluation"], approved: true },
  { id: "i2", kind: "accomplishment", title: "Redesigned retrieval for a support assistant", employer: "Brightwave", text: "Rebuilt a RAG pipeline with hybrid search and reranking, raising Recall@10 from 0.61 to 0.84.", metrics: ["Recall@10 0.61 to 0.84"], skills: ["RAG", "Python"], approved: true },
  { id: "i3", kind: "project", title: "Agent benchmark", employer: null, text: "Created an open benchmark of 200 tool-use tasks for LLM agents with reproducible runs.", metrics: ["200 tasks"], skills: ["agents", "Python"], approved: true },
  { id: "i4", kind: "accomplishment", title: "Moved batch jobs to Kubernetes", employer: "Brightwave", text: "Moved nightly training jobs onto Kubernetes, reducing failed runs by half.", metrics: ["failed runs cut by half"], skills: ["Kubernetes"], approved: false },
  { id: "i5", kind: "skill", title: "Skills", employer: null, text: "Python, SQL, PyTorch, LLM evaluation, RAG, experiment design.", metrics: [], skills: ["Python", "SQL", "PyTorch"], approved: false },
];

const RESUME = {
  id: "demo-resume-1", created_at: stamp(-1), verified: true, verification_notes: [],
  bullets: [
    { text: "Built a Python evaluation harness at Brightwave that scores LLM answers against labeled cases and cut model review time by 40%.", source_item_ids: ["i1"] },
    { text: "Rebuilt a RAG pipeline with hybrid search and reranking, raising Recall@10 from 0.61 to 0.84.", source_item_ids: ["i2"] },
    { text: "Created an open benchmark of 200 tool-use tasks for LLM agents with reproducible runs.", source_item_ids: ["i3"] },
  ],
};

const TAILORED = {
  resume: { ...RESUME, id: "demo-resume-new", created_at: stamp(0) },
  coverage: {
    coverage_ratio: 0.8,
    gaps: ["Kubernetes experience"],
    requirements: [
      { requirement: "4+ years of Python", covered: true, evidence: "Python evaluation harness" },
      { requirement: "LLM evaluation experience", covered: true, evidence: "scores LLM answers against labeled cases" },
      { requirement: "Retrieval (RAG) quality", covered: true, evidence: "Rebuilt a RAG pipeline" },
      { requirement: "Kubernetes experience", covered: false, evidence: null },
      { requirement: "Agent benchmarks", covered: true, evidence: "benchmark of 200 tool-use tasks" },
    ],
  },
  items: [
    { id: "i1", title: "Built an evaluation harness for LLM features", score: 0.61, matched_skills: ["Python", "evaluation"] },
    { id: "i2", title: "Redesigned retrieval for a support assistant", score: 0.55, matched_skills: ["RAG"] },
    { id: "i3", title: "Agent benchmark", score: 0.41, matched_skills: ["agents"] },
  ],
};

const APPS = [
  { id: "demo-app-1", job: JOBS[0], stage: "applied", deadline: null as string | null },
  { id: "demo-app-2", job: JOBS[2], stage: "saved", deadline: iso(6) },
  { id: "demo-app-3", job: JOBS[1], stage: "screen", deadline: null },
];

const detail = (id: string) => {
  const a = APPS.find((x) => x.id === id) ?? APPS[0];
  const applied = a.stage !== "saved";
  return {
    application: { id: a.id, stage: a.stage, deadline: a.deadline, submission_channel: applied ? "company site" : null },
    job: a.job,
    submissions: applied ? [{ channel: "company site", resume_version_id: "demo-resume-1", at: stamp(-5) }] : [],
    contacts: applied ? [{ id: "c1", name: "Jordan Lee", role: "Recruiter", email: "jordan@example.com", linkedin_url: null }] : [],
    followups: applied
      ? [
          { id: "f1", due_on: iso(0), note: "No response yet. Send a follow-up.", done: false },
          { id: "f2", due_on: iso(7), note: "Second follow-up.", done: false },
        ]
      : [],
    timeline: applied
      ? [
          { at: stamp(-5), kind: "stage", summary: "none -> saved (created)" },
          { at: stamp(-5, "11:00:00"), kind: "stage", summary: "saved -> applied (submitted via company site)" },
          { at: stamp(-5, "11:00:01"), kind: "submission", summary: "submitted via company site, resume demo-resume-1" },
        ]
      : [{ at: stamp(-1), kind: "stage", summary: "none -> saved (created)" }],
    resumes: applied ? [RESUME] : [],
  };
};

const WINS = [
  { id: "w1", day: iso(0), text: "Finished the RAG eval writeup", kind: "accomplishment", created_at: stamp(0) },
  { id: "w2", day: iso(-2), text: "A former teammate said my benchmark was the cleanest she had seen", kind: "feedback", created_at: stamp(-2) },
  { id: "w3", day: iso(-4), text: "Applied even though I was dreading it", kind: "effort", created_at: stamp(-4) },
  { id: "w4", day: iso(-9), text: "Got a recruiter screen scheduled", kind: "accomplishment", created_at: stamp(-9) },
];

const stepsPerDay = [2, 4, 0, 3, 5, 0, 3];
const week = () => {
  const daily = stepsPerDay.map((n, i) => ({
    day: iso(i - 6), saved: Math.min(n, 1), skipped: Math.max(0, Math.min(n - 1, 2)), applied: n >= 4 ? 1 : 0,
    followups_done: n >= 5 ? 1 : 0, progressed: 0, wins: n >= 3 ? 1 : 0, rejected: 0, checked_in: n > 0, rest_day: i === 2,
  }));
  return {
    start: iso(-6), end: iso(0), days_active: 6,
    totals: { saved: 5, skipped: 8, applied: 2, followups_done: 1, progressed: 1, wins: 3, rejected: 1, actions: 17, check_ins: 6 },
    averages: { mood: 3.4, energy: 3.0, stress: 3.2, confidence: 3.3 },
    wins: WINS.slice(0, 3),
    observations: [
      "You took 17 step(s) across 6 of 7 days. That is the part you control.",
      "1 application(s) moved forward.",
      "1 rejection(s) this week. Those reflect fit and timing, not your worth, and you still made 17 moves.",
      "Confidence is up compared with last week.",
      "You logged 3 win(s). Reread them when the search feels heavy.",
    ],
    daily,
  };
};

const today = () => ({
  day: iso(0),
  activity: { day: iso(0), saved: 1, skipped: 1, applied: 0, followups_done: 0, progressed: 0, wins: 1, rejected: 0, checked_in: true, rest_day: false },
  target: 3, enough: true, message: "That's enough for today. You can stop here.",
  checkin: { day: iso(0), mood: 4, energy: 3, stress: 3, confidence: 4, note: "" },
  support_note: null,
});

const checkins = () =>
  [3, 4, 3, 2, 3, 4, 3, 3, 4, 3, 4, 3, 4, 4].map((mood, i) => ({
    day: iso(i - 13), mood, energy: 2 + (i % 3), stress: 2 + (i % 3), confidence: 2 + ((i + 1) % 3) + (i > 8 ? 1 : 0), note: "",
  }));

/** Answer a request from sample data. Writes are refused; "tailor" returns a canned example. */
export async function demoApi(path: string, method: string): Promise<unknown> {
  const [route] = path.split("?");
  if (method !== "GET") {
    if (/^\/jobs\/[^/]+\/tailor$/.test(route)) {
      await new Promise((r) => setTimeout(r, 900));
      return TAILORED;
    }
    throw new DemoReadOnly();
  }
  if (route === "/jobs/ranked") return { ranked: RANKED, filtered_out: [], personalization: { status: "insufficient_data" } };
  if (route === "/profile") return PROFILE;
  if (route === "/pipeline") return { saved: 1, preparing: 0, applied: 1, screen: 1, interview: 0, offer: 0, rejected: 1, withdrawn: 0 };
  if (route === "/applications") return APPS.map((a) => ({ application: { id: a.id, stage: a.stage }, job: a.job }));
  if (route === "/followups/due") return [{ kind: "followup", due_on: iso(0), note: "No response yet. Send a follow-up.", application_id: "demo-app-1" }];
  if (route === "/experience") return ITEMS.map(({ approved, ...item }) => ({ item, approved }));
  if (route === "/jobs/duplicates")
    return [{ canonical_id: "demo-orbit", jobs: [
      { id: "demo-orbit", title: "Research Engineer, Agents", company: "Orbit Systems", source: "email_alert", url: "#", location: "Austin, TX", canonical: true },
      { id: "demo-orbit-2", title: "Research Engineer - Agents", company: "Orbit Systems", source: "greenhouse", url: "#", location: "Austin", canonical: false },
    ] }];
  if (route === "/today") return today();
  if (route === "/week") return week();
  if (route === "/wins") return WINS;
  if (route === "/checkins") return checkins();
  let m = route.match(/^\/jobs\/([^/]+)\/resumes$/);
  if (m) return m[1] === "demo-northwind" ? [RESUME] : [];
  m = route.match(/^\/jobs\/([^/]+)$/);
  if (m) return JOBS.find((j) => j.id === m![1]) ?? JOBS[0];
  m = route.match(/^\/applications\/([^/]+)$/);
  if (m) return detail(m[1]);
  throw new Error(`No demo data for ${route}`);
}
