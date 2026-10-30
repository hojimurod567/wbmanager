import json
from contextvars import ContextVar
from pathlib import Path
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent.parent.parent
STORAGE_DIR = BASE_DIR / "storage"
STORAGE_DIR.mkdir(exist_ok=True)
SETTINGS_FILE = STORAGE_DIR / "settings.json"
_REQUEST_WB_TOKEN: ContextVar[str | None] = ContextVar("request_wb_token", default=None)
_REQUEST_USER_ID: ContextVar[str | None] = ContextVar("request_user_id", default=None)
_REQUEST_IS_ADMIN: ContextVar[bool] = ContextVar("request_is_admin", default=False)


def set_request_wb_token(token: str | None) -> None:
    _REQUEST_WB_TOKEN.set(token)


def get_request_wb_token() -> str | None:
    return _REQUEST_WB_TOKEN.get()


def set_request_user(user_id: str | None, is_admin: bool = False) -> None:
    _REQUEST_USER_ID.set(user_id)
    _REQUEST_IS_ADMIN.set(is_admin)


def get_request_user_id() -> str | None:
    return _REQUEST_USER_ID.get()


def get_user_storage_dir() -> Path:
    user_id = get_request_user_id()
    if not user_id:
        return STORAGE_DIR
    # Google IDs are opaque, but sanitize before using them in a filename.
    safe_id = "".join(ch for ch in user_id if ch.isalnum() or ch in "-_" )[:100]
    user_dir = STORAGE_DIR / "users" / safe_id
    user_dir.mkdir(parents=True, exist_ok=True)
    return user_dir


class AppSettings(BaseModel):
    wb_token: str = ""
    wb_content_token: str = ""
    wb_finance_token: str = ""
    demo_mode: bool = False
    label_width: int = 58
    label_height: int = 40
    auto_refresh_seconds: int = 60
    warehouse_wb_accounts: List[Dict[str, Any]] = Field(default_factory=list)


def load_settings() -> AppSettings:
    settings_path = (get_user_storage_dir() / "settings.json") if get_request_user_id() else SETTINGS_FILE
    if settings_path.exists():
        try:
            with open(settings_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                settings = AppSettings(**data)
                request_token = _REQUEST_WB_TOKEN.get()
                if request_token:
                    settings.wb_token = request_token
                    settings.demo_mode = False
                return settings
        except Exception:
            pass
    # Default settings
    default = AppSettings()
    save_settings(default)
    request_token = _REQUEST_WB_TOKEN.get()
    if request_token:
        default.wb_token = request_token
        default.demo_mode = False
    return default


def save_settings(settings: AppSettings) -> AppSettings:
    settings_path = (get_user_storage_dir() / "settings.json") if get_request_user_id() else SETTINGS_FILE
    settings_path.parent.mkdir(parents=True, exist_ok=True)
    with open(settings_path, "w", encoding="utf-8") as f:
        json.dump(settings.model_dump(), f, indent=2, ensure_ascii=False)
    return settings
