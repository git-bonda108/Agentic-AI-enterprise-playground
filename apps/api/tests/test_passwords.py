"""Direct sign-in with e-mail and password, held for approval like single sign-on."""

from app import passwords
from app.config import settings

INTERNAL = {"X-Internal-Key": "test-key"}
GOOD = "Wns-Trial-2026"


def _register(client, email, password=GOOD, role="explorer"):
    return client.post("/v1/access/register", json={"email": email, "name": "Priya Nair", "password": password, "role": role, "department": "wns.com"}, headers=INTERNAL)


def _check(client, email, password=GOOD):
    return client.post("/v1/access/password-check", json={"email": email, "password": password}, headers=INTERNAL)


def test_hashing_round_trip():
    h = passwords.hash_password(GOOD)
    assert h.startswith("pbkdf2_sha256$") and GOOD not in h
    assert passwords.verify_password(GOOD, h) and not passwords.verify_password("wrong", h)
    assert passwords.password_problem("short") and passwords.password_problem("alllowercase1") and passwords.password_problem("NoDigitsHere!")
    assert passwords.password_problem(GOOD) is None


def test_request_access_then_approve_then_sign_in(client, headers, monkeypatch):
    monkeypatch.setattr(settings, "approval_required", True)
    assert _register(client, "weak@wns.com", password="weakpass").status_code == 422
    r = _register(client, "priya.nair@wns.com").json()
    assert r["status"] == "pending"
    assert _register(client, "Priya.Nair@wns.com").json()["status"] == "exists"  # no second account, no password overwrite
    # The password is right, but sign-in is held until approval.
    who = _check(client, "priya.nair@wns.com").json()
    s = client.post("/v1/access/sign-in", json={"id": who["id"], "email": "priya.nair@wns.com", "provider": "password", "role": who["role"]}, headers=INTERNAL).json()
    assert s["status"] == "pending"
    assert any(p["id"] == r["id"] and p["has_password"] for p in client.get("/v1/access/requests", headers=headers).json()["pending"])
    client.post(f"/v1/access/requests/{r['id']}", json={"approve": True, "role": "builder"}, headers=headers)
    s = client.post("/v1/access/sign-in", json={"id": who["id"], "email": "priya.nair@wns.com", "provider": "password", "role": "explorer"}, headers=INTERNAL).json()
    assert s["status"] == "approved" and s["role"] == "builder" and s["id"] == r["id"]


def test_wrong_password_and_lockout(client, monkeypatch):
    monkeypatch.setattr(settings, "approval_required", False)
    assert _register(client, "lock.me@wns.com").json()["status"] == "approved"
    assert _check(client, "lock.me@wns.com", "Wrong-Pass-1").status_code == 401
    assert _check(client, "nobody@wns.com").status_code == 401
    for _ in range(passwords.MAX_FAILURES):
        _check(client, "lock.me@wns.com", "Wrong-Pass-1")
    assert _check(client, "lock.me@wns.com").status_code == 429  # even the right password waits out the lockout
    passwords.clear_failures("lock.me@wns.com")
    assert _check(client, "lock.me@wns.com").status_code == 200


def test_claiming_an_existing_colleague_needs_approval(client, headers, monkeypatch):
    monkeypatch.setattr(settings, "approval_required", True)
    client.get("/v1/me/work", headers={**INTERNAL, "X-User-Id": "known-1", "X-User-Email": "known.person@wns.com", "X-User-Role": "builder"})
    r = _register(client, "known.person@wns.com").json()
    assert r["status"] == "pending" and r["id"] == "known-1"


def test_admin_email_is_trusted_and_reset(client, headers, monkeypatch):
    monkeypatch.setattr(settings, "approval_required", True)
    assert _register(client, "boss.admin@example.com", role="admin").json()["status"] == "approved"
    r = _register(client, "forgetful@wns.com").json()
    client.post(f"/v1/access/requests/{r['id']}", json={"approve": True}, headers=headers)
    p = client.post(f"/v1/access/people/{r['id']}/reset-sign-in", headers=headers).json()["person"]
    assert p["status"] == "pending" and p["has_password"] is False
    assert _check(client, "forgetful@wns.com").status_code == 401
    assert _register(client, "forgetful@wns.com").json()["status"] == "pending"
