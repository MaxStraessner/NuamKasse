import asyncio
from collections import deque
from time import monotonic

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from app.api.dependencies.auth import ensure_cash_period_access, require_cashbook_member
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.services import voice_service as voice
from app.services.cash_period_service import get_active_cash_period
from app.services.cashbook_service import CashbookAccess
from app.services.category_service import list_categories

router = APIRouter(tags=["expenses"])
# Sliding per-worker budget for paid requests. The app runs one Uvicorn worker.
_requests: deque[tuple[float, int]] = deque()


def _limit(user_id: int) -> None:
    now = monotonic()
    while _requests and _requests[0][0] <= now - 60:
        _requests.popleft()
    if len(_requests) >= 40 or sum(uid == user_id for _, uid in _requests) >= 10:
        raise HTTPException(429, "Bitte kurz warten. · กรุณารอสักครู่")
    _requests.append((now, user_id))


@router.post("/voice/draft", response_model=voice.VoiceDraft)
async def voice_draft(
    request: Request,
    response: Response,
    period_id: int,
    db: Session = Depends(get_db),
    access: CashbookAccess = Depends(require_cashbook_member),
    settings: Settings = Depends(get_settings),
):
    response.headers["Cache-Control"] = "no-store"
    if request.headers.get("content-type") != "application/octet-stream":
        raise HTTPException(415, "PCM-Audiodaten erwartet.")
    key = settings.openai_api_key.get_secret_value()
    if not key:
        raise HTTPException(503, "Spracheingabe ist nicht eingerichtet. · ยังไม่ได้ตั้งค่าระบบเสียง")
    period = get_active_cash_period(db, access.cashbook.id)
    if not period or period.id != period_id:
        raise HTTPException(409, "Kein passender offener Zeitraum. Bitte neu laden.")
    ensure_cash_period_access(db, access, period)
    choices = voice.booking_choices(list_categories(
        db, cashbook_id=access.cashbook.id,
        category_owner_user_id=access.cashbook.category_owner_user_id,
    ))
    if not choices:
        raise HTTPException(409, "Keine buchbare Kategorie vorhanden.")
    user_id = access.user.id
    # Release the database connection while waiting for the upload and OpenAI.
    db.rollback()
    audio = bytearray()
    async for chunk in request.stream():
        if len(audio) + len(chunk) > voice.MAX_BYTES:
            raise HTTPException(413, "Aufnahme zu lang. · เสียงยาวเกินไป")
        audio.extend(chunk)
    if len(audio) < voice.SAMPLE_RATE // 2 or len(audio) % 2:
        raise HTTPException(422, "Aufnahme zu kurz oder ungültig. · กรุณาพูดอีกครั้ง")
    _limit(user_id)
    try:
        return await asyncio.wait_for(voice.recognize(bytes(audio), choices, key), timeout=30)
    except voice.UnclearSpeech:
        raise HTTPException(
            422, "Bitte eine eindeutige Kategorie und einen Betrag in Baht nennen. "
            "· กรุณาพูดชื่อหมวดหมู่และจำนวนเงินบาทเพียงรายการเดียว",
        ) from None
    except (voice.ProviderUnavailable, TimeoutError):
        raise HTTPException(
            503, "Spracherkennung gerade nicht verfügbar. · ระบบเสียงไม่พร้อมใช้งานในขณะนี้",
        ) from None
