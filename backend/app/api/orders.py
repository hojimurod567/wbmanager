import asyncio
import hashlib
import json
from pathlib import Path
from typing import Optional, List, Dict, Any
import httpx
from fastapi import APIRouter, Query, HTTPException, Depends, Cookie
from app.core.config import load_settings, BASE_DIR, get_user_storage_dir, get_request_user_id, get_request_wb_token
from app.services.wb_client import WildberriesClient, shared_http_client
from app.core.sqlite_db import get_all_products_from_sqlite, get_product_titles_by_nms
from app.api.auth import current_user

router = APIRouter(prefix="/api/orders", tags=["Orders"])

# Persistent product details cache (nmId -> {"title": ..., "photoUrl": ...})
CACHE_FILE = BASE_DIR / "storage" / "products_cache.json"
_PRODUCT_CACHE: Dict[int, Dict[str, str]] = {}

ORDERS_CACHE_FILE = BASE_DIR / "storage" / "orders_cache.json"
_LATEST_ORDERS: Dict[int, Dict[str, Any]] = {}


class RequestScopedCache:
    """A dict-like cache whose contents follow the authenticated request context."""
    def __init__(self):
        self._stores: Dict[str, Dict[Any, Any]] = {}

    def _store(self):
        user_id = get_request_user_id() or "__legacy__"
        token = get_request_wb_token() or ""
        shop_key = hashlib.sha256(token.encode("utf-8")).hexdigest()[:24] if token else "no-shop"
        key = f"{user_id}:{shop_key}"
        return self._stores.setdefault(key, {})

    def __getitem__(self, key): return self._store()[key]
    def __setitem__(self, key, value): self._store()[key] = value
    def __contains__(self, key): return key in self._store()
    def get(self, key, default=None): return self._store().get(key, default)
    def values(self): return self._store().values()
    def items(self): return self._store().items()
    def clear(self): self._store().clear()
    def update(self, values): self._store().update(values)
    def __iter__(self): return iter(self._store())
    def __len__(self): return len(self._store())


_PRODUCT_CACHE = RequestScopedCache()
_LATEST_ORDERS = RequestScopedCache()


def _cache_file(name: str, legacy_path: Path) -> Path:
    """Keep persisted product/order data isolated by user and selected WB shop."""
    if not get_request_user_id():
        return legacy_path
    token = get_request_wb_token() or ""
    if not token:
        return get_user_storage_dir() / name
    shop_key = hashlib.sha256(token.encode("utf-8")).hexdigest()[:24]
    return get_user_storage_dir() / "shops" / shop_key / name


@router.get("/stats")
async def get_order_status_stats(shop_id: Optional[str] = Query(None), user: Dict[str, Any] = Depends(current_user)):
    """Return global status counts without downloading/enriching full order cards."""
    settings = load_settings()
    if settings.demo_mode or not settings.wb_token:
        return {"total": 0, "new": 0, "assembly": 0, "complete": 0}

    client = WildberriesClient(settings.wb_token)
    try:
        new_task = asyncio.create_task(client.get_new_orders())
        # Only active supplies are needed to separate "assembly" from "new".
        # Avoid fetching recent completed supplies just to refresh these counters.
        supplies_task = asyncio.create_task(client.get_all_supplies(active_only=True))
        new_orders, supplies = await asyncio.gather(new_task, supplies_task)

        semaphore = asyncio.Semaphore(8)

        async def fetch_supply_ids(supply: Dict[str, Any]):
            async with semaphore:
                supply_id = str(supply.get("id") or "")
                if not supply_id:
                    return bool(supply.get("done")), []
                return bool(supply.get("done")), await client.get_supply_order_ids(supply_id)

        results = await asyncio.gather(
            *(fetch_supply_ids(supply) for supply in supplies),
            return_exceptions=True,
        )
        if any(isinstance(result, BaseException) for result in results):
            first_error = next(result for result in results if isinstance(result, BaseException))
            raise HTTPException(status_code=502, detail=f"Ҳисоби заказҳои поставка аз WB нопурра аст: {first_error}")

        assembly_ids = set()
        for _is_done, order_ids in results:
            assembly_ids.update(order_ids)
        new_ids = {int(order["id"]) for order in new_orders if order.get("id") is not None}
        new_ids.difference_update(assembly_ids)
        return {"new": len(new_ids), "assembly": len(assembly_ids)}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Ҳисобҳои статус аз WB гирифта нашуданд: {exc}") from exc


def load_product_cache():
    global _PRODUCT_CACHE
    cache_file = _cache_file("products_cache.json", CACHE_FILE)
    if cache_file.exists():
        try:
            with open(cache_file, "r", encoding="utf-8") as f:
                data = json.load(f)
                _PRODUCT_CACHE.clear()
                _PRODUCT_CACHE.update({int(k): v for k, v in data.items()})
        except Exception:
            _PRODUCT_CACHE.clear()
    else:
        _PRODUCT_CACHE.clear()


def save_product_cache():
    cache_file = _cache_file("products_cache.json", CACHE_FILE)
    try:
        cache_file.parent.mkdir(parents=True, exist_ok=True)
        with open(cache_file, "w", encoding="utf-8") as f:
            json.dump(dict(_PRODUCT_CACHE.items()), f, ensure_ascii=False, indent=2)
    except Exception:
        pass


def load_orders_cache():
    global _LATEST_ORDERS
    cache_file = _cache_file("orders_cache.json", ORDERS_CACHE_FILE)
    if cache_file.exists():
        try:
            with open(cache_file, "r", encoding="utf-8") as f:
                data = json.load(f)
                _LATEST_ORDERS.clear()
                _LATEST_ORDERS.update({int(k): v for k, v in data.items()})
        except Exception:
            _LATEST_ORDERS.clear()
    else:
        _LATEST_ORDERS.clear()


def save_orders_cache():
    cache_file = _cache_file("orders_cache.json", ORDERS_CACHE_FILE)
    try:
        cache_file.parent.mkdir(parents=True, exist_ok=True)
        with open(cache_file, "w", encoding="utf-8") as f:
            json.dump(dict(_LATEST_ORDERS.items()), f, ensure_ascii=False, indent=2)
    except Exception:
        pass


def get_cached_order(order_id: int) -> Optional[Dict[str, Any]]:
    return _LATEST_ORDERS.get(int(order_id))


load_product_cache()
load_orders_cache()


def get_wb_basket_host(vol: int) -> str:
    """Determine Wildberries CDN basket host by volume range"""
    if 0 <= vol <= 143: return "basket-01"
    elif 144 <= vol <= 287: return "basket-02"
    elif 288 <= vol <= 431: return "basket-03"
    elif 432 <= vol <= 719: return "basket-04"
    elif 720 <= vol <= 1007: return "basket-05"
    elif 1008 <= vol <= 1061: return "basket-06"
    elif 1062 <= vol <= 1115: return "basket-07"
    elif 1116 <= vol <= 1169: return "basket-08"
    elif 1170 <= vol <= 1313: return "basket-09"
    elif 1314 <= vol <= 1601: return "basket-10"
    elif 1602 <= vol <= 1655: return "basket-11"
    elif 1656 <= vol <= 1919: return "basket-12"
    elif 1920 <= vol <= 2045: return "basket-13"
    elif 2046 <= vol <= 2189: return "basket-14"
    elif 2190 <= vol <= 2405: return "basket-15"
    elif 2406 <= vol <= 2621: return "basket-16"
    elif 2622 <= vol <= 2837: return "basket-17"
    elif 2838 <= vol <= 3053: return "basket-18"
    elif 3054 <= vol <= 3269: return "basket-19"
    elif 3270 <= vol <= 3485: return "basket-20"
    elif 3486 <= vol <= 3701: return "basket-21"
    else: return "basket-22"


def get_wb_image_url(nm_id: int) -> str:
    """Generate official Wildberries CDN photo URL from nmId (card ID)"""
    if not nm_id:
        return ""
    vol = nm_id // 100000
    part = nm_id // 1000
    host = get_wb_basket_host(vol)
    return f"https://{host}.wbbasket.ru/vol{vol}/part{part}/{nm_id}/images/c246x328/1.webp"


async def fetch_wb_product_title(client: httpx.AsyncClient, nm_id: int) -> Optional[str]:
    """Fetch real product title from WB basket card.json"""
    if not nm_id:
        return None
    if nm_id in _PRODUCT_CACHE and _PRODUCT_CACHE[nm_id].get("title"):
        return _PRODUCT_CACHE[nm_id]["title"]

    vol = nm_id // 100000
    part = nm_id // 1000
    host = get_wb_basket_host(vol)
    url = f"https://{host}.wbbasket.ru/vol{vol}/part{part}/{nm_id}/info/ru/card.json"

    try:
        res = await client.get(url, timeout=3.0)
        if res.status_code == 200:
            data = res.json()
            title = data.get("imt_name") or data.get("subj_name")
            if title:
                photo_url = get_wb_image_url(nm_id)
                _PRODUCT_CACHE[nm_id] = {"title": title, "photoUrl": photo_url}
                return title
    except Exception:
        pass
    return None


async def enrich_orders_with_wb_titles(orders: List[Dict[str, Any]]):
    """Enrich orders from the local WB catalog first, then fetch missing WB card titles."""
    # WB FBS orders can omit nmId/title in some supply responses. The seller
    # article and barcode are still present, so use the locally synchronized WB
    # catalog to recover the real card name and photo without one request/order.
    try:
        products = get_all_products_from_sqlite()
        by_nm = {int(p["nm_id"]): p for p in products if p.get("nm_id")}
        by_article = {
            str(p.get("vendor_code") or "").strip().casefold(): p
            for p in products if str(p.get("vendor_code") or "").strip()
        }
        by_barcode = {
            str(p.get("barcode") or "").strip(): p
            for p in products if str(p.get("barcode") or "").strip()
        }
        # The same seller article can have several historical order IDs. Keep
        # the best already-resolved WB card metadata as a fallback when a
        # particular order's nmID is missing from the local catalogue.
        cached_by_article: Dict[str, Dict[str, Any]] = {}
        for cached in _LATEST_ORDERS.values():
            cached_article = str(cached.get("article") or cached.get("supplierArticle") or "").strip().casefold()
            cached_title = str(cached.get("title") or "").strip()
            if not cached_article or not cached_title or cached_title.casefold() == cached_article:
                continue
            current = cached_by_article.get(cached_article)
            if current is None or (not (current.get("photoUrl") or current.get("photo_url")) and (cached.get("photoUrl") or cached.get("photo_url"))):
                cached_by_article[cached_article] = cached
        for order in orders:
            # The normal orders feed often already resolved the card details
            # for this same order. Reuse those WB results when the supply feed
            # only carries the seller article, rather than showing the code.
            try:
                cached_order = _LATEST_ORDERS.get(int(order.get("id") or 0))
            except (TypeError, ValueError):
                cached_order = None
            if cached_order:
                article_value = str(order.get("article") or "").strip()
                cached_title = str(cached_order.get("title") or "").strip()
                current_title = str(order.get("title") or "").strip()
                if cached_title and (not current_title or current_title.casefold() == article_value.casefold()):
                    if cached_title.casefold() != article_value.casefold():
                        order["title"] = cached_title
                if not order.get("photoUrl"):
                    order["photoUrl"] = cached_order.get("photoUrl") or cached_order.get("photo_url") or ""
                if not (order.get("nmId") or order.get("nmID")):
                    order["nmId"] = cached_order.get("nmId") or cached_order.get("nmID") or 0

            nm_id = order.get("nmId") or order.get("nmID") or order.get("nm_id")
            article = str(order.get("article") or order.get("supplierArticle") or "").strip()
            if article:
                cached_product = cached_by_article.get(article.casefold())
                if cached_product:
                    cached_title = str(cached_product.get("title") or "").strip()
                    if cached_title and (not order.get("title") or str(order.get("title")).strip().casefold() == article.casefold()):
                        order["title"] = cached_title
                    cached_photo = cached_product.get("photoUrl") or cached_product.get("photo_url") or ""
                    if cached_photo and (not order.get("title") or str(order.get("title")).strip().casefold() == cached_title.casefold()):
                        order["photoUrl"] = cached_photo
            skus = order.get("skus") or []
            if isinstance(skus, str):
                skus = [skus]
            product = None
            if nm_id:
                try:
                    product = by_nm.get(int(nm_id))
                except (TypeError, ValueError):
                    pass
            if product is None and article:
                product = by_article.get(article.casefold())
            if product is None:
                product = next((by_barcode.get(str(sku).strip()) for sku in skus if by_barcode.get(str(sku).strip())), None)
            if not product:
                continue

            product_nm = int(product.get("nm_id") or 0)
            if product_nm:
                order["nmId"] = product_nm
                if product.get("title"):
                    _PRODUCT_CACHE[product_nm] = {
                        "title": str(product["title"]),
                        "photoUrl": product.get("photo_url") or get_wb_image_url(product_nm),
                    }
            # Prefer the synchronized WB card title over an article or an
            # incomplete title that the FBS order endpoint may return.
            if product.get("title"):
                order["title"] = product["title"]
            if product.get("photo_url"):
                order["photoUrl"] = product["photo_url"]
            elif product_nm and not order.get("photoUrl"):
                order["photoUrl"] = get_wb_image_url(product_nm)
    except Exception as exc:
        print(f"Local product catalog enrichment unavailable: {exc}")

    # When an order's WB card is not in SQLite yet, ask the Content API for
    # just the missing nmIDs. This avoids a full catalogue download during
    # every order refresh; successful cards are persisted for future requests.
    missing_card_ids = set()
    for order in orders:
        try:
            nm_id = int(order.get("nmId") or order.get("nmID") or order.get("nm_id") or 0)
        except (TypeError, ValueError):
            nm_id = 0
        if not nm_id:
            continue
        article = str(order.get("article") or order.get("supplierArticle") or "").strip()
        title = str(order.get("title") or "").strip()
        if not title or title.casefold() == article.casefold() or not order.get("photoUrl"):
            missing_card_ids.add(nm_id)

    settings = load_settings()
    # Prefer the dedicated Content token, but don't let a malformed saved
    # value block lookup when the primary token is valid and has Content scope.
    content_token = settings.wb_content_token
    if not content_token or not content_token.isascii():
        content_token = settings.wb_token if settings.wb_token.isascii() else ""
    if missing_card_ids and content_token and content_token.isascii():
        semaphore = asyncio.Semaphore(2)

        async def fetch_card(client: httpx.AsyncClient, nm_id: int):
            async with semaphore:
                wb_client = WildberriesClient(content_token)
                try:
                    response = await client.post(
                        "https://content-api.wildberries.ru/content/v2/get/cards/list",
                        headers=wb_client.headers,
                        json={
                            "settings": {
                                "cursor": {"limit": 1},
                                "filter": {"textSearch": str(nm_id), "withPhoto": -1},
                            }
                        },
                    )
                    if response.status_code != 200:
                        return None
                    cards = response.json().get("cards") or []
                    return next(
                        (card for card in cards if int(card.get("nmID") or card.get("nmId") or 0) == nm_id),
                        None,
                    )
                except (httpx.HTTPError, ValueError, TypeError):
                    return None

        try:
            async with shared_http_client() as client:
                cards = await asyncio.gather(
                    *(fetch_card(client, nm_id) for nm_id in missing_card_ids),
                    return_exceptions=True,
                )
            valid_cards = [card for card in cards if isinstance(card, dict)]
            if valid_cards:
                # Local import avoids a module cycle: product_sync uses the
                # basket URL helpers from this module.
                from app.services.product_sync import sync_wb_cards_to_sqlite
                sync_wb_cards_to_sqlite(valid_cards)
                for card in valid_cards:
                    nm_id = int(card.get("nmID") or card.get("nmId") or 0)
                    title = str(card.get("title") or card.get("imt_name") or card.get("subjectName") or "").strip()
                    photos = card.get("photos") or []
                    first_photo = photos[0] if photos and isinstance(photos[0], dict) else {}
                    photo_url = first_photo.get("big") or first_photo.get("c246x328") or get_wb_image_url(nm_id)
                    if nm_id and title:
                        _PRODUCT_CACHE[nm_id] = {"title": title, "photoUrl": photo_url}
                        for order in orders:
                            try:
                                order_nm = int(order.get("nmId") or order.get("nmID") or order.get("nm_id") or 0)
                            except (TypeError, ValueError):
                                continue
                            if order_nm == nm_id:
                                order["title"] = title
                                order["photoUrl"] = photo_url
        except Exception as exc:
            print(f"WB card lookup unavailable: {exc}")

    needed_nms = {o.get("nmId") for o in orders if o.get("nmId") and o.get("nmId") not in _PRODUCT_CACHE}
    if not needed_nms:
        return

    # Reuse the local seller catalog before making any network calls.
    try:
        local_products = get_product_titles_by_nms(list(needed_nms))
        for nm_id, product in local_products.items():
            if product.get("title"):
                _PRODUCT_CACHE[nm_id] = {
                    "title": product["title"],
                    "photoUrl": product.get("photoUrl") or get_wb_image_url(nm_id),
                }
        needed_nms = {nm_id for nm_id in needed_nms if int(nm_id) not in local_products}
    except Exception as exc:
        print(f"Local product title cache unavailable: {exc}")
    if not needed_nms:
        save_product_cache()
        return

    # Product titles are fetched once per distinct nmId with a small concurrency
    # cap. Unbounded gather can open hundreds of sockets for a large order batch.
    semaphore = asyncio.Semaphore(12)
    async def fetch_limited(client: httpx.AsyncClient, nm_id: int):
        async with semaphore:
            return await fetch_wb_product_title(client, nm_id)

    async with shared_http_client() as client:
        tasks = [fetch_limited(client, nm) for nm in needed_nms]
        await asyncio.gather(*tasks, return_exceptions=True)

    save_product_cache()


def normalize_wb_order(order: Dict[str, Any], status_name: str = "new") -> Dict[str, Any]:
    """Normalize WB order format for consistent frontend usage with photo & name priority"""
    oid = order.get("id", 0)
    nm_id = order.get("nmId", 0)
    skus = order.get("skus", [])
    price_kopecks = order.get("price", 0)
    converted_price = order.get("convertedPrice", price_kopecks // 100 if price_kopecks > 1000 else price_kopecks)

    # Photo URL: either already provided or calculated from WB CDN
    photo_url = order.get("photoUrl")
    if not photo_url and nm_id:
        photo_url = get_wb_image_url(nm_id)

    # Title priority: Cache -> order.title -> human fallback
    cached_info = _PRODUCT_CACHE.get(nm_id, {}) if nm_id else {}
    title = cached_info.get("title") or order.get("title")
    if not title:
        article = order.get("article")
        if article:
            title = f"{article}"
        elif nm_id:
            title = f"Моли Wildberries #{nm_id}"
        else:
            title = f"Заказ #{oid}"

    return {
        "id": oid,
        "rid": order.get("rid", f"rid_{oid}"),
        "createdAt": order.get("createdAt", ""),
        "warehouseId": order.get("warehouseId", 0),
        "warehouseName": order.get("warehouseName", f"Анбори #{order.get('warehouseId', 0)}"),
        "supplyId": order.get("supplyId"),
        "supplyClosedAt": order.get("supplyClosedAt", ""),
        "nmId": nm_id,
        "article": order.get("article", ""),
        "title": title,
        "photoUrl": photo_url or cached_info.get("photoUrl", ""),
        "colorCode": order.get("colorCode", ""),
        "size": order.get("size", ""),
        "price": price_kopecks,
        "convertedPrice": converted_price,
        "skus": skus,
        "orderUid": order.get("orderUid", str(oid)),
        "status": status_name,
        "statusText": (
            "Нав (Новый)" if status_name == "new"
            else ("Дар ҷамъоварӣ: " + str(order.get("supplyId", "")).split("-")[-1] if status_name == "assembly" and order.get("supplyId")
                  else "Дар ҷамъоварӣ (На сборке)" if status_name == "assembly"
                  else "Иҷро шуд")
        ),
        "deliveryType": "fbs",
        "cargoType": order.get("cargoType", 1),
        "partA": str(oid)[:2],
        "partB": str(oid)[-4:]
    }


from app.core.warehouse_db import (
    auto_deduct_for_orders,
    find_matching_warehouse_product,
    get_warehouse_db
)
from app.services.warehouse_shop_sync import sync_additional_warehouse_shops


def enrich_orders_with_warehouse_info(orders: List[Dict[str, Any]]):
    """Enrich orders with current warehouse stock and deduction status"""
    try:
        conn = get_warehouse_db()
        cursor = conn.cursor()
        cursor.execute("SELECT order_id FROM processed_wb_orders WHERE shop_id = 'main'")
        deducted_ids = {r[0] for r in cursor.fetchall()}

        for o in orders:
            oid = int(o.get("id", 0))
            o["isDeducted"] = oid in deducted_ids

            matched = find_matching_warehouse_product(
                cursor,
                str(o.get("article") or ""),
                str(o.get("title") or ""),
                [str(s) for s in o.get("skus", [])]
            )
            if matched:
                o["warehouseStock"] = round(matched["stock"], 2)
                o["warehouseUnit"] = matched["unit"] or "кг"
                o["warehouseProductName"] = matched["name"]
            else:
                o["warehouseStock"] = 0.0
                o["warehouseUnit"] = "кг"
                o["warehouseProductName"] = o.get("title", "")

        conn.close()
    except Exception:
        pass


@router.get("")
async def get_orders(
    status: Optional[str] = Query(None, description="Status filter: all, new, assembly, complete"),
    search: Optional[str] = Query(None, description="Search term for product name, order ID, or barcode"),
    sort: Optional[str] = Query("alphabet", description="Sort order: 'alphabet' (A-Z) or 'date'"),
    shop_id: Optional[str] = Query(None),
    user: Dict[str, Any] = Depends(current_user),
):
    # Cache files are private to the signed-in seller; reload them for each request.
    load_product_cache()
    load_orders_cache()
    status_str = status if isinstance(status, str) else None
    search_str = search if isinstance(search, str) else None
    sort_str = sort if isinstance(sort, str) else "alphabet"

    settings = load_settings()

    # Use Mock data if demo_mode is True or WB token is empty
    if settings.demo_mode or not settings.wb_token:
        orders = []
        live_new_orders_fetched = False
    else:
        # Fetch from Wildberries API
        client = WildberriesClient(settings.wb_token)
        live_new_orders_fetched = False
        try:
            raw_orders = []
            new_raw_orders = []
            supply_closed_at_by_id: Dict[str, str] = {}

            # These two API calls do not depend on each other; overlap their latency.
            new_orders_task = (
                asyncio.create_task(client.get_new_orders())
                if status_str in (None, "new", "all") else None
            )
            supplies_task = (
                asyncio.create_task(client.get_all_supplies(active_only=status_str == "assembly"))
                if status_str in ("assembly", "complete", "all") else None
            )

            # ── 1. NEW orders (not yet in any supply) ──────────────────────────
            if status_str in (None, "new", "all"):
                try:
                    wb_new_orders = await new_orders_task
                    live_new_orders_fetched = True
                    new_raw_orders = list(wb_new_orders)
                    for o in wb_new_orders:
                        o["_status"] = "new"
                    raw_orders.extend(wb_new_orders)
                except Exception:
                    pass

            # ── 2. Orders inside supplies (active and recently completed) ───────
            if status_str in ("assembly", "complete", "all"):
                supply_lookup_errors = []
                order_page_error = None
                try:
                    supplies = await supplies_task
                    supply_closed_at_by_id = {
                        str(supply.get("id")): str(supply.get("closedAt"))
                        for supply in supplies
                        if supply.get("id") and supply.get("closedAt")
                    }
                    supply_id_map: Dict[int, tuple[str, str]] = {}  # orderId -> (supplyId, order status)

                    async def get_supply_ids_limited(supply: Dict[str, Any], semaphore: asyncio.Semaphore):
                        sid = str(supply.get("id", ""))
                        if not sid:
                            return sid, bool(supply.get("done")), []
                        async with semaphore:
                            return sid, bool(supply.get("done")), await client.get_supply_order_ids(sid)

                    # Supply membership is independent per supply. Fetch it concurrently
                    # (under the Marketplace API burst limit) instead of N serial TLS calls.
                    supply_semaphore = asyncio.Semaphore(8)
                    supply_results = await asyncio.gather(
                        *(get_supply_ids_limited(supply, supply_semaphore) for supply in supplies),
                        return_exceptions=True,
                    )
                    for result in supply_results:
                        if isinstance(result, BaseException):
                            supply_lookup_errors.append(str(result))
                            continue
                        sid, is_done, order_ids = result
                        order_status = "complete" if is_done else "assembly"
                        if status_str == "complete" and not is_done:
                            continue
                        for oid in order_ids:
                            supply_id_map[oid] = (sid, order_status)

                    if supply_id_map:
                        # Fetch all recent orders with FULL details (nmId, article, skus, etc.)
                        # and filter to keep only those belonging to a supply
                        existing_ids = {
                            int(o["id"]) for o in raw_orders
                            if o.get("id") is not None
                        }
                        supply_order_ids_set = set(supply_id_map.keys())
                        raw_orders_by_id = {int(o["id"]): o for o in raw_orders if o.get("id") is not None}

                        # Supply membership and closedAt are authoritative for
                        # orders returned by the New feed as well as paginated orders.
                        for oid, (supply_id, order_status) in supply_id_map.items():
                            existing_order = raw_orders_by_id.get(oid)
                            if existing_order:
                                existing_order["supplyId"] = supply_id
                                existing_order["_status"] = order_status
                                if supply_closed_at_by_id.get(supply_id):
                                    existing_order["supplyClosedAt"] = supply_closed_at_by_id[supply_id]

                        # Reuse product details already fetched during the current
                        # session before walking WB's paginated order feed. Supply IDs
                        # are authoritative for membership/status; cache provides the
                        # product identity needed by grouping and labels.
                        for oid, (supply_id, order_status) in supply_id_map.items():
                            if oid in existing_ids:
                                continue
                            cached = _LATEST_ORDERS.get(int(oid))
                            if cached:
                                cached_order = dict(cached)
                                cached_order["_status"] = order_status
                                cached_order["supplyId"] = supply_id
                                cached_order["supplyClosedAt"] = supply_closed_at_by_id.get(supply_id)
                                raw_orders.append(cached_order)
                                existing_ids.add(oid)

                        # Paginate through GET /api/v3/orders to find matching orders
                        nxt = 0
                        found = len(supply_order_ids_set.intersection(existing_ids))
                        needed = len(supply_order_ids_set)
                        for _page in range(20):  # max 20 pages = 20,000 orders
                            if found >= needed:
                                break
                            try:
                                res = await client.get_orders(limit=1000, next_id=nxt)
                                page_orders = res.get("orders", [])
                                if not page_orders:
                                    break
                                for o in page_orders:
                                    try:
                                        oid = int(o.get("id"))
                                    except (TypeError, ValueError):
                                        continue
                                    if oid in supply_order_ids_set and oid not in existing_ids:
                                        o["id"] = oid
                                        supply_id, order_status = supply_id_map[oid]
                                        o["_status"] = order_status
                                        o["supplyId"] = supply_id
                                        o["supplyClosedAt"] = supply_closed_at_by_id.get(supply_id)
                                        raw_orders.append(o)
                                        existing_ids.add(oid)
                                        found += 1
                                nxt = res.get("next", 0)
                                if not nxt or found >= needed:
                                    break
                            except Exception as exc:
                                order_page_error = str(exc)
                                break

                    # Do not silently report an empty list when WB returned supply IDs
                    # but failed to provide order details. This is useful to distinguish
                    # a genuinely empty supply from a pagination/API problem.
                    unresolved_supply_orders = len(set(supply_id_map) - {int(o.get("id", 0)) for o in raw_orders}) if 'supply_id_map' in locals() else 0
                    if status_str == "assembly" and (unresolved_supply_orders or supply_lookup_errors):
                        reasons = []
                        if supply_lookup_errors:
                            reasons.append(f"{len(supply_lookup_errors)} поставка(ҳо): {supply_lookup_errors[0]}")
                        if order_page_error:
                            reasons.append(f"тафсилоти заказ: {order_page_error}")
                        if unresolved_supply_orders and not reasons:
                            reasons.append("WB барои як қисми ID-ҳои поставка маълумоти молро барнагардонд")
                        if unresolved_supply_orders:
                            supply_orders_warning = (
                                f"{unresolved_supply_orders} заказ маълумоти мол надорад; " + "; ".join(reasons)
                            )
                        else:
                            supply_orders_warning = "Маълумоти баъзе поставкаҳо гирифта нашуд: " + "; ".join(reasons)
                    else:
                        supply_orders_warning = None
                except Exception as exc:
                    # Preserve the exact failure for the UI rather than hiding the
                    # whole supply-grouping panel behind an empty response.
                    supply_orders_warning = f"Маълумоти поставкаҳо аз WB гирифта нашуд: {exc}"

            # Automatically fetch real WB product titles & photos for all cards
            for raw_order in raw_orders:
                supply_id = str(raw_order.get("supplyId") or "")
                if supply_id and supply_closed_at_by_id.get(supply_id):
                    raw_order["supplyClosedAt"] = supply_closed_at_by_id[supply_id]
            await enrich_orders_with_wb_titles(raw_orders)

            # A successful empty WB response means this shop currently has no
            # orders for the requested status. Never replace it with a previous
            # cached list; the cache is only a fallback for actual request errors.
            orders = [normalize_wb_order(o, o.get("_status", "new")) for o in raw_orders]
            for o in orders:
                _LATEST_ORDERS[int(o["id"])] = o
            save_orders_cache()

            # Only deduct from an actual successful WB response; never from demo or stale cache.
            if live_new_orders_fetched and status_str in (None, "new", "all"):
                new_orders = [normalize_wb_order(o, "new") for o in new_raw_orders]
                deduction_result = auto_deduct_for_orders(new_orders, "main", "Мағозаи асосӣ")
                if deduction_result.get("processed_count") or deduction_result.get("unmatched_count"):
                    print("WB stock sync:", deduction_result["message"])

            # Poll extra warehouse accounts regardless of the currently selected order tab.
            if status_str in (None, "new", "assembly", "all"):
                extra_results = await sync_additional_warehouse_shops()
                for shop_result in extra_results:
                    if shop_result.get("processed_count") or shop_result.get("unmatched_count") or shop_result.get("error"):
                        print("WB extra shop stock sync:", shop_result.get("shop_name"), shop_result.get("message") or shop_result.get("error"))

        except Exception as e:
            error_msg = str(e)
            if _LATEST_ORDERS:
                orders = list(_LATEST_ORDERS.values())
                if status_str and status_str != "all":
                    orders = [o for o in orders if o.get("status") == status_str]
            else:
                # Extra warehouse shops remain active even if the primary WB token is unavailable.
                if status_str in (None, "new", "all"):
                    extra_results = await sync_additional_warehouse_shops()
                    for shop_result in extra_results:
                        if shop_result.get("error"):
                            print("WB extra shop stock sync:", shop_result.get("shop_name"), shop_result["error"])
                return {
                    "orders": [],
                    "grouped": [],
                    "stats": {"total": 0, "new": 0, "assembly": 0, "complete": 0},
                    "is_mock": False,
                    "live_new_orders_fetched": False,
                    "error": f"Хатои дархост ба Wildberries: {error_msg}"
                }

    # Enrich orders with current warehouse stock and deduction status
    enrich_orders_with_warehouse_info(orders)

    # Apply search filter if present (by Title, ID, Barcode, Article)
    if search_str:
        s = search_str.strip().lower()
        orders = [
            o for o in orders
            if s in str(o.get("title", "")).lower()
            or s in str(o.get("id", "")).lower()
            or s in str(o.get("article", "")).lower()
            or any(s in str(sku).lower() for sku in o.get("skus", []))
        ]

    # Alphabetical sorting by product title (А-Я), as required by TZ
    if sort_str == "alphabet":
        orders.sort(key=lambda o: (str(o.get("title") or "").strip().lower(), int(o.get("id") or 0)))

    # Summary statistics
    total_count = len(orders)
    new_count = sum(1 for o in orders if o.get("status") == "new")
    assembly_count = sum(1 for o in orders if o.get("status") == "assembly")
    complete_count = sum(1 for o in orders if o.get("status") == "complete")

    # Grouped summary by product name (бо тартиби алифбо)
    grouped_map = {}
    for o in orders:
        t = o.get("title", f"Заказ #{o.get('id')}")
        if t not in grouped_map:
            grouped_map[t] = {
                "title": t,
                "count": 0,
                "order_ids": [],
                "article": o.get("article", ""),
                "photoUrl": o.get("photoUrl", ""),
                "warehouseStock": o.get("warehouseStock", 0.0),
                "warehouseUnit": o.get("warehouseUnit", "кг"),
                "isDeducted": o.get("isDeducted", False)
            }
        grouped_map[t]["count"] += 1
        grouped_map[t]["order_ids"].append(o.get("id"))
        if not o.get("isDeducted", False):
            grouped_map[t]["isDeducted"] = False

    grouped_list = sorted(list(grouped_map.values()), key=lambda g: g["title"].lower())

    return {
        "orders": orders,
        "grouped": grouped_list,
        "stats": {
            "total": total_count,
            "new": new_count,
            "assembly": assembly_count,
            "complete": complete_count
        },
        "is_mock": False,
        "error": locals().get("supply_orders_warning"),
        "live_new_orders_fetched": live_new_orders_fetched
    }


@router.post("/accept-and-process")
async def accept_and_process_orders():
    """
    Раванди ягона аз рӯи ТЗ:
    1. Гирифтани супоришҳои нав аз WB
    2. Ҷобаҷокунӣ бо тартиби алифбо (А-Я)
    3. Хуруҷи автоматӣ аз остаткаи амбор (Авто-списание)
    """
    settings = load_settings()
    if settings.demo_mode or not settings.wb_token:
        raise HTTPException(status_code=409, detail="Включите Live-режим и укажите токен WB для реального списания со склада.")

    orders_res = await get_orders(status="new", sort="alphabet")
    if not orders_res.get("live_new_orders_fetched"):
        raise HTTPException(status_code=503, detail="Не удалось получить актуальные заказы WB. Остатки не изменены.")
    orders = orders_res.get("orders", [])

    # Deduct stock for all newly received orders
    deduction_result = auto_deduct_for_orders(orders)

    # Re-enrich orders with updated stock
    enrich_orders_with_warehouse_info(orders)

    return {
        "success": True,
        "orders_count": len(orders),
        "deductions_count": deduction_result.get("processed_count", 0),
        "deduction_details": deduction_result.get("deductions", []),
        "message": deduction_result.get("message", "Заказҳо қабул ва аз амбор каср шуданд."),
        "orders": orders
    }


@router.get("/new")
async def get_new_orders():
    """Direct shortcut to fetch only new FBS orders"""
    return await get_orders(status="new")


@router.post("/{order_id}/status")
async def update_order_status(order_id: int, new_status: str = Query(..., description="Target status: assembly, complete")):
    settings = load_settings()
    if settings.demo_mode or not settings.wb_token:
        raise HTTPException(status_code=409, detail="Барои тағйир додани ҳолати заказ токени WB-и мағозаи худро пайваст кунед.")
    else:
        return {"status": "success", "message": "Статус нав карда шуд"}
