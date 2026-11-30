"""HTTP API for the web app. Run with: uvicorn careerops.api:app --reload"""
from __future__ import annotations

import os
from datetime import date

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from careerops import service
from careerops.crm.service import CRMError, NotFound
from careerops.domain import ExperienceItem, Stage, UserProfile
from careerops.projects import ProjectIdea

app = FastAPI(title="CareerOps")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("CAREEROPS_WEB_ORIGIN", "http://localhost:3000").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(service.LLMUnavailable)
def _llm_unavailable(_, exc):
    return JSONResponse({"detail": str(exc)}, status_code=503)


@app.exception_handler(NotFound)
def _crm_not_found(_, exc):
    return JSONResponse({"detail": str(exc) or "not found"}, status_code=404)


@app.exception_handler(KeyError)
def _key_error(_, exc):
    return JSONResponse({"detail": f"not found: {exc.args[0] if exc.args else ''}"}, status_code=404)


@app.exception_handler(ValueError)
def _value_error(_, exc):
    return JSONResponse({"detail": str(exc)}, status_code=400)


class WatchIn(BaseModel):
    ats: str  # greenhouse, lever or ashby
    token: str
    name: str | None = None


class AdvanceIn(BaseModel):
    stage: Stage
    note: str = ""


class SkipIn(BaseModel):
    reason: str | None = None


def _ranked_view(r) -> dict:
    j = r.job
    return {
        "id": j.id,
        "title": j.title,
        "company": j.company_name,
        "location": j.location,
        "remote": j.remote,
        "url": j.url,
        "source": j.source.value,
        "seniority": j.seniority.value,
        "salary_min": j.salary_min,
        "salary_max": j.salary_max,
        "score": round(r.final_score, 3),
        "components": {k: round(v, 3) for k, v in r.fit.components.items()},
        "unknown_filters": r.unknown_filters,
        "failed_filters": r.failed_filters,
    }


@app.get("/")
def root() -> dict:
    return {
        "service": "CareerOps API",
        "web_app": os.environ.get("CAREEROPS_WEB_ORIGIN", "http://localhost:3000").split(",")[0],
        "docs": "/docs",
    }


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/profile")
def get_profile() -> UserProfile:
    return service.load_profile()


@app.put("/profile")
def put_profile(profile: UserProfile) -> UserProfile:
    return service.save_profile(profile)


@app.get("/companies")
def get_companies():
    return service.companies()


@app.post("/companies")
def post_company(body: WatchIn):
    try:
        return service.watch_company(body.ats, body.token, body.name)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.post("/poll")
def post_poll() -> dict:
    new = service.poll()
    return {"new_jobs": len(new)}


@app.get("/jobs/ranked")
def ranked(limit: int = 50) -> dict:
    result = service.rank(limit)
    sig = service.signals_for([r.job for r in result.ranked])
    warm = service.warm_counts([r.job for r in result.ranked])
    return {
        "ranked": [{**_ranked_view(r), "signals": sig.get(r.job.id, []), "warm": warm.get(r.job.id, 0)}
                   for r in result.ranked],
        "filtered_out": [_ranked_view(r) for r in result.filtered_out[:limit]],
        "personalization": result.personalization.model_dump(mode="json"),
    }


@app.post("/jobs/{job_id}/save")
def save_job(job_id: str):
    try:
        return service.save_job(job_id)
    except KeyError as exc:
        raise HTTPException(404, "job not found") from exc


@app.post("/jobs/{job_id}/skip")
def skip_job(job_id: str, body: SkipIn | None = None) -> dict:
    try:
        service.skip_job(job_id, body.reason if body else None)
    except KeyError as exc:
        raise HTTPException(404, "job not found") from exc
    return {"ok": True}


@app.get("/applications")
def get_applications():
    return service.applications()


@app.post("/applications/{app_id}/advance")
def advance(app_id: str, body: AdvanceIn):
    try:
        return service.advance(app_id, body.stage, body.note)
    except CRMError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.get("/pipeline")
def get_pipeline() -> dict:
    return service.pipeline()


@app.get("/followups/due")
def followups_due():
    return service.due_followups()


# ---- experience bank -------------------------------------------------------------------


class TextIn(BaseModel):
    text: str
    url: str | None = None


class ApproveIn(BaseModel):
    approved: bool = True


@app.get("/experience")
def get_experience() -> list[dict]:
    return service.exp_list()


@app.post("/experience/import")
async def import_experience(file: UploadFile):
    """Upload a resume PDF or send text. Items come back as unapproved drafts for review."""
    data = await file.read()
    raw = service.pdf_to_text(data) if (file.filename or "").lower().endswith(".pdf") else data.decode()
    if not raw.strip():
        raise HTTPException(400, "no text found in the resume")
    result = service.exp_import(raw)
    return {"items": [i.model_dump(mode="json") for i in result.items], "rejected": result.rejected}


@app.post("/experience/import-text")
def import_experience_text(body: TextIn):
    result = service.exp_import(body.text)
    return {"items": [i.model_dump(mode="json") for i in result.items], "rejected": result.rejected}


@app.post("/experience")
def add_experience(item: ExperienceItem):
    return service.exp_add(item)


@app.put("/experience/{item_id}")
def edit_experience(item_id: str, item: ExperienceItem):
    """Editing resets approval, so changed text must be reviewed again."""
    return service.exp_save(item.model_copy(update={"id": item_id}), approved=False)


@app.post("/experience/{item_id}/approve")
def approve_experience(item_id: str, body: ApproveIn | None = None) -> dict:
    service.exp_approve(item_id, body.approved if body else True)
    return {"ok": True}


@app.post("/experience/approve-all")
def approve_all_experience() -> dict:
    return {"approved": service.exp_approve_all()}


@app.delete("/experience/{item_id}")
def delete_experience(item_id: str) -> dict:
    service.exp_delete(item_id)
    return {"ok": True}


# ---- tailoring -------------------------------------------------------------------------


@app.post("/jobs/{job_id}/tailor")
def tailor(job_id: str) -> dict:
    return service.tailor_for_job(job_id)


@app.get("/jobs/{job_id}/resumes")
def job_resumes(job_id: str):
    return service.resumes_for_job(job_id)


# ---- application detail ----------------------------------------------------------------


class SubmitIn(BaseModel):
    channel: str
    resume_version_id: str | None = None


class ContactIn(BaseModel):
    name: str
    role: str | None = None
    email: str | None = None
    linkedin_url: str | None = None


class FollowUpIn(BaseModel):
    due_on: date
    note: str
    contact_id: str | None = None


class SnoozeIn(BaseModel):
    days: int = 3


class DeadlineIn(BaseModel):
    deadline: date | None = None


@app.get("/applications/{app_id}")
def application_detail(app_id: str) -> dict:
    return service.application_detail(app_id)


@app.post("/applications/{app_id}/submit")
def submit(app_id: str, body: SubmitIn):
    try:
        return service.submit_application(app_id, body.channel, body.resume_version_id)
    except CRMError as exc:
        if isinstance(exc, NotFound):
            raise
        raise HTTPException(400, str(exc)) from exc


@app.post("/applications/{app_id}/contacts")
def add_contact(app_id: str, body: ContactIn):
    return service.add_contact(app_id, body.name, body.role, body.email, body.linkedin_url)


@app.post("/applications/{app_id}/followups")
def add_followup(app_id: str, body: FollowUpIn):
    return service.add_followup(app_id, body.due_on, body.note, body.contact_id)


@app.put("/applications/{app_id}/deadline")
def set_deadline(app_id: str, body: DeadlineIn):
    return service.set_deadline(app_id, body.deadline)


@app.post("/followups/{followup_id}/complete")
def complete_followup(followup_id: str):
    return service.complete_followup(followup_id)


@app.post("/followups/{followup_id}/snooze")
def snooze_followup(followup_id: str, body: SnoozeIn | None = None):
    return service.snooze_followup(followup_id, body.days if body else 3)


# ---- adding jobs and duplicates --------------------------------------------------------


@app.post("/jobs/paste")
def paste_job(body: TextIn):
    """Paste a posting (text and optional URL). The LLM extracts the fields."""
    return service.add_job_from_text(body.text, body.url)


@app.post("/jobs/alert")
def paste_alert(body: TextIn) -> dict:
    """Paste a job-alert email (raw .eml, HTML or plain text)."""
    jobs = service.add_jobs_from_alert(body.text)
    return {"found": len(jobs), "jobs": [{"id": j.id, "title": j.title, "company": j.company_name} for j in jobs]}


@app.get("/jobs/duplicates")
def duplicates() -> list[dict]:
    return service.duplicates()


@app.get("/jobs/{job_id}")
def get_job(job_id: str):
    job = service.get_job(job_id)
    if job is None:
        raise HTTPException(404, "job not found")
    return job


# ---- check-ins, wins, progress ---------------------------------------------------------


class CheckInIn(BaseModel):
    mood: int = Field(ge=1, le=5)
    energy: int = Field(ge=1, le=5)
    stress: int = Field(ge=1, le=5)
    confidence: int = Field(ge=1, le=5)
    note: str = ""


class WinIn(BaseModel):
    text: str
    kind: str = "accomplishment"


class TargetIn(BaseModel):
    target: int


class RestIn(BaseModel):
    rest: bool = True


@app.get("/today")
def today():
    return service.today_view()


@app.put("/checkins/today")
def put_checkin(body: CheckInIn):
    return service.save_checkin(body.mood, body.energy, body.stress, body.confidence, body.note)


@app.get("/checkins")
def get_checkins(days: int = 30):
    return service.recent_checkins(days)


@app.get("/wins")
def get_wins(limit: int | None = None):
    return service.list_wins(limit)


@app.post("/wins")
def post_win(body: WinIn):
    return service.add_win(body.text, body.kind)


@app.delete("/wins/{win_id}")
def remove_win(win_id: str) -> dict:
    service.delete_win(win_id)
    return {"ok": True}


@app.get("/week")
def week():
    return service.week_view()


@app.put("/settings/daily-target")
def put_target(body: TargetIn) -> dict:
    return {"target": service.set_daily_target(body.target)}


@app.post("/rest-day")
def rest_day(body: RestIn | None = None) -> dict:
    service.set_rest_today(body.rest if body else True)
    return {"ok": True}


# ---- learning --------------------------------------------------------------------------


class VoteIn(BaseModel):
    vote: int = Field(ge=-1, le=1)


@app.get("/learning")
def learning():
    return service.learning_summary()


@app.post("/resumes/{resume_id}/bullets/{index}/vote")
def vote_bullet(resume_id: str, index: int, body: VoteIn) -> dict:
    if body.vote == 0:
        raise HTTPException(400, "vote must be 1 or -1")
    service.vote_bullet(resume_id, index, body.vote)
    return {"ok": True}


# ---- daily picks, maybe pile, posting quality --------------------------------------------


@app.get("/picks")
def get_picks(n: int = 5) -> dict:
    got = service.picks(n)
    sig = service.signals_for([p["ranked"].job for p in got["picks"]])
    warm = service.warm_counts([p["ranked"].job for p in got["picks"]])
    return {
        "picks": [
            {**_ranked_view(p["ranked"]), "reason": p["reason"], "wildcard": p["wildcard"],
             "signals": sig.get(p["ranked"].job.id, []), "warm": warm.get(p["ranked"].job.id, 0)}
            for p in got["picks"]
        ],
        "more_after": got["more_after"],
    }


@app.post("/jobs/{job_id}/maybe")
def maybe(job_id: str) -> dict:
    service.maybe_job(job_id)
    return {"ok": True}


@app.get("/maybe")
def maybe_pile() -> list[dict]:
    pile = service.maybe_pile()
    sig = service.signals_for([r.job for r in pile])
    return [{**_ranked_view(r), "signals": sig.get(r.job.id, [])} for r in pile]


@app.get("/jobs/{job_id}/signals")
def job_signals(job_id: str) -> list[dict]:
    job = service.get_job(job_id)
    if job is None:
        raise HTTPException(404, "job not found")
    return service.signals_for([job])[job.id]


# ---- wrapped and rejection reframe -------------------------------------------------------


class ReflectionIn(BaseModel):
    story: str
    truth: str
    next_step: str = ""
    also_win: bool = True


@app.get("/wrapped")
def get_wrapped(days: int = 30):
    return service.wrapped_view(days)


@app.get("/applications/{app_id}/reframe")
def get_reframe(app_id: str):
    return service.reframe_for(app_id)


@app.post("/applications/{app_id}/reflection")
def post_reflection(app_id: str, body: ReflectionIn):
    return service.save_reflection(app_id, body.story, body.truth, body.next_step, body.also_win)


@app.get("/applications/{app_id}/reflections")
def get_reflections(app_id: str):
    return service.reflections_for(app_id)


# ---- warm paths --------------------------------------------------------------------------


class ConnectionIn(BaseModel):
    connection_id: str


@app.post("/connections/import")
async def import_connections(file: UploadFile) -> dict:
    """Upload the Connections.csv from your LinkedIn data export. It stays on this computer."""
    text = (await file.read()).decode("utf-8", errors="replace")
    return {"imported": service.connections_import(text)}


@app.post("/connections/import-text")
def import_connections_text(body: TextIn) -> dict:
    return {"imported": service.connections_import(body.text)}


@app.get("/connections")
def connections_status() -> dict:
    return {"count": service.connections_count()}


@app.delete("/connections")
def connections_clear() -> dict:
    return {"deleted": service.connections_clear()}


@app.get("/jobs/{job_id}/warm")
def job_warm(job_id: str) -> dict:
    return service.warm_for_job(job_id)


@app.post("/applications/{app_id}/contacts/from-connection")
def contact_from_connection(app_id: str, body: ConnectionIn):
    return service.add_connection_as_contact(app_id, body.connection_id)


# ---- interview prep ----------------------------------------------------------------------


class PrepIn(BaseModel):
    regenerate: bool = False


@app.get("/jobs/{job_id}/prep")
def get_prep(job_id: str):
    return service.get_prep(job_id)


@app.post("/jobs/{job_id}/prep")
def make_prep(job_id: str, body: PrepIn | None = None):
    return service.prep_for_job(job_id, body.regenerate if body else False)


# ---- mini-projects -----------------------------------------------------------------------


class ProjectUpdateIn(BaseModel):
    status: str | None = None
    notes: str | None = None


@app.get("/projects")
def list_projects():
    return service.projects_list()


@app.post("/projects/ideas")
def project_ideas(n: int = 5):
    return service.project_ideas(n)


@app.post("/projects")
def start_project(idea: ProjectIdea):
    return service.project_start(idea)


@app.put("/projects/{project_id}")
def update_project(project_id: str, body: ProjectUpdateIn):
    if body.status not in (None, "doing", "done", "dropped"):
        raise HTTPException(400, "status must be doing, done or dropped")
    return service.project_update(project_id, body.status, body.notes)


@app.post("/projects/{project_id}/to-story")
def project_to_story(project_id: str):
    return service.project_to_story(project_id)
