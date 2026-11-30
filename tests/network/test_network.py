from datetime import UTC, datetime

import pytest

from careerops.db import connect
from careerops.domain import Job, Source, UserProfile
from careerops.network import (
    at_company,
    clear,
    count,
    counts_for,
    draft_message,
    get,
    import_connections,
    parse_export,
)

EXPORT = """Notes:
"When exporting your connection data, you may notice that some of the email addresses are missing."

First Name,Last Name,URL,Email Address,Company,Position,Connected On
Rae,Kim,https://www.linkedin.com/in/rae,,Acme Inc.,Recruiter,14 Mar 2022
Sam,Lopez,https://www.linkedin.com/in/sam,sam@x.com,"Orbit, Inc",Engineer,02 Jan 2020
Pat,Doe,https://www.linkedin.com/in/pat,,Acme,Designer,05 Jun 2023
,,,,,,
"""


@pytest.fixture()
def conn():
    return connect(":memory:")


def job(company="Acme", title="ML Engineer"):
    return Job(id="j", source=Source.MANUAL, source_id="1", url="u", company_id="c", company_name=company,
               title=title, description="d", fetched_at=datetime(2026, 1, 1, tzinfo=UTC))


def test_parse_skips_the_notes_header_and_blank_rows():
    people = parse_export(EXPORT)
    assert [p.name for p in people] == ["Rae Kim", "Sam Lopez", "Pat Doe"]
    assert people[1].company == "Orbit, Inc"


def test_rejects_a_file_that_is_not_an_export():
    with pytest.raises(ValueError):
        parse_export("a,b,c\n1,2,3\n")


def test_import_is_idempotent_and_matches_companies_loosely(conn):
    assert import_connections(conn, EXPORT) == 3
    import_connections(conn, EXPORT)
    assert count(conn) == 3
    assert sorted(p.name for p in at_company(conn, "Acme")) == ["Pat Doe", "Rae Kim"]  # "Acme Inc." == "Acme"
    assert [p.name for p in at_company(conn, "ORBIT")] == ["Sam Lopez"]
    assert at_company(conn, "Nobody Corp") == []


def test_counts_for_many_companies(conn):
    import_connections(conn, EXPORT)
    assert counts_for(conn, ["Acme", "Orbit", "Elsewhere"]) == {"Acme": 2, "Orbit": 1, "Elsewhere": 0}


def test_draft_is_warm_grounded_and_never_overclaims(conn):
    import_connections(conn, EXPORT)
    rae = at_company(conn, "Acme")[1] if at_company(conn, "Acme")[0].name == "Pat Doe" else at_company(conn, "Acme")[0]
    msg = draft_message(rae, job(), UserProfile(must_have_skills=["Python", "LLM evaluation", "Go"]))
    assert msg.startswith("Hi Rae,")
    assert "back in 2022" in msg and "ML Engineer" in msg and "Python and LLM evaluation" in msg
    assert "No pressure" in msg and "[Your name]" in msg
    assert "Go" not in msg.split("focusing on")[1].split(".")[0]


def test_draft_without_known_details_still_reads_well(conn):
    from careerops.network.store import Connection

    msg = draft_message(Connection(id="x", first_name="", last_name="", company="Acme", position=""), job(),
                        UserProfile())
    assert msg.startswith("Hi there,") and "focusing on" not in msg and "back in" not in msg


def test_clear_removes_everything(conn):
    import_connections(conn, EXPORT)
    assert clear(conn) == 3 and count(conn) == 0
    assert get(conn, "x") is None
