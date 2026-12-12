import base64
import io
import json

import httpx
import pytest
from PIL import Image
from pydantic import SecretStr

from app.api.v1.endpoints import drafts
from app.models.category import CategoryType
from app.models.expense import Expense
from app.models.user import UserRole
from app.services.receipt_service import MAX_BYTES
from conftest import create_test_user
from test_expenses import create_cash_period, create_category, login

HEADERS = {"Content-Type": "image/jpeg"}
FIELDS = {
    "document": "purchase", "currency": "THB", "merchant": "ร้านทดสอบ",
    "receipt_date": "2569-07-02", "total": "145.50", "choices": [1],
}


def jpeg():
    buf = io.BytesIO()
    Image.new("RGB", (256, 512), "white").save(buf, "JPEG", comment=b"private metadata")
    return buf.getvalue()


@pytest.fixture
def receipt(client, db_session, settings, monkeypatch):
    drafts._requests.clear()
    settings.openai_api_key = SecretStr("fake")
    owner = create_test_user(db_session, username="admin", role=UserRole.admin)
    member = create_test_user(db_session, username="member")
    parent = create_category(db_session, name="Essen")
    food = create_category(db_session, name="Restaurant", parent_category_id=parent.id)
    food.name_thai = "ร้านอาหาร"
    create_category(db_session, name="Gehalt", category_type=CategoryType.income)
    create_category(db_session, name="Inaktiv", is_active=False)
    create_category(db_session, name="Fremd", user_id=member.id)
    period = create_cash_period(db_session, created_by_user_id=owner.id)
    login(client, "member")
    calls = []
    fields = FIELDS.copy()

    async def post(self, url, **kwargs):
        calls.append(url)
        assert url == "chat/completions"
        body = kwargs["json"]
        assert body["store"] is False
        catalog, photo = body["messages"][1]["content"]
        assert json.loads(catalog["text"]) == {"categories": [[1, "Essen > Restaurant / ร้านอาหาร"]]}
        prefix, encoded = photo["image_url"]["url"].split(",")
        assert prefix == "data:image/jpeg;base64"
        assert b"private metadata" not in base64.b64decode(encoded)
        data = {"choices": [{"message": {"content": json.dumps(fields)}}]}
        return httpx.Response(200, json=data, request=httpx.Request("POST", "https://example.com"))

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    return f"/api/v1/receipt/draft?period_id={period.id}", food.id, fields, calls


def test_photo_proposes_and_only_confirmation_saves(client, db_session, receipt):
    url, food_id, _, calls = receipt
    result = client.post(url, content=jpeg(), headers=HEADERS)
    assert result.status_code == 200 and result.headers["cache-control"] == "no-store"
    assert len(calls) == 1
    draft = result.json()
    assert draft["amount"] == "145.50" and draft["note"] == "ร้านทดสอบ"
    assert draft["category_id"] == food_id and draft["transaction_type"] == "expense"
    assert draft["booking_date"] == "2026-07-02"
    assert db_session.query(Expense).count() == 0
    payload = {key: draft[key] for key in ("amount", "note", "booking_date", "category_id")}
    response = client.post("/api/v1/expenses", json=payload)
    assert response.status_code == 201
    assert response.json()["expense"]["note"] == draft["note"]
    assert response.json()["summary"]["remaining_amount"] == "19854.50"


def test_invalid_or_unauthorized_images_never_reach_provider(client, receipt):
    url, _, _, calls = receipt
    assert client.post(url, content=b"fake", headers=HEADERS).status_code == 422
    assert client.post(url, content=jpeg(), headers={"Content-Type": "image/png"}).status_code == 422
    assert client.post(url, content=b"x" * (MAX_BYTES + 1), headers=HEADERS).status_code == 413
    assert client.post(url, content=jpeg(), headers={"Content-Type": "text/plain"}).status_code == 415
    assert client.post(url + "9", headers=HEADERS, content=jpeg()).status_code == 409
    assert client.post(url, headers=HEADERS | {"X-Cashbook-ID": "999"}, content=jpeg()).status_code == 403
    client.cookies.clear()
    assert client.post(url, content=jpeg(), headers=HEADERS).status_code == 401
    assert not calls


def test_receipt_requires_one_purchase_in_baht(client, receipt, db_session):
    url, _, fields, _ = receipt
    for changes in ({"currency": "other"}, {"document": "multiple"}, {"document": "other"}):
        fields.update(FIELDS | changes)
        assert client.post(url, content=jpeg(), headers=HEADERS).status_code == 422
    assert db_session.query(Expense).count() == 0


def test_uncertain_fields_are_editable_not_guessed(client, receipt):
    url, _, fields, _ = receipt
    for changes in ({"total": "1.555"}, {"total": "-1"}, {"currency": "unknown"}):
        fields.update(FIELDS | changes | {"choices": [999], "receipt_date": "2099-12-01"})
        draft = client.post(url, content=jpeg(), headers=HEADERS).json()
        assert draft["category_id"] is None and not draft["amount"] and not draft["booking_date"]
    fields.update(FIELDS | {"receipt_date": ""})
    draft = client.post(url, content=jpeg(), headers=HEADERS).json()
    assert draft["booking_date"] == draft["latest_date"]
