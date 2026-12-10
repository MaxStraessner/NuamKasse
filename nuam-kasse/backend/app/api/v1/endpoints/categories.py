from fastapi import APIRouter, Depends, File, Header, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.dependencies.auth import require_cashbook_admin, require_cashbook_member, require_password_change_completed
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.category import Category
from app.models.user import User
from app.schemas.category import (
    CategoryCatalogResponse,
    CategoryCreate,
    CategoryRead,
    CategoryReorderRequest,
    CategoryUpdate,
)
from app.services.category_service import (
    CategoryServiceError,
    create_category,
    delete_category,
    get_category_by_id,
    get_category_catalog,
    list_categories,
    reorder_categories,
    update_category,
)
from app.services.category_image_service import (
    CategoryImageError,
    get_category_preview_path,
    remove_category_image,
    replace_category_image,
)
from app.services.cashbook_service import CashbookAccess, get_cashbook_access

router = APIRouter(prefix="/categories", tags=["categories"])


def _get_category(db: Session, category_id: int, access: CashbookAccess) -> Category:
    category = get_category_by_id(
        db,
        category_id,
        cashbook_id=access.cashbook.id,
        category_owner_user_id=access.cashbook.category_owner_user_id,
    )
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kategorie nicht gefunden.",
        )
    return category


@router.get("", response_model=list[CategoryRead])
def read_categories(
    include_inactive: bool = False,
    db: Session = Depends(get_db),
    access: CashbookAccess = Depends(require_cashbook_member),
) -> list[Category]:
    return list_categories(
        db,
        cashbook_id=access.cashbook.id,
        category_owner_user_id=access.cashbook.category_owner_user_id,
        include_inactive=include_inactive,
    )


@router.get("/catalog", response_model=CategoryCatalogResponse)
def read_category_catalog(
    access: CashbookAccess = Depends(require_cashbook_member),
) -> dict[str, object]:
    return get_category_catalog()


@router.post("", response_model=CategoryRead, status_code=status.HTTP_201_CREATED)
def create_category_endpoint(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
    access: CashbookAccess = Depends(require_cashbook_admin),
) -> Category:
    try:
        return create_category(
            db,
            name=payload.name,
            name_thai=payload.name_thai,
            icon_key=payload.icon_key,
            color_key=payload.color_key,
            cashbook_id=access.cashbook.id,
            category_owner_user_id=access.cashbook.category_owner_user_id,
            parent_category_id=payload.parent_category_id,
            sort_order=payload.sort_order,
            category_type=payload.category_type,
        )
    except CategoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.put("/reorder", response_model=list[CategoryRead])
def reorder_categories_endpoint(
    payload: CategoryReorderRequest,
    db: Session = Depends(get_db),
    access: CashbookAccess = Depends(require_cashbook_admin),
) -> list[Category]:
    try:
        return reorder_categories(
            db,
            cashbook_id=access.cashbook.id,
            category_owner_user_id=access.cashbook.category_owner_user_id,
            category_ids=payload.category_ids,
            parent_category_id=payload.parent_category_id,
        )
    except CategoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/{category_id}/archive", response_model=CategoryRead)
def archive_category_endpoint(
    category_id: int,
    db: Session = Depends(get_db),
    access: CashbookAccess = Depends(require_cashbook_admin),
) -> Category:
    category = _get_category(db, category_id, access)
    try:
        return update_category(db, category, is_active=False)
    except CategoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/{category_id}/restore", response_model=CategoryRead)
def restore_category_endpoint(
    category_id: int,
    db: Session = Depends(get_db),
    access: CashbookAccess = Depends(require_cashbook_admin),
) -> Category:
    category = _get_category(db, category_id, access)
    try:
        return update_category(db, category, is_active=True)
    except CategoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category_endpoint(
    category_id: int,
    db: Session = Depends(get_db),
    access: CashbookAccess = Depends(require_cashbook_admin),
    settings: Settings = Depends(get_settings),
) -> None:
    category = _get_category(db, category_id, access)
    try:
        delete_category(db, category=category, settings=settings)
    except CategoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.patch("/{category_id}", response_model=CategoryRead)
def update_category_endpoint(
    category_id: int,
    payload: CategoryUpdate,
    db: Session = Depends(get_db),
    access: CashbookAccess = Depends(require_cashbook_admin),
) -> Category:
    category = _get_category(db, category_id, access)
    update_data = payload.model_dump(exclude_unset=True)
    try:
        return update_category(db, category, **update_data)
    except CategoryServiceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/{category_id}/image", response_model=CategoryRead)
async def upload_category_image_endpoint(
    category_id: int,
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
    access: CashbookAccess = Depends(require_cashbook_admin),
    settings: Settings = Depends(get_settings),
) -> Category:
    category = _get_category(db, category_id, access)
    content = await image.read(settings.category_image_max_bytes + 1)
    try:
        return replace_category_image(
            db,
            category=category,
            content=content,
            original_name=image.filename,
            settings=settings,
        )
    except CategoryImageError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.get("/{category_id}/image")
def read_category_image_endpoint(
    category_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_password_change_completed),
    cashbook_id: int | None = Header(default=None, alias="X-Cashbook-ID"),
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    # Native image requests cannot send the app's cashbook header.
    category = db.get(Category, category_id)
    if category is None or (cashbook_id is not None and category.cashbook_id != cashbook_id):
        raise HTTPException(status_code=404, detail="Kategorie nicht gefunden.")
    access = get_cashbook_access(db, user, category.cashbook_id)
    if access is None:
        raise HTTPException(status_code=404, detail="Kategorie nicht gefunden.")
    category = _get_category(db, category_id, access)
    path = get_category_preview_path(category, settings)
    if path is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bild nicht gefunden.",
        )
    return FileResponse(
        path,
        media_type="image/webp",
        headers={
            "Cache-Control": "private, no-cache",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/{category_id}/image", response_model=CategoryRead)
def delete_category_image_endpoint(
    category_id: int,
    db: Session = Depends(get_db),
    access: CashbookAccess = Depends(require_cashbook_admin),
    settings: Settings = Depends(get_settings),
) -> Category:
    category = _get_category(db, category_id, access)
    return remove_category_image(db, category=category, settings=settings)
