from datetime import UTC, datetime

from careerops.db import connect
from careerops.domain import ExperienceItem, ExperienceKind, Job, Source
from careerops.llm import FakeLLM
from careerops.prep import generate_prep, get_prep, save_prep

JOB = Job(id="j1", source=Source.MANUAL, source_id="1", url="u", company_id="c", company_name="Acme",
          title="ML Engineer", description="Python, evaluation, Kubernetes.",
          fetched_at=datetime(2026, 1, 1, tzinfo=UTC))
ITEMS = [ExperienceItem(id="i1", kind=ExperienceKind.ACCOMPLISHMENT, title="Eval harness",
                        text="Built an evaluation harness that cut review time by 40%.", metrics=["40%"])]


def fake(**over):
    plan = {
        "opening_pitch": "I build evaluation tooling in Python.",
        "likely_questions": [
            {"question": "Tell me about an eval you built", "why_they_ask": "to see depth",
             "story_item_ids": ["i1", "ghost"], "tip": "lead with the result"},
        ],
        "gaps": [{"gap": "Kubernetes", "why_it_matters": "they deploy there",
                  "steps": ["Run a tiny cluster locally (30 min)"], "honest_framing": "I haven't run it in production yet."}],
        "questions_to_ask": ["How do you measure model quality?"],
    }
    plan.update(over)
    return FakeLLM(structured={"PrepPlan": plan})


def test_unknown_story_ids_are_removed_and_noted():
    p = generate_prep(JOB, ITEMS, fake())
    assert p.likely_questions[0].story_item_ids == ["i1"]
    assert any("isn't in your experience bank" in n for n in p.notes)
    assert p.job_id == "j1" and p.created_at is not None


def test_pitch_with_invented_numbers_is_dropped():
    p = generate_prep(JOB, ITEMS, fake(opening_pitch="I cut review time by 90% across 12 teams."))
    assert p.opening_pitch == ""
    assert any("numbers that aren't in your story" in n for n in p.notes)


def test_pitch_with_numbers_from_the_story_is_kept():
    p = generate_prep(JOB, ITEMS, fake(opening_pitch="I cut review time by 40% with an eval harness."))
    assert "40%" in p.opening_pitch and p.notes == [n for n in p.notes if "pitch" not in n]


def test_gaps_keep_an_honest_framing():
    p = generate_prep(JOB, ITEMS, fake())
    assert p.gaps[0].gap == "Kubernetes" and "production" in p.gaps[0].honest_framing


def test_save_and_load_round_trip():
    conn = connect(":memory:")
    assert get_prep(conn, "j1") is None
    save_prep(conn, generate_prep(JOB, ITEMS, fake()))
    got = get_prep(conn, "j1")
    assert got.questions_to_ask == ["How do you measure model quality?"]


def test_prompt_contains_job_and_items_only():
    llm = fake()
    generate_prep(JOB, ITEMS, llm)
    system, prompt = llm.calls[0]
    assert "ONLY the facts" in system and "[i1]" in prompt and "Kubernetes" in prompt
