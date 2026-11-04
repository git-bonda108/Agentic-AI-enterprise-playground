from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.access import decide, mail_configured, person_payload, read_token, register, reset_sign_in, revoke, sign_in
from app import passwords
from app import trial
from app.auth import current_user, require_internal
from app.config import settings
from app.db import get_db
from app.models import User
from app.web_analytics import parse_agent, record_hit, summary

router = APIRouter(tags=["access"])


class SignInBody(BaseModel):
    id: str = Field(max_length=64)
    email: str = Field(min_length=3, max_length=255)
    name: str = Field(default="", max_length=255)
    provider: str = Field(max_length=32)
    role: str = Field(default="explorer", pattern="^(admin|champion|builder|explorer)$")
    department: str = Field(default="General", max_length=128)
    user_agent: str = Field(default="", max_length=400)
    visitor_id: str | None = Field(default=None, max_length=64)


@router.post("/v1/access/sign-in", dependencies=[Depends(require_internal)])
def access_sign_in(body: SignInBody, db: Session = Depends(get_db)) -> dict:
    """Called by the web app before it issues a session. Pending and rejected people get no session."""
    return sign_in(db, user_id=body.id, email=body.email, name=body.name, provider=body.provider, role=body.role, department=body.department,
                   hit={"visitor_id": body.visitor_id, **parse_agent(body.user_agent)})


@router.get("/v1/access/review", dependencies=[Depends(require_internal)])
def access_review(token: str = Query(max_length=300), db: Session = Depends(get_db)) -> dict:
    """What an approval link points at, for the page that shows Approve and Reject."""
    user_id = read_token(token)
    user = db.get(User, user_id) if user_id else None
    if user is None:
        raise HTTPException(status_code=404, detail="This link is invalid or has expired. Decide under Admin -> Users instead.")
    return {"person": person_payload(user)}


class LinkDecision(BaseModel):
    token: str = Field(max_length=300)
    approve: bool
    role: str | None = Field(default=None, pattern="^(champion|builder|explorer)$")


@router.post("/v1/access/review", dependencies=[Depends(require_internal)])
def access_review_decide(body: LinkDecision, db: Session = Depends(get_db)) -> dict:
    user_id = read_token(body.token)
    user = db.get(User, user_id) if user_id else None
    if user is None:
        raise HTTPException(status_code=404, detail="This link is invalid or has expired.")
    if body.role:
        user.role = body.role
    decide(db, user, body.approve, by=f"e-mail link ({settings.approval_email or 'approver'})")
    return {"person": person_payload(user)}


def _require_admin(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin role required")
    return user


@router.get("/v1/access/requests")
def access_requests(_: User = Depends(_require_admin), db: Session = Depends(get_db)) -> dict:
    pending = db.scalars(select(User).where(User.status == "pending").order_by(User.approval_requested_at.desc())).all()
    decided = db.scalars(select(User).where(User.approval_decided_at.is_not(None)).order_by(User.approval_decided_at.desc()).limit(20)).all()
    return {
        "approval_required": settings.approval_required, "approvers": settings.approval_email, "mail_configured": mail_configured(),
        "pending": [person_payload(u) for u in pending], "decided": [person_payload(u) for u in decided],
    }


class AdminDecision(BaseModel):
    approve: bool
    role: str | None = Field(default=None, pattern="^(admin|champion|builder|explorer)$")


@router.post("/v1/access/requests/{user_id}")
def access_decide(user_id: str, body: AdminDecision, admin: User = Depends(_require_admin), db: Session = Depends(get_db)) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Unknown person")
    if body.role:
        user.role = body.role
    decide(db, user, body.approve, by=admin.email)
    return {"person": person_payload(user)}


class HitBody(BaseModel):
    path: str = Field(max_length=600)
    referrer: str = Field(default="", max_length=600)
    user_agent: str = Field(default="", max_length=400)
    visitor_id: str | None = Field(default=None, max_length=64)
    user_id: str | None = Field(default=None, max_length=64)
    email: str | None = Field(default=None, max_length=255)


@router.post("/v1/analytics/hit", status_code=202, dependencies=[Depends(require_internal)])
def analytics_hit(body: HitBody, db: Session = Depends(get_db)) -> dict:
    """One page view from the web app (signed in or not)."""
    return {"recorded": record_hit(db, path=body.path, referrer=body.referrer, user_agent=body.user_agent, visitor_id=body.visitor_id, user_id=body.user_id, email=body.email)}


@router.get("/v1/analytics/summary")
def analytics_summary(days: int = Query(default=30, ge=1, le=365), user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    if user.role not in ("admin", "champion"):
        raise HTTPException(status_code=403, detail="App analytics is for admins and champions")
    host = settings.public_url.split("://", 1)[-1].split("/", 1)[0]
    return summary(db, days, own_host=host)


# ---------------------------------------------------------------- evaluation controls ----------------------------------------------------------------

@router.get("/v1/trial", dependencies=[Depends(require_internal)])
def trial_state(db: Session = Depends(get_db)) -> dict:
    """The evaluation banner and switches, for the web app's layout and sign-in page (no session needed)."""
    return trial.state(db)


@router.get("/v1/access/me", dependencies=[Depends(require_internal)])
def access_me(x_user_id: str = Header(default=""), x_user_email: str = Header(default=""), db: Session = Depends(get_db)) -> dict:
    """Whether the signed-in person may use the playground right now, without the 403 every other route gives."""
    user = db.get(User, x_user_id) if x_user_id else None
    if user is None and x_user_email:
        user = db.scalar(select(User).where(User.email == x_user_email))
    st = trial.state(db)
    if user is None:
        return {"status": "unknown", "role": None, "blocked": None, "message": "", "trial": st}
    reason = trial.blocked_for(db, user)
    status = user.status or "approved"
    msg = trial.message(db, reason) if reason else ("Your access to this playground has been removed." if status == "revoked" else "")
    return {"status": status, "role": user.role, "blocked": reason, "message": msg, "trial": st}


class TrialBody(BaseModel):
    ends_at: str | None = Field(default=None, pattern=r"^(\d{4}-\d{2}-\d{2})?$")
    paused: bool | None = None
    pause_message: str | None = Field(default=None, max_length=400)
    evaluation_mode: bool | None = None
    licensee: str | None = Field(default=None, max_length=80)
    contact: str | None = Field(default=None, max_length=255)


@router.put("/v1/admin/trial")
def trial_update(body: TrialBody, admin: User = Depends(_require_admin), db: Session = Depends(get_db)) -> dict:
    return trial.update(db, body.model_dump(), by=admin.email)


@router.post("/v1/access/people/{user_id}/revoke")
def access_revoke(user_id: str, admin: User = Depends(_require_admin), db: Session = Depends(get_db)) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Unknown person")
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail="You cannot remove your own access")
    return {"person": person_payload(revoke(db, user, by=admin.email))}


@router.post("/v1/access/revoke-all")
def access_revoke_all(admin: User = Depends(_require_admin), db: Session = Depends(get_db)) -> dict:
    """Pull the plug for everyone except administrators. Approving people again restores them one by one."""
    people = db.scalars(select(User).where(User.role != "admin", User.status == "approved")).all()
    for u in people:
        revoke(db, u, by=admin.email)
    return {"revoked": len(people)}


# ---------------------------------------------------------------- direct sign-in (e-mail and password) ----------------------------------------------------------------

class RegisterBody(BaseModel):
    email: str = Field(min_length=5, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=1, max_length=200)
    role: str = Field(default="explorer", pattern="^(admin|champion|builder|explorer)$")
    department: str = Field(default="General", max_length=128)


@router.post("/v1/access/register", dependencies=[Depends(require_internal)])
def access_register(body: RegisterBody, db: Session = Depends(get_db)) -> dict:
    """Request access. The web app has already applied the domain allow-list and decided the starting role."""
    problem = passwords.password_problem(body.password)
    if problem:
        raise HTTPException(status_code=422, detail=problem)
    return register(db, email=body.email, name=body.name.strip(), password_hash=passwords.hash_password(body.password), role=body.role, department=body.department)


class PasswordBody(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=200)


@router.post("/v1/access/password-check", dependencies=[Depends(require_internal)])
def access_password_check(body: PasswordBody, db: Session = Depends(get_db)) -> dict:
    """Verify e-mail and password. Approval, revocation and the evaluation state are decided afterwards by /sign-in."""
    email = body.email.strip().lower()
    if passwords.locked(email):
        raise HTTPException(status_code=429, detail="Too many attempts. Try again in 15 minutes.")
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is None or not passwords.verify_password(body.password, user.password_hash):
        passwords.record_failure(email)
        raise HTTPException(status_code=401, detail="Wrong e-mail or password.")
    passwords.clear_failures(email)
    return {"id": user.id, "email": user.email, "name": user.name, "role": user.role, "department": user.department}


@router.post("/v1/access/people/{user_id}/reset-sign-in")
def access_reset(user_id: str, admin: User = Depends(_require_admin), db: Session = Depends(get_db)) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Unknown person")
    return {"person": person_payload(reset_sign_in(db, user, by=admin.email))}
