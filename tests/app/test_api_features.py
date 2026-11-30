"""API tests for the experience bank, tailoring, application detail and job adding. No network."""
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from careerops import ingest, service
from careerops.api import app
from careerops.domain import Company, Job, Source
from careerops.llm import FakeLLM

RESUME = "Built an evaluation harness in Python that cut review time by 40%."


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("CAREEROPS_DB", str(tmp_path / "t.db"))
    monkeypatch.setenv("CAREEROPS_PROFILE", str(tmp_path / "profile.json"))
    fake = FakeLLM(structured={
        "ExtractedItems": {"items": [{
            "kind": "accomplishment", "title": "Eval harness", "employer": "Acme",
            "text": RESUME, "metrics": ["cut review time by 40%"], "skills": ["Python"],
        }]},
        "TailoredBullets": {"bullets": [{"text": "Built a Python evaluation harness.", "source_item_ids": []}]},
        "JudgeResult": {"judgements": [{"bullet_index": 0, "supported": True}]},
        "RequirementMatches": {"requirements": [
            {"requirement": "Python", "bullet_indexes": [0], "evidence": "Python"},
            {"requirement": "Kubernetes", "bullet_indexes": []},
        ]},
        "ManualJob": {"company_name": "Pasted Co", "title": "ML Engineer", "location": "Remote",
                      "remote": True, "seniority": "mid", "description": "Python and ML."},
    })
    monkeypatch.setattr(service, "get_llm", lambda: fake)
    with service.session() as (conn, _):
        ingest.add_company(conn, Company(id="acme", name="Acme"))
        ingest.upsert_job(conn, Job(
            id="job0", source=Source.MANUAL, source_id="0", url="https://x.test/0",
            company_id="acme", company_name="Acme", title="ML Engineer",
            description="Python evaluation systems. Kubernetes.", fetched_at=datetime(2026, 1, 1),
        ), {})
    c = TestClient(app)
    c.fake = fake
    return c


def _import_and_approve(c):
    r = c.post("/experience/import", files={"file": ("resume.txt", RESUME.encode())})
    assert r.status_code == 200, r.text
    items = r.json()["items"]
    assert len(items) == 1
    assert c.get("/experience").json()[0]["approved"] is False
    c.post("/experience/approve-all")
    return items[0]["id"]


def test_import_review_approve_edit_delete(client):
    item_id = _import_and_approve(client)
    assert client.get("/experience").json()[0]["approved"] is True
    item = client.get("/experience").json()[0]["item"]
    item["text"] = RESUME + " Edited."
    assert client.put(f"/experience/{item_id}", json=item).status_code == 200
    assert client.get("/experience").json()[0]["approved"] is False  # edit resets approval
    assert client.delete(f"/experience/{item_id}").status_code == 200
    assert client.get("/experience").json() == []


def test_tailor_needs_approved_items(client):
    assert client.post("/jobs/job0/tailor").status_code == 400
    assert client.post("/jobs/nope/tailor").status_code == 404


def test_tailor_rejects_ungrounded_bullet(client):
    _import_and_approve(client)
    out = client.post("/jobs/job0/tailor").json()
    assert out["resume"]["verified"] is False  # canned bullet cites no source
    assert out["coverage"]["gaps"] == ["Kubernetes"]
    assert client.get("/jobs/job0/resumes").json()[0]["id"] == out["resume"]["id"]


def test_application_detail_flow(client):
    app_id = client.post("/jobs/job0/save").json()["id"]
    assert client.post(f"/applications/{app_id}/contacts", json={"name": "Rae", "role": "Recruiter"}).status_code == 200
    assert client.post(f"/applications/{app_id}/submit", json={"channel": "company site"}).status_code == 200
    fu = client.post(f"/applications/{app_id}/followups", json={"due_on": "2026-01-05", "note": "ping Rae"}).json()
    d = client.get(f"/applications/{app_id}").json()
    assert d["application"]["stage"] == "applied"
    assert d["submissions"][0]["channel"] == "company site"
    assert d["contacts"][0]["name"] == "Rae"
    assert any(f["note"] == "ping Rae" for f in d["followups"])
    assert client.post(f"/followups/{fu['id']}/complete").status_code == 200
    assert client.get("/applications/missing").status_code == 404


def test_paste_job_and_duplicates(client):
    j = client.post("/jobs/paste", json={"text": "ML Engineer at Pasted Co. Python and ML."}).json()
    assert j["company_name"] == "Pasted Co"
    assert client.get("/jobs/duplicates").json() == []


def test_llm_missing_is_503(client, monkeypatch):
    def boom():
        raise service.LLMUnavailable("no key")

    monkeypatch.setattr(service, "get_llm", boom)
    assert client.post("/experience/import-text", json={"text": "x"}).status_code == 503


def test_resilience_api(client):
    t = client.get("/today").json()
    assert t["enough"] is False and t["target"] == 3
    r = client.put("/checkins/today", json={"mood": 4, "energy": 3, "stress": 2, "confidence": 3, "note": "ok"})
    assert r.status_code == 200
    assert client.put("/checkins/today", json={"mood": 9, "energy": 3, "stress": 2, "confidence": 3}).status_code == 422
    win = client.post("/wins", json={"text": "Shipped the dashboard", "kind": "accomplishment"}).json()
    assert client.get("/wins").json()[0]["text"] == "Shipped the dashboard"
    assert client.put("/settings/daily-target", json={"target": 1}).json() == {"target": 1}
    assert client.get("/today").json()["enough"] is True  # one win meets a target of 1
    assert client.get("/week").json()["totals"]["wins"] == 1
    assert client.delete(f"/wins/{win['id']}").status_code == 200
    assert client.delete("/wins/missing").status_code == 404
    assert client.post("/wins", json={"text": "  "}).status_code == 400
    client.post("/rest-day", json={"rest": True})
    assert client.get("/today").json()["activity"]["rest_day"] is True
