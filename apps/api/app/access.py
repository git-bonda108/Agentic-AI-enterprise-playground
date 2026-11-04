"""Sign-in approvals: who may use the playground, the e-mail an administrator gets, and the signed links that decide.

Flow: the web app calls sign_in() from its Auth.js signIn callback, before any session exists. A known approved person
goes straight in. A new single sign-on account, when approvals are required, is stored as "pending", an access request is
e-mailed to the approvers (PLAYGROUND_APPROVAL_EMAIL) and the sign-in is refused with a friendly message until someone
approves it from the e-mail link, the bell, or Admin -> Users. Every attempt is also a hit for App analytics.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import smtplib
import threading
import time
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from html import escape

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Alert, PageHit, User, new_id

log = logging.getLogger("playground.access")

TOKEN_TTL = timedelta(days=14)
RESEND_AFTER = timedelta(hours=12)


def _list(value: str) -> list[str]:
    return [v.strip().lower() for v in (value or "").split(",") if v.strip()]


def approvers() -> list[str]:
    return _list(settings.approval_email)


def auto_approved(email: str) -> bool:
    e = (email or "").lower()
    rules = _list(settings.approval_auto) + approvers()
    return any(e == r or (r.startswith("@") and e.endswith(r)) for r in rules)


# ---------------------------------------------------------------- signed links ----------------------------------------------------------------

def _sign(payload: str) -> str:
    return hmac.new(settings.internal_key.encode(), payload.encode(), hashlib.sha256).hexdigest()[:32]


def make_token(user_id: str, now: datetime | None = None) -> str:
    exp = int(((now or datetime.now(UTC)) + TOKEN_TTL).timestamp())
    payload = f"{user_id}.{exp}"
    return base64.urlsafe_b64encode(payload.encode()).decode().rstrip("=") + "." + _sign(payload)


def read_token(token: str) -> str | None:
    """The user id a link was issued for, or None when it is forged or expired."""
    try:
        body, sig = token.rsplit(".", 1)
        payload = base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)).decode()
        user_id, exp = payload.rsplit(".", 1)
    except (ValueError, UnicodeDecodeError):
        return None
    if not hmac.compare_digest(sig, _sign(payload)) or int(exp) < time.time():
        return None
    return user_id


# ---------------------------------------------------------------- e-mail ----------------------------------------------------------------

def mail_configured() -> bool:
    return bool(settings.smtp_host and (settings.smtp_from or settings.smtp_user))


def _send(to: list[str], subject: str, text: str, html: str) -> None:
    msg = EmailMessage()
    msg["From"] = settings.smtp_from or settings.smtp_user
    msg["To"] = ", ".join(to)
    msg["Subject"] = subject
    msg.set_content(text)
    msg.add_alternative(html, subtype="html")
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as smtp:
            smtp.starttls()
            if settings.smtp_user:
                smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(msg)
        log.info("mail sent to %s: %s", to, subject)
    except Exception:  # noqa: BLE001  (mail must never break a sign-in)
        log.exception("mail to %s failed: %s", to, subject)


def send_mail(to: list[str], subject: str, text: str, html: str) -> bool:
    """Send in the background so sign-in never waits on SMTP. Returns False when mail is not configured."""
    if not to or not mail_configured():
        log.warning("mail not sent (SMTP not configured or no recipient): %s", subject)
        return False
    threading.Thread(target=_send, args=(to, subject, text, html), daemon=True).start()
    return True


def _button(href: str, label: str, color: str) -> str:
    return f'<a href="{escape(href)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:{color};color:#fff;text-decoration:none;font-weight:600;margin-right:8px">{escape(label)}</a>'


def request_mail(user: User) -> tuple[str, str, str]:
    link = f"{settings.public_url.rstrip('/')}/access/review?token={make_token(user.id)}"
    subject = f"Access request: {user.name} ({user.email}) wants to use the {settings.app_name}"
    text = (
        f"{user.name} <{user.email}> signed in with {user.provider or 'single sign-on'} and is waiting for access.\n\n"
        f"Department (from the e-mail domain): {user.department}\nRole on approval: {user.role}\n\n"
        f"Approve or reject: {link}\n\nThe link works for 14 days. You can also decide under Admin -> Users."
    )
    html = f"""<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;color:#111">
  <p style="font-size:13px;color:#f04e30;font-weight:600;letter-spacing:.06em;text-transform:uppercase">Access request</p>
  <h2 style="margin:0 0 8px">{escape(user.name)} wants to use the {escape(settings.app_name)}</h2>
  <table style="font-size:14px;border-collapse:collapse;margin:12px 0">
    <tr><td style="color:#666;padding:2px 12px 2px 0">E-mail</td><td>{escape(user.email)}</td></tr>
    <tr><td style="color:#666;padding:2px 12px 2px 0">Signed in with</td><td>{escape(user.provider or 'single sign-on')}</td></tr>
    <tr><td style="color:#666;padding:2px 12px 2px 0">Department</td><td>{escape(user.department)}</td></tr>
    <tr><td style="color:#666;padding:2px 12px 2px 0">Role on approval</td><td>{escape(user.role)}</td></tr>
  </table>
  <p>{_button(link, "Review and approve", "#f04e30")}</p>
  <p style="font-size:12px;color:#666">The link opens a page where you approve or reject. It works for 14 days. You can also decide under Admin &rarr; Users.</p>
</div>"""
    return subject, text, html


def decision_mail(user: User) -> tuple[str, str, str]:
    url = settings.public_url.rstrip("/")
    if user.status == "approved":
        subject = f"You now have access to the {settings.app_name}"
        text = f"Hi {user.name},\n\nYour access was approved. Sign in at {url}/login with the same account.\n"
        html = f'<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px"><h2>Welcome, {escape(user.name.split(" ")[0])}</h2><p>Your access to the {escape(settings.app_name)} was approved.</p><p>{_button(url + "/login", "Sign in", "#f04e30")}</p></div>'
    else:
        subject = f"Your access request for the {settings.app_name}"
        text = f"Hi {user.name},\n\nYour access request was not approved. Reply to your administrator if you think this is a mistake.\n"
        html = f'<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px"><p>Hi {escape(user.name)},</p><p>Your access request for the {escape(settings.app_name)} was not approved. Contact your administrator if you think this is a mistake.</p></div>'
    return subject, text, html


# ---------------------------------------------------------------- sign-in and decisions ----------------------------------------------------------------

def sign_in(db: Session, *, user_id: str, email: str, name: str, provider: str, role: str, department: str, hit: dict) -> dict:
    """Decide whether this sign-in may continue. Returns the canonical identity the session must carry."""
    email = email.strip().lower() if provider != "dev" else email.strip()
    now = datetime.now(UTC)
    user = db.scalar(select(User).where(func.lower(User.email) == email.lower()))
    if user is None and provider == "dev":
        user = db.get(User, user_id)
    created = user is None
    if user is None:
        # Single sign-on hands Auth.js a fresh random id on every sign-in, so people are keyed by e-mail and keep the id
        # created the first time. Seeded pilot accounts keep their fixed ids.
        needs_approval = settings.approval_required and provider != "dev" and role != "admin" and not auto_approved(email)
        user = User(id=user_id if provider == "dev" else f"sso-{new_id()[:20]}", email=email, name=name or email, role=role, department=department,
                    status="pending" if needs_approval else "approved", provider=provider)
        db.add(user)
    elif provider != "dev" and user.provider is None:
        user.provider = provider
    if name and user.name != name and provider != "dev":
        user.name = name

    from app.trial import blocked_for

    trial_block = blocked_for(db, user) if (user.status or "approved") == "approved" else None
    kind = "sign_in_paused" if trial_block else {"approved": "sign_in", "pending": "sign_in_pending"}.get(user.status or "approved", "sign_in_rejected")
    db.add(PageHit(kind=kind, path="/login", user_id=user.id, email=user.email, provider=provider, **hit))

    mailed = False
    if user.status == "pending":
        due = user.approval_requested_at is None or now - (user.approval_requested_at if user.approval_requested_at.tzinfo else user.approval_requested_at.replace(tzinfo=UTC)) > RESEND_AFTER
        if due:
            user.approval_requested_at = now
            db.add(Alert(scope="access", key=user.id, label=f"{user.name} requested access", threshold=0, period=now.strftime("%Y-%m"), spend_usd=0.0, cap_usd=0.0, kind="access", message=f"{user.email} signed in with {provider} and is waiting for approval."))
            db.flush()
            mailed = send_mail(approvers(), *request_mail(user))
    if user.status == "approved" and not trial_block:
        user.last_sign_in_at = now
    db.commit()
    status = trial_block or user.status  # "paused" / "ended" refuse the sign-in without changing the person's approval
    return {"id": user.id, "email": user.email, "name": user.name, "role": user.role, "department": user.department, "status": status, "created": created, "request_mailed": mailed}


def revoke(db: Session, user: User, by: str) -> User:
    """Remove an approved person's access. Their work stays; approving them again restores it."""
    user.status = "revoked"
    user.approval_decided_at = datetime.now(UTC)
    user.approval_decided_by = by
    db.commit()
    return user


def decide(db: Session, user: User, approve: bool, by: str) -> User:
    user.status = "approved" if approve else "rejected"
    user.approval_decided_at = datetime.now(UTC)
    user.approval_decided_by = by
    for alert in db.scalars(select(Alert).where(Alert.kind == "access", Alert.key == user.id, Alert.acknowledged.is_(False))).all():
        alert.acknowledged = True
    db.commit()
    send_mail([user.email], *decision_mail(user))
    return user


def person_payload(u: User) -> dict:
    def iso(dt: datetime | None) -> str | None:
        return (dt if dt.tzinfo else dt.replace(tzinfo=UTC)).isoformat(timespec="seconds") if dt else None

    return {"id": u.id, "name": u.name, "email": u.email, "role": u.role, "department": u.department, "status": u.status or "approved", "provider": u.provider,
            "requested_at": iso(u.approval_requested_at), "decided_at": iso(u.approval_decided_at), "decided_by": u.approval_decided_by,
            "last_sign_in_at": iso(u.last_sign_in_at), "created_at": iso(u.created_at), "has_password": bool(u.password_hash)}


def request_access(db: Session, user: User) -> bool:
    """Raise the bell alert and, when mail is configured, e-mail the approvers. Returns whether a mail went out."""
    now = datetime.now(UTC)
    user.approval_requested_at = now
    db.add(Alert(scope="access", key=user.id, label=f"{user.name} requested access", threshold=0, period=now.strftime("%Y-%m"), spend_usd=0.0, cap_usd=0.0, kind="access", message=f"{user.email} asked for access ({user.provider or 'password'})."))
    db.flush()
    return send_mail(approvers(), *request_mail(user))


def register(db: Session, *, email: str, name: str, password_hash: str, role: str, department: str) -> dict:
    """Request access with e-mail and password. New people wait for approval unless approvals are off or they are
    admins or approvers. Someone claiming an existing account that has no password yet also waits, so a known
    colleague's e-mail cannot be used to walk in."""
    email = email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is not None and user.password_hash:
        return {"status": "exists"}
    trusted = role == "admin" or auto_approved(email) or not settings.approval_required
    if user is None:
        user = User(id=f"pw-{new_id()[:20]}", email=email, name=name or email, role=role, department=department, provider="password", status="approved" if trusted else "pending")
        db.add(user)
    else:
        user.provider = user.provider or "password"
        if name:
            user.name = name
        if not trusted and user.role != "admin":
            user.status = "pending"
    user.password_hash = password_hash
    mailed = request_access(db, user) if user.status == "pending" else False
    db.commit()
    return {"status": user.status, "id": user.id, "request_mailed": mailed}


def reset_sign_in(db: Session, user: User, by: str) -> User:
    """Forgotten password: clear it. The person requests access again and is approved again (admins keep access)."""
    user.password_hash = None
    if user.role != "admin":
        user.status = "pending"
        user.approval_requested_at = None
    user.approval_decided_by = by
    db.commit()
    return user
