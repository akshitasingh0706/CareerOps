"""What the app has learned from what you do. Computed in code from your own history.

Two things are learned: which kinds of jobs you want (the ranker, from saves, skips, applications
and interviews) and which experience items help your resumes get replies. Every number here is
from your own data. When there is too little data the summary says so instead of guessing.
"""
from __future__ import annotations

import json
import sqlite3

from pydantic import BaseModel, Field

from careerops.learn import store
from careerops.rank import FeedbackStore
from careerops.rank.config import COMPONENT_NAMES
from careerops.rank.feedback import NEGATIVE, POSITIVE
from careerops.rank.personalize import Personalizer

SUCCESS_STAGES = ("screen", "interview", "offer")
MIN_USES = 2  # an item must be on this many submitted resumes before its outcomes count
BOOST_WEIGHT = 0.15  # how far a resume-item boost can move its retrieval score
LABELS = {"skills": "skills match", "seniority": "level", "compensation": "pay",
          "location": "location", "growth": "growth and interests"}


class ItemStat(BaseModel):
    item_id: str
    title: str = ""
    used: int = 0  # submitted resumes that used it
    replies: int = 0  # of those, how many reached a screen or later
    votes: int = 0
    boost: float = 0.0  # -1..1, used to nudge retrieval


class Funnel(BaseModel):
    saved: int = 0
    skipped: int = 0
    applied: int = 0
    replies: int = 0  # reached screen, interview or offer
    interviews: int = 0
    offers: int = 0
    rejected: int = 0


class LearningSummary(BaseModel):
    funnel: Funnel
    reply_rate: float | None = None  # replies / applied, None until something has been applied
    ranking_status: str = "insufficient_data"
    ranking_note: str = ""
    likes: list[str] = Field(default_factory=list)
    leans_away: list[str] = Field(default_factory=list)
    resume_items: list[ItemStat] = Field(default_factory=list)
    resume_note: str = ""


def _rows(conn: sqlite3.Connection, sql: str, args: tuple = ()) -> list[sqlite3.Row]:
    try:
        return conn.execute(sql, args).fetchall()
    except sqlite3.OperationalError:  # a module that was never used has no table
        return []


def _reached(conn: sqlite3.Connection) -> dict[str, set[str]]:
    """application id -> every stage it ever reached."""
    out: dict[str, set[str]] = {}
    for r in _rows(conn, "SELECT application_id, to_stage FROM crm_stage_history"):
        out.setdefault(r["application_id"], set()).add(r["to_stage"])
    return out


def _resume_items(conn: sqlite3.Connection, resume_id: str) -> set[str]:
    rows = _rows(conn, "SELECT data FROM exp_resumes WHERE id=?", (resume_id,))
    if not rows:
        return set()
    bullets = json.loads(rows[0]["data"]).get("bullets", [])
    return {i for b in bullets for i in b.get("source_item_ids", [])}


def item_stats(conn: sqlite3.Connection) -> list[ItemStat]:
    """For each experience item: how often it was on a submitted resume and how often that got a reply."""
    store.init(conn)
    reached = _reached(conn)
    stats: dict[str, ItemStat] = {}
    applied = replies = 0
    for app in _rows(conn, "SELECT id, data FROM crm_applications"):
        rid = json.loads(app["data"]).get("resume_version_id")
        if not rid:
            continue
        got_reply = bool(reached.get(app["id"], set()) & set(SUCCESS_STAGES))
        applied += 1
        replies += got_reply
        for item_id in _resume_items(conn, rid):
            st = stats.setdefault(item_id, ItemStat(item_id=item_id))
            st.used += 1
            st.replies += got_reply
    votes = store.net_votes(conn)
    for item_id, n in votes.items():
        stats.setdefault(item_id, ItemStat(item_id=item_id)).votes = n
    baseline = (replies + 1) / (applied + 2) if applied else 0.5  # smoothed overall reply rate
    for st in stats.values():
        boost = 0.0
        if st.used >= MIN_USES:
            smoothed = (st.replies + baseline * 2) / (st.used + 2)
            boost += max(-1.0, min(1.0, (smoothed - baseline) * 3))
        boost += 0.3 * max(-2, min(2, st.votes))
        st.boost = round(max(-1.0, min(1.0, boost)), 3)
    titles = {r["id"]: json.loads(r["data"]).get("title", "") for r in _rows(conn, "SELECT id, data FROM exp_items")}
    for st in stats.values():
        st.title = titles.get(st.item_id, st.item_id)
    return sorted(stats.values(), key=lambda s: (-s.boost, s.item_id))


def item_boosts(conn: sqlite3.Connection) -> dict[str, float]:
    """Boosts for retrieval. Only items with a real signal are returned."""
    return {s.item_id: s.boost for s in item_stats(conn) if s.boost != 0.0}


def _funnel(conn: sqlite3.Connection) -> Funnel:
    reached = _reached(conn)
    f = Funnel()
    f.saved = len(reached)
    f.applied = sum(1 for s in reached.values() if "applied" in s)
    f.replies = sum(1 for s in reached.values() if s & set(SUCCESS_STAGES))
    f.interviews = sum(1 for s in reached.values() if "interview" in s)
    f.offers = sum(1 for s in reached.values() if "offer" in s)
    f.rejected = sum(1 for s in reached.values() if "rejected" in s)
    skipped = _rows(conn, "SELECT COUNT(DISTINCT job_id) AS n FROM rank_feedback WHERE action='skipped'")
    f.skipped = int(skipped[0]["n"]) if skipped else 0
    return f


def _taste(rows) -> tuple[list[str], list[str]]:
    """Compare the average component scores of jobs you liked with jobs you passed on."""
    pos = [r.components for r in rows if r.feedback.action in POSITIVE]
    neg = [r.components for r in rows if r.feedback.action in NEGATIVE]
    if len(pos) < 3 or len(neg) < 3:
        return [], []
    likes, away = [], []
    for name in COMPONENT_NAMES:
        p = sum(c[name] for c in pos) / len(pos)
        n = sum(c[name] for c in neg) / len(neg)
        if p - n >= 0.12:
            likes.append(f"You lean toward jobs with a strong {LABELS[name]} ({p:.0%} on the ones you liked, {n:.0%} on the ones you skipped).")
        elif n - p >= 0.12:
            away.append(f"{LABELS[name].capitalize()} seems to matter less to you than I assumed.")
    return likes, away


def summarize(conn: sqlite3.Connection) -> LearningSummary:
    store.init(conn)
    funnel = _funnel(conn)
    rows = FeedbackStore(conn).rows()
    info = Personalizer.from_feedback(rows).info
    likes, away = _taste(rows)
    if info.status == "active":
        note = f"I'm using {info.n_feedback} of your choices to re-rank jobs ({info.learned_weight:.0%} of the score)."
    else:
        note = f"Still learning. {info.needed}"
    stats = item_stats(conn)
    used = [s for s in stats if s.used >= MIN_USES]
    resume_note = (
        "These items show up on resumes that get replies, or don't. I use that when picking what goes on a new resume."
        if used else
        f"Once an item has been on {MIN_USES}+ submitted resumes, I can tell whether it helps. Keep recording submissions."
    )
    return LearningSummary(
        funnel=funnel,
        reply_rate=(funnel.replies / funnel.applied) if funnel.applied else None,
        ranking_status=info.status, ranking_note=note, likes=likes, leans_away=away,
        resume_items=stats[:8], resume_note=resume_note,
    )
