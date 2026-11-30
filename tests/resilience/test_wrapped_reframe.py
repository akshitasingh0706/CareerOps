from datetime import date, datetime, timedelta

import pytest

from careerops.crm.service import CRM
from careerops.db import connect
from careerops.domain import Stage
from careerops.resilience import (
    add_reflection,
    add_win,
    list_reflections,
    reframe_context,
    save_checkin,
    set_rest_day,
    wrapped,
)
from careerops.resilience.models import CheckIn

TODAY = date(2026, 3, 30)


@pytest.fixture()
def conn():
    return connect(":memory:")


def at(day, hour=10):
    return datetime(day.year, day.month, day.day, hour)


def test_wrapped_celebrates_effort_and_coming_back(conn):
    for i in (29, 28, 24, 23, 10):  # a quiet gap between day 28 and day 24
        add_win(conn, f"win {i}", day=TODAY - timedelta(days=i))
    set_rest_day(conn, TODAY - timedelta(days=5))
    save_checkin(conn, CheckIn(day=TODAY, mood=4, energy=3, stress=2, confidence=4))
    w = wrapped(conn, TODAY, days=30)
    titles = {c.title for c in w.cards}
    assert {"Days you showed up", "Small steps", "Wins you wrote down", "You came back", "Average mood"} <= titles
    assert "showed up 6 of the last 30 days" in w.headline
    assert "win" in w.closing
    assert len(w.wins) == 5


def test_quiet_period_is_kind_not_scolding(conn):
    w = wrapped(conn, TODAY, days=7)
    assert "quiet" in w.headline and "okay" in w.headline
    assert "ready" in w.closing


def test_rejection_is_reported_without_blame(conn):
    crm = CRM(conn=conn, auto_followups=False)
    app = crm.create_application("job1", at=at(TODAY))
    crm.advance(app.id, Stage.REJECTED, at=at(TODAY))
    card = next(c for c in wrapped(conn, TODAY, 7).cards if c.title == "Not this time")
    assert card.value == "1" and "not your worth" in card.note


def test_reframe_uses_facts_and_your_own_evidence(conn):
    crm = CRM(conn=conn, auto_followups=False)
    app = crm.create_application("job1", at=at(TODAY - timedelta(days=9)))
    crm.record_submission(app.id, "site", None, at=at(TODAY - timedelta(days=9)))
    crm.advance(app.id, Stage.REJECTED, at=at(TODAY))
    add_win(conn, "Shipped the eval harness", day=TODAY)
    ctx = reframe_context(conn, app.id, TODAY)
    assert any("9 days" in f for f in ctx.facts)
    assert any("before any conversation" in f for f in ctx.facts)
    assert any("Shipped the eval harness" in e for e in ctx.evidence)
    assert any("noisy" in p for p in ctx.perspective)
    assert len(ctx.prompts) == 3


def test_reframe_after_a_screen_says_so(conn):
    crm = CRM(conn=conn, auto_followups=False)
    app = crm.create_application("job1", at=at(TODAY - timedelta(days=20)))
    crm.record_submission(app.id, "site", None, at=at(TODAY - timedelta(days=20)))
    crm.advance(app.id, Stage.SCREEN, at=at(TODAY - timedelta(days=10)))
    crm.advance(app.id, Stage.REJECTED, at=at(TODAY))
    ctx = reframe_context(conn, app.id, TODAY)
    assert any("conversation with them" in f for f in ctx.facts)


def test_reflections_need_both_sides_and_are_listed(conn):
    with pytest.raises(ValueError):
        add_reflection(conn, "a1", story="I'm not good enough", truth=" ")
    add_reflection(conn, "a1", "I'm not good enough", "I reached a screen at two other companies", "apply to 2 more", TODAY)
    got = list_reflections(conn, "a1")
    assert len(got) == 1 and got[0].next_step == "apply to 2 more"
    assert list_reflections(conn, "other") == []


def test_reframe_unknown_application(conn):
    CRM(conn=conn)  # creates the tables
    with pytest.raises(KeyError):
        reframe_context(conn, "missing", TODAY)
