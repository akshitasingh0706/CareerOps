"""Check-in, win and setting storage. Tables are prefixed res_. Stays on this machine."""
from __future__ import annotations

import sqlite3
import uuid
from datetime import UTC, date, datetime

from careerops.resilience.models import CheckIn, Reflection, Win, WinKind

SCHEMA = """
CREATE TABLE IF NOT EXISTS res_checkins (
    day TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS res_wins (
    id TEXT PRIMARY KEY,
    day TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS res_wins_day ON res_wins(day);
CREATE TABLE IF NOT EXISTS res_reflections (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL,
    day TEXT NOT NULL,
    data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS res_rest_days (day TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS res_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""

DEFAULT_TARGET = 3


def init(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)
    conn.commit()


def _now() -> datetime:
    return datetime.now(UTC)


# ---- check-ins -------------------------------------------------------------------------


def save_checkin(conn: sqlite3.Connection, c: CheckIn) -> CheckIn:
    """One check-in per day. Saving again the same day replaces it."""
    init(conn)
    c = c.model_copy(update={"updated_at": _now()})
    conn.execute(
        "INSERT OR REPLACE INTO res_checkins (day, data, updated_at) VALUES (?,?,?)",
        (c.day.isoformat(), c.model_dump_json(), c.updated_at.isoformat()),
    )
    conn.commit()
    return c


def get_checkin(conn: sqlite3.Connection, day: date) -> CheckIn | None:
    init(conn)
    row = conn.execute("SELECT data FROM res_checkins WHERE day=?", (day.isoformat(),)).fetchone()
    return CheckIn.model_validate_json(row["data"]) if row else None


def list_checkins(conn: sqlite3.Connection, start: date, end: date) -> list[CheckIn]:
    init(conn)
    rows = conn.execute(
        "SELECT data FROM res_checkins WHERE day BETWEEN ? AND ? ORDER BY day",
        (start.isoformat(), end.isoformat()),
    ).fetchall()
    return [CheckIn.model_validate_json(r["data"]) for r in rows]


def recent_checkins(conn: sqlite3.Connection, n: int, upto: date) -> list[CheckIn]:
    """The last n check-ins on or before `upto`, newest first."""
    init(conn)
    rows = conn.execute(
        "SELECT data FROM res_checkins WHERE day <= ? ORDER BY day DESC LIMIT ?",
        (upto.isoformat(), n),
    ).fetchall()
    return [CheckIn.model_validate_json(r["data"]) for r in rows]


# ---- wins ------------------------------------------------------------------------------


def add_win(
    conn: sqlite3.Connection, text: str, kind: WinKind = WinKind.ACCOMPLISHMENT,
    day: date | None = None,
) -> Win:
    init(conn)
    text = text.strip()
    if not text:
        raise ValueError("a win needs some text")
    win = Win(id=uuid.uuid4().hex[:12], day=day or date.today(), text=text, kind=kind,
              created_at=_now())
    conn.execute(
        "INSERT INTO res_wins (id, day, data, created_at) VALUES (?,?,?,?)",
        (win.id, win.day.isoformat(), win.model_dump_json(), win.created_at.isoformat()),
    )
    conn.commit()
    return win


def list_wins(
    conn: sqlite3.Connection, start: date | None = None, end: date | None = None,
    limit: int | None = None,
) -> list[Win]:
    """Wins newest first."""
    init(conn)
    sql, args = "SELECT data FROM res_wins", []
    if start and end:
        sql += " WHERE day BETWEEN ? AND ?"
        args = [start.isoformat(), end.isoformat()]
    sql += " ORDER BY day DESC, created_at DESC"
    if limit:
        sql += f" LIMIT {int(limit)}"
    return [Win.model_validate_json(r["data"]) for r in conn.execute(sql, args).fetchall()]


def delete_win(conn: sqlite3.Connection, win_id: str) -> None:
    init(conn)
    cur = conn.execute("DELETE FROM res_wins WHERE id=?", (win_id,))
    if cur.rowcount == 0:
        raise KeyError(win_id)
    conn.commit()


# ---- rest days and settings ------------------------------------------------------------


def set_rest_day(conn: sqlite3.Connection, day: date, rest: bool = True) -> None:
    init(conn)
    if rest:
        conn.execute("INSERT OR IGNORE INTO res_rest_days (day) VALUES (?)", (day.isoformat(),))
    else:
        conn.execute("DELETE FROM res_rest_days WHERE day=?", (day.isoformat(),))
    conn.commit()


def rest_days(conn: sqlite3.Connection, start: date, end: date) -> set[date]:
    init(conn)
    rows = conn.execute(
        "SELECT day FROM res_rest_days WHERE day BETWEEN ? AND ?",
        (start.isoformat(), end.isoformat()),
    ).fetchall()
    return {date.fromisoformat(r["day"]) for r in rows}


def get_target(conn: sqlite3.Connection) -> int:
    init(conn)
    row = conn.execute("SELECT value FROM res_settings WHERE key='daily_target'").fetchone()
    return int(row["value"]) if row else DEFAULT_TARGET


def set_target(conn: sqlite3.Connection, n: int) -> int:
    if not 1 <= n <= 20:
        raise ValueError("daily target must be between 1 and 20")
    init(conn)
    conn.execute("INSERT OR REPLACE INTO res_settings (key, value) VALUES ('daily_target', ?)", (str(n),))
    conn.commit()
    return n


# ---- reflections after a rejection ------------------------------------------------------


def add_reflection(
    conn: sqlite3.Connection, application_id: str, story: str, truth: str, next_step: str = "",
    day: date | None = None,
) -> Reflection:
    init(conn)
    if not story.strip() or not truth.strip():
        raise ValueError("write both what your brain is saying and what you know is true")
    r = Reflection(id=uuid.uuid4().hex[:12], application_id=application_id, day=day or date.today(),
                   story=story.strip(), truth=truth.strip(), next_step=next_step.strip(),
                   created_at=_now())
    conn.execute("INSERT INTO res_reflections (id, application_id, day, data) VALUES (?,?,?,?)",
                 (r.id, application_id, r.day.isoformat(), r.model_dump_json()))
    conn.commit()
    return r


def list_reflections(conn: sqlite3.Connection, application_id: str | None = None) -> list[Reflection]:
    init(conn)
    sql, args = "SELECT data FROM res_reflections", ()
    if application_id:
        sql, args = sql + " WHERE application_id=?", (application_id,)
    rows = conn.execute(sql + " ORDER BY day DESC, id", args).fetchall()
    return [Reflection.model_validate_json(r["data"]) for r in rows]
