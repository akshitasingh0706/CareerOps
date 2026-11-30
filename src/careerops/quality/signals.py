"""Posting quality signals: is this listing fresh, stale, vague or an always-open pipeline?

All computed in code from what we know about the posting. They are hints, not verdicts: a job can
be old and real, and we say so. Nothing here uses an LLM.
"""
from __future__ import annotations

import re
import sqlite3
from datetime import UTC, datetime

from pydantic import BaseModel

from careerops.domain import Job

EVERGREEN = re.compile(
    r"talent (community|network|pool)|general application|future (opportunit|role|opening)|"
    r"expression of interest|join our (talent|network|team of the future)|pipeline (role|req)",
    re.IGNORECASE,
)
FRESH_DAYS = 7
OLD_DAYS = 60
AGING_DAYS = 30
THIN_DESCRIPTION = 350


class Signal(BaseModel):
    kind: str  # "good", "warn" or "info"
    text: str


def _age_days(job: Job, first_seen: datetime | None, now: datetime) -> tuple[int | None, bool]:
    """Days since posted, and whether that is a real posting date (else it is days since we first saw it)."""
    if job.posted_at is not None:
        ts = job.posted_at if job.posted_at.tzinfo else job.posted_at.replace(tzinfo=UTC)
        return max(0, (now - ts).days), True
    if first_seen is not None:
        ts = first_seen if first_seen.tzinfo else first_seen.replace(tzinfo=UTC)
        return max(0, (now - ts).days), False
    return None, False


def posting_signals(
    job: Job, first_seen: datetime | None = None, same_job_listings: int = 1, now: datetime | None = None
) -> list[Signal]:
    """Signals for one job, warnings first."""
    now = now or datetime.now(UTC)
    out: list[Signal] = []
    if job.closed:
        out.append(Signal(kind="warn", text="This listing has been taken down."))
    if EVERGREEN.search(job.title) or EVERGREEN.search(job.description[:600]):
        out.append(Signal(kind="warn", text="Looks like an always-open listing, not a specific opening."))
    age, real = _age_days(job, first_seen, now)
    if age is not None:
        if real and age >= OLD_DAYS:
            out.append(Signal(kind="warn", text=f"Posted {age} days ago. It may be stale, or a listing that never closes."))
        elif real and age >= AGING_DAYS:
            out.append(Signal(kind="info", text=f"Posted about {age} days ago."))
        elif not real and age >= OLD_DAYS:
            out.append(Signal(kind="warn", text=f"I've seen this listing for {age} days now. It may be stale."))
        elif age <= FRESH_DAYS:
            out.append(Signal(kind="good", text="New this week. Early applications tend to get seen."))
    if job.salary_min is None and job.salary_max is None:
        out.append(Signal(kind="info", text="No pay listed."))
    if len(job.description.strip()) < THIN_DESCRIPTION:
        out.append(Signal(kind="info", text="Light on detail. Worth asking what the role really is."))
    if same_job_listings >= 3:
        out.append(Signal(kind="info", text=f"Listed in {same_job_listings} places. Likely a real, actively promoted role."))
    order = {"warn": 0, "info": 1, "good": 2}
    return sorted(out, key=lambda s: order[s.kind])


def signals_for_jobs(conn: sqlite3.Connection, jobs: list[Job], now: datetime | None = None) -> dict[str, list[Signal]]:
    """Signals for many jobs. Looks up first-seen dates and how many listings share each job."""
    if not jobs:
        return {}
    ids = [j.id for j in jobs]
    marks = ",".join("?" * len(ids))
    try:
        first = {
            r["id"]: datetime.fromisoformat(r["first_seen"])
            for r in conn.execute(f"SELECT id, first_seen FROM ingest_jobs WHERE id IN ({marks})", ids)
        }
        sizes = {
            r["cid"]: int(r["n"])
            for r in conn.execute(
                "SELECT COALESCE(canonical_id, id) AS cid, COUNT(*) AS n FROM ingest_jobs GROUP BY cid"
            )
        }
        cluster = {r["id"]: r["cid"] for r in conn.execute(
            f"SELECT id, COALESCE(canonical_id, id) AS cid FROM ingest_jobs WHERE id IN ({marks})", ids)}
    except sqlite3.OperationalError:
        first, sizes, cluster = {}, {}, {}
    return {
        j.id: posting_signals(j, first.get(j.id), sizes.get(cluster.get(j.id, j.id), 1), now)
        for j in jobs
    }
