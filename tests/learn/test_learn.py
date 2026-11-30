from datetime import UTC, datetime

import pytest

from careerops import ingest, service
from careerops.crm.service import CRM
from careerops.db import connect
from careerops.domain import (
    Company,
    ExperienceItem,
    ExperienceKind,
    Feedback,
    FeedbackAction,
    Job,
    ResumeBullet,
    ResumeVersion,
    Source,
    Stage,
)
from careerops.exp import select_items
from careerops.exp import store as exp_store
from careerops.learn import add_votes, item_boosts, item_stats, summarize
from careerops.llm import HashEmbedder
from careerops.rank import FeedbackStore
from careerops.rank.feedback import FeedbackRow
from careerops.rank.personalize import Personalizer

NOW = datetime(2026, 3, 1, tzinfo=UTC)


def item(i, text="did a thing"):
    return ExperienceItem(id=i, kind=ExperienceKind.ACCOMPLISHMENT, title=f"Item {i}", text=text)


def resume(rid, item_ids):
    return ResumeVersion(id=rid, job_id="j", created_at=NOW, verified=True,
                         bullets=[ResumeBullet(text="b", source_item_ids=item_ids)])


@pytest.fixture()
def conn():
    c = connect(":memory:")
    exp_store.init(c)
    for i in ("i1", "i2"):
        exp_store.save_item(c, item(i), approved=True)
    return c


def submit(crm, conn, job, rid, reply):
    app = crm.create_application(job)
    exp_store.save_resume(conn, resume(rid, rid_items[rid]))
    crm.record_submission(app.id, "site", rid)
    if reply:
        crm.advance(app.id, Stage.SCREEN)
    return app


rid_items = {"r1": ["i1", "i2"], "r2": ["i1"], "r3": ["i2"], "r4": ["i2"]}


def build_history(conn):
    crm = CRM(conn=conn, auto_followups=False)
    submit(crm, conn, "a", "r1", reply=True)
    submit(crm, conn, "b", "r2", reply=True)
    submit(crm, conn, "c", "r3", reply=False)
    submit(crm, conn, "d", "r4", reply=False)
    return crm


def test_items_that_get_replies_are_boosted_and_others_not(conn):
    build_history(conn)
    stats = {s.item_id: s for s in item_stats(conn)}
    assert (stats["i1"].used, stats["i1"].replies) == (2, 2)
    assert (stats["i2"].used, stats["i2"].replies) == (3, 1)
    assert stats["i1"].boost > 0 > stats["i2"].boost


def test_too_little_history_gives_no_boost(conn):
    crm = CRM(conn=conn, auto_followups=False)
    submit(crm, conn, "a", "r2", reply=True)  # i1 used once only
    assert item_boosts(conn) == {}


def test_thumbs_move_boosts_and_are_clipped(conn):
    add_votes(conn, ["i2"], -1)
    add_votes(conn, ["i2"], -1)
    add_votes(conn, ["i2"], -1)
    assert item_boosts(conn)["i2"] == pytest.approx(-0.6)
    with pytest.raises(ValueError):
        add_votes(conn, ["i2"], 0)


def test_boost_changes_retrieval_order(conn):
    emb = HashEmbedder()
    plain = [s.item.id for s in select_items("a thing", 2, emb, conn=conn)]
    boosted = [s.item.id for s in select_items("a thing", 2, emb, conn=conn,
                                               boosts={plain[1]: 1.0})]
    assert boosted[0] == plain[1]


def test_summary_funnel_and_honest_when_little_data(conn):
    build_history(conn)
    s = summarize(conn)
    f = s.funnel
    assert (f.saved, f.applied, f.replies) == (4, 4, 2)
    assert s.reply_rate == 0.5
    assert s.ranking_status == "insufficient_data" and "Still learning" in s.ranking_note
    assert s.likes == []


def row(action, skills, job="j"):
    comps = {"skills": skills, "seniority": 0.5, "compensation": 0.5, "location": 0.5, "growth": 0.5}
    return FeedbackRow(feedback=Feedback(job_id=job, action=action, at=NOW), components=comps,
                       rules_score=0.5, scorer_version="t")


def test_maybe_never_trains_and_interviews_count_more():
    rows = [row(FeedbackAction.MAYBE, 0.5) for _ in range(20)]
    assert Personalizer.from_feedback(rows).info.status == "insufficient_data"
    assert Personalizer.from_feedback(rows).info.n_feedback == 0
    rows = [row(FeedbackAction.SAVED, 0.9) for _ in range(4)] + [row(FeedbackAction.SKIPPED, 0.1) for _ in range(4)]
    base = Personalizer.from_feedback(rows + [row(FeedbackAction.SAVED, 0.5)] * 2)
    heavy = Personalizer.from_feedback(rows + [row(FeedbackAction.INTERVIEWED, 0.5)] * 2)
    assert base.active and heavy.active
    # interviews at 0.5 skills pull the skills coefficient differently than plain saves
    assert base.info.coefficients["skills"] != heavy.info.coefficients["skills"]


def test_taste_sentences_need_enough_examples(conn):
    store = FeedbackStore(conn)
    from careerops.domain import FitScore

    def rec(action, skills, n):
        fit = FitScore(job_id=f"j{n}", overall=0.5, filters=[], explanation="", scorer_version="t",
                       components={"skills": skills, "seniority": 0.5, "compensation": 0.5,
                                   "location": 0.5, "growth": 0.5})
        store.record(Feedback(job_id=f"j{n}", action=action, at=NOW), fit)

    for n in range(3):
        rec(FeedbackAction.SAVED, 0.9, n)
        rec(FeedbackAction.SKIPPED, 0.2, 10 + n)
    s = summarize(conn)
    assert any("skills match" in line for line in s.likes)


@pytest.fixture()
def db(tmp_path, monkeypatch):
    monkeypatch.setenv("CAREEROPS_DB", str(tmp_path / "t.db"))
    monkeypatch.setenv("CAREEROPS_PROFILE", str(tmp_path / "p.json"))
    with service.session() as (c, _):
        ingest.add_company(c, Company(id="acme", name="Acme"))
        ingest.upsert_job(c, Job(id="job1", source=Source.MANUAL, source_id="1", url="u", company_id="acme",
                                 company_name="Acme", title="ML Engineer", description="Python",
                                 fetched_at=datetime(2026, 1, 1)), {})


def test_stage_changes_teach_the_ranker_once_each(db):
    app = service.save_job("job1")
    service.submit_application(app.id, "site")
    service.advance(app.id, Stage.SCREEN)
    service.advance(app.id, Stage.INTERVIEW)  # a second "interviewed" must not be logged again
    service.advance(app.id, Stage.REJECTED)  # rejection by an employer teaches nothing
    with service.session() as (c, _):
        actions = [r.feedback.action for r in FeedbackStore(c).rows()]
    assert sorted(a.value for a in actions) == ["applied", "interviewed", "saved"]


def test_withdrawing_is_a_negative_signal(db):
    app = service.save_job("job1")
    service.advance(app.id, Stage.WITHDRAWN)
    with service.session() as (c, _):
        actions = {r.feedback.action for r in FeedbackStore(c).rows()}
    assert FeedbackAction.REJECTED_BY_ME in actions


def test_vote_bullet_round_trip(db):
    with service.session() as (c, _):
        exp_store.save_item(c, item("i1"), approved=True)
        exp_store.save_resume(c, resume("r1", ["i1"]))
    service.vote_bullet("r1", 0, -1)
    assert service.learning_summary().resume_items[0].votes == -1
    with pytest.raises(KeyError):
        service.vote_bullet("r1", 5, 1)
