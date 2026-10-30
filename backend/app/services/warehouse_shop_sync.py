import asyncio
from typing import Any, Dict, List

from app.core.config import load_settings, get_request_wb_token
from app.core.warehouse_db import auto_deduct_for_orders
from app.services.wb_client import WildberriesClient


async def sync_additional_warehouse_shops() -> List[Dict[str, Any]]:
    """Fetch each extra shop's new FBS orders and deduct them from the shared stock."""
    settings = load_settings()
    active_token = get_request_wb_token() or settings.wb_token
    accounts = [a for a in settings.warehouse_wb_accounts
                if a.get("id") and a.get("token") and a.get("token") != active_token]

    async def sync_one(account: Dict[str, Any]) -> Dict[str, Any]:
        try:
            orders = await WildberriesClient(str(account["token"])).get_new_orders()
            result = auto_deduct_for_orders(
                orders,
                shop_id=str(account["id"]),
                shop_name=str(account.get("name") or "Мағозаи иловагӣ"),
            )
            return {"shop_id": account["id"], "shop_name": account.get("name"), **result}
        except Exception as exc:
            # A disconnected secondary shop must not block the primary shop or other accounts.
            return {"shop_id": account["id"], "shop_name": account.get("name"), "error": str(exc)}

    return await asyncio.gather(*(sync_one(account) for account in accounts))
