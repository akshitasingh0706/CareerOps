# CareerOps

CareerOps is a tool for running a job search. It finds jobs, scores how well they fit you,
tailors your resume from verified facts about your career, and tracks every application and follow-up.

It is built for one user first. The design keeps room to grow into a product for many users.

## Status

Early development. Job discovery, ranking, the experience bank, resume tailoring and the application CRM work end to end from the CLI and the web app.

## Modules

| Module | Package | What it does |
|---|---|---|
| Ingestion | `careerops.ingest` | Pulls jobs from ATS APIs, alert emails, pasted URLs. Normalizes and de-duplicates. |
| Experience and tailoring | `careerops.exp` | Stores verified accomplishments. Builds resumes where every bullet traces to a source. |
| Application CRM | `careerops.crm` | Tracks applications, stages, submissions, contacts, follow-ups. |
| Ranking | `careerops.rank` | Hard filters, fit scoring, and a ranker that learns from your feedback. |
| Learning | `careerops.learn` | Learns from what you save, skip, apply to and hear back from: re-ranks jobs and boosts the resume items that get replies. |
| Posting quality | `careerops.quality` | Fresh, stale, always-open and thin listings flagged in code. |
| Network | `careerops.network` | Your own LinkedIn connections export, matched to companies. Drafts only; you send. |
| Prep and projects | `careerops.prep`, `careerops.projects` | Interview prep from your stories and gaps; mini-projects from your skills and recurring job gaps. |
| Resilience | `careerops.resilience` | Daily check-ins, a wins ledger, and daily and weekly progress measured by effort you control. No LLM. |

See [docs/SPEC.md](docs/SPEC.md) for the design and [docs/SOURCES.md](docs/SOURCES.md) for where job data comes from and why.

## Design rules

- The LLM reads, extracts, judges and writes. Code does arithmetic, filtering, ranking and dedupe decisions.
- Every LLM output that feeds a decision is a validated pydantic object.
- Every resume claim links to an item in your experience bank. Unsupported claims are rejected.
- Every AI component has an eval, so quality changes are measured.
- Your data stays local. `.env`, `data/` and databases are gitignored.

## Setup

```bash
uv venv --python 3.11
uv pip install -e ".[dev]"
cp .env.example .env   # then add your ANTHROPIC_API_KEY
pytest
```

## Run it

```bash
docker compose up -d                                  # Postgres, Redis, Mailpit
.venv/bin/uvicorn careerops.api:app --port 8010       # API
(cd web && npm install && npm run dev)                # web app on http://localhost:3000
```

The web app reads the API address from `web/.env.local` (`NEXT_PUBLIC_API_URL=http://localhost:8010`).

Web app pages: dashboard (jobs, pipeline, due follow-ups), `/experience` (import, review, approve),
`/jobs/<id>` (tailor a resume, coverage report), `/applications/<id>` (submissions, contacts, follow-ups, timeline),
`/jobs/add` (paste a posting or alert email, see duplicates),
`/today` (daily check-in, wins, rest day, "enough for today"), `/progress` (last 7 days, mood trends, confidence ledger),
`/picks` (today's picks: keep, maybe or pass, one wildcard, a maybe pile), `/insights` (what the app has learned about you),
`/wrapped` (a kind look back at your search), `/projects` (mini-projects to do while you search),
`/network` (import your LinkedIn connections export), `/applications/<id>/reframe` (after a rejection).
On a job page: posting-quality signals, people you know there with a draft message, thumbs on resume bullets, and an interview prep plan.

CLI:

```bash
careerops watch greenhouse anthropic --name Anthropic   # discover
careerops poll
careerops jobs                                          # ranked jobs; ids can be shortened to a prefix
careerops save <job id>
careerops paste posting.txt --url https://...          # add one job by pasting (LLM extracts fields)
careerops alert alert.eml                               # add jobs from an alert email
careerops dupes                                         # merged duplicate listings

careerops exp import resume.pdf                         # extract items as drafts
careerops exp list --drafts
careerops exp approve --all                             # only approved items reach resumes
careerops tailor <job id>                               # resume, grounding check, requirement coverage

careerops app <app id>                                  # timeline, submissions, contacts, follow-ups
careerops submit <app id> "company site" --resume <resume id>
careerops contact <app id> "Name" --role Recruiter
careerops followup <app id> "note" --days 3
careerops done <followup id>
careerops advance <app id> interview
careerops pipeline
careerops due

careerops checkin --mood 3 --energy 2 --stress 4 --confidence 3   # 1 to 5 each
careerops win "Finished the RAG eval writeup"            # confidence ledger
careerops wins
careerops today                                         # small steps done vs your target
careerops week                                          # last 7 days and what stood out
careerops rest                                          # a rest day counts as enough
careerops target 3                                      # small steps that make a good day

careerops picks                                         # today's picks, plus one wildcard
careerops maybe <job id>                                # park a job; it doesn't teach the ranker
careerops learned                                       # what I've learned from your choices
careerops wrapped --days 30
careerops reframe <app id>                              # facts, perspective, your own evidence
careerops connections import Connections.csv           # your LinkedIn export; stays on this computer
careerops warm <job id>                                 # who you know there, with a draft message
careerops prep <job id>                                 # interview prep from your stories and gaps
careerops ideas                                         # mini-project ideas
careerops project-start "Title"
careerops project-done <project id>
```

Features that call the LLM (resume import, tailor, paste a job, interview prep, project ideas) need `ANTHROPIC_API_KEY` in `.env`. Everything else, including picks, learning, Wrapped, the reframe, warm paths and posting signals, runs on your computer with no AI calls and no cost.

The app stores data in SQLite (`data/careerops.db`) for now. Postgres is running for the move to a product database.
Embeddings use an offline hashing model by default. Set `CAREEROPS_EMBEDDER=fastembed` to use `fastembed`,
which downloads a model from Hugging Face on first use.

## Share a read-only demo

The web app has a demo mode (`NEXT_PUBLIC_DEMO=1`). It runs with no backend, no database and no API key, and it
shows made-up sample data for a fictional person. Buttons that change data are turned off, and "Tailor a resume"
returns a canned example. Nobody can see your resume or spend your Anthropic credits, because neither is on the server.

To host it on Vercel: import this GitHub repo, set the project's Root Directory to `web`, add the environment variable
`NEXT_PUBLIC_DEMO=1`, and deploy. To try it locally: `cd web && NEXT_PUBLIC_DEMO=1 npm run dev`.

## License

MIT
