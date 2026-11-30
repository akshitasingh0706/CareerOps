"""Search Wrapped: a warm look back at a week or a month, from your own history. No LLM."""
from __future__ import annotations

import sqlite3
from datetime import date, timedelta

from careerops.resilience import store
from careerops.resilience.models import Wrapped, WrappedCard
from careerops.resilience.progress import daily_activity


def _longest_return(days) -> int:
    """The longest quiet stretch (in days) that you then came back from."""
    best = run = 0
    seen_activity = False
    for d in days:
        if d.moved:
            if seen_activity and run > best:
                best = run
            seen_activity = True
            run = 0
        elif seen_activity:
            run += 1
    return best


def wrapped(conn: sqlite3.Connection, today: date | None = None, days: int = 30) -> Wrapped:
    today = today or date.today()
    start = today - timedelta(days=days - 1)
    daily = daily_activity(conn, start, today)
    checkins = store.list_checkins(conn, start, today)
    wins = store.list_wins(conn, start, today)

    active = sum(1 for d in daily if d.moved)
    steps = sum(d.actions for d in daily)
    applied = sum(d.applied for d in daily)
    moved_forward = sum(d.progressed for d in daily)
    rejected = sum(d.rejected for d in daily)
    best = max(daily, key=lambda d: (d.actions, d.day)) if daily else None
    return_gap = _longest_return(daily)

    cards: list[WrappedCard] = [
        WrappedCard(emoji="📅", title="Days you showed up", value=f"{active} of {days}",
                    note="Rest days count. Resting is part of it."),
        WrappedCard(emoji="👣", title="Small steps", value=str(steps),
                    note="Saved, skipped, applied, followed up, or wrote a win."),
    ]
    if best and best.actions:
        cards.append(WrappedCard(emoji="🚀", title="Your biggest day", value=best.day.strftime("%a %b %-d"),
                                 note=f"{best.actions} steps in one day."))
    if applied:
        cards.append(WrappedCard(emoji="📨", title="Applications sent", value=str(applied)))
    if moved_forward:
        cards.append(WrappedCard(emoji="📞", title="Moved forward", value=str(moved_forward),
                                 note="Screens, interviews or offers."))
    if wins:
        cards.append(WrappedCard(emoji="🏆", title="Wins you wrote down", value=str(len(wins)),
                                 note="Reread them when it feels heavy."))
    if return_gap >= 2:
        cards.append(WrappedCard(emoji="🌱", title="You came back", value=f"after {return_gap} quiet days",
                                 note="Coming back is the skill that matters most."))
    if checkins:
        mood = sum(c.mood for c in checkins) / len(checkins)
        cards.append(WrappedCard(emoji="💬", title="Average mood", value=f"{mood:.1f} / 5",
                                 note=f"From {len(checkins)} check-ins."))
    if rejected:
        cards.append(WrappedCard(emoji="💛", title="Not this time", value=str(rejected),
                                 note="That reflects fit and timing, not your worth."))

    if steps:
        headline = f"You showed up {active} of the last {days} days and took {steps} small steps."
    else:
        headline = f"The last {days} days were quiet. That's okay. Today can be one small step."
    if wins:
        closing = f"You wrote down {len(wins)} win{'s' if len(wins) != 1 else ''}. That's real evidence of who you are."
    elif steps:
        closing = "You kept going. That counts more than any single reply."
    else:
        closing = "Whenever you're ready, one small step is enough."
    return Wrapped(start=start, end=today, days=days, headline=headline, cards=cards,
                   wins=wins[:5], closing=closing)
