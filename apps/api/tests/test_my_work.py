"""My Work: one person's notebooks, blueprints, hours, cost and remaining budget, from their own ledger rows only."""

from datetime import UTC, datetime, timedelta

from app import db as dbmod
from app.models import Run, UsageEvent

PERSON = {
    "X-Internal-Key": "test-key",
    "X-User-Id": "mw-1",
    "X-User-Email": "mw1@playground.local",
    "X-User-Name": "Meera Work",
    "X-User-Role": "explorer",
    "X-User-Department": "Claims",
}
OTHER = {**PERSON, "X-User-Id": "mw-2", "X-User-Email": "mw2@playground.local", "X-User-Name": "Other Person"}
NB = "/v1/notebooks/gallery/hello-playground.ipynb"


def _seed() -> None:
    now = datetime.now(UTC)
    with dbmod.SessionLocal() as db:
        t = now - timedelta(hours=2)
        db.add(Run(id="mwrun1", blueprint_id="doc-reconciliation", user_id="mw-1", status="completed", source="manual", cost_usd=0.02, tokens_in=900, tokens_out=300, created_at=t))
        db.add(Run(id="mwrun2", blueprint_id="doc-reconciliation", user_id="mw-1", status="failed", source="manual", cost_usd=0.01, created_at=t + timedelta(minutes=5)))
        db.add(UsageEvent(user_id="mw-1", feature="agent", model="claude-haiku-4-5", provider="anthropic", tokens_in=900, tokens_out=300, cost_usd=0.02, run_id="mwrun1", blueprint_id="doc-reconciliation", created_at=t))
        db.add(UsageEvent(user_id="mw-1", feature="notebook", model="sandbox", provider="local", resource=NB, created_at=t + timedelta(minutes=10)))
        db.add(UsageEvent(user_id="mw-1", feature="chat", model="claude-sonnet-5", provider="anthropic", tokens_in=500, tokens_out=200, cost_usd=0.5, created_at=t + timedelta(minutes=12)))
        # Someone else's spend must never show up.
        db.add(UsageEvent(user_id="mw-2", feature="chat", model="claude-sonnet-5", provider="anthropic", tokens_in=500, tokens_out=200, cost_usd=9.0, created_at=t))
        db.commit()


def test_my_work_is_personal_and_complete(client):
    client.get("/v1/me/work", headers=OTHER)  # creates the second person
    assert client.post("/v1/notebooks/heartbeat", json={"path": NB, "mode": "browser"}, headers=PERSON).status_code == 202
    _seed()
    r = client.get("/v1/me/work?days=30", headers=PERSON)
    assert r.status_code == 200
    body = r.json()
    assert body["person"]["id"] == "mw-1"
    assert body["totals"]["cost_usd"] == 0.52  # 0.02 agent + 0.5 chat, nothing from mw-2
    assert body["totals"]["hours"] > 0

    nb = body["notebooks"][0]
    assert nb["path"] == NB and nb["kind"] == "gallery" and nb["title"]
    assert nb["opens"] == 1 and nb["executions"] == 1
    assert nb["href"].startswith("/build/notebooks?source=")

    bp = body["blueprints"][0]
    assert bp["blueprint_id"] == "doc-reconciliation"
    assert (bp["runs"], bp["completed"], bp["failed"]) == (2, 1, 1)
    assert bp["cost_usd"] == 0.03

    budget = body["budget"]
    assert budget["monthly_cap_usd"] > 0
    assert budget["spent_month_usd"] == 0.52
    assert round(budget["remaining_usd"], 6) == round(budget["monthly_cap_usd"] - 0.52, 6)
    assert budget["status"] in ("ok", "warning", "critical", "exhausted")
    assert any(f["feature"] == "notebook" for f in body["features"])
    assert body["recent"] and body["recent"][0]["at"] >= body["recent"][-1]["at"]


def test_only_leaders_can_view_someone_else(client, headers):
    assert client.get("/v1/me/work?user_id=mw-1", headers=OTHER).status_code == 403
    r = client.get("/v1/me/work?user_id=mw-1", headers=headers)  # admin
    assert r.status_code == 200 and r.json()["person"]["id"] == "mw-1"
    assert client.get("/v1/me/work?user_id=nobody", headers=headers).status_code == 404
    people = client.get("/v1/me/people", headers=OTHER).json()["people"]
    assert [p["id"] for p in people] == ["mw-2"]
