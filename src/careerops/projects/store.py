"""Projects you decide to do. Tables are prefixed proj_."""
from __future__ import annotations

import sqlite3
import uuid
from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel

from careerops.projects.ideas import Kind, ProjectIdea, Scope

Status = Literal["doing", "done", "dropped"]

SCHEMA = """
CREATE TABLE IF NOT EXISTS proj_projects (
    id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"""


class Project(BaseModel):
    id: str
    title: str
    pitch: str = ""
    why_it_helps: str = ""
    scope: Scope = "weekend"
    kind: Kind = "build"
    first_step: str = ""
    deliverable: str = ""
    skills: list[str] = []
    status: Status = "doing"
    notes: str = ""
    created_at: datetime
    done_at: datetime | None = None


def init(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)
    conn.commit()


def _now() -> datetime:
    return datetime.now(UTC)


def _save(conn: sqlite3.Connection, p: Project) -> None:
    conn.execute("INSERT OR REPLACE INTO proj_projects (id, status, data, created_at) VALUES (?,?,?,?)",
                 (p.id, p.status, p.model_dump_json(), p.created_at.isoformat()))
    conn.commit()


def start(conn: sqlite3.Connection, idea: ProjectIdea) -> Project:
    init(conn)
    if not idea.title.strip():
        raise ValueError("a project needs a title")
    p = Project(id=uuid.uuid4().hex[:12], created_at=_now(), **idea.model_dump())
    _save(conn, p)
    return p


def get(conn: sqlite3.Connection, project_id: str) -> Project | None:
    init(conn)
    row = conn.execute("SELECT data FROM proj_projects WHERE id=?", (project_id,)).fetchone()
    return Project.model_validate_json(row["data"]) if row else None


def list_projects(conn: sqlite3.Connection) -> list[Project]:
    init(conn)
    rows = conn.execute("SELECT data FROM proj_projects ORDER BY created_at DESC").fetchall()
    return [Project.model_validate_json(r["data"]) for r in rows]


def update(conn: sqlite3.Connection, project_id: str, status: Status | None = None, notes: str | None = None) -> Project:
    p = get(conn, project_id)
    if p is None:
        raise KeyError(project_id)
    if notes is not None:
        p.notes = notes
    if status is not None:
        p.status = status
        p.done_at = _now() if status == "done" else None
    _save(conn, p)
    return p
