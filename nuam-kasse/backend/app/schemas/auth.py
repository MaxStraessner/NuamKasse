from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool

from app.schemas.user import UserRead
from app.models.cashbook import CashbookRole


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=1, max_length=128)
    new_password_confirmation: str = Field(min_length=1, max_length=128)


class CategoryNameVisibility(BaseModel):
    german: bool = True
    thai: bool = True


class CategoryNameVisibilityUpdate(BaseModel):
    account_id: int = Field(gt=0, strict=True)
    language: Literal["german", "thai"]
    visible: StrictBool

    model_config = ConfigDict(extra="forbid")


class AuthUserResponse(UserRead):
    cashbook_id: int | None = None
    cashbook_name: str | None = None
    cashbook_role: CashbookRole | None = None
    category_name_visibility: CategoryNameVisibility = Field(default_factory=CategoryNameVisibility)
