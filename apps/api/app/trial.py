"""Evaluation controls: an end date, a pause switch, and evaluation mode (no downloads of the generated assets).

Admins are never blocked, so the person who runs the evaluation can always sign in, see the analytics and switch it
back on. The state lives in one app_settings row (key "trial"), seeded from PLAYGROUND_TRIAL_* settings.
"""

from __future__ import annotations

import time
from datetime import UTC, date, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.models import AppSetting, User

KEY = "trial"
FIELDS = ("ends_at", "paused", "pause_message", "evaluation_mode", "licensee", "contact")
_cache: tuple[float, dict] | None = None
CACHE_SECONDS = 5.0


def _defaults() -> dict:
    return {
        "ends_at": settings.trial_ends_at or None, "paused": False, "pause_message": "", "evaluation_mode": settings.evaluation_mode,
        "licensee": settings.trial_licensee, "contact": settings.trial_contact or settings.approval_email.split(",")[0].strip(),
    }


def _parse(d: str | None) -> date | None:
    try:
        return date.fromisoformat(d) if d else None
    except ValueError:
        return None


def state(db: Session) -> dict:
    """The evaluation as everyone sees it, with derived fields. Cached for a few seconds: it is read on every API call."""
    global _cache
    if _cache and time.monotonic() - _cache[0] < CACHE_SECONDS:
        return _cache[1]
    row = db.get(AppSetting, KEY)
    s = {**_defaults(), **{k: v for k, v in (row.value if row else {}).items() if k in FIELDS}}
    ends = _parse(s["ends_at"])
    today = datetime.now(UTC).date()
    ended = bool(ends and today > ends)
    s.update({
        "ends_at": ends.isoformat() if ends else None,
        "ended": ended,
        "days_left": (ends - today).days if ends and not ended else (0 if ended else None),
        "blocked": bool(s["paused"]) or ended,
        "reason": "paused" if s["paused"] else ("ended" if ended else None),
        "updated_by": row.updated_by if row else None,
        "updated_at": row.updated_at.isoformat() if row and row.updated_at else None,
    })
    _cache = (time.monotonic(), s)
    return s


def update(db: Session, values: dict, by: str) -> dict:
    global _cache
    row = db.get(AppSetting, KEY)
    current = dict(row.value) if row else {}
    for k in FIELDS:
        if k in values and values[k] is not None:
            current[k] = values[k]
    if "ends_at" in values and values["ends_at"] == "":
        current["ends_at"] = None
    if row is None:
        db.add(AppSetting(key=KEY, value=current, updated_by=by))
    else:
        row.value = current
        row.updated_by = by
    db.commit()
    _cache = None
    return state(db)


def blocked_for(db: Session, user: User) -> str | None:
    """"paused" or "ended" when this person may not use the playground now; admins are never blocked."""
    if user.role == "admin":
        return None
    s = state(db)
    return s["reason"] if s["blocked"] else None


def message(db: Session, reason: str) -> str:
    s = state(db)
    contact = f" Contact {s['contact']}." if s.get("contact") else ""
    if reason == "paused":
        return (s.get("pause_message") or "The evaluation is paused for now.") + contact
    return f"The evaluation ended on {s['ends_at']}." + contact


def require_downloads(db: Session, user: User) -> None:
    """Evaluation mode keeps the generated projects, scripts and flows inside the playground: view, run, but no download."""
    if user.role != "admin" and state(db)["evaluation_mode"]:
        raise HTTPException(status_code=403, detail="Downloads are turned off during the evaluation. Everything can still be viewed and run here.")


def reset_cache() -> None:
    global _cache
    _cache = None
