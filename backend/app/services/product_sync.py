import asyncio
from typing import Dict, Any, List, Optional
import httpx
from app.core.sqlite_db import get_product_from_sqlite, save_product_to_sqlite
from app.api.orders import get_wb_basket_host, get_wb_image_url
from app.services.wb_client import shared_http_client


async def sync_single_product_from_wb(client: httpx.AsyncClient, nm_id: int) -> Optional[Dict[str, Any]]:
    """Fetch all attributes for a product from Wildberries card.json and save to SQLite"""
    if not nm_id:
        return None

    vol = nm_id // 100000
    part = nm_id // 1000
    host = get_wb_basket_host(vol)
    url = f"https://{host}.wbbasket.ru/vol{vol}/part{part}/{nm_id}/info/ru/card.json"

    try:
        res = await client.get(url, timeout=4.0)
        if res.status_code == 200:
            data = res.json()
            options = {opt.get("name", ""): opt.get("value", "") for opt in data.get("options", [])}

            # Extract fields matching user's exact label format
            title = data.get("imt_name") or data.get("subj_name") or f"Моли WB #{nm_id}"
            country = options.get("Страна производства") or options.get("Страна производитель") or "Россия"
            weight = options.get("Вес товара без упаковки (г)") or options.get("Вес с упаковкой (кг)") or "500 гр."
            shelf_life = options.get("Срок годности") or "12 месяцев"
            composition = options.get("Состав", "")

            # If weight is plain number, format it nicely
            if weight.isdigit():
                weight = f"{weight} гр."

            product_info = {
                "nmId": nm_id,
                "title": title,
                "country": country,
                "weight": weight,
                "shelfLife": shelf_life,
                "productionYear": "09.2024 г.",
                "composition": composition,
                "email": "info@abcnuts.ru",
                "website": "www.eastnuts.ru",
                "photoUrl": get_wb_image_url(nm_id),
                "vendorCode": data.get("vendor_code", "")
            }

            save_product_to_sqlite(product_info)
            return product_info
    except Exception as e:
        print(f"Error syncing {nm_id}: {e}")
    return None


async def sync_all_products_to_sqlite(nm_ids: List[int]) -> int:
    """Sync list of nm_ids concurrently to SQLite database"""
    unique_ids = list(set(nm_ids))
    if not unique_ids:
        return 0

    synced_count = 0
    semaphore = asyncio.Semaphore(12)
    async def sync_limited(client: httpx.AsyncClient, nm_id: int):
        async with semaphore:
            return await sync_single_product_from_wb(client, nm_id)

    async with shared_http_client() as client:
        tasks = [sync_limited(client, nm) for nm in unique_ids]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        for r in results:
            if isinstance(r, dict):
                synced_count += 1

    return synced_count


def _card_characteristics(card: Dict[str, Any]) -> Dict[str, str]:
    result: Dict[str, str] = {}
    for item in card.get("characteristics") or []:
        if not isinstance(item, dict) or not item.get("name"):
            continue
        value = item.get("value", "")
        if isinstance(value, list):
            value = ", ".join(str(part) for part in value if part is not None)
        if value is not None:
            result[str(item["name"]).strip().lower()] = str(value).strip()
    return result


def _find_characteristic(values: Dict[str, str], *fragments: str) -> str:
    for name, value in values.items():
        if value and any(fragment in name for fragment in fragments):
            return value
    return ""


def _map_wb_card(card: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    nm_id = card.get("nmID") or card.get("nmId")
    if not nm_id:
        return None
    old = get_product_from_sqlite(int(nm_id)) or {}
    characteristics = _card_characteristics(card)
    country = _find_characteristic(characteristics, "страна производства", "страна-производитель", "страна производитель")
    weight = _find_characteristic(characteristics, "вес товара без упаковки", "вес с упаковкой", "вес товара")
    shelf_life = _find_characteristic(characteristics, "срок годности")
    composition = _find_characteristic(characteristics, "состав")
    sizes = card.get("sizes") or []
    barcodes = list(dict.fromkeys(
        str(sku).strip()
        for size in sizes if isinstance(size, dict)
        for sku in (size.get("skus") or [])
        if sku is not None and str(sku).strip()
    ))
    photos = card.get("photos") or []
    first_photo = photos[0] if photos and isinstance(photos[0], dict) else {}
    photo_url = first_photo.get("big") or first_photo.get("c246x328") or ""

    return {
        "nmId": int(nm_id),
        "vendorCode": card.get("vendorCode") or old.get("vendor_code", ""),
        "title": card.get("title") or card.get("imt_name") or card.get("subjectName") or old.get("title") or f"Моли WB #{nm_id}",
        "country": country or old.get("country") or "Россия",
        "weight": weight or old.get("weight") or "500 гр.",
        "shelfLife": shelf_life or old.get("shelf_life") or "12 месяцев",
        "productionYear": old.get("production_date") or "09.2024 г.",
        "composition": composition or old.get("composition") or "",
        "brand": card.get("brand") or old.get("brand") or "",
        "email": old.get("email") or "info@abcnuts.ru",
        "website": old.get("website") or "www.eastnuts.ru",
        "photoUrl": photo_url or old.get("photo_url") or "",
        "barcode": "; ".join(barcodes) or old.get("barcode") or "",
        "wb_card_data": card,
    }


def sync_wb_cards_to_sqlite(cards: List[Dict[str, Any]]) -> int:
    """Save full Content API cards plus commonly used label fields into SQLite."""
    saved = 0
    for card in cards:
        if not isinstance(card, dict):
            continue
        product = _map_wb_card(card)
        if not product:
            continue
        save_product_to_sqlite(product)
        saved += 1
    return saved
