"""Google sign-in and server-managed user roles."""

import hashlib
import os
import secrets
import sqlite3
import time
from pathlib import Path
from typing import Any

import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, Query
from pydantic import BaseModel
from app.core.config import set_request_wb_token, set_request_user, get_request_user_id

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
load_dotenv(Path(__file__).resolve().parents[2] / ".env")
DB_PATH = Path(__file__).resolve().parents[2] / "storage" / "users.sqlite3"
SESSION_COOKIE = "wb_manager_session"
SESSION_DAYS = 14


def _connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    con.execute("""CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
        picture TEXT NOT NULL DEFAULT '', role TEXT NOT NULL CHECK(role IN ('admin','seller')),
        created_at INTEGER NOT NULL, is_blocked INTEGER NOT NULL DEFAULT 0,
        is_approved INTEGER NOT NULL DEFAULT 1
    )""")
    user_columns = {row[1] for row in con.execute("PRAGMA table_info(users)").fetchall()}
    if "is_blocked" not in user_columns:
        con.execute("ALTER TABLE users ADD COLUMN is_blocked INTEGER NOT NULL DEFAULT 0")
    if "is_approved" not in user_columns:
        # Keep existing accounts available; only newly registered sellers need approval.
        con.execute("ALTER TABLE users ADD COLUMN is_approved INTEGER NOT NULL DEFAULT 1")
    con.execute("""CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
    )""")
    con.execute("""CREATE TABLE IF NOT EXISTS wb_shops (
        id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL, photo TEXT NOT NULL DEFAULT '', token TEXT NOT NULL,
        finance_token TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
    )""")
    con.execute("CREATE INDEX IF NOT EXISTS ix_wb_shops_owner ON wb_shops(owner_id)")
    con.commit()
    return con


# Avoid silently making the first visitor an admin when a deployment is
# configured with a known owner account. Leave empty only for local bootstrap.
ADMIN_EMAILS = {email.strip().lower() for email in os.getenv("ADMIN_EMAILS", "").split(",") if email.strip()}
_INITIALIZED_USER_STORAGE: set[str] = set()


class GoogleCredential(BaseModel):
    credential: str


def _user(row: sqlite3.Row) -> dict[str, Any]:
    return {"id": row["id"], "email": row["email"], "name": row["name"], "picture": row["picture"], "role": row["role"], "blocked": bool(row["is_blocked"]), "approved": bool(row["is_approved"])}


def _validate_session(token: str | None) -> dict[str, Any] | None:
    if not token:
        return None
    now = int(time.time())
    with _connect() as con:
        row = con.execute(
            "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.is_blocked=0 AND u.is_approved=1",
            (hashlib.sha256(token.encode()).hexdigest(), now),
        ).fetchone()
        return _user(row) if row else None


def shop_token_for_user(user_id: str | None, shop_id: str | None = None) -> tuple[str, str | None]:
    """Return the requested user's own shop token, never a different user's."""
    if not user_id:
        return "", None
    if shop_id == "__main__":
        return "", None
    with _connect() as con:
        if shop_id:
            shop = con.execute("SELECT token,name FROM wb_shops WHERE id=? AND owner_id=?", (shop_id, user_id)).fetchone()
            if not shop:
                raise HTTPException(status_code=404, detail="Мағозаи интихобшуда ёфт нашуд.")
        else:
            shop = con.execute("SELECT token,name FROM wb_shops WHERE owner_id=? ORDER BY created_at LIMIT 1", (user_id,)).fetchone()
        return (shop["token"], shop["name"]) if shop else ("", None)


def get_shop_finance_token_for_request(marketplace_token: str) -> str | None:
    """Resolve finance credentials only for this user's currently selected shop."""
    user_id = get_request_user_id()
    if not user_id or not marketplace_token:
        return None
    with _connect() as con:
        row = con.execute(
            "SELECT finance_token FROM wb_shops WHERE owner_id=? AND token=?",
            (user_id, marketplace_token),
        ).fetchone()
    return (row["finance_token"] or None) if row else None


def save_shop_finance_token_for_request(marketplace_token: str, finance_token: str) -> bool:
    user_id = get_request_user_id()
    if not user_id or not marketplace_token:
        return False
    with _connect() as con:
        result = con.execute(
            "UPDATE wb_shops SET finance_token=? WHERE owner_id=? AND token=?",
            (finance_token, user_id, marketplace_token),
        )
    return bool(result.rowcount)


async def current_user(wb_manager_session: str | None = Cookie(default=None), active_shop_id: str | None = Query(default=None, alias="shop_id")) -> dict[str, Any]:
    user = _validate_session(wb_manager_session)
    if not user:
        raise HTTPException(status_code=401, detail="Аввал бо Google ворид шавед.")
    set_request_user(user["id"], user.get("role") == "admin")
    try:
        token, _shop_name = shop_token_for_user(user["id"], active_shop_id)
    except HTTPException as exc:
        if exc.status_code != 404:
            raise
        token, _shop_name = "", None
    set_request_wb_token(token or None)
    if user["id"] not in _INITIALIZED_USER_STORAGE:
        # Every account, including admin, gets private product, warehouse,
        # settings, finance cache, and Excel storage. Legacy shared data is not
        # copied because it cannot be attributed safely to a single account.
        from app.core.sqlite_db import init_sqlite_db
        from app.core.warehouse_db import init_warehouse_db
        from app.api.excel_orders import init_excel_db
        init_sqlite_db()
        init_warehouse_db()
        init_excel_db()
        # Existing shops in wb_shops are already owner-scoped, so they can be
        # safely restored into this user's warehouse shop list.
        with _connect() as con:
            owned_shops = con.execute(
                "SELECT id,name,token,finance_token FROM wb_shops WHERE owner_id=? ORDER BY created_at",
                (user["id"],),
            ).fetchall()
        if owned_shops:
            from app.core.config import load_settings, save_settings
            own_settings = load_settings()
            if not own_settings.warehouse_wb_accounts:
                own_settings.warehouse_wb_accounts = [
                    {"id": row["id"], "name": row["name"], "token": row["token"],
                     **({"finance_token": row["finance_token"]} if row["finance_token"] else {})}
                    for row in owned_shops
                ]
                own_settings.demo_mode = False
                save_settings(own_settings)
        _INITIALIZED_USER_STORAGE.add(user["id"])
    return user


async def require_admin(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Ин амал танҳо барои администратор дастрас аст.")
    return user


@router.get("/shops")
async def list_my_shops(user: dict[str, Any] = Depends(current_user)):
    with _connect() as con:
        rows = con.execute("SELECT id,name,photo,token,created_at FROM wb_shops WHERE owner_id=? ORDER BY created_at", (user["id"],)).fetchall()
    return {"shops": [{"id": row["id"], "name": row["name"], "photo": row["photo"],
                        "token_hint": f"••••{row['token'][-4:]}"} for row in rows]}


class ShopCreate(BaseModel):
    name: str
    photo: str = ""
    token: str


@router.post("/shops")
async def add_my_shop(body: ShopCreate, user: dict[str, Any] = Depends(current_user)):
    name, token, photo = body.name.strip(), body.token.strip(), body.photo.strip()
    if not name or len(name) > 100 or len(token) < 20:
        raise HTTPException(status_code=400, detail="Номи мағоза ва токени дурусти WB лозим аст.")
    if len(photo) > 1_500_000 or (photo and not photo.startswith("data:image/")):
        raise HTTPException(status_code=400, detail="Сурат бояд тасвири маҳаллӣ бошад ва аз 1.5 MB зиёд набошад.")
    try:
        token.encode("ascii")
    except UnicodeEncodeError as exc:
        raise HTTPException(status_code=400, detail="Токени WB бояд бе аломатҳои ғайри ASCII бошад.") from exc
    from app.services.wb_client import WildberriesClient
    result = await WildberriesClient(token).test_connection()
    if not result.get("valid"):
        raise HTTPException(status_code=400, detail=f"Токени WB пайваст нашуд: {result.get('message', 'Хатои токен')}")
    import uuid
    shop_id = uuid.uuid4().hex
    with _connect() as con:
        con.execute("INSERT INTO wb_shops(id,owner_id,name,photo,token,created_at) VALUES(?,?,?,?,?,?)",
                    (shop_id, user["id"], name, photo, token, int(time.time())))
    return {"shop": {"id": shop_id, "name": name, "photo": photo, "token_hint": f"••••{token[-4:]}"}}


@router.delete("/shops/{shop_id}")
async def delete_my_shop(shop_id: str, user: dict[str, Any] = Depends(current_user)):
    with _connect() as con:
        result = con.execute("DELETE FROM wb_shops WHERE id=? AND owner_id=?", (shop_id, user["id"]))
        if not result.rowcount:
            raise HTTPException(status_code=404, detail="Мағоза ёфт нашуд.")
    return {"ok": True}


@router.get("/config")
async def auth_config():
    return {"google_client_id": os.getenv("GOOGLE_CLIENT_ID", "")}


@router.get("/me")
async def me(wb_manager_session: str | None = Cookie(default=None)):
    user = _validate_session(wb_manager_session)
    return {"user": user, "google_enabled": bool(os.getenv("GOOGLE_CLIENT_ID"))}


@router.post("/google")
async def google_login(body: GoogleCredential, response: Response):
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    if not client_id:
        raise HTTPException(status_code=503, detail="Google OAuth-ро бо тағйирёбандаи GOOGLE_CLIENT_ID танзим кунед.")
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            verify = await client.post("https://oauth2.googleapis.com/tokeninfo", data={"id_token": body.credential})
        claims = verify.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=502, detail="Санҷиши Google муваққатан дастрас нест.") from exc
    if verify.status_code != 200 or claims.get("aud") != client_id or claims.get("iss") not in {"accounts.google.com", "https://accounts.google.com"} or claims.get("email_verified") != "true":
        raise HTTPException(status_code=401, detail="Google credential нодуруст ё тасдиқнашуда аст.")

    google_id = claims.get("sub")
    email = claims.get("email", "").lower()
    if not google_id or not email:
        raise HTTPException(status_code=401, detail="Google профил ID ё почтаи тасдиқшуда надорад.")
    now = int(time.time())
    awaiting_approval = False
    with _connect() as con:
        existing = con.execute("SELECT * FROM users WHERE id=? OR email=?", (google_id, email)).fetchone()
        if existing:
            if existing["is_blocked"]:
                raise HTTPException(status_code=403, detail="Ин аккаунт аз ҷониби администратор баста шудааст. Барои дастрасӣ бо администратор тамос гиред.")
            awaiting_approval = not bool(existing["is_approved"])
            # Keep roles server-side; Google profile data cannot promote a user.
            con.execute("UPDATE users SET email=?, name=?, picture=? WHERE id=?", (email, claims.get("name") or email, claims.get("picture") or "", existing["id"]))
            user_id = existing["id"]
            if email in ADMIN_EMAILS and (existing["role"] != "admin" or not existing["is_approved"] or existing["is_blocked"]):
                con.execute("UPDATE users SET role='admin', is_approved=1, is_blocked=0 WHERE id=?", (user_id,))
                awaiting_approval = False
        else:
            # First Google account is the initial admin; all later accounts are sellers.
            count = con.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            role = "admin" if email in ADMIN_EMAILS or (not ADMIN_EMAILS and count == 0) else "seller"
            approved = role == "admin"
            awaiting_approval = not approved
            user_id = google_id
            con.execute("INSERT INTO users(id,email,name,picture,role,created_at,is_approved) VALUES(?,?,?,?,?,?,?)",
                        (user_id, email, claims.get("name") or email, claims.get("picture") or "", role, now, int(approved)))
        if not awaiting_approval:
            raw_session = secrets.token_urlsafe(40)
            con.execute("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)",
                        (hashlib.sha256(raw_session.encode()).hexdigest(), user_id, now + SESSION_DAYS * 86400))
        row = con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
    if awaiting_approval:
        raise HTTPException(status_code=403, detail="Аккаунти шумо сабт шуд ва барои тасдиқи администратор фиристода шуд. Баъд аз иҷозат дубора ворид шавед.")
    response.set_cookie(SESSION_COOKIE, raw_session, max_age=SESSION_DAYS * 86400, httponly=True,
                        secure=os.getenv("COOKIE_SECURE", "false").lower() == "true", samesite="lax", path="/")
    return {"user": _user(row)}


@router.post("/logout")
async def logout(response: Response, wb_manager_session: str | None = Cookie(default=None)):
    if wb_manager_session:
        with _connect() as con:
            con.execute("DELETE FROM sessions WHERE token_hash=?", (hashlib.sha256(wb_manager_session.encode()).hexdigest(),))
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


@router.get("/users")
async def list_users(_admin: dict[str, Any] = Depends(require_admin)):
    with _connect() as con:
        rows = con.execute("SELECT * FROM users ORDER BY created_at").fetchall()
    return {"users": [_user(row) for row in rows]}


class RoleUpdate(BaseModel):
    role: str


class BlockUpdate(BaseModel):
    blocked: bool


class ApprovalUpdate(BaseModel):
    approved: bool


@router.patch("/users/{user_id}/role")
async def update_role(user_id: str, body: RoleUpdate, admin: dict[str, Any] = Depends(require_admin)):
    if body.role not in {"admin", "seller"}:
        raise HTTPException(status_code=400, detail="Нақш бояд admin ё seller бошад.")
    with _connect() as con:
        target = con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Корбар ёфт нашуд.")
        if target["role"] == "admin" and body.role == "seller":
            admins = con.execute("SELECT COUNT(*) FROM users WHERE role='admin'").fetchone()[0]
            if admins <= 1:
                raise HTTPException(status_code=400, detail="Дар система бояд ақаллан як админ монад.")
        con.execute("UPDATE users SET role=? WHERE id=?", (body.role, user_id))
        updated = con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
    return {"user": _user(updated), "changed_by": admin["id"]}


@router.patch("/users/{user_id}/block")
async def update_block_status(user_id: str, body: BlockUpdate, admin: dict[str, Any] = Depends(require_admin)):
    if user_id == admin["id"] and body.blocked:
        raise HTTPException(status_code=400, detail="Администратор наметавонад аккаунти худашро бандад.")
    with _connect() as con:
        target = con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Корбар ёфт нашуд.")
        if body.blocked and target["role"] == "admin":
            active_admins = con.execute("SELECT COUNT(*) FROM users WHERE role='admin' AND is_blocked=0 AND is_approved=1").fetchone()[0]
            if active_admins <= 1:
                raise HTTPException(status_code=400, detail="Охирин администратори фаъолро бастан мумкин нест.")
        con.execute("UPDATE users SET is_blocked=? WHERE id=?", (int(body.blocked), user_id))
        updated = con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
        if body.blocked:
            con.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))
    return {"user": _user(updated), "changed_by": admin["id"]}


@router.patch("/users/{user_id}/approval")
async def update_approval_status(user_id: str, body: ApprovalUpdate, admin: dict[str, Any] = Depends(require_admin)):
    if user_id == admin["id"] and not body.approved:
        raise HTTPException(status_code=400, detail="Администратор наметавонад иҷозати аккаунти худашро бекор кунад.")
    with _connect() as con:
        target = con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Корбар ёфт нашуд.")
        if not body.approved and target["role"] == "admin":
            active_admins = con.execute("SELECT COUNT(*) FROM users WHERE role='admin' AND is_blocked=0 AND is_approved=1").fetchone()[0]
            if active_admins <= 1:
                raise HTTPException(status_code=400, detail="Охирин администратори фаъолро маҳдуд кардан мумкин нест.")
        con.execute("UPDATE users SET is_approved=? WHERE id=?", (int(body.approved), user_id))
        if not body.approved:
            con.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))
        updated = con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
    return {"user": _user(updated), "changed_by": admin["id"]}
