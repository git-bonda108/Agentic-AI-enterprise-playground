"""Evaluation controls: pause, end date, evaluation mode and revoking access. Admins are never locked out."""

import pytest

from app import trial

INTERNAL = {"X-Internal-Key": "test-key"}
SME = {**INTERNAL, "X-User-Id": "sme-1", "X-User-Email": "sme1@wns.com", "X-User-Name": "Sme One", "X-User-Role": "builder", "X-User-Department": "WNS"}


@pytest.fixture(autouse=True)
def _reset(client, headers):
    yield
    client.put("/v1/admin/trial", json={"paused": False, "ends_at": "", "evaluation_mode": False, "pause_message": ""}, headers=headers)
    trial.reset_cache()


def test_pause_blocks_everyone_but_admins(client, headers):
    assert client.get("/v1/me/work", headers=SME).status_code == 200
    r = client.put("/v1/admin/trial", json={"paused": True, "pause_message": "Paused while we finalise the agreement.", "contact": "bonda.career@gmail.com"}, headers=headers)
    assert r.status_code == 200 and r.json()["blocked"] is True and r.json()["reason"] == "paused"
    blocked = client.get("/v1/me/work", headers=SME)
    assert blocked.status_code == 403 and "finalise the agreement" in blocked.json()["detail"] and "bonda.career@gmail.com" in blocked.json()["detail"]
    assert client.get("/v1/me/work", headers=headers).status_code == 200  # the admin still gets in
    me = client.get("/v1/access/me", headers=SME).json()
    assert me["blocked"] == "paused" and me["status"] == "approved"
    # Sign-in is refused with the reason, and the person's approval is untouched.
    s = client.post("/v1/access/sign-in", json={"id": "x", "email": "sme1@wns.com", "provider": "google", "role": "builder"}, headers=INTERNAL).json()
    assert s["status"] == "paused"
    assert client.put("/v1/admin/trial", json={"paused": False}, headers=headers).json()["blocked"] is False
    assert client.get("/v1/me/work", headers=SME).status_code == 200


def test_end_date(client, headers):
    st = client.put("/v1/admin/trial", json={"ends_at": "2020-01-31"}, headers=headers).json()
    assert st["ended"] is True and st["reason"] == "ended"
    assert "ended on 2020-01-31" in client.get("/v1/me/work", headers=SME).json()["detail"]
    st = client.put("/v1/admin/trial", json={"ends_at": "2999-12-31"}, headers=headers).json()
    assert st["ended"] is False and st["days_left"] > 0
    assert client.get("/v1/trial", headers=INTERNAL).json()["ends_at"] == "2999-12-31"
    assert client.put("/v1/admin/trial", json={"ends_at": "31/12/2999"}, headers=headers).status_code == 422


def test_evaluation_mode_blocks_downloads_not_viewing(client, headers):
    client.put("/v1/admin/trial", json={"evaluation_mode": True}, headers=headers)
    assert client.get("/v1/blueprints/doc-reconciliation/flavor/langgraph/download", headers=SME).status_code == 403
    assert client.get("/v1/lowcode/doc-reconciliation/n8n?download=1", headers=SME).status_code == 403
    assert client.get("/v1/clouds/guide?blueprint=doc-reconciliation&cloud=foundry&download=1", headers=SME).status_code == 403
    # Viewing still works, and admins can download.
    assert client.get("/v1/lowcode/doc-reconciliation/n8n", headers=SME).status_code == 200
    assert client.get("/v1/blueprints/doc-reconciliation/flavor/langgraph", headers=SME).status_code == 200
    assert client.get("/v1/blueprints/doc-reconciliation/flavor/langgraph/download", headers=headers).status_code == 200


def test_trial_controls_are_admin_only(client):
    assert client.put("/v1/admin/trial", json={"paused": True}, headers=SME).status_code == 403
    assert client.post("/v1/access/revoke-all", headers=SME).status_code == 403


def test_revoke_one_and_everyone(client, headers):
    other = {**SME, "X-User-Id": "sme-2", "X-User-Email": "sme2@wns.com"}
    assert client.get("/v1/me/work", headers=other).status_code == 200
    r = client.post("/v1/access/people/sme-2/revoke", headers=headers)
    assert r.status_code == 200 and r.json()["person"]["status"] == "revoked"
    assert "removed" in client.get("/v1/me/work", headers=other).json()["detail"]
    assert client.post("/v1/access/sign-in", json={"id": "x", "email": "sme2@wns.com", "provider": "google", "role": "builder"}, headers=INTERNAL).json()["status"] == "revoked"
    assert client.post("/v1/access/people/u1/revoke", headers=headers).status_code == 400  # not yourself
    # Restore through the normal approval.
    assert client.post("/v1/access/requests/sme-2", json={"approve": True}, headers=headers).json()["person"]["status"] == "approved"
    n = client.post("/v1/access/revoke-all", headers=headers).json()["revoked"]
    assert n >= 2
    assert client.get("/v1/me/work", headers=headers).status_code == 200  # admins untouched
    assert client.get("/v1/me/work", headers=other).status_code == 403
    # Put everyone back so later tests in the session are unaffected.
    from app import db as dbmod
    from app.models import User

    with dbmod.SessionLocal() as db:
        for u in db.query(User).filter(User.status == "revoked").all():
            u.status = "approved"
        db.commit()
