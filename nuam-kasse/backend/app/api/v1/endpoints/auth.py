from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.api.dependencies.auth import (
    get_current_session_and_user,
    require_authenticated_user,
    require_password_change_completed,
)
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.user import User
from app.models.user_session import UserSession
from app.schemas.auth import (
    AuthUserResponse,
    CategoryNameVisibility,
    CategoryNameVisibilityUpdate,
    ChangePasswordRequest,
    LoginRequest,
)
from app.schemas.user import MessageResponse
from app.services.auth_service import (
    AuthServiceError,
    authenticate_user,
    change_own_password,
    create_session,
    delete_session,
    get_session_by_token,
)
from app.services.cashbook_service import get_cashbook_access

router = APIRouter(prefix="/auth", tags=["auth"])


def _requested_cashbook_id(request: Request) -> int | None:
    value = request.headers.get("X-Cashbook-ID", "")
    return int(value) if value.isdigit() else None


def _category_name_visibility(user: User) -> CategoryNameVisibility:
    return CategoryNameVisibility(
        german=user.show_german_category_names,
        thai=user.show_thai_category_names,
    )


def _auth_user_response(db: Session, user: User, request: Request) -> AuthUserResponse:
    access = get_cashbook_access(db, user, _requested_cashbook_id(request))
    return AuthUserResponse.model_validate(user).model_copy(
        update={
            "cashbook_id": access.cashbook.id if access else None,
            "cashbook_name": access.cashbook.name if access else None,
            "cashbook_role": access.membership.role if access else None,
            "category_name_visibility": _category_name_visibility(user),
        }
    )


def _set_session_cookie(response: Response, token: str, settings: Settings) -> None:
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        max_age=settings.session_ttl_hours * 60 * 60,
        httponly=True,
        secure=settings.session_cookie_secure or settings.is_production,
        samesite=settings.session_cookie_samesite,
        path="/",
    )


def _clear_session_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        samesite=settings.session_cookie_samesite,
        secure=settings.session_cookie_secure or settings.is_production,
        httponly=True,
    )


@router.post("/login", response_model=AuthUserResponse)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthUserResponse:
    try:
        user = authenticate_user(db, payload.username, payload.password)
    except AuthServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
        ) from exc

    token, _ = create_session(db, user, settings)
    _set_session_cookie(response, token, settings)
    return _auth_user_response(db, user, request)


@router.post("/logout", response_model=MessageResponse)
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MessageResponse:
    token = request.cookies.get(settings.session_cookie_name)
    if token:
        delete_session(db, get_session_by_token(db, token))
    _clear_session_cookie(response, settings)
    return MessageResponse(message="Abgemeldet.")


@router.get("/me", response_model=AuthUserResponse)
def read_current_user(
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_authenticated_user),
) -> AuthUserResponse:
    return _auth_user_response(db, user, request)


@router.patch("/me/category-name-visibility", response_model=CategoryNameVisibility)
def update_category_name_visibility(
    payload: CategoryNameVisibilityUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_password_change_completed),
) -> CategoryNameVisibility:
    if payload.account_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Das angemeldete Konto hat sich geändert. Bitte lade die Seite neu.",
        )

    column = User.show_german_category_names if payload.language == "german" else User.show_thai_category_names
    db.execute(update(User).where(User.id == user.id).values({column: payload.visible}))
    db.commit()
    db.refresh(user)
    return _category_name_visibility(user)


@router.post("/change-password", response_model=MessageResponse)
def change_password(
    payload: ChangePasswordRequest,
    db: Session = Depends(get_db),
    session_and_user: tuple[UserSession, User] = Depends(get_current_session_and_user),
) -> MessageResponse:
    current_session, user = session_and_user
    try:
        change_own_password(
            db,
            user,
            current_session=current_session,
            current_password=payload.current_password,
            new_password=payload.new_password,
            new_password_confirmation=payload.new_password_confirmation,
        )
    except AuthServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return MessageResponse(message="Passwort wurde geändert.")
