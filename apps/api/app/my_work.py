"""My Work: what one person has done in the playground, built only from the ledger and their own records.

Enterprises rarely hand a pilot their whole directory (no Work IQ / Graph access), so instead of inferring work from
email and calendars this view answers from what the playground itself metered: the notebooks a person opened and ran,
the blueprints they ran and how those runs ended, the conversations and models they used, the hours those took (ledger
sessions, the same method as Adoption), what it cost, and how much of their monthly budget is left.
"""

from __future__ import annotations

import re
from collections import defaultdict
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.adoption import FEATURE_LABELS, assumptions, session_hours
from app.agents.core import REGISTRY
from app.governance import caps
from app.models import Budget, Conversation, CustomAgent, EvalRun, KnowledgeSpace, Message, Run, ShowcaseItem, UsageEvent, User
from app.notebooks import GALLERY_META

FEATURE_LABELS_ALL = {**FEATURE_LABELS, "sdk": "SDK and gateway", "canary": "Canary"}
NOTEBOOK_PATH = re.compile(r"^/v1/notebooks/(gallery|blueprint|run|conversation)/([A-Za-z0-9_.-]+)\.ipynb$")


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def _blueprint_name(bp_id: str | None) -> str:
    if not bp_id:
        return ""
    bp = REGISTRY.get(bp_id)
    if bp is not None:
        return bp.name
    return bp_id.replace("custom-", "").replace("-", " ").title()


def notebook_title(path: str, db: Session) -> tuple[str, str]:
    """A human title and a kind for a notebook API path."""
    if path == "/v1/notebooks/blank.ipynb":
        return "Scratch notebook", "scratch"
    m = NOTEBOOK_PATH.match(path or "")
    if m is None:
        return (path.rsplit("/", 1)[-1] or "Notebook"), "other"
    kind, key = m.groups()
    if kind == "gallery":
        meta = next((g for g in GALLERY_META if g["slug"] == key), None)
        return (meta["title"] if meta else key), "gallery"
    if kind == "blueprint":
        return f"{_blueprint_name(key)} MVP", "blueprint"
    if kind == "run":
        run = db.get(Run, key)
        return (f"Run of {_blueprint_name(run.blueprint_id)}" if run else f"Run {key}"), "run"
    conv = db.get(Conversation, key)
    return (f"Chat: {conv.title}" if conv else "Chat notebook"), "conversation"


def _budget(db: Session, person: User, now: datetime) -> dict:
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    next_month = (month_start + timedelta(days=32)).replace(day=1)
    days_in_month = (next_month - month_start).days
    limits = caps(db, person)

    def spend(stmt) -> float:
        return float(db.scalar(stmt.where(UsageEvent.created_at >= month_start)) or 0.0)

    spent = spend(select(func.sum(UsageEvent.cost_usd)).where(UsageEvent.user_id == person.id))
    cap = float(limits["user"])
    remaining = max(cap - spent, 0.0) if cap > 0 else None
    used_pct = round(spent / cap * 100, 1) if cap > 0 else None
    elapsed_days = max((now - month_start).total_seconds() / 86400, 1.0)
    forecast = spent / elapsed_days * days_in_month
    if cap <= 0:
        status = "uncapped"
    elif spent >= cap:
        status = "exhausted"
    elif used_pct is not None and used_pct >= 80:
        status = "critical"
    elif (used_pct is not None and used_pct >= 50) or forecast > cap:
        status = "warning"
    else:
        status = "ok"
    personal = db.scalar(select(Budget).where(Budget.scope == "user", Budget.key == person.id)) is not None
    dept_cap = float(limits["department"])
    dept = None
    if dept_cap > 0:
        dept_spent = spend(select(func.sum(UsageEvent.cost_usd)).where(UsageEvent.user_id.in_(select(User.id).where(User.department == person.department))))
        dept = {"name": person.department, "cap_usd": dept_cap, "spent_usd": round(dept_spent, 4), "remaining_usd": round(max(dept_cap - dept_spent, 0.0), 4)}
    return {
        "period": month_start.strftime("%Y-%m"),
        "monthly_cap_usd": cap,
        "cap_source": "personal" if personal else "default",
        "spent_month_usd": round(spent, 6),
        "remaining_usd": round(remaining, 6) if remaining is not None else None,
        "used_pct": used_pct,
        "forecast_month_usd": round(forecast, 4),
        "days_left": max((next_month - now).days, 0),
        "daily_allowance_usd": round(remaining / max((next_month - now).days, 1), 4) if remaining is not None else None,
        "status": status,
        "department": dept,
    }


def my_work(db: Session, person: User, days: int = 30) -> dict:
    now = datetime.now(UTC)
    since = now - timedelta(days=days)
    events = db.scalars(select(UsageEvent).where(UsageEvent.user_id == person.id, UsageEvent.created_at >= since).order_by(UsageEvent.created_at)).all()

    # ---- hours: one session clock, sliced three ways ----
    by_feature_hours = session_hours(events).get(person.id, {})
    nb_hours = session_hours(events, key=lambda e: f"nb:{e.resource}" if e.feature == "notebook" and e.resource else e.feature).get(person.id, {})
    bp_hours = session_hours(events, key=lambda e: f"bp:{e.blueprint_id}" if e.blueprint_id else e.feature).get(person.id, {})
    sessions = 0
    last: datetime | None = None
    for e in events:
        at = _aware(e.created_at)
        if last is None or at - last > timedelta(minutes=30):
            sessions += 1
        last = at

    # ---- per feature ----
    feats: dict[str, dict] = {}
    for e in events:
        f = feats.setdefault(e.feature, {"feature": e.feature, "label": FEATURE_LABELS_ALL.get(e.feature, e.feature.title()), "hours": 0.0, "cost_usd": 0.0, "requests": 0, "tokens": 0})
        f["cost_usd"] += e.cost_usd
        f["requests"] += 1
        f["tokens"] += e.tokens_in + e.tokens_out
    for feature, h in by_feature_hours.items():
        feats.setdefault(feature, {"feature": feature, "label": FEATURE_LABELS_ALL.get(feature, feature.title()), "hours": 0.0, "cost_usd": 0.0, "requests": 0, "tokens": 0})["hours"] = h
    feature_rows = sorted(({**f, "hours": round(f["hours"], 2), "cost_usd": round(f["cost_usd"], 6)} for f in feats.values()), key=lambda r: -r["hours"])

    # ---- per day ----
    by_day: dict[str, dict] = {}
    for i in range(days):
        d = (since + timedelta(days=i + 1)).date().isoformat()
        by_day[d] = {"day": d, "cost_usd": 0.0, "requests": 0, "tokens": 0}
    for e in events:
        d = _aware(e.created_at).date().isoformat()
        row = by_day.setdefault(d, {"day": d, "cost_usd": 0.0, "requests": 0, "tokens": 0})
        row["cost_usd"] += e.cost_usd
        row["requests"] += 1
        row["tokens"] += e.tokens_in + e.tokens_out
    day_rows = [{**r, "cost_usd": round(r["cost_usd"], 6)} for r in sorted(by_day.values(), key=lambda r: r["day"])]

    # ---- notebooks ----
    nbs: dict[str, dict] = {}
    for e in events:
        if e.feature != "notebook" or not e.resource:
            continue
        n = nbs.setdefault(e.resource, {"path": e.resource, "opens": 0, "executions": 0, "errors": 0, "last_used_at": None})
        if e.model.startswith("editor-"):
            n["opens"] += 1
        else:
            n["executions"] += 1
            n["errors"] += 1 if e.status != "ok" else 0
        n["last_used_at"] = _aware(e.created_at).isoformat(timespec="seconds")
    notebook_rows = []
    for path, n in nbs.items():
        title, kind = notebook_title(path, db)
        notebook_rows.append({**n, "title": title, "kind": kind, "hours": round(nb_hours.get(f"nb:{path}", 0.0), 2), "href": f"/build/notebooks?source={path}"})
    notebook_rows.sort(key=lambda r: r["last_used_at"] or "", reverse=True)
    nb_events = [e for e in events if e.feature == "notebook"]
    notebook_totals = {
        "count": len(notebook_rows),
        "hours": round(by_feature_hours.get("notebook", 0.0), 2),
        "executions": sum(1 for e in nb_events if not e.model.startswith("editor-") and e.model != "pip"),
        "model_calls": sum(1 for e in nb_events if e.tokens_in or e.tokens_out),
        "cost_usd": round(sum(e.cost_usd for e in nb_events), 6),
    }

    # ---- blueprints (runs started by this person) ----
    runs = db.scalars(select(Run).where(Run.user_id == person.id, Run.created_at >= since).order_by(Run.created_at.desc())).all()
    bps: dict[str, dict] = {}
    for r in runs:
        b = bps.setdefault(r.blueprint_id, {"blueprint_id": r.blueprint_id, "name": _blueprint_name(r.blueprint_id), "runs": 0, "completed": 0, "failed": 0, "waiting_review": 0, "in_progress": 0, "cost_usd": 0.0, "tokens": 0, "last_run_at": None, "last_run_id": None})
        b["runs"] += 1
        if r.status == "completed":
            b["completed"] += 1
        elif r.status == "failed":
            b["failed"] += 1
        elif r.status == "waiting_review":
            b["waiting_review"] += 1
        else:
            b["in_progress"] += 1
        b["cost_usd"] += r.cost_usd
        b["tokens"] += r.tokens_in + r.tokens_out
        if b["last_run_at"] is None:
            b["last_run_at"] = _aware(r.created_at).isoformat(timespec="seconds")
            b["last_run_id"] = r.id
    # Blueprint usage outside a run (evals, SDK calls) still counts towards the blueprint's cost.
    for e in events:
        if e.blueprint_id and not e.run_id:
            b = bps.setdefault(e.blueprint_id, {"blueprint_id": e.blueprint_id, "name": _blueprint_name(e.blueprint_id), "runs": 0, "completed": 0, "failed": 0, "waiting_review": 0, "in_progress": 0, "cost_usd": 0.0, "tokens": 0, "last_run_at": None, "last_run_id": None})
            b["cost_usd"] += e.cost_usd
            b["tokens"] += e.tokens_in + e.tokens_out
    blueprint_rows = sorted(({**b, "cost_usd": round(b["cost_usd"], 6), "hours": round(bp_hours.get(f"bp:{b['blueprint_id']}", 0.0), 2), "href": f"/operate/runs/{b['last_run_id']}" if b["last_run_id"] else "/build/agents"} for b in bps.values()), key=lambda r: r["last_run_at"] or "", reverse=True)

    # ---- conversations ----
    conv_cost: dict[str, dict] = defaultdict(lambda: {"cost_usd": 0.0, "requests": 0})
    for e in events:
        if e.conversation_id:
            conv_cost[e.conversation_id]["cost_usd"] += e.cost_usd
            conv_cost[e.conversation_id]["requests"] += 1
    convs = db.scalars(select(Conversation).where(Conversation.user_id == person.id, Conversation.updated_at >= since)).all()
    conv_rows = sorted(
        ({"id": c.id, "title": c.title, "model": c.model, "cost_usd": round(conv_cost[c.id]["cost_usd"], 6), "requests": conv_cost[c.id]["requests"], "updated_at": _aware(c.updated_at).isoformat(timespec="seconds"), "href": "/build/playground"} for c in convs),
        key=lambda r: -r["cost_usd"],
    )

    # ---- models ----
    models: dict[str, dict] = {}
    for e in events:
        if not (e.tokens_in or e.tokens_out or e.cost_usd):
            continue
        m = models.setdefault(e.model, {"model": e.model, "provider": e.provider, "requests": 0, "tokens": 0, "cost_usd": 0.0})
        m["requests"] += 1
        m["tokens"] += e.tokens_in + e.tokens_out
        m["cost_usd"] += e.cost_usd
    model_rows = sorted(({**m, "cost_usd": round(m["cost_usd"], 6)} for m in models.values()), key=lambda r: -r["cost_usd"])

    # ---- outcomes and estimated time saved (same assumptions as Adoption) ----
    answered = select(Message.conversation_id).where(Message.role == "assistant").distinct()
    outcomes = {
        "chat": int(db.scalar(select(func.count()).select_from(Conversation).where(Conversation.user_id == person.id, Conversation.created_at >= since, Conversation.id.in_(answered))) or 0),
        "agent": sum(1 for r in runs if r.status == "completed"),
        "notebook": notebook_totals["executions"],
        "eval": int(db.scalar(select(func.count()).select_from(EvalRun).where(EvalRun.user_id == person.id, EvalRun.status == "completed", EvalRun.created_at >= since)) or 0),
        "knowledge": sum(1 for e in events if e.feature == "knowledge"),
    }
    asm = assumptions(db)
    hours_saved = sum(n * asm.get(f"minutes_saved.{f}", 0.0) / 60 for f, n in outcomes.items())

    # ---- what they own ----
    assets = {
        "knowledge_spaces": int(db.scalar(select(func.count()).select_from(KnowledgeSpace).where(KnowledgeSpace.owner_id == person.id)) or 0),
        "custom_agents": int(db.scalar(select(func.count()).select_from(CustomAgent).where(CustomAgent.user_id == person.id)) or 0),
        "eval_runs": int(db.scalar(select(func.count()).select_from(EvalRun).where(EvalRun.user_id == person.id, EvalRun.created_at >= since)) or 0),
        "showcase_items": int(db.scalar(select(func.count()).select_from(ShowcaseItem).where(ShowcaseItem.owner_id == person.id)) or 0),
    }

    # ---- recent activity, newest first, heartbeats folded away ----
    conv_titles = {c.id: c.title for c in convs}
    nb_titles = {r["path"]: r["title"] for r in notebook_rows}
    recent: list[dict] = []
    for e in reversed(events):
        if e.feature == "notebook" and e.model.startswith("editor-"):
            continue
        if e.feature == "notebook":
            what = f"Ran notebook {nb_titles.get(e.resource or '', '')}".strip() if e.model in ("sandbox",) else ("Installed packages" if e.model == "pip" else f"Notebook model call · {e.model}")
            href = f"/build/notebooks?source={e.resource}" if e.resource else "/build/notebooks"
        elif e.run_id and e.blueprint_id:
            what, href = f"Blueprint run · {_blueprint_name(e.blueprint_id)}", f"/operate/runs/{e.run_id}"
        elif e.conversation_id:
            what, href = f"{FEATURE_LABELS_ALL.get(e.feature, e.feature)} · {conv_titles.get(e.conversation_id, 'conversation')}", "/build/playground"
        else:
            what, href = FEATURE_LABELS_ALL.get(e.feature, e.feature.title()), None
        recent.append({"at": _aware(e.created_at).isoformat(timespec="seconds"), "feature": e.feature, "what": what, "model": e.model, "status": e.status, "cost_usd": round(e.cost_usd, 6), "tokens": e.tokens_in + e.tokens_out, "href": href})
        if len(recent) >= 25:
            break

    total_hours = round(sum(by_feature_hours.values()), 2)
    total_cost = round(sum(e.cost_usd for e in events), 6)
    return {
        "person": {"id": person.id, "name": person.name, "email": person.email, "role": person.role, "department": person.department},
        "days": days,
        "since": since.isoformat(timespec="seconds"),
        "budget": _budget(db, person, now),
        "totals": {
            "cost_usd": total_cost,
            "tokens": sum(e.tokens_in + e.tokens_out for e in events),
            "requests": len(events),
            "errors": sum(1 for e in events if e.status == "error"),
            "blocked": sum(1 for e in events if e.status == "blocked"),
            "hours": total_hours,
            "sessions": sessions,
            "active_days": len({_aware(e.created_at).date() for e in events}),
            "savings_usd": round(sum(e.savings_usd or 0.0 for e in events), 6),
            "outcomes": sum(outcomes.values()),
            "hours_saved": round(hours_saved, 2),
            "notebooks": notebook_totals["count"],
            "blueprints": len(blueprint_rows),
            "runs": len(runs),
            "conversations": len(conv_rows),
        },
        "features": feature_rows,
        "by_day": day_rows,
        "notebooks": notebook_rows,
        "notebook_totals": notebook_totals,
        "blueprints": blueprint_rows,
        "conversations": conv_rows[:10],
        "models": model_rows,
        "outcomes": outcomes,
        "assets": assets,
        "recent": recent,
        "method": "Everything here comes from this person's own ledger rows and records. Hours are ledger sessions (a 30-minute gap starts a new session, plus a 4-minute tail), shared across what was used in each session by event count. Time saved is an estimate from the Adoption assumptions.",
    }
