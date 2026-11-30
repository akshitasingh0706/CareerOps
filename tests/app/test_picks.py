"""Daily picks, the maybe pile and posting signals, through the API on a temporary database."""
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from careerops import ingest, service
from careerops.api import app
from careerops.domain import Company, Job, Source

TITLES = ["ML Engineer", "AI Engineer", "Data Scientist", "Backend Engineer", "Sales Manager", "Designer", "Research Engineer"]


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("CAREEROPS_DB", str(tmp_path / "t.db"))
    monkeypatch.setenv("CAREEROPS_PROFILE", str(tmp_path / "p.json"))
    with service.session() as (conn, _):
        ingest.add_company(conn, Company(id="acme", name="Acme"))
        for i, t in enumerate(TITLES):
            ingest.upsert_job(conn, Job(
                id=f"job{i}", source=Source.MANUAL, source_id=str(i), url=f"https://x.test/{i}",
                company_id="acme", company_name="Acme", title=t,
                description=f"{t}: build machine learning systems in Python. " * 10,
                fetched_at=datetime(2026, 1, 1)), {})
    return TestClient(app)


def test_picks_are_five_with_one_wildcard_and_reasons(client):
    got = client.get("/picks").json()
    picks = got["picks"]
    assert len(picks) == 5 and got["more_after"] == 2
    assert sum(p["wildcard"] for p in picks) == 1
    assert all(p["reason"] for p in picks)
    assert all(isinstance(p["signals"], list) for p in picks)


def test_acting_on_a_pick_removes_it_from_the_next_batch(client):
    first = client.get("/picks").json()["picks"]
    client.post(f"/jobs/{first[0]['id']}/save")
    client.post(f"/jobs/{first[1]['id']}/skip", json={})
    client.post(f"/jobs/{first[2]['id']}/maybe")
    seen = {p["id"] for p in client.get("/picks").json()["picks"]}
    assert not seen & {first[0]["id"], first[1]["id"], first[2]["id"]}


def test_maybe_pile_lists_parked_jobs_until_decided(client):
    jid = client.get("/picks").json()["picks"][0]["id"]
    client.post(f"/jobs/{jid}/maybe")
    assert [j["id"] for j in client.get("/maybe").json()] == [jid]
    client.post(f"/jobs/{jid}/save")
    assert client.get("/maybe").json() == []


def test_maybe_does_not_count_toward_training(client):
    for p in client.get("/picks").json()["picks"]:
        client.post(f"/jobs/{p['id']}/maybe")
    info = client.get("/jobs/ranked").json()["personalization"]
    assert info["n_feedback"] == 0


def test_signals_endpoint_and_ranked_include_signals(client):
    assert client.get("/jobs/job0/signals").status_code == 200
    assert client.get("/jobs/missing/signals").status_code == 404
    assert "signals" in client.get("/jobs/ranked").json()["ranked"][0]


def test_maybe_counts_as_a_small_step_today(client):
    jid = client.get("/picks").json()["picks"][0]["id"]
    client.post(f"/jobs/{jid}/maybe")
    assert client.get("/today").json()["activity"]["skipped"] == 1


def test_wrapped_and_reframe_flow(client):
    w = client.get("/wrapped?days=7").json()
    assert "headline" in w and w["days"] == 7
    assert client.get("/wrapped?days=0").status_code == 400
    app_id = client.post("/jobs/job0/save").json()["id"]
    client.post(f"/applications/{app_id}/advance", json={"stage": "rejected"})
    ctx = client.get(f"/applications/{app_id}/reframe").json()
    assert ctx["facts"] and len(ctx["prompts"]) == 3
    assert client.get("/applications/nope/reframe").status_code == 404
    bad = client.post(f"/applications/{app_id}/reflection", json={"story": "x", "truth": ""})
    assert bad.status_code == 400
    ok = client.post(f"/applications/{app_id}/reflection",
                     json={"story": "I'm not good enough", "truth": "I reached two screens", "next_step": "apply"})
    assert ok.status_code == 200
    assert len(client.get(f"/applications/{app_id}/reflections").json()) == 1
    assert any("wrote it out" in x["text"] for x in client.get("/wins").json())


def test_warm_paths_flow(client):
    assert client.get("/jobs/job0/warm").json() == {"have_connections": False, "people": []}
    export = ("First Name,Last Name,URL,Email Address,Company,Position,Connected On\n"
              "Rae,Kim,https://l/rae,,Acme,Recruiter,14 Mar 2022\n")
    assert client.post("/connections/import", files={"file": ("Connections.csv", export.encode())}).json() == {"imported": 1}
    assert client.get("/connections").json() == {"count": 1}
    warm = client.get("/jobs/job0/warm").json()
    assert warm["people"][0]["name"] == "Rae Kim" and "Hi Rae," in warm["people"][0]["draft"]
    assert client.get("/jobs/ranked").json()["ranked"][0]["warm"] == 1
    app_id = client.post("/jobs/job0/save").json()["id"]
    c = client.post(f"/applications/{app_id}/contacts/from-connection", json={"connection_id": warm["people"][0]["id"]})
    assert c.status_code == 200 and c.json()["name"] == "Rae Kim"
    assert client.post("/connections/import-text", json={"text": "nope"}).status_code == 400
    assert client.delete("/connections").json() == {"deleted": 1}


def test_a_stale_listing_is_never_a_top_pick_when_fresher_ones_exist(client):
    from datetime import UTC, timedelta

    with service.session() as (conn, _):
        ingest.upsert_job(conn, Job(
            id="stale", source=Source.MANUAL, source_id="s", url="u", company_id="acme", company_name="Acme",
            title="ML Engineer", description="ML Engineer: build machine learning systems in Python. " * 10,
            posted_at=datetime.now(UTC) - timedelta(days=120), fetched_at=datetime(2026, 1, 1)), {})
    picks = client.get("/picks").json()["picks"]
    top = [p for p in picks if not p["wildcard"]]
    assert "stale" not in [p["id"] for p in top]
