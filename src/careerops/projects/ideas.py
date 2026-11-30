"""Mini-projects to work on while you search, so you don't wait for a job to feel useful.

Ideas come from your skills, interests and the gaps that keep showing up in the jobs you are
looking at. The gaps are counted in code; one LLM call turns them into specific, small projects.
"""
from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field

from careerops.domain import ExperienceItem, Job, UserProfile
from careerops.llm import LLM

Scope = Literal["weekend", "two_weeks", "month"]
Kind = Literal["build", "write", "learn", "contribute", "teach", "volunteer"]

# Common skills to look for in job descriptions. Matching is whole-word, case-insensitive.
SKILLS = [
    "python", "sql", "java", "go", "rust", "typescript", "javascript", "react", "node", "c++",
    "pytorch", "tensorflow", "scikit-learn", "pandas", "spark", "kafka", "airflow", "dbt", "snowflake",
    "bigquery", "postgres", "redis", "mongodb", "elasticsearch", "docker", "kubernetes", "terraform",
    "aws", "gcp", "azure", "ci/cd", "mlops", "llm", "rag", "agents", "fine-tuning", "evaluation",
    "nlp", "computer vision", "recommendation", "ranking", "a/b testing", "statistics",
    "data pipelines", "system design", "api design", "graphql", "fastapi", "django", "flask",
    "observability", "prompt engineering", "vector databases", "reinforcement learning",
]

SYSTEM = (
    "You suggest small, specific projects a job seeker can do while searching, so they feel useful "
    "and have something to show. Tie each project to their real skills and interests. Prefer projects "
    "that close skill gaps that show up in the jobs they want, when that fits their interests. Every "
    "project needs a concrete deliverable and a first step that takes under 30 minutes. Mix sizes: "
    "some finishable in a weekend, some in two weeks, one that takes a month. Include variety, such "
    "as building, writing, contributing to open source, teaching, or volunteering. Never invent facts "
    "about the person. Do not suggest anything that needs paid tools or special permission."
)


class ProjectIdea(BaseModel):
    title: str
    pitch: str  # one or two sentences
    why_it_helps: str  # for the search and for how it feels to be making something
    scope: Scope = "weekend"
    kind: Kind = "build"
    first_step: str
    deliverable: str  # the thing you can point to when it's done
    skills: list[str] = Field(default_factory=list)


class ProjectIdeas(BaseModel):
    ideas: list[ProjectIdea]


class Gap(BaseModel):
    skill: str
    jobs: int  # how many of the jobs you are looking at ask for it


def market_gaps(jobs: list[Job], items: list[ExperienceItem], profile: UserProfile, top: int = 6) -> list[Gap]:
    """Skills that appear in several of your top jobs and nowhere in your story."""
    own = " ".join(
        [*(i.text for i in items), *(s for i in items for s in i.skills), *profile.must_have_skills]
    ).lower()

    def has(text: str, skill: str) -> bool:
        return bool(re.search(rf"(?<![\w+#]){re.escape(skill)}(?![\w+#])", text, re.IGNORECASE))

    counts: dict[str, int] = {}
    for job in jobs:
        for skill in SKILLS:
            if has(job.description, skill):
                counts[skill] = counts.get(skill, 0) + 1
    need = max(2, round(len(jobs) * 0.25))
    gaps = [Gap(skill=s, jobs=n) for s, n in counts.items() if n >= need and not has(own, s)]
    return sorted(gaps, key=lambda g: (-g.jobs, g.skill))[:top]


def generate_ideas(
    profile: UserProfile, items: list[ExperienceItem], gaps: list[Gap], llm: LLM, n: int = 5
) -> list[ProjectIdea]:
    skills = sorted({s for i in items for s in i.skills} | set(profile.must_have_skills))
    prompt = (
        f"Target roles: {', '.join(profile.target_titles) or 'not set'}\n"
        f"Interests: {', '.join(profile.interests) or 'not set'}\n"
        f"Skills: {', '.join(skills) or 'not set'}\n"
        "Gaps seen in the jobs they are looking at: "
        + (", ".join(f"{g.skill} ({g.jobs} jobs)" for g in gaps) or "none found")
        + f"\n\nSuggest {n} projects."
    )
    out = llm.structured(ProjectIdeas, SYSTEM, prompt)
    seen: set[str] = set()
    ideas = []
    for idea in out.ideas:
        key = idea.title.strip().lower()
        if key and key not in seen and idea.first_step.strip() and idea.deliverable.strip():
            seen.add(key)
            ideas.append(idea)
    return ideas[:n]
