"""Models for check-ins, wins and progress. Pure data, no storage."""
from __future__ import annotations

from datetime import date, datetime
from enum import Enum

from pydantic import BaseModel, Field


class WinKind(str, Enum):
    ACCOMPLISHMENT = "accomplishment"  # something you did or built
    FEEDBACK = "feedback"  # something kind or useful someone said
    EFFORT = "effort"  # you showed up when it was hard
    OTHER = "other"


class CheckIn(BaseModel):
    """One per day. Each score runs 1 (low) to 5 (high). For stress, 5 is most stressed."""

    day: date
    mood: int = Field(ge=1, le=5)
    energy: int = Field(ge=1, le=5)
    stress: int = Field(ge=1, le=5)
    confidence: int = Field(ge=1, le=5)
    note: str = ""
    updated_at: datetime | None = None


class Win(BaseModel):
    id: str
    day: date
    text: str
    kind: WinKind = WinKind.ACCOMPLISHMENT
    created_at: datetime


class DayActivity(BaseModel):
    """What happened on one day, counted from the other modules."""

    day: date
    saved: int = 0  # jobs moved into the pipeline
    skipped: int = 0  # jobs triaged away
    applied: int = 0  # applications submitted
    followups_done: int = 0
    progressed: int = 0  # applications that moved to screen, interview or offer
    wins: int = 0
    rejected: int = 0  # reported on its own, never counted as a failure of effort
    checked_in: bool = False
    rest_day: bool = False

    @property
    def actions(self) -> int:
        """Effort counted toward the daily target. Outcomes you do not control are not in it."""
        return self.saved + self.skipped + self.applied + self.followups_done + self.wins

    @property
    def moved(self) -> bool:
        return self.rest_day or self.actions > 0


class Today(BaseModel):
    day: date
    activity: DayActivity
    target: int
    enough: bool  # target reached, or a rest day
    message: str
    checkin: CheckIn | None = None
    support_note: str | None = None


class WeekSummary(BaseModel):
    start: date
    end: date
    days_active: int
    totals: dict[str, int]
    averages: dict[str, float | None]  # mood, energy, stress, confidence
    wins: list[Win]
    observations: list[str]
    daily: list[DayActivity]


class WrappedCard(BaseModel):
    emoji: str
    title: str
    value: str
    note: str = ""


class Wrapped(BaseModel):
    """A look back at a stretch of your search, built only from what you did."""

    start: date
    end: date
    days: int
    headline: str
    cards: list[WrappedCard]
    wins: list[Win]
    closing: str


class ReframeContext(BaseModel):
    """What I know about a rejected application, in plain facts, plus gentle prompts."""

    application_id: str
    title: str
    company: str
    facts: list[str]
    perspective: list[str]  # reasons this tells you little about your worth
    evidence: list[str]  # your recent effort and wins
    prompts: list[str]


class Reflection(BaseModel):
    id: str
    application_id: str
    day: date
    story: str  # what my brain is telling me
    truth: str  # what I actually know is true
    next_step: str = ""
    created_at: datetime
