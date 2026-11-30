"""Interview prep and mini-projects through the API, with a fake LLM and a temporary database."""
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from careerops import ingest, service
from careerops.api import app
from careerops.domain import Company, ExperienceItem, ExperienceKind, Job, Source
from careerops.exp import store as exp_store
from careerops.llm import FakeLLM


def idea(title, **kw):
    return {"title": title, "pitch": "A small thing", "why_it_helps": "Makes you feel useful",
            "first_step": "open a repo", "deliverable": "a repo", "skills": ["Python"], **kw}


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("CAREEROPS_DB", str(tmp_path / "t.db"))
    monkeypatch.setenv("CAREEROPS_PROFILE", str(tmp_path / "p.json"))
    fake = FakeLLM(structured={
        "PrepPlan": {"opening_pitch": "I build evaluation tooling.",
                     "likely_questions": [{"question": "Tell me about an eval", "story_item_ids": ["i1", "nope"]}],
                     "gaps": [{"gap": "Kubernetes", "steps": ["run a local cluster"], "honest_framing": "not in prod yet"}],
                     "questions_to_ask": ["How do you measure quality?"]},
        "ProjectIdeas": {"ideas": [idea("Eval harness for agents"), idea("Write a post", kind="write")]},
    })
    monkeypatch.setattr(service, "get_llm", lambda: fake)
    with service.session() as (conn, _):
        ingest.add_company(conn, Company(id="acme", name="Acme"))
        for i in range(3):
            ingest.upsert_job(conn, Job(id=f"job{i}", source=Source.MANUAL, source_id=str(i), url="u",
                                        company_id="acme", company_name="Acme", title="ML Engineer",
                                        description="Python, evaluation, Kubernetes. " * 5,
                                        fetched_at=datetime(2026, 1, 1)), {})
        exp_store.save_item(conn, ExperienceItem(id="i1", kind=ExperienceKind.ACCOMPLISHMENT, title="Eval harness",
                                                 text="Built an evaluation harness in Python.", skills=["Python"]),
                            approved=True)
    c = TestClient(app)
    c.fake = fake
    return c


def test_prep_is_generated_once_then_reused_and_grounded(client):
    assert client.get("/jobs/job0/prep").json() is None
    first = client.post("/jobs/job0/prep").json()
    assert first["plan"]["likely_questions"][0]["story_item_ids"] == ["i1"]
    assert first["items"]["i1"] == "Eval harness"
    calls = len(client.fake.calls)
    again = client.post("/jobs/job0/prep").json()
    assert again["plan"]["created_at"] == first["plan"]["created_at"] and len(client.fake.calls) == calls
    client.post("/jobs/job0/prep", json={"regenerate": True})
    assert len(client.fake.calls) == calls + 1
    assert client.get("/jobs/job0/prep").json()["plan"]["gaps"][0]["gap"] == "Kubernetes"


def test_prep_needs_stories_and_a_real_job(client):
    assert client.post("/jobs/missing/prep").status_code == 404
    client.put("/experience/i1", json={"id": "i1", "kind": "accomplishment", "title": "Eval harness",
                                       "text": "Edited.", "metrics": [], "skills": []})  # editing un-approves it
    assert client.post("/jobs/job1/prep").status_code == 400


def test_prep_without_an_api_key_is_a_clear_503(client, monkeypatch):
    def boom():
        raise service.LLMUnavailable("no key")

    monkeypatch.setattr(service, "get_llm", boom)
    assert client.post("/jobs/job2/prep").status_code == 503


def test_project_ideas_then_start_finish_and_add_to_story(client):
    got = client.post("/projects/ideas").json()
    assert [i["title"] for i in got["ideas"]] == ["Eval harness for agents", "Write a post"]
    assert any(g["skill"] == "kubernetes" for g in got["gaps"])
    p = client.post("/projects", json=got["ideas"][0]).json()
    assert p["status"] == "doing"
    assert client.post(f"/projects/{p['id']}/to-story").status_code == 400  # not finished yet
    done = client.put(f"/projects/{p['id']}", json={"status": "done", "notes": "shipped v1 to GitHub"}).json()
    assert done["status"] == "done"
    assert any("Finished a project" in w["text"] for w in client.get("/wins").json())
    item = client.post(f"/projects/{p['id']}/to-story").json()
    assert item["kind"] == "project" and "Outcome: shipped v1 to GitHub" in item["text"]
    drafts = [r for r in client.get("/experience").json() if r["item"]["id"] == item["id"]]
    assert drafts and drafts[0]["approved"] is False  # it waits for your review
    assert client.get("/projects").json()[0]["id"] == p["id"]


def test_finishing_twice_adds_only_one_win_and_bad_status_is_rejected(client):
    p = client.post("/projects", json=idea("Tiny thing")).json()
    client.put(f"/projects/{p['id']}", json={"status": "done"})
    client.put(f"/projects/{p['id']}", json={"status": "done"})
    wins = [w for w in client.get("/wins").json() if "Finished a project" in w["text"]]
    assert len(wins) == 1
    assert client.put(f"/projects/{p['id']}", json={"status": "flying"}).status_code == 400
    assert client.put("/projects/nope", json={"status": "done"}).status_code == 404
