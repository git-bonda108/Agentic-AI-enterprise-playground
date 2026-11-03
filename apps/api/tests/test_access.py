"""Sign-in approvals and app analytics."""

from app.access import make_token, read_token
from app.config import settings

INTERNAL = {"X-Internal-Key": "test-key"}


def _sign_in(client, email, provider="google", role="explorer", **extra):
    body = {"id": "random-uuid-" + email, "email": email, "name": email.split("@")[0].title(), "provider": provider, "role": role, "department": email.split("@")[1], "user_agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36", **extra}
    return client.post("/v1/access/sign-in", json=body, headers=INTERNAL)


def test_sign_in_requires_the_internal_key(client):
    assert client.post("/v1/access/sign-in", json={"id": "x", "email": "a@b.c", "provider": "google"}).status_code == 401


def test_new_sso_person_waits_for_approval_and_keeps_one_id(client, headers, monkeypatch):
    monkeypatch.setattr(settings, "approval_required", True)
    monkeypatch.setattr(settings, "approval_email", "approver@example.com")
    first = _sign_in(client, "new.person@wns.com").json()
    assert first["status"] == "pending" and first["created"] is True
    again = _sign_in(client, "New.Person@wns.com").json()  # a fresh random id and different case: still the same person
    assert again["id"] == first["id"] and again["status"] == "pending" and again["created"] is False

    # The pending person cannot use the API even with a session-shaped request.
    pending_headers = {**INTERNAL, "X-User-Id": first["id"], "X-User-Email": "new.person@wns.com"}
    assert client.get("/v1/me/work", headers=pending_headers).status_code == 403

    # The admin sees the request, in the bell and under access requests.
    reqs = client.get("/v1/access/requests", headers=headers).json()
    assert any(p["id"] == first["id"] for p in reqs["pending"])
    assert any(a["kind"] == "access" and a["key"] == first["id"] for a in client.get("/v1/alerts", headers=headers).json()["alerts"])

    # The e-mailed link approves.
    token = make_token(first["id"])
    assert client.get(f"/v1/access/review?token={token}", headers=INTERNAL).json()["person"]["status"] == "pending"
    decided = client.post("/v1/access/review", json={"token": token, "approve": True, "role": "builder"}, headers=INTERNAL).json()["person"]
    assert decided["status"] == "approved" and decided["role"] == "builder"
    assert _sign_in(client, "new.person@wns.com").json()["status"] == "approved"
    assert client.get("/v1/me/work", headers=pending_headers).status_code == 200


def test_auto_approved_and_admin_reject(client, headers, monkeypatch):
    monkeypatch.setattr(settings, "approval_required", True)
    monkeypatch.setattr(settings, "approval_email", "boss@example.com")
    monkeypatch.setattr(settings, "approval_auto", "@trusted.com")
    assert _sign_in(client, "boss@example.com").json()["status"] == "approved"
    assert _sign_in(client, "someone@trusted.com").json()["status"] == "approved"
    assert _sign_in(client, "admin.person@else.com", role="admin").json()["status"] == "approved"
    p = _sign_in(client, "stranger@else.com").json()
    assert p["status"] == "pending"
    r = client.post(f"/v1/access/requests/{p['id']}", json={"approve": False}, headers=headers)
    assert r.status_code == 200 and r.json()["person"]["status"] == "rejected"
    assert _sign_in(client, "stranger@else.com").json()["status"] == "rejected"


def test_approvals_off_lets_everyone_in(client, monkeypatch):
    monkeypatch.setattr(settings, "approval_required", False)
    assert _sign_in(client, "open.door@example.com").json()["status"] == "approved"


def test_tokens_are_signed_and_expire():
    from datetime import UTC, datetime, timedelta

    t = make_token("abc")
    assert read_token(t) == "abc"
    assert read_token(t[:-2] + "00") is None
    assert read_token(make_token("abc", now=datetime.now(UTC) - timedelta(days=30))) is None
    assert read_token("garbage") is None


def test_hits_feed_app_analytics(client, headers):
    for path in ("/home", "/home", "/operate/runs/0123456789abcdef0123", "/_next/static/x.js"):
        client.post("/v1/analytics/hit", json={"path": path, "user_agent": "Mozilla/5.0 (iPhone) Mobile Safari/604.1", "visitor_id": "v-anon"}, headers=INTERNAL)
    client.post("/v1/analytics/hit", json={"path": "/home/my-work", "user_id": "u1", "email": "satya@playground.local"}, headers=INTERNAL)
    s = client.get("/v1/analytics/summary?days=7", headers=headers).json()
    paths = {p["path"]: p for p in s["top_pages"]}
    assert paths["/home"]["views"] >= 2 and "/operate/runs/:id" in paths and not any(p.startswith("/_next") for p in paths)
    assert s["totals"]["views"] >= 4 and s["totals"]["visitors"] >= 2
    assert any(d["name"] == "Mobile" for d in s["devices"])
    assert any(p["user_id"] == "u1" for p in s["top_people"])


def test_analytics_is_for_leaders(client):
    explorer = {**INTERNAL, "X-User-Id": "an-explorer", "X-User-Email": "an-explorer@playground.local", "X-User-Role": "explorer"}
    assert client.get("/v1/analytics/summary", headers=explorer).status_code == 403


def test_request_mail_goes_to_the_approver_with_a_working_link(client, monkeypatch):
    import app.access as access

    sent = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=None):
            sent.append({"host": host, "port": port})

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def starttls(self):
            pass

        def login(self, user, password):
            sent[-1]["login"] = user

        def send_message(self, msg):
            sent[-1]["msg"] = msg

    class Inline:
        def __init__(self, target, args, daemon):
            self.target, self.args = target, args

        def start(self):
            self.target(*self.args)

    monkeypatch.setattr(access.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(access.threading, "Thread", Inline)
    for k, v in {"approval_required": True, "approval_email": "bonda.career@gmail.com", "smtp_host": "smtp.gmail.com", "smtp_user": "sender@gmail.com", "smtp_password": "app-pass", "public_url": "https://web.example"}.items():
        monkeypatch.setattr(settings, k, v)
    r = _sign_in(client, "mail.test@wns.com").json()
    assert r["status"] == "pending" and r["request_mailed"] is True
    msg = sent[0]["msg"]
    assert sent[0]["host"] == "smtp.gmail.com" and sent[0]["login"] == "sender@gmail.com"
    assert msg["To"] == "bonda.career@gmail.com" and "mail.test@wns.com" in msg["Subject"]
    body = msg.get_body(("plain",)).get_content()
    token = body.split("/access/review?token=")[1].split()[0]
    assert "https://web.example/access/review?token=" in body and read_token(token) == r["id"]
    # A second attempt soon after does not mail again.
    assert _sign_in(client, "mail.test@wns.com").json()["request_mailed"] is False
