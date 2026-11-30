"""The rejection reframe: separate facts from the story, using your own data. No LLM."""
from __future__ import annotations

import json
import sqlite3
from datetime import date, datetime, timedelta

from careerops.resilience import store
from careerops.resilience.models import ReframeContext
from careerops.resilience.progress import daily_activity

PROMPTS = [
    "What is my brain telling me about myself right now?",
    "What do I actually know is true? (Facts only.)",
    "What is one small thing I can do next?",
]


def _days_between(a: str, b: str) -> int:
    return max(0, (datetime.fromisoformat(b) - datetime.fromisoformat(a)).days)


def reframe_context(conn: sqlite3.Connection, application_id: str, today: date | None = None) -> ReframeContext:
    today = today or date.today()
    app = conn.execute("SELECT data FROM crm_applications WHERE id=?", (application_id,)).fetchone()
    if app is None:
        raise KeyError(application_id)
    job_id = json.loads(app["data"])["job_id"]
    try:
        jrow = conn.execute("SELECT data FROM ingest_jobs WHERE id=?", (job_id,)).fetchone()
    except sqlite3.OperationalError:  # the ingest module was never used
        jrow = None
    job = json.loads(jrow["data"]) if jrow else {}
    history = conn.execute(
        "SELECT to_stage, at FROM crm_stage_history WHERE application_id=? ORDER BY id", (application_id,)
    ).fetchall()
    stages = [h["to_stage"] for h in history]
    reached_screen = any(s in ("screen", "interview", "offer") for s in stages)
    started = history[0]["at"] if history else None
    ended = next((h["at"] for h in reversed(history) if h["to_stage"] == "rejected"), None)

    facts = []
    if started and ended:
        facts.append(f"This process lasted {_days_between(started, ended)} days.")
    facts.append("You got as far as a conversation with them." if reached_screen
                 else "They decided before any conversation took place.")
    if "applied" in stages:
        facts.append("You put in a real application. That took effort.")

    replied = conn.execute(
        "SELECT COUNT(DISTINCT application_id) AS n FROM crm_stage_history WHERE to_stage IN ('screen','interview','offer')"
    ).fetchone()["n"]
    applied = conn.execute(
        "SELECT COUNT(DISTINCT application_id) AS n FROM crm_stage_history WHERE to_stage='applied'"
    ).fetchone()["n"]
    perspective = [
        "Hiring decisions are noisy. Many strong candidates are passed over for reasons that have nothing to do with ability.",
        "One decision from one team is a small piece of information, not a verdict on you.",
    ]
    if applied >= 3:
        perspective.append(f"So far {replied} of your {applied} applications got a reply, and that's from your own history.")
    if not reached_screen:
        perspective.append("Most applications that end without a conversation say very little about you.")

    week_start = today - timedelta(days=6)
    wins = store.list_wins(conn, week_start, today)
    steps = sum(d.actions for d in daily_activity(conn, week_start, today))
    evidence = []
    if steps:
        evidence.append(f"This week you've taken {steps} small steps.")
    evidence += [f"You wrote down a win: {w.text}" for w in wins[:3]]
    if not evidence:
        evidence.append("You showed up and tried. That's already more than not trying.")
    return ReframeContext(application_id=application_id, title=job.get("title", "this role"),
                          company=job.get("company_name", ""), facts=facts, perspective=perspective,
                          evidence=evidence, prompts=PROMPTS)
