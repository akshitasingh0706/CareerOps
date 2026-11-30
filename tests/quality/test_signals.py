from datetime import UTC, datetime, timedelta

from careerops import ingest
from careerops.db import connect
from careerops.domain import Company, Job, Source
from careerops.quality import posting_signals, signals_for_jobs

NOW = datetime(2026, 6, 1, tzinfo=UTC)
LONG = "Build and run machine learning systems in production. " * 12


def job(**kw):
    base = {"id": "j", "source": Source.GREENHOUSE, "source_id": "1", "url": "u", "company_id": "c",
            "company_name": "C", "title": "ML Engineer", "description": LONG, "fetched_at": NOW,
            "salary_min": 100, "salary_max": 150}
    return Job(**{**base, **kw})


def kinds(sigs):
    return [s.kind for s in sigs]


def test_fresh_listing_is_good_news():
    s = posting_signals(job(posted_at=NOW - timedelta(days=2)), now=NOW)
    assert kinds(s) == ["good"] and "New this week" in s[0].text


def test_old_listing_warns_without_calling_it_fake():
    s = posting_signals(job(posted_at=NOW - timedelta(days=90)), now=NOW)
    assert s[0].kind == "warn" and "90 days" in s[0].text and "may be" in s[0].text


def test_unknown_post_date_falls_back_to_first_seen_and_says_so():
    s = posting_signals(job(), first_seen=NOW - timedelta(days=70), now=NOW)
    assert "I've seen this listing for 70 days" in s[0].text
    assert not any("Posted" in x.text for x in s)


def test_evergreen_title_is_flagged():
    s = posting_signals(job(title="General Application - Talent Community"), now=NOW)
    assert "always-open" in s[0].text


def test_thin_listing_without_pay_gets_info_not_warning():
    s = posting_signals(job(description="Do things.", salary_min=None, salary_max=None), now=NOW)
    assert set(kinds(s)) == {"info"} and len(s) == 2


def test_many_listings_reads_as_real_demand():
    s = posting_signals(job(), same_job_listings=4, now=NOW)
    assert any("4 places" in x.text for x in s)


def test_closed_comes_first():
    s = posting_signals(job(closed=True, posted_at=NOW - timedelta(days=1)), now=NOW)
    assert s[0].kind == "warn" and "taken down" in s[0].text


def test_signals_for_jobs_reads_first_seen_and_clusters():
    conn = connect(":memory:")
    ingest.init_db(conn)
    ingest.add_company(conn, Company(id="c", name="C"))
    jobs = [job(id=f"j{i}", source_id=str(i)) for i in range(3)]
    for j in jobs:
        ingest.upsert_job(conn, j, {})
    conn.execute("UPDATE ingest_jobs SET canonical_id='j0'")
    out = signals_for_jobs(conn, jobs, now=datetime.now(UTC))
    assert any("3 places" in s.text for s in out["j1"])
    assert signals_for_jobs(conn, []) == {}
