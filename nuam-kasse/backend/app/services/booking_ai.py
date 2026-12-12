"""Shared expense draft data and structured AI requests. No writes."""
import re
from dataclasses import dataclass
from typing import TypeVar

import httpx
from pydantic import BaseModel

from app.core.money import MoneyError, format_money, parse_money
from app.models.category import Category, CategoryType


@dataclass(frozen=True)
class Choice:
    category_id: int
    path: str
    kind: CategoryType


def booking_choices(categories: list[Category]) -> list[Choice]:
    active = {c.id: c for c in categories if c.is_active}
    parents = {c.parent_category_id for c in active.values()}

    def label(c: Category) -> str:
        return " / ".join(filter(None, (c.name, c.name_thai)))

    choices = []
    for c in active.values():
        if c.id in parents:
            continue
        if c.parent_category_id is None:
            choices.append(Choice(c.id, label(c), c.category_type))
        elif parent := active.get(c.parent_category_id):
            choices.append(Choice(c.id, f"{label(parent)} > {label(c)}", parent.category_type))
    return choices


class BookingDraft(BaseModel):
    category_id: int | None
    transaction_type: CategoryType | None
    suggested_category_ids: list[int]
    amount: str


class ProviderUnavailable(Exception):
    pass


def normalized_amount(value: str) -> str:
    if not value:
        return ""
    if not re.fullmatch(r"[0-9]{1,9}([.,][0-9]{1,2})?", value):
        raise MoneyError("Ungültiges Betragsformat.")
    return format_money(parse_money(value))


def ai_client(api_key: str) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        base_url="https://api.openai.com/v1/",
        headers={"Authorization": f"Bearer {api_key}"},
        timeout=httpx.Timeout(22, connect=5),
    )


Result = TypeVar("Result", bound=BaseModel)


async def extract(
    client: httpx.AsyncClient, instructions: str, content: str | list[dict], schema: type[Result],
) -> Result:
    try:
        result = await client.post(
            "chat/completions",
            json={
                "model": "gpt-5.4-mini",
                "reasoning_effort": "low",
                "store": False,
                "max_completion_tokens": 1024,
                "messages": [
                    {"role": "developer", "content": instructions},
                    {"role": "user", "content": content},
                ],
                "response_format": {"type": "json_schema", "json_schema": {
                    "name": "booking", "strict": True, "schema": schema.model_json_schema(),
                }},
            },
        )
        message = result.raise_for_status().json()["choices"][0]["message"]
        return schema.model_validate_json(message["content"])
    except (httpx.HTTPError, AttributeError, KeyError, IndexError, TypeError, ValueError):
        raise ProviderUnavailable from None
