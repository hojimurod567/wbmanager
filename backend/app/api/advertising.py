"""User-facing Wildberries promotion controls (web UI; no Telegram bot)."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import sqlite3
import time
from datetime import date, timedelta
from typing import Any, Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.core.config import get_request_user_id, get_request_wb_token, get_user_storage_dir, load_settings

router = APIRouter(prefix="/api/advertising", tags=["WB Advertising"])
BASE_URL = "https://advert-api.wildberries.ru"
DEFAULT_SETTINGS = {"strategy": "economy", "only_reduce": True, "max_items_per_run": 5, "max_bid_kopecks": 100_000, "min_change_kopecks": 100}


def _shop_credentials() -> tuple[str, str, str | None]:
    marketplace_token = (get_request_wb_token() or load_settings().wb_token or "").strip()
    user_id = get_request_user_id()
    if not user_id:
        raise HTTPException(status_code=401, detail="Аввал бо Google ворид шавед.")
    fingerprint = hashlib.sha256((marketplace_token or "__main__").encode()).hexdigest()
    with _db() as con:
        row = con.execute("SELECT token FROM promotion_tokens WHERE shop_key=?", (fingerprint,)).fetchone()
    return marketplace_token, fingerprint, (row["token"] if row else None)


def _credentials() -> tuple[str, str]:
    marketplace_token, fingerprint, promotion_token = _shop_credentials()
    token = (promotion_token or marketplace_token).strip()
    if not token:
        raise HTTPException(status_code=400, detail="Аввал токени WB-ро илова кунед.")
    return token, fingerprint


def _token_claims(token: str) -> dict[str, Any]:
    parts = token.split(".")
    if len(parts) != 3:
        return {}
    try:
        payload = parts[1] + "=" * ((4 - len(parts[1]) % 4) % 4)
        data = json.loads(base64.urlsafe_b64decode(payload))
        return data if isinstance(data, dict) else {}
    except (ValueError, TypeError, json.JSONDecodeError):
        return {}


def _token_type_label(token: str) -> str:
    acc = str(_token_claims(token).get("acc", ""))
    return {"1": "Base", "2": "Test", "3": "Personal", "4": "Service"}.get(acc, "номаълум")


def _db() -> sqlite3.Connection:
    path = get_user_storage_dir() / "advertising.sqlite3"
    path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(path)
    con.row_factory = sqlite3.Row
    con.execute("CREATE TABLE IF NOT EXISTS settings (shop_key TEXT PRIMARY KEY, data TEXT NOT NULL)")
    con.execute("CREATE TABLE IF NOT EXISTS promotion_tokens (shop_key TEXT PRIMARY KEY, token TEXT NOT NULL)")
    con.execute("CREATE TABLE IF NOT EXISTS actions (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_key TEXT NOT NULL, created_at INTEGER NOT NULL, payload TEXT NOT NULL)")
    con.commit()
    return con


def _settings(shop_key: str) -> dict[str, Any]:
    with _db() as con:
        row = con.execute("SELECT data FROM settings WHERE shop_key=?", (shop_key,)).fetchone()
    return {**DEFAULT_SETTINGS, **(json.loads(row["data"]) if row else {})}


async def _request(method: str, path: str, *, params: dict[str, Any] | None = None, body: Any = None) -> Any:
    token, _ = _credentials()
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.request(method, f"{BASE_URL}{path}", headers={"Authorization": token}, params=params, json=body)
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Пайвастшавӣ ба API-и рекламаи Wildberries иҷро нашуд.") from exc
    try:
        payload = response.json() if response.content else None
    except ValueError:
        payload = response.text
    if response.status_code >= 400:
        if "scope" in str(payload).lower():
            if _token_type_label(token) == "Base":
                detail = "WB ин токени Base-ро барои API-и реклама рад кард. Барои ин барномаи маҳаллӣ Personal token бо категорияи «Продвижение» созед; барои тағйири бид сатҳи Read/Write лозим аст."
            else:
                detail = "WB токени интихобшударо барои ин API рад кард. Навъи токен ва сатҳи дастрасии «Продвижение»-ро тафтиш кунед."
        elif response.status_code == 401:
            detail = "Токени интихобшуда дастрасӣ ба рекламаи WB надорад ё муҳлаташ гузаштааст."
        elif response.status_code == 429:
            detail = "WB дархостҳоро муваққатан маҳдуд кард. Каме баъд такрор кунед."
        else:
            detail = (payload.get("detail") or payload.get("title") or str(payload)) if isinstance(payload, dict) else str(payload)
        raise HTTPException(status_code=502, detail=f"API-и Wildberries: {detail}")
    return payload


class SettingsPayload(BaseModel):
    strategy: Literal["economy", "max_impressions", "top3"] = "economy"
    only_reduce: bool = True
    max_items_per_run: int = Field(5, ge=1, le=20)
    max_bid_kopecks: int = Field(100_000, ge=100, le=1_000_000)
    min_change_kopecks: int = Field(100, ge=1, le=100_000)


class RunPayload(BaseModel):
    apply: bool = False
    campaign_ids: list[int] = Field(default_factory=list, max_length=100)


class DailyLimitPayload(BaseModel):
    campaign_ids: list[int] = Field(min_length=1, max_length=100)
    enabled: bool
    daily_limit_rub: float | None = Field(default=None, gt=0, le=1_000_000)
    carry_over_enabled: bool = False


class PromotionTokenPayload(BaseModel):
    token: str = Field(min_length=20, max_length=4096)


@router.get("/token")
async def get_promotion_token_status():
    marketplace_token, _shop_key, promotion_token = _shop_credentials()
    active_token = promotion_token or marketplace_token
    claims = _token_claims(active_token)
    scope = int(claims.get("s") or 0)
    return {
        "has_promotion_token": bool(promotion_token),
        "promotion_token_masked": f"••••{promotion_token[-4:]}" if promotion_token else "",
        "has_marketplace_token": bool(marketplace_token),
        "token_type": _token_type_label(active_token) if active_token else "номаълум",
        "promotion_scope": bool(scope & (1 << 5)),
        "read_only": bool(scope & (1 << 29)),
        "expired": bool(claims.get("exp") and int(claims["exp"]) <= int(time.time())),
    }


@router.put("/token")
async def save_promotion_token(payload: PromotionTokenPayload):
    _, shop_key, _ = _shop_credentials()
    token = payload.token.strip()
    if not token.isascii():
        raise HTTPException(status_code=400, detail="Токени WB бояд бе аломатҳои ғайри ASCII бошад.")
    with _db() as con:
        con.execute("INSERT INTO promotion_tokens(shop_key,token) VALUES(?,?) ON CONFLICT(shop_key) DO UPDATE SET token=excluded.token", (shop_key, token))
    return {"has_promotion_token": True, "promotion_token_masked": f"••••{token[-4:]}", "message": "Токени реклама барои мағозаи интихобшуда сабт шуд."}


def _read_bid(node: Any) -> int | None:
    if not isinstance(node, dict):
        return None
    raw = node.get("bidKopecks")
    return int(raw) if isinstance(raw, (int, float)) and raw > 0 else None


def _target(signal: dict[str, Any], strategy: str) -> tuple[int | None, str]:
    base = signal.get("base") if isinstance(signal.get("base"), dict) else {}
    competitive, leaders, top2 = (_read_bid(base.get(key)) for key in ("competitiveBid", "leadersBid", "top2"))
    if strategy == "economy":
        return (competitive or leaders, "Тавсияи competitiveBid-и WB" if competitive else "competitiveBid нест; fallback ба leadersBid")
    if strategy == "max_impressions":
        return (leaders or competitive, "Тавсияи leadersBid-и WB" if leaders else "leadersBid нест; fallback ба competitiveBid")
    if top2 or leaders:
        return top2 or leaders, "top3 тахминӣ: WB top2/leadersBid медиҳад, сатҳи дақиқи ҷои 3 нест"
    levels = signal.get("levels")
    parsed = sorted(int(row.get("bidKopecks") or row.get("bid_kopecks") or row.get("bid") or 0) for row in levels or [] if isinstance(row, dict))
    parsed = [bid for bid in parsed if bid > 0]
    if parsed:
        return (parsed[0] if strategy == "economy" else parsed[-1]), "Тавсия аз сатҳҳои CPC-и WB"
    return None, "WB барои ин мол тавсияи бид надод"


def _campaign_placements(campaign: dict[str, Any]) -> list[tuple[int, str, int]]:
    bid_type = str(campaign.get("bid_type", "manual"))
    placement_settings = ((campaign.get("settings") or {}).get("placements") or {})
    result: list[tuple[int, str, int]] = []
    for row in campaign.get("nm_settings") or []:
        if not isinstance(row, dict):
            continue
        nm_id = int(row.get("nm_id") or 0)
        bids = row.get("bids_kopecks") if isinstance(row.get("bids_kopecks"), dict) else {}
        if not nm_id:
            continue
        for placement in ("search", "recommendations"):
            bid = int(bids.get(placement) or 0)
            enabled = placement == "search" or placement_settings.get(placement, False)
            if bid > 0 and enabled:
                result.append((nm_id, placement, bid))
        if bid_type != "manual" and not any(entry[0] == nm_id for entry in result):
            bid = max(int(bids.get("search") or 0), int(bids.get("recommendations") or 0))
            if bid > 0:
                result.append((nm_id, "combined", bid))
    return result


def _log(shop_key: str, result: dict[str, Any]) -> None:
    with _db() as con:
        con.execute("INSERT INTO actions(shop_key,created_at,payload) VALUES(?,?,?)", (shop_key, int(time.time()), json.dumps(result, ensure_ascii=False)))


@router.get("/settings")
async def get_advertising_settings():
    _, shop_key = _credentials()
    return _settings(shop_key)


@router.put("/settings")
async def save_advertising_settings(payload: SettingsPayload):
    _, shop_key = _credentials()
    data = payload.model_dump()
    with _db() as con:
        con.execute("INSERT INTO settings(shop_key,data) VALUES(?,?) ON CONFLICT(shop_key) DO UPDATE SET data=excluded.data", (shop_key, json.dumps(data)))
    return data


@router.get("/campaigns")
async def list_campaigns():
    payload = await _request("GET", "/api/advert/v2/adverts", params={"statuses": "9"})
    rows = payload.get("adverts", []) if isinstance(payload, dict) else (payload if isinstance(payload, list) else [])
    campaigns = []
    for campaign in rows:
        settings = campaign.get("settings") or {}
        placements = _campaign_placements(campaign)
        campaigns.append({
            "id": int(campaign.get("id") or 0),
            "name": settings.get("name") or f"Маъракаи #{campaign.get('id')}",
            "status": campaign.get("status"),
            "type": campaign.get("type"),
            "bid_type": campaign.get("bid_type"),
            "products_count": len({entry[0] for entry in placements}),
            "placements": [{"nm_id": nm, "placement": place, "current_bid_kopecks": bid} for nm, place, bid in placements],
        })
    return {"campaigns": campaigns, "count": len(campaigns)}


@router.get("/campaign-counts")
async def list_campaign_counts():
    """Return WB's grouped campaign counts by status and ad type."""
    payload = await _request("GET", "/adv/v1/promotion/count")
    groups = (payload.get("adverts") or []) if isinstance(payload, dict) else []
    status_names = {
        -1: "Нестшаванда",
        4: "Барои оғоз тайёр",
        7: "Анҷомёфта",
        8: "Радшуда",
        9: "Фаъол",
        11: "Таваққуф",
    }
    by_status: dict[int, int] = {}
    normalized = []
    for group in groups:
        if not isinstance(group, dict):
            continue
        try:
            status = int(group.get("status"))
        except (TypeError, ValueError):
            continue
        entries = group.get("advert_list") or group.get("advertList") or []
        try:
            count = int(group.get("count"))
        except (TypeError, ValueError):
            count = len(entries) if isinstance(entries, list) else 0
        by_status[status] = by_status.get(status, 0) + max(count, 0)
        normalized.append({
            "status": status,
            "status_name": status_names.get(status, f"Статус {status}"),
            "type": group.get("type"),
            "count": max(count, 0),
            "last_change": group.get("changeTime") or group.get("change_time"),
        })
    normalized.sort(key=lambda row: row["status"])
    total = payload.get("all") if isinstance(payload, dict) else None
    return {
        "all": int(total) if isinstance(total, (int, float)) else sum(by_status.values()),
        "by_status": [{"status": status, "name": status_names.get(status, f"Статус {status}"), "count": count}
                      for status, count in sorted(by_status.items())],
        "groups": normalized,
    }


@router.post("/run")
async def run_bid_analysis(payload: RunPayload):
    token, shop_key = _credentials()
    settings = _settings(shop_key)
    campaigns_response = await _request("GET", "/api/advert/v2/adverts", params={"statuses": "9"})
    all_campaigns = campaigns_response.get("adverts", []) if isinstance(campaigns_response, dict) else (campaigns_response if isinstance(campaigns_response, list) else [])
    selected = set(payload.campaign_ids)
    campaigns = [campaign for campaign in all_campaigns if not selected or int(campaign.get("id") or 0) in selected]
    candidates = [(campaign, nm_id, placement, current) for campaign in campaigns for nm_id, placement, current in _campaign_placements(campaign)]
    candidates = candidates[:settings["max_items_per_run"]]
    result = {"dry_run": not payload.apply, "checked": 0, "changed": 0, "skipped": 0, "errors": 0, "items": []}
    for index, (campaign, nm_id, placement, current) in enumerate(candidates):
        if index:
            await asyncio.sleep(12.2)
        campaign_id = int(campaign.get("id") or 0)
        try:
            signal = await _request("GET", "/api/advert/v0/bids/recommendations", params={"advertId": campaign_id, "nmId": nm_id})
            target, reason = _target(signal if isinstance(signal, dict) else {}, settings["strategy"])
            result["checked"] += 1
            row = {"campaign_id": campaign_id, "campaign_name": ((campaign.get("settings") or {}).get("name") or f"#{campaign_id}"), "nm_id": nm_id, "placement": placement, "current_bid_kopecks": current, "target_bid_kopecks": target, "reason": reason}
            if target is None:
                result["skipped"] += 1
            else:
                target = min(target, settings["max_bid_kopecks"])
                row["target_bid_kopecks"] = target
                if settings["only_reduce"] and target >= current:
                    row["reason"] = "Танзимот танҳо кам кардани бидро иҷозат медиҳад"
                    result["skipped"] += 1
                elif abs(current - target) < settings["min_change_kopecks"]:
                    row["reason"] = "Тағйирот аз ҳадди ақал камтар аст"
                    result["skipped"] += 1
                elif payload.apply:
                    await _request("PATCH", "/api/advert/v1/bids", body={"bids": [{"advert_id": campaign_id, "nm_bids": [{"nm_id": nm_id, "bid_kopecks": target, "placement": placement}]}]})
                    row["reason"] = "Тавсия ба Wildberries татбиқ шуд"
                    result["changed"] += 1
                else:
                    row["reason"] = f"DRY-RUN: {reason}"
                    result["changed"] += 1
            result["items"].append(row)
        except HTTPException as exc:
            result["errors"] += 1
            result["items"].append({"campaign_id": campaign_id, "nm_id": nm_id, "placement": placement, "current_bid_kopecks": current, "target_bid_kopecks": None, "reason": str(exc.detail)})
    _log(shop_key, result)
    return result


@router.get("/report")
async def get_advertising_report(days: int = 7):
    _, shop_key = _credentials()
    start = date.today() - timedelta(days=max(1, min(days, 30)))
    with _db() as con:
        rows = con.execute("SELECT created_at,payload FROM actions WHERE shop_key=? AND created_at>=? ORDER BY created_at DESC LIMIT 50", (shop_key, int(time.mktime(start.timetuple())))).fetchall()
    return {"actions": [{"created_at": row["created_at"], **json.loads(row["payload"])} for row in rows]}


@router.get("/daily-limits")
async def get_daily_limits():
    campaigns = await _request("GET", "/api/advert/v2/adverts", params={"statuses": "9"})
    rows = campaigns.get("adverts", []) if isinstance(campaigns, dict) else []
    ids = [int(row.get("id") or 0) for row in rows if row.get("id")]
    if not ids:
        return {"limits": []}
    result = await _request("GET", "/api/advert/v0/daily-limits", params={"advertIds": ",".join(map(str, ids[:100]))})
    return {"limits": result}


@router.get("/stats")
async def get_advertising_stats(days: int = 7, campaign_ids: str = ""):
    days = max(1, min(days, 30))
    ids = [int(value) for value in campaign_ids.split(",") if value.strip().isdigit()][:50]
    if not ids:
        campaigns = await _request("GET", "/api/advert/v2/adverts", params={"statuses": "9"})
        rows = campaigns.get("adverts", []) if isinstance(campaigns, dict) else []
        ids = [int(row.get("id") or 0) for row in rows if row.get("id")][:50]
    if not ids:
        return {"days": days, "campaigns": []}
    end = date.today()
    payload = await _request("GET", "/adv/v3/fullstats", params={"ids": ",".join(map(str, ids)), "beginDate": (end - timedelta(days=days - 1)).isoformat(), "endDate": end.isoformat()})
    stats = []
    daily_totals: dict[str, dict[str, Any]] = {}
    for campaign in payload if isinstance(payload, list) else []:
        total = {"views": 0, "clicks": 0, "orders": 0, "spend": 0.0, "sum_price": 0.0, "add_to_cart": 0}
        for day in campaign.get("days") or []:
            day_key = str(day.get("date") or "")[:10]
            day_total = daily_totals.setdefault(day_key, {"date": day_key, "views": 0, "clicks": 0, "orders": 0, "spend": 0.0, "sum_price": 0.0, "add_to_cart": 0})
            for app in day.get("apps") or []:
                for field in ("views", "clicks", "orders", "spend", "sum_price", "atbs"):
                    key = field if field != "atbs" else "add_to_cart"
                    value = app.get(field) or 0
                    if isinstance(value, (int, float)):
                        total[key] += value
                        day_total[key] += value
        stats.append({"campaign_id": campaign.get("advertId"), **total})
    return {"days": days, "campaigns": stats, "daily": sorted(daily_totals.values(), key=lambda row: row["date"])}


@router.put("/daily-limits")
async def set_daily_limits(payload: DailyLimitPayload):
    body: dict[str, Any] = {"advertIds": payload.campaign_ids, "enabled": payload.enabled}
    if payload.enabled:
        if payload.daily_limit_rub is None:
            raise HTTPException(status_code=400, detail="Барои фаъол кардани лимит маблағи рӯзонаро ворид кунед.")
        body.update({"dailyLimit": round(payload.daily_limit_rub * 100), "carryOverEnabled": payload.carry_over_enabled})
    return {"result": await _request("PUT", "/api/advert/v0/daily-limits", body=body)}
