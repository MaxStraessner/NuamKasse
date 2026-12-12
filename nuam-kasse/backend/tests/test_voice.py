import json

import httpx
import pytest
from pydantic import SecretStr

from app.api.v1.endpoints import voice
from app.models.category import CategoryType
from app.models.expense import Expense
from app.models.user import UserRole
from app.services import voice_service
from conftest import create_test_user
from test_expenses import create_cash_period, create_category, login

AUDIO = b"\x10\x00" * 8000
HEADERS = {"Content-Type": "application/octet-stream"}


@pytest.fixture
def setup_voice(client, db_session, settings, monkeypatch):
    voice._requests.clear()
    settings.openai_api_key = SecretStr("fake")
    owner = create_test_user(db_session, username="admin", role=UserRole.admin)
    member = create_test_user(db_session, username="member")
    parent = create_category(db_session, name="Geld", category_type=CategoryType.income)
    salary = create_category(db_session, name="Gehalt", parent_category_id=parent.id)
    salary.name_thai = "เงินเดือน"
    create_category(db_session, name="Unsichtbar", is_active=False)
    create_category(db_session, name="Fremd", user_id=member.id)
    period = create_cash_period(db_session, created_by_user_id=owner.id)
    login(client, "member")
    return f"/api/v1/voice/draft?period_id={period.id}", salary.id, period.id


def mock_ai(monkeypatch, extraction, speech="เงินเดือนห้าพันบาท"):
    calls = []

    async def post(self, url, **kwargs):
        calls.append(url)
        if url == "audio/transcriptions":
            assert kwargs["files"]["file"][1].startswith(b"RIFF")
            data = {"text": speech}
        else:
            assert url == "chat/completions"
            assert kwargs["json"]["store"] is False
            prompt = json.loads(kwargs["json"]["messages"][1]["content"])
            assert prompt == {"choices": [[1, "Geld > Gehalt / เงินเดือน", "income"]], "transcript": speech}
            data = {"choices": [{"message": {"content": json.dumps(extraction)}}]}
        return httpx.Response(200, json=data, request=httpx.Request("POST", "https://example.com"))

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    return calls


def test_draft_never_writes_and_confirmation_checks_context(client, db_session, setup_voice, monkeypatch):
    url, salary_id, period_id = setup_voice
    calls = mock_ai(monkeypatch, {"choice": 1, "amount": "5000"})
    result = client.post(url, content=AUDIO, headers=HEADERS)
    assert result.status_code == 200
    assert result.headers["cache-control"] == "no-store"
    assert result.json() == {
        "category_id": salary_id, "amount": "5000.00", "transaction_type": "income",
        "transcript": "เงินเดือนห้าพันบาท",
    }
    assert len(calls) == 2
    assert db_session.query(Expense).count() == 0
    payload = {"category_id": salary_id, "amount": "5000.00",
               "expected_type": "income", "expected_period_id": period_id}
    for change in ({"expected_period_id": 999}, {"expected_type": "expense"}):
        assert client.post("/api/v1/expenses", json=payload | change).status_code == 409
    assert db_session.query(Expense).count() == 0
    saved = client.post("/api/v1/expenses", json=payload)
    assert saved.status_code == 201
    assert saved.json()["summary"]["remaining_amount"] == "25000.00"


@pytest.mark.parametrize("index,amount", [(0, ""), (2, "30"), (1, "-4"), (1, "0"), (1, "3.555"), (1, "NaN")])
def test_bad_proposals_are_rejected(client, setup_voice, monkeypatch, index, amount):
    mock_ai(monkeypatch, {"choice": index, "amount": amount}, "Gehalt")
    assert client.post(setup_voice[0], content=AUDIO, headers=HEADERS).status_code == 422


def test_voice_guards_before_paid_calls(client, setup_voice, settings, monkeypatch):
    url = setup_voice[0]
    calls = mock_ai(monkeypatch, {})
    assert client.post(url, content=AUDIO).status_code == 415
    assert client.post(url, headers=HEADERS, content=b"").status_code == 422
    assert client.post(url, headers=HEADERS, content=b"x" * (voice_service.MAX_BYTES + 1)).status_code == 413
    assert client.post(url + "9", headers=HEADERS, content=AUDIO).status_code == 409
    assert client.post(url, headers=HEADERS | {"X-Cashbook-ID": "999"}, content=AUDIO).status_code == 403
    settings.openai_api_key = SecretStr("")
    assert client.post(url, headers=HEADERS, content=AUDIO).status_code == 503
    client.cookies.clear()
    assert client.post(url, headers=HEADERS, content=AUDIO).status_code == 401
    assert not calls


def test_failures_sanitized_and_rate_limited(client, setup_voice, monkeypatch):
    async def unavailable(*args, **kwargs):
        raise httpx.ReadTimeout("private provider details")

    monkeypatch.setattr(httpx.AsyncClient, "post", unavailable)
    for _ in range(10):
        result = client.post(setup_voice[0], headers=HEADERS, content=AUDIO)
        assert result.status_code == 503
        assert "private" not in result.text
    assert client.post(setup_voice[0], headers=HEADERS, content=AUDIO).status_code == 429
