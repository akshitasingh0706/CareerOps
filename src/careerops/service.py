"""Glue between the modules. The CLI and the API both call these functions.

Each call opens its own SQLite connection, so it is safe to use from web worker threads.
"""
from __future__ import annotations

import json
import os
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv

from careerops import ingest, resilience
from careerops.crm.service import CRM
from careerops.db import connect
from careerops.domain import (
    Company,
    ExperienceItem,
    Feedback,
    FeedbackAction,
    Job,
    Source,
    Stage,
    UserProfile,
)
from careerops.exp import store as exp_store
from careerops.llm import Embedder, FakeLLM, HashEmbedder
from careerops.rank import FeedbackStore, RankConfig, rank_jobs
from careerops.rank.ranker import RankResult

load_dotenv()


def profile_path() -> Path:
    return Path(os.environ.get("CAREEROPS_PROFILE", "data/profile.json"))


def load_profile() -> UserProfile:
    p = profile_path()
    if p.exists():
        return UserProfile.model_validate_json(p.read_text())
    return UserProfile()


def save_profile(profile: UserProfile) -> UserProfile:
    p = profile_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(profile.model_dump_json(indent=2))
    return profile


def get_embedder() -> Embedder:
    """Offline hashing embedder by default. Set CAREEROPS_EMBEDDER=fastembed for real embeddings.

    The fastembed model is downloaded from Hugging Face on first use.
    """
    if os.environ.get("CAREEROPS_EMBEDDER") == "fastembed":
        from careerops.embed import FastEmbedder

        return FastEmbedder()
    return HashEmbedder()


@contextmanager
def session() -> Iterator:
    """Open the database, make sure every module's tables exist, and close it afterwards."""
    conn = connect()
    ingest.init_db(conn)
    exp_store.init(conn)
    resilience.init(conn)
    crm = CRM(conn=conn)
    try:
        yield conn, crm
    finally:
        conn.close()


# ---- companies and jobs ----------------------------------------------------------------


def watch_company(ats: str, token: str, name: str | None = None) -> Company:
    source = Source(ats)
    if source not in (Source.GREENHOUSE, Source.LEVER, Source.ASHBY):
        raise ValueError("ats must be greenhouse, lever or ashby")
    company = Company(
        id=f"{ats}-{token}".lower(), name=name or token, ats=source, board_token=token, watched=True
    )
    with session() as (conn, _):
        ingest.add_to_watchlist(conn, company)
    return company


def poll() -> list[Job]:
    with session() as (conn, _):
        return ingest.poll_watchlist(conn)


def companies() -> list[Company]:
    with session() as (conn, _):
        return ingest.list_companies(conn)


def jobs() -> list[Job]:
    with session() as (conn, _):
        return ingest.list_jobs(conn, canonical_only=True)


# ---- ranking ---------------------------------------------------------------------------


def _skipped_ids(store: FeedbackStore) -> set[str]:
    return {r.feedback.job_id for r in store.rows() if r.feedback.action == FeedbackAction.SKIPPED}


def rank(limit: int | None = None) -> RankResult:
    """Rank open jobs for the saved profile. No LLM calls: explanations are off here."""
    with session() as (conn, _):
        store = FeedbackStore(conn)
        skipped = _skipped_ids(store)
        candidates = [j for j in ingest.list_jobs(conn, canonical_only=True) if j.id not in skipped]
        items = exp_store.list_items(conn, approved=True)
        result = rank_jobs(
            candidates,
            load_profile(),
            items,
            FakeLLM(),
            get_embedder(),
            feedback=store,
            config=RankConfig(explain_top=0),
        )
    if limit is not None:
        result.ranked = result.ranked[:limit]
    return result


def record_feedback(job_id: str, action: FeedbackAction, reason: str | None = None) -> None:
    """Log feedback with the job's current component scores."""
    with session() as (conn, _):
        job = ingest.get_job(conn, job_id)
        if job is None:
            raise KeyError(job_id)
        items = exp_store.list_items(conn, approved=True)
        store = FeedbackStore(conn)
        scored = rank_jobs(
            [job],
            load_profile(),
            items,
            FakeLLM(),
            get_embedder(),
            config=RankConfig(explain_top=0),
        )
        entry = (scored.ranked + scored.filtered_out)[0]
        store.record(
            Feedback(job_id=job_id, action=action, at=datetime.now(), reason=reason), entry.fit
        )


def save_job(job_id: str):
    """Save a job as an application in stage SAVED and log positive feedback."""
    with session() as (conn, crm):
        if ingest.get_job(conn, job_id) is None:
            raise KeyError(job_id)
        existing = crm.application_for_job(job_id)
        if existing:
            return existing
        app = crm.create_application(job_id)
    record_feedback(job_id, FeedbackAction.SAVED)
    return app


def skip_job(job_id: str, reason: str | None = None) -> None:
    record_feedback(job_id, FeedbackAction.SKIPPED, reason)


# ---- applications ----------------------------------------------------------------------


def applications() -> list[dict]:
    with session() as (conn, crm):
        out = []
        for app in crm.list_applications():
            job = ingest.get_job(conn, app.job_id)
            out.append(
                {
                    "application": app.model_dump(mode="json"),
                    "job": job.model_dump(mode="json") if job else None,
                }
            )
        return out


def advance(app_id: str, stage: Stage, note: str = ""):
    with session() as (_, crm):
        return crm.advance(app_id, stage, note=note)


def pipeline() -> dict[str, int]:
    with session() as (_, crm):
        return {s.value: n for s, n in crm.pipeline_summary().items()}


def due_followups(today=None) -> list[dict]:
    from dataclasses import asdict
    from datetime import date

    with session() as (_, crm):
        return [json.loads(json.dumps(asdict(d), default=str)) for d in crm.due(today or date.today())]


# ---- LLM -------------------------------------------------------------------------------


class LLMUnavailable(RuntimeError):
    """Raised when a feature needs the LLM and no ANTHROPIC_API_KEY is set."""


def get_llm():
    from careerops.llm import AnthropicLLM

    if not os.environ.get("ANTHROPIC_API_KEY"):
        raise LLMUnavailable("Set ANTHROPIC_API_KEY in .env to use this feature.")
    return AnthropicLLM()


# ---- experience bank -------------------------------------------------------------------


def pdf_to_text(data: bytes) -> str:
    import io

    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data))
    return "\n".join((page.extract_text() or "") for page in reader.pages).strip()


def exp_import(text: str):
    """Extract items from resume text with the LLM. Items are saved as unapproved drafts."""
    from careerops.exp import import_resume_text

    with session() as (conn, _):
        return import_resume_text(text, get_llm(), conn=conn, embedder=get_embedder())


def exp_list(approved: bool | None = None) -> list[dict]:
    with session() as (conn, _):
        return [
            {"item": i.model_dump(mode="json"), "approved": exp_store.is_approved(conn, i.id)}
            for i in exp_store.list_items(conn, approved=approved)
        ]


def exp_save(item: ExperienceItem, approved: bool = False) -> ExperienceItem:
    """Create or edit an item. Editing resets approval unless approved=True."""
    with session() as (conn, _):
        exp_store.save_item(conn, item, approved=approved)
        exp_store.put_embedding(conn, item, get_embedder().embed([exp_store.embedding_text(item)])[0])
    return item


def exp_add(item: ExperienceItem) -> ExperienceItem:
    return exp_save(item.model_copy(update={"id": item.id or uuid.uuid4().hex[:12]}), approved=True)


def exp_approve(item_id: str, approved: bool = True) -> None:
    with session() as (conn, _):
        exp_store.set_approved(conn, item_id, approved)


def exp_approve_all() -> int:
    with session() as (conn, _):
        drafts = exp_store.list_items(conn, approved=False)
        for i in drafts:
            exp_store.set_approved(conn, i.id, True)
        return len(drafts)


def exp_delete(item_id: str) -> None:
    with session() as (conn, _):
        exp_store.delete_item(conn, item_id)


# ---- tailoring -------------------------------------------------------------------------


def tailor_for_job(job_id: str, k: int = 8) -> dict:
    """Pick the best approved items, write bullets, verify them, report coverage.

    Returns the saved resume version, the coverage report and the items that were used.
    """
    from careerops.exp import coverage_report, select_items, tailor_resume, verify_with_store

    llm = get_llm()
    with session() as (conn, _):
        job = ingest.get_job(conn, job_id)
        if job is None:
            raise KeyError(job_id)
        picked = select_items(job.description, k, get_embedder(), conn=conn)
        if not picked:
            raise ValueError("No approved experience items. Import and approve some first.")
        resume = tailor_resume(job, [p.item for p in picked], llm)
        resume = verify_with_store(resume, llm, conn=conn)
        exp_store.save_resume(conn, resume)
        report = coverage_report(job, resume, llm)
        return {
            "resume": resume.model_dump(mode="json"),
            "coverage": report.model_dump(mode="json"),
            "items": [
                {"id": p.item.id, "title": p.item.title, "score": round(p.score, 3),
                 "matched_skills": p.matched_skills}
                for p in picked
            ],
        }


def resumes_for_job(job_id: str) -> list[dict]:
    with session() as (conn, _):
        rows = conn.execute(
            "SELECT data FROM exp_resumes WHERE job_id=? ORDER BY created_at DESC", (job_id,)
        ).fetchall()
        return [json.loads(r["data"]) for r in rows]


# ---- application detail ----------------------------------------------------------------


def application_detail(app_id: str) -> dict:
    from dataclasses import asdict

    with session() as (conn, crm):
        app = crm.get_application(app_id)
        job = ingest.get_job(conn, app.job_id)
        data = {
            "application": app.model_dump(mode="json"),
            "job": job.model_dump(mode="json") if job else None,
            "submissions": [asdict(s) for s in crm.submissions(app_id)],
            "contacts": [c.model_dump(mode="json") for c in crm.contacts_for_application(app_id)],
            "followups": [f.model_dump(mode="json") for f in crm.followups(app_id)],
            "timeline": [asdict(t) for t in crm.application_timeline(app_id)],
        }
    data["resumes"] = resumes_for_job(app.job_id)
    return json.loads(json.dumps(data, default=str))


def submit_application(app_id: str, channel: str, resume_version_id: str | None = None):
    with session() as (_, crm):
        app = crm.record_submission(app_id, channel, resume_version_id)
        crm.schedule_default_followups(app_id)
        return app


def add_contact(app_id: str, name: str, role=None, email=None, linkedin_url=None):
    with session() as (conn, crm):
        app = crm.get_application(app_id)
        job = ingest.get_job(conn, app.job_id)
        c = crm.create_contact(
            name, role=role, company_id=job.company_id if job else None,
            email=email, linkedin_url=linkedin_url,
        )
        return crm.link_contact(c.id, app_id)


def add_followup(app_id: str, due_on, note: str, contact_id: str | None = None):
    with session() as (_, crm):
        return crm.add_followup(app_id, due_on, note, contact_id)


def complete_followup(followup_id: str):
    with session() as (_, crm):
        return crm.complete(followup_id)


def snooze_followup(followup_id: str, days: int):
    with session() as (_, crm):
        return crm.snooze(followup_id, days)


def set_deadline(app_id: str, deadline):
    with session() as (_, crm):
        return crm.set_deadline(app_id, deadline)


# ---- adding jobs and duplicates --------------------------------------------------------


def add_job_from_text(text: str, url: str | None = None) -> Job:
    llm = get_llm()
    with session() as (conn, _):
        job = ingest.job_from_text(text, url, llm)
        ingest.upsert_job(conn, job, {"pasted": True})
        ingest.dedupe_store(conn, get_embedder())
        return ingest.get_job(conn, job.id)


def add_jobs_from_alert(raw: str) -> list[Job]:
    with session() as (conn, _):
        found = ingest.parse_alert_email(raw)
        for j in found:
            ingest.upsert_job(conn, j, {"alert": True})
        ingest.dedupe_store(conn, get_embedder())
        return found


def duplicates() -> list[dict]:
    """Run dedupe over stored jobs and return clusters that hold more than one listing."""
    with session() as (conn, _):
        ingest.dedupe_store(conn, get_embedder())
        clusters: dict[str, list[Job]] = {}
        for j in ingest.list_jobs(conn):
            clusters.setdefault(j.canonical_id or j.id, []).append(j)
        return [
            {
                "canonical_id": cid,
                "jobs": [
                    {"id": j.id, "title": j.title, "company": j.company_name,
                     "source": j.source.value, "url": j.url, "location": j.location,
                     "canonical": j.id == cid}
                    for j in members
                ],
            }
            for cid, members in clusters.items()
            if len(members) > 1
        ]


def get_job(job_id: str) -> Job | None:
    with session() as (conn, _):
        return ingest.get_job(conn, job_id)


# ---- check-ins, wins, progress ---------------------------------------------------------


def today_view():
    with session() as (conn, _):
        return resilience.today_view(conn)


def save_checkin(mood: int, energy: int, stress: int, confidence: int, note: str = "", day=None):
    from datetime import date as _date

    with session() as (conn, _):
        return resilience.save_checkin(
            conn,
            resilience.CheckIn(day=day or _date.today(), mood=mood, energy=energy, stress=stress,
                               confidence=confidence, note=note),
        )


def recent_checkins(days: int = 30):
    from datetime import date as _date
    from datetime import timedelta

    end = _date.today()
    with session() as (conn, _):
        return resilience.list_checkins(conn, end - timedelta(days=days - 1), end)


def add_win(text: str, kind: str = "accomplishment", day=None):
    with session() as (conn, _):
        return resilience.add_win(conn, text, resilience.WinKind(kind), day)


def list_wins(limit: int | None = None):
    with session() as (conn, _):
        return resilience.list_wins(conn, limit=limit)


def delete_win(win_id: str) -> None:
    with session() as (conn, _):
        resilience.delete_win(conn, win_id)


def week_view():
    with session() as (conn, _):
        return resilience.week_summary(conn)


def set_daily_target(n: int) -> int:
    with session() as (conn, _):
        return resilience.set_target(conn, n)


def set_rest_today(rest: bool = True) -> None:
    from datetime import date as _date

    with session() as (conn, _):
        resilience.set_rest_day(conn, _date.today(), rest)
