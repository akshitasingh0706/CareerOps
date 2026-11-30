from datetime import UTC, datetime

import pytest

from careerops.db import connect
from careerops.domain import ExperienceItem, ExperienceKind, Job, Source, UserProfile
from careerops.llm import FakeLLM
from careerops.projects import (
    ProjectIdea,
    generate_ideas,
    get,
    list_projects,
    market_gaps,
    start,
    update,
)


def job(i, text):
    return Job(id=f"j{i}", source=Source.MANUAL, source_id=str(i), url="u", company_id="c", company_name="C",
               title="ML Engineer", description=text, fetched_at=datetime(2026, 1, 1, tzinfo=UTC))


ITEMS = [ExperienceItem(id="i1", kind=ExperienceKind.SKILL, title="Skills", text="Python and PyTorch", skills=["Python", "PyTorch"])]
PROFILE = UserProfile(target_titles=["ML Engineer"], interests=["agents"], must_have_skills=["Python"])


def test_gaps_are_skills_that_recur_in_jobs_and_are_missing_from_your_story():
    jobs = [job(1, "Python, Kubernetes, Docker."), job(2, "Kubernetes and Terraform, Python."),
            job(3, "Kubernetes, PyTorch."), job(4, "Python and SQL.")]
    gaps = market_gaps(jobs, ITEMS, PROFILE)
    names = [g.skill for g in gaps]
    assert names[0] == "kubernetes" and gaps[0].jobs == 3
    assert "python" not in names and "pytorch" not in names  # you already have these
    assert "terraform" not in names  # only one job asks, below the bar for 4 jobs


def test_no_jobs_no_gaps():
    assert market_gaps([], ITEMS, PROFILE) == []


def idea(title, **kw):
    base = {"title": title, "pitch": "p", "why_it_helps": "w", "first_step": "open a repo", "deliverable": "a repo"}
    return {**base, **kw}


def test_ideas_are_validated_deduplicated_and_capped():
    llm = FakeLLM(structured={"ProjectIdeas": {"ideas": [
        idea("Eval harness for agents"), idea("eval harness for agents"),
        idea("Write a post", kind="write", scope="two_weeks"),
        idea("No first step", first_step=" "),
        idea("Teach a workshop", kind="teach"),
    ]}})
    out = generate_ideas(PROFILE, ITEMS, market_gaps([], ITEMS, PROFILE), llm, n=3)
    assert [i.title for i in out] == ["Eval harness for agents", "Write a post", "Teach a workshop"]


def test_prompt_mentions_gaps_and_interests_and_never_asks_to_invent():
    jobs = [job(1, "Kubernetes"), job(2, "Kubernetes")]
    llm = FakeLLM(structured={"ProjectIdeas": {"ideas": []}})
    generate_ideas(PROFILE, ITEMS, market_gaps(jobs, ITEMS, PROFILE), llm)
    system, prompt = llm.calls[0]
    assert "kubernetes (2 jobs)" in prompt and "agents" in prompt and "Never invent facts" in system


def test_project_lifecycle():
    conn = connect(":memory:")
    p = start(conn, ProjectIdea(**idea("Build a tiny eval harness")))
    assert p.status == "doing" and get(conn, p.id).title == "Build a tiny eval harness"
    done = update(conn, p.id, status="done", notes="shipped v1")
    assert done.status == "done" and done.done_at is not None and done.notes == "shipped v1"
    assert update(conn, p.id, status="doing").done_at is None
    assert [x.id for x in list_projects(conn)] == [p.id]
    with pytest.raises(KeyError):
        update(conn, "missing", status="done")
    with pytest.raises(ValueError):
        start(conn, ProjectIdea(**idea("  ")))
