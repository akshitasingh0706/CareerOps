"""Command line interface. Run `careerops --help`."""
from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

import typer
from rich.console import Console
from rich.table import Table

from careerops import service
from careerops.domain import Stage

app = typer.Typer(help="CareerOps: run your job search.", no_args_is_help=True)
exp_app = typer.Typer(help="Your experience bank: verified facts that resumes are built from.", no_args_is_help=True)
app.add_typer(exp_app, name="exp")
console = Console()


def _resolve(prefix: str, ids: list[str], what: str) -> str:
    """Accept a full id or a unique prefix."""
    hits = [i for i in ids if i.startswith(prefix)]
    if len(hits) != 1:
        console.print(f"[red]{'No' if not hits else 'Ambiguous'} {what} matches '{prefix}'[/red]")
        raise typer.Exit(1)
    return hits[0]


def _job_id(prefix: str) -> str:
    return _resolve(prefix, [j.id for j in service.jobs()], "job")


def _app_id(prefix: str) -> str:
    return _resolve(prefix, [a["application"]["id"] for a in service.applications()], "application")


def _guard(fn):
    """Show service errors as one red line instead of a traceback."""
    import functools

    @functools.wraps(fn)
    def wrapper(*a, **kw):
        try:
            return fn(*a, **kw)
        except (service.LLMUnavailable, ValueError, KeyError) as exc:
            console.print(f"[red]{exc}[/red]")
            raise typer.Exit(1) from exc

    return wrapper


@app.command()
def watch(ats: str, token: str, name: str = typer.Option(None)) -> None:
    """Watch a company board. ATS is greenhouse, lever or ashby."""
    company = service.watch_company(ats, token, name)
    console.print(f"Watching {company.name} ({company.id})")


@app.command()
def poll() -> None:
    """Fetch jobs from every watched company."""
    new = service.poll()
    console.print(f"{len(new)} new jobs")


@app.command()
def jobs(limit: int = 25) -> None:
    """Show jobs ranked for your profile."""
    result = service.rank(limit)
    table = Table("score", "title", "company", "location", "id")
    for r in result.ranked:
        table.add_row(
            f"{r.final_score:.2f}", r.job.title, r.job.company_name, r.job.location or "-", r.job.id[:10]
        )
    console.print(table)
    console.print(f"personalization: {result.personalization.status}")
    if result.filtered_out:
        console.print(f"{len(result.filtered_out)} jobs failed a hard filter")


@app.command()
def save(job_id: str) -> None:
    """Save a job to your pipeline. Accepts the id shown in `jobs` or a prefix."""
    app_ = service.save_job(_job_id(job_id))
    console.print(f"Saved. Application {app_.id}, stage {app_.stage.value}")


@app.command()
def skip(job_id: str) -> None:
    """Hide a job and teach the ranker you don't want it."""
    service.skip_job(_job_id(job_id))
    console.print("Skipped")


@app.command()
def advance(app_id: str, stage: Stage) -> None:
    """Move an application to a new stage."""
    result = service.advance(_app_id(app_id), stage)
    console.print(f"{result.id} is now {result.stage.value}")


@app.command()
def pipeline() -> None:
    """Applications per stage."""
    for stage, n in service.pipeline().items():
        console.print(f"{stage:12} {n}")


@app.command()
def due() -> None:
    """Follow-ups and deadlines due today or earlier."""
    items = service.due_followups()
    for d in items:
        console.print(f"{d['due_on']}  {d['kind']:9} {d['note']}")
    if not items:
        console.print("Nothing due")


# ---- experience bank -------------------------------------------------------------------


@exp_app.command("import")
@_guard
def exp_import(path: Path) -> None:
    """Extract experience items from a resume (PDF, .txt or .md). They start as unapproved drafts."""
    text = service.pdf_to_text(path.read_bytes()) if path.suffix.lower() == ".pdf" else path.read_text()
    result = service.exp_import(text)
    console.print(f"{len(result.items)} draft items saved. Review with `careerops exp list`.")
    for r in result.rejected:
        console.print(f"[yellow]rejected:[/yellow] {r}")


@exp_app.command("list")
def exp_list(drafts: bool = typer.Option(False, help="Only items awaiting review")) -> None:
    """Show experience items and whether you have approved them."""
    table = Table("id", "ok", "kind", "title", "text", show_lines=True)
    for row in service.exp_list(False if drafts else None):
        i = row["item"]
        table.add_row(i["id"], "yes" if row["approved"] else "draft", i["kind"],
                      f"{i['title']}" + (f"\n{i['employer']}" if i["employer"] else ""), i["text"])
    console.print(table)


@exp_app.command("approve")
@_guard
def exp_approve(item_id: str = typer.Argument(None), all_: bool = typer.Option(False, "--all")) -> None:
    """Approve an item (or --all drafts). Only approved items are used in resumes."""
    if all_:
        console.print(f"Approved {service.exp_approve_all()} items")
        return
    if not item_id:
        console.print("[red]Give an item id or --all[/red]")
        raise typer.Exit(1)
    ids = [r["item"]["id"] for r in service.exp_list()]
    service.exp_approve(_resolve(item_id, ids, "item"))
    console.print("Approved")


@exp_app.command("delete")
def exp_delete(item_id: str) -> None:
    """Delete an item."""
    ids = [r["item"]["id"] for r in service.exp_list()]
    service.exp_delete(_resolve(item_id, ids, "item"))
    console.print("Deleted")


# ---- tailoring -------------------------------------------------------------------------


@app.command()
@_guard
def tailor(job_id: str) -> None:
    """Write a resume for a job from approved items, verify every bullet, and show coverage."""
    out = service.tailor_for_job(_job_id(job_id))
    r, cov = out["resume"], out["coverage"]
    console.print(f"[bold]Resume {r['id']}[/bold]  verified: {'[green]yes[/green]' if r['verified'] else '[red]NO[/red]'}")
    for n, b in enumerate(r["bullets"]):
        console.print(f"  {n}. {b['text']}  [dim]({', '.join(b['source_item_ids'])})[/dim]")
    for note in r["verification_notes"]:
        console.print(f"  [red]! {note}[/red]")
    console.print(f"\n[bold]Coverage {cov['coverage_ratio']:.0%}[/bold]")
    for req in cov["requirements"]:
        mark = "[green]ok [/green]" if req["covered"] else "[red]gap[/red]"
        console.print(f"  {mark} {req['requirement']}")


# ---- application detail ----------------------------------------------------------------


@app.command("app")
@_guard
def app_detail(app_id: str) -> None:
    """Everything about one application: timeline, submissions, contacts, follow-ups."""
    d = service.application_detail(_app_id(app_id))
    a, j = d["application"], d["job"] or {}
    console.print(f"[bold]{j.get('title')}[/bold] at {j.get('company_name')}  stage: {a['stage']}  deadline: {a['deadline'] or '-'}")
    for t in d["timeline"]:
        console.print(f"  {t['at'][:16]}  {t['kind']:10} {t['summary']}")
    for s in d["submissions"]:
        console.print(f"  submitted via {s['channel']} at {s['at'][:16]} resume={s['resume_version_id']}")
    for c in d["contacts"]:
        console.print(f"  contact: {c['name']} {c['role'] or ''} {c['email'] or ''}")
    for f in d["followups"]:
        console.print(f"  followup {f['id']} {'done' if f['done'] else f['due_on']}  {f['note']}")
    for r in d["resumes"]:
        console.print(f"  resume {r['id']} verified={r['verified']}")


@app.command()
@_guard
def submit(app_id: str, channel: str, resume: str = typer.Option(None, help="Resume version id")) -> None:
    """Record that you applied, where, and with which resume. Schedules default follow-ups."""
    result = service.submit_application(_app_id(app_id), channel, resume)
    console.print(f"Recorded. Stage is now {result.stage.value}")


@app.command()
@_guard
def contact(app_id: str, name: str, role: str = typer.Option(None), email: str = typer.Option(None),
            linkedin: str = typer.Option(None)) -> None:
    """Add a contact (recruiter, referrer) to an application."""
    c = service.add_contact(_app_id(app_id), name, role, email, linkedin)
    console.print(f"Added {c.name} ({c.id})")


@app.command()
@_guard
def followup(app_id: str, note: str, days: int = typer.Option(3, help="Due in this many days")) -> None:
    """Add a follow-up reminder."""
    f = service.add_followup(_app_id(app_id), date.today() + timedelta(days=days), note)
    console.print(f"Follow-up {f.id} due {f.due_on}")


@app.command()
def done(followup_id: str) -> None:
    """Mark a follow-up done."""
    service.complete_followup(followup_id)
    console.print("Done")


@app.command()
def snooze(followup_id: str, days: int = 3) -> None:
    """Push a follow-up back."""
    f = service.snooze_followup(followup_id, days)
    console.print(f"Now due {f.due_on}")


# ---- adding jobs and duplicates --------------------------------------------------------


@app.command()
@_guard
def paste(path: Path, url: str = typer.Option(None)) -> None:
    """Add a job from a text file holding the posting. The LLM extracts the fields."""
    j = service.add_job_from_text(path.read_text(), url)
    console.print(f"Added {j.title} at {j.company_name} ({j.id[:10]})")


@app.command()
@_guard
def alert(path: Path) -> None:
    """Add jobs from a saved alert email (.eml, .html or .txt)."""
    found = service.add_jobs_from_alert(path.read_text())
    for j in found:
        console.print(f"  {j.title} at {j.company_name}")
    console.print(f"{len(found)} jobs found")


@app.command()
def dupes() -> None:
    """Show listings that were merged as duplicates."""
    clusters = service.duplicates()
    for c in clusters:
        console.print("[bold]Same job:[/bold]")
        for j in c["jobs"]:
            console.print(f"  {'*' if j['canonical'] else ' '} {j['source']:12} {j['title']} at {j['company']}  {j['url']}")
    if not clusters:
        console.print("No duplicates found")


# ---- check-ins, wins, progress ---------------------------------------------------------


def _score(label: str, value: int) -> int:
    if not 1 <= value <= 5:
        console.print(f"[red]{label} must be 1 to 5[/red]")
        raise typer.Exit(1)
    return value


@app.command()
def checkin(
    mood: int = typer.Option(..., help="1 low to 5 high"),
    energy: int = typer.Option(..., help="1 low to 5 high"),
    stress: int = typer.Option(..., help="1 calm to 5 very stressed"),
    confidence: int = typer.Option(..., help="1 low to 5 high"),
    note: str = typer.Option("", help="Anything on your mind"),
) -> None:
    """Log how you are today. Saving again the same day replaces it."""
    service.save_checkin(_score("mood", mood), _score("energy", energy),
                         _score("stress", stress), _score("confidence", confidence), note)
    console.print("Checked in. Thanks for looking after yourself.")
    t = service.today_view()
    if t.support_note:
        console.print(f"\n[yellow]{t.support_note}[/yellow]")


@app.command()
@_guard
def win(text: str, kind: str = typer.Option("accomplishment", help="accomplishment, feedback, effort or other")) -> None:
    """Write down a win for your confidence ledger."""
    service.add_win(text, kind)
    console.print("Saved. Reread your wins any time with `careerops wins`.")


@app.command()
def wins(limit: int = 20) -> None:
    """Your confidence ledger, newest first."""
    rows = service.list_wins(limit)
    for w in rows:
        console.print(f"{w.day}  [dim]{w.kind.value:14}[/dim] {w.text}  [dim]{w.id}[/dim]")
    if not rows:
        console.print("No wins yet. Add one with `careerops win \"...\"`.")


@app.command()
def today() -> None:
    """How today is going. Counts effort you control, not replies or offers."""
    t = service.today_view()
    a = t.activity
    console.print(f"[bold]{t.message}[/bold]")
    console.print(f"  saved {a.saved} · skipped {a.skipped} · applied {a.applied} · "
                  f"follow-ups {a.followups_done} · wins {a.wins}   (target {t.target})")
    if not t.checkin:
        console.print("  No check-in yet. `careerops checkin --mood 3 --energy 3 --stress 3 --confidence 3`")
    if t.support_note:
        console.print(f"\n[yellow]{t.support_note}[/yellow]")


@app.command()
def week() -> None:
    """Your last 7 days: effort, mood trends, wins, and what stood out."""
    w = service.week_view()
    console.print(f"[bold]{w.start} to {w.end}[/bold]  active {w.days_active} of 7 days")
    console.print("  " + " · ".join(f"{k} {v}" for k, v in w.totals.items()))
    avg = {k: v for k, v in w.averages.items() if v is not None}
    if avg:
        console.print("  average " + " · ".join(f"{k} {v}" for k, v in avg.items()))
    for o in w.observations:
        console.print(f"  - {o}")
    for x in w.wins:
        console.print(f"  win: {x.text}")


@app.command()
def rest(off: bool = typer.Option(False, "--off", help="Undo today's rest day")) -> None:
    """Mark today as a rest day. It counts as enough."""
    service.set_rest_today(not off)
    console.print("Rest day removed" if off else "Rest day. Be kind to yourself.")


@app.command()
def target(n: int) -> None:
    """Set how many small steps make a good day (default 3)."""
    console.print(f"Daily target is now {service.set_daily_target(n)}")


# ---- learning --------------------------------------------------------------------------


@app.command()
def learned() -> None:
    """What the app has learned from your saves, skips, applications and interviews."""
    s = service.learning_summary()
    f = s.funnel
    console.print(f"[bold]Your search so far[/bold]  saved {f.saved} · skipped {f.skipped} · applied {f.applied} · "
                  f"replies {f.replies} · interviews {f.interviews} · offers {f.offers}")
    if s.reply_rate is not None:
        console.print(f"  reply rate: {s.reply_rate:.0%}")
    console.print(f"[bold]Ranking[/bold]  {s.ranking_note}")
    for line in [*s.likes, *s.leans_away]:
        console.print(f"  - {line}")
    console.print(f"[bold]Resume[/bold]  {s.resume_note}")
    for it in s.resume_items:
        console.print(f"  {it.boost:+.2f}  {it.title}  (used {it.used}, replies {it.replies}, votes {it.votes})")


# ---- daily picks -----------------------------------------------------------------------


@app.command()
def picks(n: int = 5) -> None:
    """Today's picks: your best unseen matches, plus one wildcard."""
    got = service.picks(n)
    if not got["picks"]:
        console.print("No new picks. Follow a company and find new jobs, or paste one.")
        return
    sig = service.signals_for([p["ranked"].job for p in got["picks"]])
    for p in got["picks"]:
        r = p["ranked"]
        tag = "[magenta]wildcard[/magenta] " if p["wildcard"] else ""
        console.print(f"{tag}[bold]{r.job.title}[/bold] at {r.job.company_name}  {r.final_score:.0%}  [dim]{r.job.id[:10]}[/dim]")
        console.print(f"  {p['reason']}")
        for s_ in sig.get(r.job.id, []):
            console.print(f"  [dim]{s_['kind']}: {s_['text']}[/dim]")
    console.print("Keep with `careerops save <id>`, park with `careerops maybe <id>`, pass with `careerops skip <id>`.")


@app.command()
def maybe(job_id: str) -> None:
    """Park a job in your maybe pile. It does not teach the ranker either way."""
    service.maybe_job(_job_id(job_id))
    console.print("Parked in your maybe pile")


# ---- wrapped and reframe ---------------------------------------------------------------


@app.command()
def wrapped(days: int = typer.Option(30, help="How many days to look back")) -> None:
    """Your search Wrapped: a warm look back at what you did."""
    w = service.wrapped_view(days)
    console.print(f"[bold]{w.headline}[/bold]")
    for c in w.cards:
        console.print(f"  {c.emoji} {c.title}: [bold]{c.value}[/bold]  [dim]{c.note}[/dim]")
    console.print(f"\n{w.closing}")


@app.command()
@_guard
def reframe(app_id: str) -> None:
    """Facts, perspective and your own evidence after a rejection."""
    c = service.reframe_for(_app_id(app_id))
    console.print(f"[bold]{c.title}[/bold] at {c.company}")
    for title, lines in (("What's factually true", c.facts), ("Worth remembering", c.perspective),
                         ("Your own evidence", c.evidence), ("Questions to sit with", c.prompts)):
        console.print(f"\n[bold]{title}[/bold]")
        for line in lines:
            console.print(f"  - {line}")


# ---- warm paths ------------------------------------------------------------------------

conn_app = typer.Typer(help="Your LinkedIn connections export, kept on this computer.", no_args_is_help=True)
app.add_typer(conn_app, name="connections")


@conn_app.command("import")
@_guard
def connections_import(path: Path) -> None:
    """Import the Connections.csv from your LinkedIn data export."""
    console.print(f"Imported {service.connections_import(path.read_text(encoding='utf-8', errors='replace'))} connections. "
                  "They stay on this computer.")


@conn_app.command("clear")
def connections_clear() -> None:
    """Delete every imported connection."""
    console.print(f"Deleted {service.connections_clear()} connections")


@app.command()
@_guard
def warm(job_id: str) -> None:
    """Who you know at a job's company, with a draft message you can edit and send yourself."""
    got = service.warm_for_job(_job_id(job_id))
    if not got["have_connections"]:
        console.print("No connections imported yet. Run `careerops connections import Connections.csv`.")
        return
    if not got["people"]:
        console.print("You don't know anyone there yet. A good first step: ask a friend who might.")
        return
    for p in got["people"]:
        console.print(f"[bold]{p['name']}[/bold]  {p['position']}  [dim]{p['id']}[/dim]")
        console.print(f"[dim]{p['draft']}[/dim]\n")


# ---- interview prep and projects -------------------------------------------------------


@app.command()
@_guard
def prep(job_id: str, again: bool = typer.Option(False, "--again", help="Write a fresh plan")) -> None:
    """Interview prep for a job: likely questions with your stories, and honest plans for gaps."""
    got = service.prep_for_job(_job_id(job_id), again)
    plan, titles = got["plan"], got["items"]
    if plan["opening_pitch"]:
        console.print(f"[bold]Your opening[/bold]\n  {plan['opening_pitch']}\n")
    console.print("[bold]Likely questions[/bold]")
    for q in plan["likely_questions"]:
        console.print(f"  - {q['question']}")
        stories = ", ".join(titles.get(i, i) for i in q["story_item_ids"]) or "no story yet. Prepare one."
        console.print(f"    [dim]stories: {stories}[/dim]")
    for g in plan["gaps"]:
        console.print(f"\n[bold]Gap: {g['gap']}[/bold]  {g['why_it_matters']}")
        for step in g["steps"]:
            console.print(f"  - {step}")
        console.print(f"  [dim]How to say it: {g['honest_framing']}[/dim]")
    for note in plan["notes"]:
        console.print(f"[yellow]note: {note}[/yellow]")


@app.command()
@_guard
def ideas(n: int = 5) -> None:
    """Mini-project ideas from your skills, interests and the gaps in the jobs you are looking at."""
    got = service.project_ideas(n)
    if got["gaps"]:
        console.print("Gaps I keep seeing: " + ", ".join(f"{g.skill} ({g.jobs})" for g in got["gaps"]))
    for i in got["ideas"]:
        console.print(f"\n[bold]{i.title}[/bold]  [dim]{i.kind}, {i.scope}[/dim]\n  {i.pitch}")
        console.print(f"  first step: {i.first_step}\n  you'll have: {i.deliverable}")
    console.print("\nStart one with `careerops project-start \"<title>\"`.")


@app.command("project-start")
@_guard
def project_start(title: str, pitch: str = typer.Option(""), first_step: str = typer.Option(""),
                  deliverable: str = typer.Option("")) -> None:
    """Start a project of your own."""
    from careerops.projects import ProjectIdea

    p = service.project_start(ProjectIdea(title=title, pitch=pitch, why_it_helps="", first_step=first_step,
                                          deliverable=deliverable))
    console.print(f"Started: {p.title} ({p.id})")


@app.command()
def projects() -> None:
    """Your projects."""
    for p in service.projects_list():
        console.print(f"{p.status:8} {p.title}  [dim]{p.id}[/dim]")


@app.command("project-done")
@_guard
def project_done(project_id: str) -> None:
    """Mark a project done. It adds a win to your ledger."""
    ids = [p.id for p in service.projects_list()]
    p = service.project_update(_resolve(project_id, ids, "project"), "done")
    console.print(f"Finished: {p.title}. Added to your wins. 🎉")


if __name__ == "__main__":
    app()
