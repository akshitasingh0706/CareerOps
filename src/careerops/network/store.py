"""Your connections, imported from a LinkedIn export, kept on this machine. Tables are prefixed net_.

LinkedIn lets you download your own connections (Settings, Data privacy, Get a copy of your data).
We read that file. We never log in to LinkedIn or scrape anything, and nothing is sent anywhere.
"""
from __future__ import annotations

import csv
import hashlib
import io
import sqlite3
from datetime import UTC, datetime

from pydantic import BaseModel

from careerops.ingest.dedupe import normalize_company

SCHEMA = """
CREATE TABLE IF NOT EXISTS net_connections (
    id TEXT PRIMARY KEY,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    company TEXT NOT NULL,
    company_norm TEXT NOT NULL,
    position TEXT NOT NULL,
    url TEXT NOT NULL,
    email TEXT NOT NULL,
    connected_on TEXT NOT NULL,
    imported_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS net_connections_company ON net_connections(company_norm);
"""


class Connection(BaseModel):
    id: str
    first_name: str
    last_name: str
    company: str
    position: str
    url: str = ""
    email: str = ""
    connected_on: str = ""

    @property
    def name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()


def init(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)
    conn.commit()


def parse_export(text: str) -> list[Connection]:
    """Parse LinkedIn's Connections.csv. The file starts with a few notes lines before the header."""
    lines = text.lstrip("﻿").splitlines()
    start = next((i for i, ln in enumerate(lines) if "first name" in ln.lower()), None)
    if start is None:
        raise ValueError("This doesn't look like a LinkedIn connections export (no 'First Name' column).")
    out = []
    for row in csv.DictReader(io.StringIO("\n".join(lines[start:]))):
        r = {(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        first, last = r.get("first name", ""), r.get("last name", "")
        if not (first or last):
            continue
        key = f"{first}|{last}|{r.get('url', '')}|{r.get('company', '')}"
        out.append(Connection(
            id=hashlib.sha1(key.encode()).hexdigest()[:12], first_name=first, last_name=last,
            company=r.get("company", ""), position=r.get("position", ""), url=r.get("url", ""),
            email=r.get("email address", ""), connected_on=r.get("connected on", "")))
    return out


def import_connections(conn: sqlite3.Connection, text: str) -> int:
    """Add connections from an export. Importing the same file again does not duplicate anyone."""
    init(conn)
    people = parse_export(text)
    now = datetime.now(UTC).isoformat()
    conn.executemany(
        "INSERT OR REPLACE INTO net_connections (id, first_name, last_name, company, company_norm,"
        " position, url, email, connected_on, imported_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
        [(p.id, p.first_name, p.last_name, p.company, normalize_company(p.company), p.position,
          p.url, p.email, p.connected_on, now) for p in people],
    )
    conn.commit()
    return len(people)


def _row(r: sqlite3.Row) -> Connection:
    return Connection(id=r["id"], first_name=r["first_name"], last_name=r["last_name"],
                      company=r["company"], position=r["position"], url=r["url"], email=r["email"],
                      connected_on=r["connected_on"])


def count(conn: sqlite3.Connection) -> int:
    init(conn)
    return int(conn.execute("SELECT COUNT(*) FROM net_connections").fetchone()[0])


def at_company(conn: sqlite3.Connection, company_name: str) -> list[Connection]:
    """People you know who currently work at a company."""
    init(conn)
    norm = normalize_company(company_name)
    if not norm:
        return []
    rows = conn.execute("SELECT * FROM net_connections WHERE company_norm=? ORDER BY first_name", (norm,))
    return [_row(r) for r in rows]


def counts_for(conn: sqlite3.Connection, company_names: list[str]) -> dict[str, int]:
    """For each given company name, how many people you know there."""
    init(conn)
    rows = conn.execute("SELECT company_norm, COUNT(*) AS n FROM net_connections GROUP BY company_norm").fetchall()
    by_norm = {r["company_norm"]: int(r["n"]) for r in rows}
    return {name: by_norm.get(normalize_company(name), 0) for name in company_names}


def get(conn: sqlite3.Connection, connection_id: str) -> Connection | None:
    init(conn)
    r = conn.execute("SELECT * FROM net_connections WHERE id=?", (connection_id,)).fetchone()
    return _row(r) if r else None


def clear(conn: sqlite3.Connection) -> int:
    """Delete every imported connection."""
    init(conn)
    n = count(conn)
    conn.execute("DELETE FROM net_connections")
    conn.commit()
    return n
