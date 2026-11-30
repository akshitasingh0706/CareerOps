"""Votes on resume bullets. Tables are prefixed learn_."""
from __future__ import annotations

import sqlite3
from datetime import UTC, datetime

SCHEMA = """
CREATE TABLE IF NOT EXISTS learn_item_votes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id TEXT NOT NULL,
    resume_id TEXT,
    vote INTEGER NOT NULL,
    at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS learn_item_votes_item ON learn_item_votes(item_id);
"""


def init(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)
    conn.commit()


def add_votes(conn: sqlite3.Connection, item_ids: list[str], vote: int, resume_id: str | None = None) -> None:
    """Record a thumbs up (1) or down (-1) for every experience item behind a bullet."""
    if vote not in (-1, 1):
        raise ValueError("vote must be 1 or -1")
    init(conn)
    now = datetime.now(UTC).isoformat()
    conn.executemany(
        "INSERT INTO learn_item_votes (item_id, resume_id, vote, at) VALUES (?,?,?,?)",
        [(i, resume_id, vote, now) for i in item_ids],
    )
    conn.commit()


def net_votes(conn: sqlite3.Connection) -> dict[str, int]:
    init(conn)
    rows = conn.execute("SELECT item_id, SUM(vote) AS n FROM learn_item_votes GROUP BY item_id").fetchall()
    return {r["item_id"]: int(r["n"]) for r in rows}
