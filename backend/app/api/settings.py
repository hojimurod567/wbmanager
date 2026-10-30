from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from app.core.config import load_settings, save_settings, AppSettings
from app.services.wb_client import WildberriesClient

router = APIRouter(prefix="/api/settings", tags=["Settings"])


class UpdateSettingsRequest(BaseModel):
    wb_token: Optional[str] = None
    wb_content_token: Optional[str] = None
    demo_mode: Optional[bool] = None
    label_width: Optional[int] = None
    label_height: Optional[int] = None
    auto_refresh_seconds: Optional[int] = None


class TestTokenRequest(BaseModel):
    token: str


def _mask_token(token: str) -> str:
    if not token:
        return ""
    return token[:6] + "..." + token[-4:] if len(token) > 12 else "***"


def _public_settings(settings: AppSettings) -> dict:
    return {
        "has_token": bool(settings.wb_token),
        "token_masked": _mask_token(settings.wb_token),
        "raw_token": settings.wb_token,
        "has_content_token": bool(settings.wb_content_token),
        "content_token_masked": _mask_token(settings.wb_content_token),
        "demo_mode": settings.demo_mode or (not bool(settings.wb_token)),
        "label_width": settings.label_width,
        "label_height": settings.label_height,
        "auto_refresh_seconds": settings.auto_refresh_seconds,
    }


@router.get("")
async def get_current_settings():
    settings = load_settings()
    return _public_settings(settings)


@router.post("")
async def update_settings(payload: UpdateSettingsRequest):
    current = load_settings()
    if payload.wb_token is not None:
        token = payload.wb_token.strip()
        if token and not token.isascii():
            raise HTTPException(status_code=400, detail="Токени Wildberries аломати ғайри ASCII дорад. Токенро мустақим аз кабинети WB нусха кунед.")
        current.wb_token = token
    if payload.wb_content_token is not None:
        token = payload.wb_content_token.strip()
        if token and not token.isascii():
            raise HTTPException(status_code=400, detail="Токени «Контент» аломати ғайри ASCII дорад. Токенро мустақим аз кабинети WB нусха кунед.")
        current.wb_content_token = token
    if payload.demo_mode is not None:
        current.demo_mode = payload.demo_mode
    if payload.label_width is not None:
        current.label_width = payload.label_width
    if payload.label_height is not None:
        current.label_height = payload.label_height
    if payload.auto_refresh_seconds is not None:
        current.auto_refresh_seconds = payload.auto_refresh_seconds

    updated = save_settings(current)
    return {"status": "success", "settings": _public_settings(updated)}


@router.post("/test-token")
async def test_token(payload: TestTokenRequest):
    token = payload.token.strip()
    if not token:
        raise HTTPException(status_code=400, detail="Токен наметавонад холӣ бошад")

    client = WildberriesClient(token)
    result = await client.test_connection()
    return result
