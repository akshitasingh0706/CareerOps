"""Daily and weekly progress, computed in code from what you did. No LLM.

Principles: count effort you control (not offers or replies), never use streaks, make "enough for
today" a real answer, and report rejections without turning them into a score.
"""
from __future__ import annotations

import sqlite3
from datetime import date, timedelta
from statistics import mean

from careerops.resilience import store
from careerops.resilience.models import DayActivity, Today, WeekSummary

PROGRESSED_STAGES = ("screen", "interview", "offer")
SUPPORT_NOTE = (
    "Your last few check-ins have been rough. Losing a job, or fearing you will, is hard, and "
    "it is normal for this to weigh on you. It can help to talk to someone you trust or a "
    "professional. If you are ever in crisis or thinking of hurting yourself, call or text 988 "
    "(US) or your local emergency number."
)


def _counts(conn: sqlite3.Connection, sql: str, start: date, end: date) -> dict[date, int]:
    """Run a query that returns (day, n) rows. A missing table counts as zero."""
    try:
        rows = conn.execute(sql, (start.isoformat(), end.isoformat())).fetchall()
    except sqlite3.OperationalError:
        return {}
    return {date.fromisoformat(r[0]): int(r[1]) for r in rows}


def daily_activity(conn: sqlite3.Connection, start: date, end: date) -> list[DayActivity]:
    """One DayActivity per day from start to end inclusive."""
    store.init(conn)
    day = "substr({col},1,10)"
    stage_in = ",".join(f"'{s}'" for s in PROGRESSED_STAGES)
    saved = _counts(conn, f"SELECT {day.format(col='at')}, COUNT(*) FROM crm_stage_history "
                    f"WHERE from_stage IS NULL AND to_stage='saved' AND {day.format(col='at')} "
                    "BETWEEN ? AND ? GROUP BY 1", start, end)
    applied = _counts(conn, f"SELECT {day.format(col='at')}, COUNT(*) FROM crm_submissions "
                      f"WHERE {day.format(col='at')} BETWEEN ? AND ? GROUP BY 1", start, end)
    progressed = _counts(conn, f"SELECT {day.format(col='at')}, COUNT(*) FROM crm_stage_history "
                         f"WHERE to_stage IN ({stage_in}) AND {day.format(col='at')} "
                         "BETWEEN ? AND ? GROUP BY 1", start, end)
    rejected = _counts(conn, f"SELECT {day.format(col='at')}, COUNT(*) FROM crm_stage_history "
                       f"WHERE to_stage='rejected' AND {day.format(col='at')} "
                       "BETWEEN ? AND ? GROUP BY 1", start, end)
    followups = _counts(conn, "SELECT completed_on, COUNT(*) FROM crm_followups WHERE done=1 "
                        "AND completed_on BETWEEN ? AND ? GROUP BY 1", start, end)
    skipped = _counts(conn, f"SELECT {day.format(col='at')}, COUNT(*) FROM rank_feedback "
                      f"WHERE action IN ('skipped','maybe') AND {day.format(col='at')} BETWEEN ? AND ? "
                      "GROUP BY 1", start, end)
    wins = _counts(conn, "SELECT day, COUNT(*) FROM res_wins WHERE day BETWEEN ? AND ? "
                   "GROUP BY 1", start, end)
    checkins = {c.day for c in store.list_checkins(conn, start, end)}
    rests = store.rest_days(conn, start, end)
    out, d = [], start
    while d <= end:
        out.append(DayActivity(
            day=d, saved=saved.get(d, 0), skipped=skipped.get(d, 0), applied=applied.get(d, 0),
            followups_done=followups.get(d, 0), progressed=progressed.get(d, 0),
            wins=wins.get(d, 0), rejected=rejected.get(d, 0), checked_in=d in checkins,
            rest_day=d in rests))
        d += timedelta(days=1)
    return out


def _today_message(a: DayActivity, target: int) -> str:
    if a.rest_day:
        return "Rest day. Resting is part of a search you can keep up."
    if a.actions >= target:
        return "That's enough for today. You can stop here."
    if a.actions == 0:
        return "Nothing logged yet. One small step counts: skip or save a job, or write down a win."
    return f"{a.actions} of {target} small steps done."


def support_note(conn: sqlite3.Connection, today: date) -> str | None:
    """Show a gentle note when the last three check-ins in the past week all had low mood."""
    recent = [c for c in store.recent_checkins(conn, 3, today) if (today - c.day).days <= 7]
    if len(recent) == 3 and all(c.mood <= 2 for c in recent):
        return SUPPORT_NOTE
    return None


def today_view(conn: sqlite3.Connection, today: date | None = None) -> Today:
    today = today or date.today()
    activity = daily_activity(conn, today, today)[0]
    target = store.get_target(conn)
    return Today(
        day=today, activity=activity, target=target,
        enough=activity.rest_day or activity.actions >= target,
        message=_today_message(activity, target),
        checkin=store.get_checkin(conn, today), support_note=support_note(conn, today))


def _avg(values: list[int]) -> float | None:
    return round(mean(values), 2) if values else None


def _averages(checkins) -> dict[str, float | None]:
    return {k: _avg([getattr(c, k) for c in checkins])
            for k in ("mood", "energy", "stress", "confidence")}


def week_summary(conn: sqlite3.Connection, today: date | None = None) -> WeekSummary:
    """The 7 days ending today, compared with the 7 days before."""
    today = today or date.today()
    start = today - timedelta(days=6)
    prev_start, prev_end = start - timedelta(days=7), start - timedelta(days=1)
    daily = daily_activity(conn, start, today)
    prev = daily_activity(conn, prev_start, prev_end)
    checkins = store.list_checkins(conn, start, today)
    prev_checkins = store.list_checkins(conn, prev_start, prev_end)
    wins = store.list_wins(conn, start, today)

    fields = ("saved", "skipped", "applied", "followups_done", "progressed", "wins", "rejected")
    totals = {f: sum(getattr(d, f) for d in daily) for f in fields}
    totals["actions"] = sum(d.actions for d in daily)
    totals["check_ins"] = len(checkins)
    days_active = sum(1 for d in daily if d.moved)
    prev_actions = sum(d.actions for d in prev)
    avg, prev_avg = _averages(checkins), _averages(prev_checkins)

    obs: list[str] = []
    if totals["actions"]:
        obs.append(f"You took {totals['actions']} step(s) across {days_active} of 7 days. "
                   "That is the part you control.")
    else:
        obs.append("A quiet week. If that was rest you needed, it counts. Pick one small step "
                   "for tomorrow.")
    if totals["progressed"]:
        obs.append(f"{totals['progressed']} application(s) moved forward.")
    if totals["rejected"]:
        obs.append(f"{totals['rejected']} rejection(s) this week. Those reflect fit and timing, "
                   f"not your worth, and you still made {totals['actions']} moves.")
    if prev_actions >= 4 and totals["actions"] >= prev_actions * 1.25:
        obs.append("Effort is up from last week.")
    elif prev_actions >= 4 and totals["actions"] <= prev_actions * 0.5:
        obs.append("Quieter than last week. That is fine if you needed the break.")
    for key, label in (("mood", "Mood"), ("energy", "Energy"), ("confidence", "Confidence")):
        a, b = avg[key], prev_avg[key]
        if a is not None and b is not None and abs(a - b) >= 0.5:
            obs.append(f"{label} is {'up' if a > b else 'down'} compared with last week.")
    a, b = avg["stress"], prev_avg["stress"]
    if a is not None and b is not None and abs(a - b) >= 0.5:
        obs.append(f"Stress is {'higher' if a > b else 'lower'} than last week.")
    if wins:
        obs.append(f"You logged {len(wins)} win(s). Reread them when the search feels heavy.")
    else:
        obs.append("No wins logged this week. Add one, even a small one.")
    if not checkins:
        obs.append("No check-ins this week. A 30-second check-in makes trends visible.")

    return WeekSummary(start=start, end=today, days_active=days_active, totals=totals,
                       averages=avg, wins=wins, observations=obs, daily=daily)
