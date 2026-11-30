"""A starting-point message to someone you know. A draft for you to edit and send yourself."""
from __future__ import annotations

from careerops.domain import Job, UserProfile
from careerops.network.store import Connection


def draft_message(person: Connection, job: Job, profile: UserProfile) -> str:
    """Warm and low-pressure. Uses only facts we have: how you are connected and what you do.

    Nothing is sent. You read it, make it yours, and send it.
    """
    year = person.connected_on[-4:] if person.connected_on[-4:].isdigit() else ""
    since = f" It's been a while since we connected{f' back in {year}' if year else ''}." if year else ""
    skills = [s for s in profile.must_have_skills[:2] if s]
    about = f" I've been focusing on {' and '.join(skills)}." if skills else ""
    return (
        f"Hi {person.first_name or 'there'},\n\n"
        f"I hope you're doing well.{since} I'm exploring new roles right now and noticed {job.company_name} "
        f"is hiring a {job.title}.{about}\n\n"
        "Would you be open to a 15-minute chat about what it's like there? No pressure at all, and "
        "I completely understand if now isn't a good time.\n\n"
        "Thanks either way,\n[Your name]"
    )
