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
const SIGNALS: Record<string, { kind: string; text: string }[]> = {
  "demo-northwind": [{ kind: "good", text: "New this week. Early applications tend to get seen." }],
  "demo-lumen": [{ kind: "info", text: "Posted about 34 days ago." }],
  "demo-fieldstone": [{ kind: "good", text: "New this week. Early applications tend to get seen." }, { kind: "info", text: "Listed in 3 places. Likely a real, actively promoted role." }],
  "demo-orbit": [
    { kind: "warn", text: "Looks like an always-open listing, not a specific opening." },
    { kind: "info", text: "No pay listed." },
    { kind: "info", text: "Light on detail. Worth asking what the role really is." },
  ],
  "demo-tern": [{ kind: "warn", text: "Posted 74 days ago. It may be stale, or a listing that never closes." }],
};
const WARM: Record<string, number> = { "demo-northwind": 2, "demo-lumen": 1 };

// The real API sends `company`, not `company_name`, in the ranked list.
const RANKED = RANKED_RAW.map((r) => ({ ...r, company: r.company_name, signals: SIGNALS[r.id] ?? [], warm: WARM[r.id] ?? 0 }));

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
  { id: "demo-app-4", job: JOBS[4], stage: "rejected", deadline: null },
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

const PICKS = [
  { ...RANKED[0], reason: "Skills line up · Right level", wildcard: false },
  { ...RANKED[1], reason: "Skills line up · Location works", wildcard: false },
  { ...RANKED[2], reason: "Pay looks right · Right level", wildcard: false },
  { ...RANKED[3], reason: "A little different from your usual. Your reaction helps me learn your taste.", wildcard: true },
];

const PREP = {
  plan: {
    opening_pitch: "I build evaluation tooling in Python, and I like making LLM features measurable. At Brightwave I cut model review time by 40%.",
    likely_questions: [
      { question: "Tell me about an evaluation system you built.", why_they_ask: "They want to see depth and judgment, not just tools.", story_item_ids: ["i1"], tip: "Lead with the result, then how you measured it." },
      { question: "How would you improve retrieval quality in a RAG system?", why_they_ask: "This role owns retrieval quality.", story_item_ids: ["i2"], tip: "Walk through the metric you moved and why." },
      { question: "Have you run workloads on Kubernetes?", why_they_ask: "It appears in the requirements.", story_item_ids: [], tip: "Be honest and show you're closing the gap." },
    ],
    gaps: [
      {
        gap: "Kubernetes",
        why_it_matters: "The team deploys everything on it.",
        steps: ["Run a tiny local cluster with kind (30 min)", "Deploy a small FastAPI app to it (1 hr)", "Write down three things that surprised you"],
        honest_framing: "I haven't run it in production yet, but I've deployed to a local cluster and I'm learning fast.",
      },
    ],
    questions_to_ask: ["How do you measure whether an agent got better?", "What does the first 90 days look like for this role?"],
    notes: [],
  },
  items: { i1: "Built an evaluation harness for LLM features", i2: "Redesigned retrieval for a support assistant", i3: "Agent benchmark" },
};

const IDEAS = {
  ideas: [
    { title: "A tiny Kubernetes lab for your eval harness", pitch: "Package your evaluation harness in a container and run it on a local Kubernetes cluster.", why_it_helps: "Closes the Kubernetes gap that shows up in 3 of your top jobs, and it's a satisfying weekend build.", scope: "weekend", kind: "build", first_step: "Install kind and create a one-node cluster", deliverable: "A repo with a README and a recorded terminal demo", skills: ["Kubernetes", "Docker", "Python"] },
    { title: "Write up how you cut review time by 40%", pitch: "A short post explaining your evaluation harness: the problem, the design and what you'd change.", why_it_helps: "Turns work you're proud of into something people can find, and you get to remember you're good at this.", scope: "weekend", kind: "write", first_step: "Outline the post in five bullet points", deliverable: "A published post you can link in applications", skills: ["Evaluation", "Writing"] },
    { title: "Contribute one fix to an open-source eval tool", pitch: "Find a small, well-labeled issue in a project you use and fix it.", why_it_helps: "Real code review, public proof, and a way to meet people who work on what you care about.", scope: "two_weeks", kind: "contribute", first_step: "Browse issues labeled \"good first issue\" and pick one", deliverable: "A merged pull request", skills: ["Python", "Open source"] },
  ],
  gaps: [{ skill: "kubernetes", jobs: 3 }, { skill: "terraform", jobs: 2 }],
};

const PROJECTS = [
  { id: "p1", title: "Agent benchmark v2", pitch: "Extend the 200-task benchmark with multi-step tasks.", why_it_helps: "Keeps your best project alive.", scope: "two_weeks", kind: "build", first_step: "Draft five new multi-step tasks", deliverable: "Benchmark v2 on GitHub", skills: ["agents", "Python"], status: "doing", notes: "Drafted 3 tasks so far.", created_at: stamp(-3), done_at: null },
  { id: "p2", title: "Blog post: lessons from building an eval harness", pitch: "A short write-up of what worked.", why_it_helps: "Public proof of your thinking.", scope: "weekend", kind: "write", first_step: "Outline", deliverable: "A published post", skills: ["Evaluation"], status: "done", notes: "Published, 40 people read it.", created_at: stamp(-9), done_at: stamp(-6) },
];

const LEARNING = {
  funnel: { saved: 9, skipped: 14, applied: 5, replies: 2, interviews: 1, offers: 0, rejected: 1 },
  reply_rate: 0.4,
  ranking_status: "active",
  ranking_note: "I'm using 28 of your choices to re-rank jobs (38% of the score).",
  likes: ["Jobs that score high on skills match tend to be the ones you keep (86% vs 52% for the ones you skipped).", "Jobs that score high on growth and interests tend to be the ones you keep (74% vs 49% for the ones you skipped)."],
  leans_away: ["Pay seems to matter less to you than I assumed."],
  resume_items: [
    { item_id: "i1", title: "Built an evaluation harness for LLM features", used: 4, replies: 2, votes: 2, boost: 0.8 },
    { item_id: "i2", title: "Redesigned retrieval for a support assistant", used: 3, replies: 1, votes: 0, boost: 0.2 },
    { item_id: "i3", title: "Agent benchmark", used: 2, replies: 0, votes: -1, boost: -0.5 },
  ],
  resume_note: "These items show up on resumes that get replies, or don't. I use that when picking what goes on a new resume.",
};

const wrappedView = () => ({
  start: iso(-29), end: iso(0), days: 30,
  headline: "You showed up 21 of the last 30 days and took 74 small steps.",
  cards: [
    { emoji: "📅", title: "Days you showed up", value: "21 of 30", note: "Rest days count. Resting is part of it." },
    { emoji: "👣", title: "Small steps", value: "74", note: "Saved, skipped, applied, followed up, or wrote a win." },
    { emoji: "🚀", title: "Your biggest day", value: "Thu", note: "9 steps in one day." },
    { emoji: "📨", title: "Applications sent", value: "5", note: "" },
    { emoji: "📞", title: "Moved forward", value: "2", note: "Screens, interviews or offers." },
    { emoji: "🏆", title: "Wins you wrote down", value: "11", note: "Reread them when it feels heavy." },
    { emoji: "🌱", title: "You came back", value: "after 4 quiet days", note: "Coming back is the skill that matters most." },
    { emoji: "💛", title: "Not this time", value: "1", note: "That reflects fit and timing, not your worth." },
  ],
  wins: WINS.slice(0, 3),
  closing: "You wrote down 11 wins. That's real evidence of who you are.",
});

const reframeView = () => ({
  application_id: "demo-app-4", title: "Staff Machine Learning Engineer", company: "Tern",
  facts: ["This process lasted 12 days.", "You got as far as a conversation with them.", "You put in a real application. That took effort."],
  perspective: [
    "Hiring decisions are noisy. Many strong candidates are passed over for reasons that have nothing to do with ability.",
    "One decision from one team is a small piece of information, not a verdict on you.",
    "So far 2 of your 5 applications got a reply, and that's from your own history.",
  ],
  evidence: ["This week you've taken 17 small steps.", "You wrote down a win: Finished the RAG eval writeup"],
  prompts: ["What is my brain telling me about myself right now?", "What do I actually know is true? (Facts only.)", "What is one small thing I can do next?"],
});

const WARM_PEOPLE = [
  { id: "c1", name: "Priya Nair", position: "Staff ML Engineer", company: "Northwind AI", connected_on: "03 Feb 2021",
    draft: "Hi Priya,\n\nI hope you're doing well. It's been a while since we connected back in 2021. I'm exploring new roles right now and noticed Northwind AI is hiring a Senior AI Engineer, Evaluation. I've been focusing on Python and LLM.\n\nWould you be open to a 15-minute chat about what it's like there? No pressure at all, and I completely understand if now isn't a good time.\n\nThanks either way,\n[Your name]" },
  { id: "c2", name: "Marcus Webb", position: "Recruiter", company: "Northwind AI", connected_on: "19 Sep 2023",
    draft: "Hi Marcus,\n\nI hope you're doing well. It's been a while since we connected back in 2023. I'm exploring new roles right now and noticed Northwind AI is hiring a Senior AI Engineer, Evaluation. I've been focusing on Python and LLM.\n\nWould you be open to a 15-minute chat about what it's like there? No pressure at all, and I completely understand if now isn't a good time.\n\nThanks either way,\n[Your name]" },
];

/** Answer a request from sample data. Writes are refused; "tailor" returns a canned example. */
export async function demoApi(path: string, method: string): Promise<unknown> {
  const [route] = path.split("?");
  if (method !== "GET") {
    if (/^\/jobs\/[^/]+\/tailor$/.test(route)) {
      await new Promise((r) => setTimeout(r, 900));
      return TAILORED;
    }
    if (/^\/jobs\/[^/]+\/prep$/.test(route)) {
      await new Promise((r) => setTimeout(r, 900));
      return PREP;
    }
    if (route === "/projects/ideas") {
      await new Promise((r) => setTimeout(r, 900));
      return IDEAS;
    }
    throw new DemoReadOnly();
  }
  if (route === "/picks") return { picks: PICKS, more_after: 1 };
  if (route === "/maybe") return [{ ...RANKED[2] }];
  if (route === "/learning") return LEARNING;
  if (route === "/wrapped") return wrappedView();
  if (route === "/connections") return { count: 412 };
  if (route === "/projects") return PROJECTS;
  let r2 = route.match(/^\/jobs\/([^/]+)\/signals$/);
  if (r2) return SIGNALS[r2[1]] ?? [];
  r2 = route.match(/^\/jobs\/([^/]+)\/warm$/);
  if (r2) return { have_connections: true, people: r2[1] === "demo-northwind" ? WARM_PEOPLE : [] };
  r2 = route.match(/^\/jobs\/([^/]+)\/prep$/);
  if (r2) return null;
  r2 = route.match(/^\/applications\/([^/]+)\/reframe$/);
  if (r2) return reframeView();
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
