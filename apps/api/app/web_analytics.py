"""App analytics: page views, visitors, sign-ins and access requests for the web app itself (Operate -> App analytics)."""

from __future__ import annotations

import re
from collections import Counter, defaultdict
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import PageHit, User

SKIP_PREFIXES = ("/api/", "/_next/", "/jupyterlite/")
# Ids in paths become placeholders so one page is one row (runs, docs and the like).
ID_SEGMENT = re.compile(r"/(?:[0-9a-f]{16,}|run_[A-Za-z0-9]+|\d+)(?=/|$)")


def parse_agent(ua: str) -> dict[str, str]:
    u = (ua or "").lower()
    browser = (
        "Edge" if "edg/" in u else "Opera" if "opr/" in u else "Chrome" if "chrome/" in u and "chromium" not in u else
        "Firefox" if "firefox/" in u else "Safari" if "safari/" in u else "Bot" if "bot" in u or "spider" in u or "crawl" in u else "Other"
    )
    os_name = (
        "Windows" if "windows" in u else "iOS" if "iphone" in u or "ipad" in u else "Android" if "android" in u else
        "macOS" if "mac os" in u or "macintosh" in u else "Linux" if "linux" in u else "Other"
    )
    device = "Mobile" if "mobile" in u or "iphone" in u or "android" in u else "Tablet" if "ipad" in u or "tablet" in u else "Desktop"
    return {"browser": browser, "os": os_name, "device": device}


def normalise_path(path: str) -> str:
    p = (path or "/").split("?", 1)[0].split("#", 1)[0][:300] or "/"
    return ID_SEGMENT.sub("/:id", p)


def record_hit(db: Session, *, path: str, referrer: str, user_agent: str, visitor_id: str | None, user_id: str | None, email: str | None) -> bool:
    if any(path.startswith(p) for p in SKIP_PREFIXES):
        return False
    ref = (referrer or "")[:300]
    db.add(PageHit(kind="page", path=normalise_path(path), referrer=ref, visitor_id=(visitor_id or None), user_id=user_id or None, email=email or None, **parse_agent(user_agent)))
    db.commit()
    return True


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def _ref_host(ref: str) -> str:
    m = re.match(r"^https?://([^/]+)", ref or "")
    return m.group(1) if m else ""


def summary(db: Session, days: int, own_host: str = "") -> dict:
    now = datetime.now(UTC)
    since = now - timedelta(days=days)
    hits = db.scalars(select(PageHit).where(PageHit.created_at >= since).order_by(PageHit.created_at)).all()
    users = {u.id: u for u in db.scalars(select(User)).all()}
    pages = [h for h in hits if h.kind == "page"]
    sign_ins = [h for h in hits if h.kind.startswith("sign_in")]

    def visitor(h: PageHit) -> str:
        return h.user_id or h.visitor_id or h.id

    by_day: dict[str, dict] = {}
    for i in range(days):
        d = (since + timedelta(days=i + 1)).date().isoformat()
        by_day[d] = {"day": d, "views": 0, "visitors": set(), "sign_ins": 0}
    for h in hits:
        d = _aware(h.created_at).date().isoformat()
        row = by_day.setdefault(d, {"day": d, "views": 0, "visitors": set(), "sign_ins": 0})
        if h.kind == "page":
            row["views"] += 1
            row["visitors"].add(visitor(h))
        elif h.kind == "sign_in":
            row["sign_ins"] += 1
    day_rows = [{**r, "visitors": len(r["visitors"])} for r in sorted(by_day.values(), key=lambda r: r["day"])]

    page_rows: dict[str, dict] = {}
    for h in pages:
        r = page_rows.setdefault(h.path, {"path": h.path, "views": 0, "visitors": set(), "last_at": None})
        r["views"] += 1
        r["visitors"].add(visitor(h))
        r["last_at"] = _aware(h.created_at).isoformat(timespec="seconds")
    top_pages = sorted(({**r, "visitors": len(r["visitors"])} for r in page_rows.values()), key=lambda r: -r["views"])[:25]

    people: dict[str, dict] = {}
    for h in pages:
        if not h.user_id:
            continue
        u = users.get(h.user_id)
        r = people.setdefault(h.user_id, {"user_id": h.user_id, "name": u.name if u else (h.email or h.user_id), "email": u.email if u else (h.email or ""), "department": u.department if u else "", "views": 0, "days": set(), "pages": set(), "last_at": None})
        r["views"] += 1
        r["days"].add(_aware(h.created_at).date())
        r["pages"].add(h.path)
        r["last_at"] = _aware(h.created_at).isoformat(timespec="seconds")
    top_people = sorted(({**r, "days": len(r["days"]), "pages": len(r["pages"])} for r in people.values()), key=lambda r: -r["views"])[:25]

    hours = [0] * 24
    for h in pages:
        hours[_aware(h.created_at).hour] += 1

    def counted(attr: str) -> list[dict]:
        c = Counter(getattr(h, attr) or "Other" for h in pages)
        return [{"name": k, "views": v} for k, v in c.most_common(8)]

    refs = Counter(host for h in pages if (host := _ref_host(h.referrer)) and host != own_host)
    recent_sign_ins = []
    for h in reversed(sign_ins[-40:]):
        u = users.get(h.user_id or "")
        recent_sign_ins.append({"at": _aware(h.created_at).isoformat(timespec="seconds"), "name": u.name if u else (h.email or ""), "email": h.email or (u.email if u else ""), "provider": h.provider or "", "outcome": {"sign_in": "signed in", "sign_in_pending": "waiting for approval", "sign_in_rejected": "refused", "sign_in_paused": "evaluation paused or ended"}.get(h.kind, h.kind)})

    signed_in_people = {h.user_id for h in sign_ins if h.kind == "sign_in" and h.user_id}
    new_people = sum(1 for u in users.values() if u.created_at and _aware(u.created_at) >= since and (u.provider or "") not in ("", "dev"))
    pending = [u for u in users.values() if (u.status or "approved") == "pending"]
    weekly: dict[str, set] = defaultdict(set)
    for h in pages:
        at = _aware(h.created_at)
        weekly[(at - timedelta(days=at.weekday())).date().isoformat()].add(visitor(h))

    return {
        "days": days,
        "totals": {
            "views": len(pages),
            "visitors": len({visitor(h) for h in pages}),
            "signed_in_visitors": len({h.user_id for h in pages if h.user_id}),
            "anonymous_visitors": len({h.visitor_id for h in pages if not h.user_id and h.visitor_id}),
            "sign_ins": sum(1 for h in sign_ins if h.kind == "sign_in"),
            "people_signed_in": len(signed_in_people),
            "blocked_sign_ins": sum(1 for h in sign_ins if h.kind != "sign_in"),
            "new_people": new_people,
            "pending_approvals": len(pending),
            "views_per_visitor": round(len(pages) / max(len({visitor(h) for h in pages}), 1), 1),
        },
        "by_day": day_rows,
        "weekly_visitors": [{"week": w, "visitors": len(v)} for w, v in sorted(weekly.items())],
        "by_hour": [{"hour": i, "views": n} for i, n in enumerate(hours)],
        "top_pages": top_pages,
        "top_people": top_people,
        "browsers": counted("browser"),
        "systems": counted("os"),
        "devices": counted("device"),
        "referrers": [{"name": k, "views": v} for k, v in refs.most_common(8)],
        "recent_sign_ins": recent_sign_ins,
        "method": "Every page the web app renders sends one hit (path, time, browser and, when signed in, who). Visitors are signed-in people plus anonymous browsers counted by a first-party cookie. Times are UTC.",
    }
