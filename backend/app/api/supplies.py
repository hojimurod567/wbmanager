"""
Supplies (Поставки) API
Covers the full WB FBS workflow:
  1. List active supplies from WB
  2. Create new supply
  3. Add orders to supply (orders move to assembly → WB stickers become available)
  4. Get WB stickers for assembly orders
  5. Get supply QR barcode
  6. Deliver/close supply
"""
import asyncio
from datetime import date, datetime, timedelta
from typing import Any, List, Optional
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel
import httpx
from app.core.config import load_settings
from app.services.wb_client import WildberriesClient
from app.api.orders import enrich_orders_with_wb_titles, normalize_wb_order

router = APIRouter(prefix="/api/supplies", tags=["Supplies"])
_COLLECT_ALL_LOCK = asyncio.Lock()


# ── Request Models ──────────────────────────────────────────────────────────

class CreateSupplyRequest(BaseModel):
    name: str = ""


class AddOrdersRequest(BaseModel):
    order_ids: List[int]


class SetSupplyExpirationRequest(BaseModel):
    expiration_date: str


class CreateAndAddRequest(BaseModel):
    """Create a new supply and immediately add orders to it"""
    name: str = ""
    order_ids: List[int]


# ── Endpoints ───────────────────────────────────────────────────────────────

@router.get("")
async def list_supplies(active_only: bool = False):
    """
    Возвращает список поставок из Wildberries.
    active_only=true — только активные (не закрытые).
    """
    settings = load_settings()
    if settings.demo_mode or not settings.wb_token:
        return {
            "supplies": [],
            "is_mock": False,
            "notice": "Барои дидани поставкаҳои худ токени WB-и мағозаро пайваст кунед."
        }

    client = WildberriesClient(settings.wb_token)
    try:
        supplies = await asyncio.wait_for(
            client.get_all_supplies(active_only=active_only),
            timeout=40.0
        )
        # The UI expects a display name; WB may omit it for older supplies.
        for supply in supplies:
            supply.setdefault("name", supply.get("id", "Поставка"))
        return {
            "supplies": supplies,
            "is_mock": False
        }
    except asyncio.TimeoutError:
        raise HTTPException(status_code=504, detail="Wildberries долго не отвечает при загрузке поставок. Повторите обновление.")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Хатои гирифтани поставкаҳо: {str(e)}")


@router.post("")
async def create_supply(payload: CreateSupplyRequest):
    """
    Создать новую поставку в Wildberries.
    POST /api/v3/supplies
    """
    settings = load_settings()
    if settings.demo_mode or not settings.wb_token:
        raise HTTPException(status_code=409, detail="Пеш аз сохтани поставка токени WB-и мағозаро пайваст кунед.")

    client = WildberriesClient(settings.wb_token)
    try:
        result = await asyncio.wait_for(
            client.create_supply(payload.name or _default_supply_name()),
            timeout=35.0
        )
        return {
            "id": result.get("id"),
            "name": payload.name or _default_supply_name(),
            "is_mock": False
        }
    except (asyncio.TimeoutError, httpx.TimeoutException):
        raise HTTPException(
            status_code=504,
            detail="Wildberries не подтвердил создание поставки за 35 секунд. Обновите список поставок перед повторной попыткой."
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Wildberries отказал в создании поставки: {str(e) or type(e).__name__}")


@router.post("/create-and-add")
async def create_supply_and_add_orders(payload: CreateAndAddRequest):
    """
    Создать поставку и сразу добавить в неё заказы.
    После этого заказы переходят в статус 'assembly' и WB выдаёт стикеры с QR.
    """
    settings = load_settings()
    if not payload.order_ids:
        raise HTTPException(status_code=400, detail="Лутфан ҳадди аққал як заказ интихоб кунед")

    if settings.demo_mode or not settings.wb_token:
        raise HTTPException(status_code=409, detail="Пеш аз коркарди заказҳо токени WB-и мағозаро пайваст кунед.")

    client = WildberriesClient(settings.wb_token)
    try:
        # Step 1: Create supply
        supply_name = payload.name or _default_supply_name()
        try:
            supply = await asyncio.wait_for(client.create_supply(supply_name), timeout=35.0)
        except (asyncio.TimeoutError, httpx.TimeoutException):
            raise HTTPException(
                status_code=504,
                detail="Wildberries не подтвердил создание поставки за 35 секунд. Обновите список поставок перед повторной попыткой, чтобы не создать дубликат."
            )
        supply_id = supply.get("id")
        if not supply_id:
            raise HTTPException(status_code=502, detail="Wildberries ответил без ID поставки. Обновите список поставок перед повторной попыткой.")

        # Step 2: Add orders to supply (this moves orders to 'assembly' status)
        try:
            for start in range(0, len(payload.order_ids), 100):
                await asyncio.wait_for(
                    client.add_orders_to_supply(supply_id, payload.order_ids[start:start + 100]),
                    timeout=35.0
                )
        except (asyncio.TimeoutError, httpx.TimeoutException):
            raise HTTPException(
                status_code=504,
                detail=f"Поставка {supply_id} создана, но WB не подтвердил добавление всех заказов. Обновите список поставок и проверьте её содержимое перед повтором."
            )
        except Exception as e:
            raise HTTPException(
                status_code=502,
                detail=f"Поставка {supply_id} создана, но WB не добавил заказы: {str(e) or type(e).__name__}. Откройте список поставок и проверьте её содержимое."
            )

        return {
            "supply_id": supply_id,
            "name": supply_name,
            "orders_added": len(payload.order_ids),
            "order_ids": payload.order_ids,
            "is_mock": False,
            "message": f"Поставка {supply_id} эҷод шуд ва {len(payload.order_ids)} заказ ба сборка фиристода шуд ✓"
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Не удалось создать поставку в WB: {str(e) or type(e).__name__}")


@router.post("/collect-all")
async def collect_all_new_orders_by_warehouse():
    # The button can be clicked from multiple tabs. Serialize it so two requests
    # cannot both create a supply for the same warehouse at the same time.
    if _COLLECT_ALL_LOCK.locked():
        raise HTTPException(status_code=409, detail="Ҷамъоварии заказҳо аллакай иҷро шуда истодааст. Каме интизор шавед.")
    async with _COLLECT_ALL_LOCK:
        return await _collect_all_new_orders_by_warehouse()


async def _collect_all_new_orders_by_warehouse():
    """Reuse an active WB supply per warehouse, creating one only when needed."""
    settings = load_settings()
    if settings.demo_mode or not settings.wb_token:
        raise HTTPException(status_code=409, detail="Пеш аз ҷамъ кардани фармоишҳо токени WB-и мағозаро пайваст кунед.")

    client = WildberriesClient(settings.wb_token)
    try:
        new_orders = await asyncio.wait_for(client.get_new_orders(), timeout=35.0)
    except (asyncio.TimeoutError, httpx.TimeoutException):
        raise HTTPException(status_code=504, detail="Wildberries рӯйхати заказҳои навро сари вақт надод. Бори дигар нав кунед.")
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Заказҳои нав аз Wildberries гирифта нашуданд: {str(exc) or type(exc).__name__}")

    if not new_orders:
        return {
            "orders_count": 0,
            "orders_added": 0,
            "warehouse_count": 0,
            "created_count": 0,
            "reused_count": 0,
            "failed_count": 0,
            "skipped_count": 0,
            "skipped_order_ids": [],
            "groups": [],
            "message": "Фармоиши нави ҷамъшаванда ёфт нашуд.",
        }

    try:
        warehouses = await asyncio.wait_for(client.get_warehouses(), timeout=15.0)
        warehouse_names = {str(row.get("id")): str(row.get("name") or "") for row in warehouses if row.get("id") is not None}
    except Exception:
        warehouse_names = {}

    try:
        active_supplies = await asyncio.wait_for(client.get_all_supplies(active_only=True), timeout=35.0)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Поставкаҳои фаъоли WB гирифта нашуданд; барои пешгирии дубликат заказҳо коркард нашуданд: {str(exc) or type(exc).__name__}",
        )

    grouped: dict[str, dict[str, Any]] = {}
    skipped: list[int] = []
    seen_order_ids: set[int] = set()
    for order in new_orders:
        try:
            order_id = int(order.get("id"))
        except (TypeError, ValueError):
            continue
        if order_id in seen_order_ids:
            continue
        seen_order_ids.add(order_id)
        warehouse_value = order.get("warehouseId")
        warehouse_id = str(warehouse_value).strip() if warehouse_value is not None else ""
        if not warehouse_id or warehouse_id == "0":
            skipped.append(order_id)
            continue
        fallback_name = str(order.get("warehouseName") or "").strip()
        warehouse_name = warehouse_names.get(warehouse_id) or fallback_name or f"Склад #{warehouse_id}"
        group = grouped.setdefault(warehouse_id, {"warehouse_id": warehouse_id, "warehouse_name": warehouse_name, "order_ids": []})
        group["order_ids"].append(order_id)

    if not grouped and not skipped:
        return {
            "orders_count": 0,
            "orders_added": 0,
            "warehouse_count": 0,
            "created_count": 0,
            "reused_count": 0,
            "failed_count": 0,
            "skipped_count": 0,
            "skipped_order_ids": [],
            "groups": [],
            "message": "Фармоиши нави ҷамъшаванда ёфт нашуд.",
        }

    results: list[dict[str, Any]] = []
    for group in sorted(grouped.values(), key=lambda row: (row["warehouse_name"].casefold(), row["warehouse_id"])):
        order_ids = group["order_ids"]
        supply_name = f"{_default_supply_name()} · {group['warehouse_name']}"
        result: dict[str, Any] = {
            "warehouse_id": group["warehouse_id"],
            "warehouse_name": group["warehouse_name"],
            "supply_id": None,
            "supply_created": False,
            "orders_count": len(order_ids),
            "orders_added": 0,
            "orders_already_present": 0,
            "error": None,
        }
        try:
            matching_supplies = [
                supply for supply in active_supplies
                if _supply_matches_warehouse(supply, group["warehouse_id"], group["warehouse_name"])
            ]
            matching_supplies.sort(key=lambda supply: str(supply.get("createdAt") or ""), reverse=True)

            if matching_supplies:
                supply_id = str(matching_supplies[0].get("id") or "")
                if not supply_id:
                    raise RuntimeError("Поставкаи фаъоли мувофиқ ID надорад; барои пешгирии дубликат поставкаи нав сохта нашуд.")
                result["supply_id"] = supply_id
                existing_order_ids = set(await asyncio.wait_for(client.get_supply_order_ids(supply_id), timeout=20.0))
                order_ids_to_add = [order_id for order_id in order_ids if order_id not in existing_order_ids]
                result["orders_already_present"] = len(order_ids) - len(order_ids_to_add)
            else:
                supply = await asyncio.wait_for(client.create_supply(supply_name), timeout=35.0)
                supply_id = str(supply.get("id") or "")
                if not supply_id:
                    raise RuntimeError("Wildberries ID-и поставкаро барнагардонд.")
                result["supply_id"] = supply_id
                result["supply_created"] = True
                order_ids_to_add = order_ids

            for start in range(0, len(order_ids_to_add), 100):
                batch = order_ids_to_add[start:start + 100]
                await asyncio.wait_for(client.add_orders_to_supply(str(result["supply_id"]), batch), timeout=35.0)
                result["orders_added"] += len(batch)
        except Exception as exc:
            result["error"] = str(exc) or type(exc).__name__
        results.append(result)

    failed = sum(1 for result in results if result["error"])
    created_count = sum(1 for result in results if result["supply_created"])
    reused_count = sum(1 for result in results if result["supply_id"] and not result["supply_created"] and not result["error"])
    orders_count = sum(len(group["order_ids"]) for group in grouped.values())
    orders_added = sum(result["orders_added"] for result in results)
    already_present = sum(result["orders_already_present"] for result in results)
    message = (
        f"{orders_added} фармоиши нав ба поставка илова шуд; "
        f"{created_count} поставкаи нав сохта, {reused_count} поставкаи фаъол истифода шуд"
    )
    if already_present:
        message += f"; {already_present} заказ аллакай дар поставка буд"
    message += "."
    return {
        "orders_count": orders_count,
        "orders_added": orders_added,
        "warehouse_count": len(grouped),
        "created_count": created_count,
        "reused_count": reused_count,
        "failed_count": failed,
        "skipped_count": len(skipped),
        "skipped_order_ids": skipped,
        "groups": results,
        "message": message,
    }


def _supply_matches_warehouse(supply: dict[str, Any], warehouse_id: str, warehouse_name: str) -> bool:
    """Match a seller's active supply using WB warehouse metadata or our supply-name suffix."""
    for key in ("warehouseId", "warehouseID", "warehouse_id"):
        value = supply.get(key)
        if value is not None and str(value).strip() == warehouse_id:
            return True

    normalized_name = warehouse_name.strip().casefold()
    if not normalized_name:
        return False
    for key in ("warehouseName", "warehouse_name", "warehouse"):
        value = supply.get(key)
        if isinstance(value, dict):
            value = value.get("name")
        if value and str(value).strip().casefold() == normalized_name:
            return True

    supply_name = str(supply.get("name") or "").strip().casefold()
    return supply_name == normalized_name or supply_name.endswith(f" · {normalized_name}")


@router.post("/{supply_id}/orders")
async def add_orders_to_supply(supply_id: str, payload: AddOrdersRequest):
    """
    Добавить заказы в существующую поставку.
    PATCH /api/marketplace/v3/supplies/{supplyId}/orders
    """
    settings = load_settings()
    if not payload.order_ids:
        raise HTTPException(status_code=400, detail="Лутфан ҳадди аққал як заказ интихоб кунед")

    if settings.demo_mode or not settings.wb_token:
        raise HTTPException(status_code=409, detail="Пеш аз илова кардани заказҳо токени WB-и мағозаро пайваст кунед.")

    client = WildberriesClient(settings.wb_token)
    try:
        await asyncio.wait_for(
            client.add_orders_to_supply(supply_id, payload.order_ids),
            timeout=20.0
        )
        return {
            "supply_id": supply_id,
            "orders_added": len(payload.order_ids),
            "is_mock": False,
            "message": f"{len(payload.order_ids)} заказ ба поставка {supply_id} илова шуд ✓"
        }
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Хатои илова кардани заказ ба поставка: {str(e)}")


@router.get("/{supply_id}/orders")
async def get_supply_orders(supply_id: str):
    """Get IDs and product/warehouse details for orders assigned to a supply."""
    settings = load_settings()
    if settings.demo_mode or not settings.wb_token:
        return {"supply_id": supply_id, "order_ids": [], "orders": [], "orders_count": 0, "unresolved_count": 0, "is_mock": False}

    client = WildberriesClient(settings.wb_token)
    try:
        order_ids = await asyncio.wait_for(
            client.get_supply_order_ids(supply_id),
            timeout=15.0
        )
        order_id_set = set(order_ids)
        found_orders = {}
        next_id = 0
        for _ in range(20):
            if not order_id_set - found_orders.keys():
                break
            page = await asyncio.wait_for(client.get_orders(limit=1000, next_id=next_id), timeout=30.0)
            page_orders = page.get("orders", [])
            if not page_orders:
                break
            for order in page_orders:
                order_id = order.get("id")
                if order_id in order_id_set:
                    order["_status"] = "assembly"
                    order["supplyId"] = supply_id
                    found_orders[int(order_id)] = order
            next_id = page.get("next", 0)
            if not next_id:
                break

        raw_orders = list(found_orders.values())
        await enrich_orders_with_wb_titles(raw_orders)
        try:
            warehouses = await asyncio.wait_for(client.get_warehouses(), timeout=15.0)
            warehouse_names = {int(w.get("id", 0)): w.get("name", "") for w in warehouses if w.get("id")}
        except Exception:
            warehouse_names = {}

        orders = []
        for raw in raw_orders:
            normalized = normalize_wb_order(raw, "assembly")
            normalized["warehouseName"] = warehouse_names.get(
                int(normalized.get("warehouseId") or 0),
                normalized.get("warehouseName") or f"Анбори #{normalized.get('warehouseId') or '?'}"
            )
            orders.append(normalized)
        orders.sort(key=lambda order: (order.get("title") or "").casefold())
        return {
            "supply_id": supply_id,
            "order_ids": order_ids,
            "orders": orders,
            "orders_count": len(order_ids),
            "unresolved_count": len(order_ids) - len(orders),
            "is_mock": False
        }
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Хатои гирифтани заказҳои поставка: {str(e)}")


@router.post("/{supply_id}/expiration")
async def set_supply_expiration(supply_id: str, payload: SetSupplyExpirationRequest):
    """Apply one common expiration date to all orders currently in this supply."""
    settings = load_settings()
    if settings.demo_mode or not settings.wb_token:
        raise HTTPException(status_code=409, detail="Барои сабти срок годност токени WB-и мағозаро пайваст кунед.")

    try:
        expiration_date = date.fromisoformat(payload.expiration_date)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Санаро дар формати YYYY-MM-DD интихоб кунед.")
    if expiration_date < date.today() + timedelta(days=30):
        raise HTTPException(status_code=400, detail="WB срок годностро танҳо аз санаи имрӯза 30 рӯз ё бештар қабул мекунад.")

    client = WildberriesClient(settings.wb_token)
    try:
        order_ids = await asyncio.wait_for(client.get_supply_order_ids(supply_id), timeout=20.0)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Заказҳои поставка гирифта нашуданд: {str(e)}")
    if not order_ids:
        return {"supply_id": supply_id, "expiration_date": expiration_date.strftime("%d.%m.%Y"), "total": 0, "updated": 0, "failed": [], "message": "Дар поставка заказ нест."}

    wb_date = expiration_date.strftime("%d.%m.%Y")
    updated = 0
    failed = []
    # Keep requests sequential so the shared WB rate limiter can protect the seller account.
    for order_id in order_ids:
        try:
            await client.set_order_expiration(order_id, wb_date)
            updated += 1
        except Exception as e:
            failed.append({"order_id": order_id, "error": str(e)})

    return {
        "supply_id": supply_id,
        "expiration_date": wb_date,
        "total": len(order_ids),
        "updated": updated,
        "failed": failed,
        "message": f"Срок годност барои {updated} аз {len(order_ids)} заказ сабт шуд.",
    }


@router.get("/{supply_id}/barcode")
async def get_supply_barcode(supply_id: str, barcode_type: str = "svg"):
    """
    Получить QR-код поставки для сдачи в ПВЗ.
    GET /api/v3/supplies/{supplyId}/barcode
    """
    settings = load_settings()
    if settings.demo_mode or not settings.wb_token:
        return {
            "supply_id": supply_id,
            "file": "",
            "type": barcode_type,
            "is_mock": False
        }

    client = WildberriesClient(settings.wb_token)
    try:
        file_data = await asyncio.wait_for(
            client.get_supply_barcode(supply_id, barcode_type),
            timeout=15.0
        )
        return {
            "supply_id": supply_id,
            "file": file_data,
            "type": barcode_type,
            "is_mock": False
        }
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Хатои гирифтани QR поставка: {str(e)}")


@router.patch("/{supply_id}/deliver")
async def deliver_supply(supply_id: str):
    """
    Закрыть поставку и передать в доставку.
    PATCH /api/v3/supplies/{supplyId}/deliver
    """
    settings = load_settings()
    if settings.demo_mode or not settings.wb_token:
        raise HTTPException(status_code=409, detail="Пеш аз фиристодани поставка токени WB-и мағозаро пайваст кунед.")

    client = WildberriesClient(settings.wb_token)
    try:
        await asyncio.wait_for(
            client.deliver_supply(supply_id),
            timeout=15.0
        )
        return {
            "supply_id": supply_id,
            "status": "delivered",
            "is_mock": False,
            "message": f"Поставка {supply_id} ба доставка фиристода шуд ✓"
        }
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Хатои фиристодани поставка: {str(e)}")


# ── Helpers ─────────────────────────────────────────────────────────────────

def _default_supply_name() -> str:
    from datetime import datetime
    return f"Поставка от {datetime.now().strftime('%d.%m.%Y %H:%M')}"


def _mock_supplies():
    return [
        {
            "id": "WB-GI-189819113",
            "name": "Поставка от 23.10.2025",
            "createdAt": "2025-10-23T10:00:00Z",
            "closedAt": None,
            "scanDt": None,
            "done": False,
            "ordersCount": 1,
            "cargoType": 1
        },
        {
            "id": "WB-GI-237460099",
            "name": "Поставка от 12.05.2026",
            "createdAt": "2026-05-12T08:30:00Z",
            "closedAt": None,
            "scanDt": None,
            "done": False,
            "ordersCount": 1,
            "cargoType": 1
        },
    ]
