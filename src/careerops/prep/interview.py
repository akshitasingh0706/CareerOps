"""Interview prep built from your own stories and the gaps in front of you.

One LLM call reads the job and your approved experience items. It writes likely questions, links
each to the stories that answer it (by item id), and, for requirements your story does not cover,
an honest plan to close or explain the gap. Code then checks the output: story ids must exist, and
the opening pitch is dropped if it contains a number that is not in your story.
"""
from __future__ import annotations

import json
import sqlite3
from datetime import UTC, datetime

from pydantic import BaseModel, Field

from careerops.domain import ExperienceItem, Job
from careerops.exp.numbers import extract_numbers, source_number_pool
from careerops.exp.tailor import format_item
from careerops.llm import LLM

SYSTEM = (
    "You help someone prepare for a job interview. Use ONLY the facts in their experience items. "
    "Never claim experience, tools, numbers or results that are not in the items. For each likely "
    "question, list the ids of the items whose story answers it (source ids must come from the list; "
    "leave empty if no item fits). For requirements their items do not cover, write an honest plan to "
    "learn it in small steps and an honest way to talk about the gap, without pretending. Be warm, "
    "specific and practical."
)

SCHEMA = """
CREATE TABLE IF NOT EXISTS prep_plans (
    job_id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"""


class PrepQuestion(BaseModel):
    question: str
    why_they_ask: str = ""
    story_item_ids: list[str] = Field(default_factory=list)
    tip: str = ""


class GapPlan(BaseModel):
    gap: str
    why_it_matters: str = ""
    steps: list[str] = Field(default_factory=list)  # small, concrete, each doable in under an hour
    honest_framing: str = ""  # how to talk about it without overclaiming


class PrepPlan(BaseModel):
    job_id: str = ""
    opening_pitch: str = ""
    likely_questions: list[PrepQuestion] = Field(default_factory=list)
    gaps: list[GapPlan] = Field(default_factory=list)
    questions_to_ask: list[str] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)  # what code changed or removed, and why
    created_at: datetime | None = None


def generate_prep(job: Job, items: list[ExperienceItem], llm: LLM) -> PrepPlan:
    """Ask the LLM for a plan, then enforce grounding in code."""
    prompt = (
        f"Job: {job.title} at {job.company_name}\n\n{job.description[:6000]}\n\n"
        "Experience items:\n" + "\n".join(format_item(i) for i in items)
    )
    plan = llm.structured(PrepPlan, SYSTEM, prompt)
    plan.job_id = job.id
    valid = {i.id for i in items}
    notes: list[str] = []
    for q in plan.likely_questions:
        kept = [s for s in q.story_item_ids if s in valid]
        if len(kept) != len(q.story_item_ids):
            notes.append(f"Removed a story reference that isn't in your experience bank (question: {q.question[:50]}).")
        q.story_item_ids = kept
    pool = source_number_pool([t for i in items for t in (i.text, *i.metrics)])
    bad = [n for n in extract_numbers(plan.opening_pitch) if n not in pool and n.lstrip("$") not in pool]
    if bad:
        plan.opening_pitch = ""
        notes.append("Removed the opening pitch because it contained numbers that aren't in your story.")
    plan.notes = notes
    plan.created_at = datetime.now(UTC)
    return plan


def init(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)
    conn.commit()


def save_prep(conn: sqlite3.Connection, plan: PrepPlan) -> None:
    init(conn)
    conn.execute("INSERT OR REPLACE INTO prep_plans (job_id, data, created_at) VALUES (?,?,?)",
                 (plan.job_id, plan.model_dump_json(), plan.created_at.isoformat() if plan.created_at else ""))
    conn.commit()


def get_prep(conn: sqlite3.Connection, job_id: str) -> PrepPlan | None:
    init(conn)
    row = conn.execute("SELECT data FROM prep_plans WHERE job_id=?", (job_id,)).fetchone()
    return PrepPlan.model_validate(json.loads(row["data"])) if row else None
