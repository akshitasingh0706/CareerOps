from datetime import date, datetime, timedelta

import pytest

from careerops.crm.service import CRM
from careerops.db import connect
from careerops.domain import Feedback, FeedbackAction, FitScore, Stage
from careerops.rank import FeedbackStore
from careerops.resilience import (
    CheckIn,
    add_win,
    daily_activity,
    delete_win,
    get_checkin,
    list_wins,
    save_checkin,
    set_rest_day,
    set_target,
    today_view,
    week_summary,
)

TODAY = date(2026, 3, 11)


@pytest.fixture()
def conn():
    c = connect(":memory:")
    return c


def at(day: date, hour: int = 10) -> datetime:
    return datetime(day.year, day.month, day.day, hour)


def ci(day, mood=3, energy=3, stress=3, confidence=3):
    return CheckIn(day=day, mood=mood, energy=energy, stress=stress, confidence=confidence)


def test_checkin_one_per_day_and_validation(conn):
    save_checkin(conn, ci(TODAY, mood=2))
    save_checkin(conn, ci(TODAY, mood=4))
    assert get_checkin(conn, TODAY).mood == 4
    with pytest.raises(ValueError):
        ci(TODAY, mood=6)


def test_wins_add_list_delete(conn):
    w = add_win(conn, "Fixed the flaky eval", day=TODAY)
    add_win(conn, "Recruiter said my RAG work stood out", day=TODAY - timedelta(days=2))
    assert next(x.text for x in list_wins(conn)) == "Fixed the flaky eval"
    delete_win(conn, w.id)
    assert len(list_wins(conn)) == 1
    with pytest.raises(ValueError):
        add_win(conn, "   ")
    with pytest.raises(KeyError):
        delete_win(conn, "nope")


def test_activity_counts_other_modules(conn):
    crm = CRM(conn=conn, auto_followups=False)
    app = crm.create_application("job1", at=at(TODAY))
    crm.record_submission(app.id, "site", None, at=at(TODAY))
    crm.advance(app.id, Stage.SCREEN, at=at(TODAY))
    app2 = crm.create_application("job2", at=at(TODAY))
    crm.advance(app2.id, Stage.REJECTED, at=at(TODAY))
    f = crm.add_followup(app.id, TODAY, "ping")
    crm.complete(f.id, on=TODAY)
    store = FeedbackStore(conn)
    store.record(Feedback(job_id="job3", action=FeedbackAction.SKIPPED, at=at(TODAY)),
                 FitScore(job_id="job3", overall=0.1, components={}, filters=[], explanation="",
                          scorer_version="t"))
    add_win(conn, "win", day=TODAY)
    a = daily_activity(conn, TODAY, TODAY)[0]
    assert (a.saved, a.applied, a.progressed, a.rejected) == (2, 1, 1, 1)
    assert (a.followups_done, a.skipped, a.wins) == (1, 1, 1)
    assert a.actions == 2 + 1 + 1 + 1 + 1  # rejection and progress are not "effort"


def test_today_message_and_enough(conn):
    set_target(conn, 2)
    t = today_view(conn, TODAY)
    assert not t.enough and "Nothing logged" in t.message
    add_win(conn, "one", day=TODAY)
    assert "1 of 2" in today_view(conn, TODAY).message
    add_win(conn, "two", day=TODAY)
    t = today_view(conn, TODAY)
    assert t.enough and "enough for today" in t.message


def test_rest_day_counts_as_enough(conn):
    set_rest_day(conn, TODAY)
    t = today_view(conn, TODAY)
    assert t.enough and "Rest day" in t.message
    set_rest_day(conn, TODAY, False)
    assert not today_view(conn, TODAY).enough


def test_target_bounds(conn):
    with pytest.raises(ValueError):
        set_target(conn, 0)


def test_support_note_only_after_three_low_moods(conn):
    for i in range(2):
        save_checkin(conn, ci(TODAY - timedelta(days=i), mood=1))
    assert today_view(conn, TODAY).support_note is None
    save_checkin(conn, ci(TODAY - timedelta(days=2), mood=2))
    assert "988" in today_view(conn, TODAY).support_note
    save_checkin(conn, ci(TODAY, mood=4))
    assert today_view(conn, TODAY).support_note is None


def test_week_summary_trends_and_rejection_framing(conn):
    # previous week: lots of effort, good mood. this week: less effort, lower mood, a rejection.
    for i in range(7, 14):
        d = TODAY - timedelta(days=i)
        add_win(conn, "w", day=d)
        add_win(conn, "w2", day=d)
        save_checkin(conn, ci(d, mood=4, energy=4))
    crm = CRM(conn=conn, auto_followups=False)
    app = crm.create_application("job1", at=at(TODAY))
    crm.advance(app.id, Stage.REJECTED, at=at(TODAY))
    save_checkin(conn, ci(TODAY, mood=2, energy=2))
    add_win(conn, "Kept going", day=TODAY)
    s = week_summary(conn, TODAY)
    text = " ".join(s.observations)
    assert s.totals["rejected"] == 1 and s.totals["wins"] == 1
    assert "not your worth" in text
    assert "Quieter than last week" in text
    assert "Mood is down" in text
    assert [w.text for w in s.wins] == ["Kept going"]
    assert len(s.daily) == 7


def test_empty_week_is_gentle(conn):
    s = week_summary(conn, TODAY)
    assert s.totals["actions"] == 0
    assert "quiet week" in s.observations[0].lower()
