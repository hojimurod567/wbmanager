import asyncio
from contextlib import asynccontextmanager
import hashlib
import time
from typing import List, Dict, Any, Optional
import httpx


_SHARED_HTTP_CLIENT: Optional[httpx.AsyncClient] = None
_SUPPLY_IDS_CACHE: Dict[tuple[str, str], tuple[float, List[int]]] = {}
_SUPPLY_IDS_LOCKS: Dict[tuple[str, str], asyncio.Lock] = {}
_SUPPLY_IDS_TTL_SECONDS = 30.0
_WB_RATE_STATES: Dict[str, Dict[str, float]] = {}
_WB_RATE_LOCKS: Dict[str, asyncio.Lock] = {}


def _token_key(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _retry_after_seconds(headers: httpx.Headers) -> float:
    value = headers.get("X-Ratelimit-Retry") or headers.get("Retry-After") or headers.get("X-Ratelimit-Reset")
    try:
        return max(1.0, min(float(value), 3600.0)) if value else 5.0
    except (TypeError, ValueError):
        return 5.0


async def _wait_for_marketplace_slot(request: httpx.Request) -> None:
    """Apply one seller-token bucket to every Marketplace API request."""
    if request.url.host != "marketplace-api.wildberries.ru":
        return
    token = request.headers.get("Authorization", "")
    if not token:
        return
    key = _token_key(token)
    lock = _WB_RATE_LOCKS.setdefault(key, asyncio.Lock())
    while True:
        async with lock:
            now = time.monotonic()
            state = _WB_RATE_STATES.setdefault(key, {
                "tokens": 10.0, "capacity": 10.0, "updated_at": now,
                "interval": 0.4, "cooldown_until": 0.0,
            })
            if state["cooldown_until"] > now:
                wait_seconds = state["cooldown_until"] - now
                # A 429 applies to this seller token, not just the request that
                # received it. Queue callers until WB's Retry-After expires;
                # failing them immediately made the UI report a backend error.
                state["tokens"] = 0.0
                state["updated_at"] = state["cooldown_until"]
            else:
                interval = state["interval"]
                refill = (now - state["updated_at"]) / interval
                if refill >= 1:
                    state["tokens"] = min(state["capacity"], state["tokens"] + int(refill))
                    state["updated_at"] += int(refill) * interval
                if state["tokens"] >= 1:
                    state["tokens"] -= 1
                    return
                wait_seconds = max(0.01, interval - (now - state["updated_at"]))
        await asyncio.sleep(wait_seconds)


async def _observe_marketplace_response(response: httpx.Response) -> None:
    if response.request.url.host != "marketplace-api.wildberries.ru":
        return
    token = response.request.headers.get("Authorization", "")
    if not token:
        return
    key = _token_key(token)
    state = _WB_RATE_STATES.setdefault(key, {
        "tokens": 10.0, "capacity": 10.0, "updated_at": time.monotonic(),
        "interval": 0.4, "cooldown_until": 0.0,
    })
    if response.status_code == 429:
        cooldown_until = time.monotonic() + _retry_after_seconds(response.headers)
        state["cooldown_until"] = max(state["cooldown_until"], cooldown_until)
        state["tokens"] = 0.0
        # Prevent a full burst immediately after the cooldown. Requests queued
        # during the retry window resume at the normal 400 ms token interval.
        state["updated_at"] = state["cooldown_until"]
        return
    # Honor WB's advertised burst if it differs from the conservative default.
    try:
        limit = float(response.headers.get("X-Ratelimit-Limit", ""))
        remaining = float(response.headers.get("X-Ratelimit-Remaining", ""))
        if limit > 0:
            state["capacity"] = limit
            state["tokens"] = min(state["tokens"], remaining, limit)
    except (TypeError, ValueError):
        pass


@asynccontextmanager
async def shared_http_client():
    """Reuse keep-alive connections instead of paying a TLS handshake per WB call."""
    global _SHARED_HTTP_CLIENT
    if _SHARED_HTTP_CLIENT is None or _SHARED_HTTP_CLIENT.is_closed:
        _SHARED_HTTP_CLIENT = httpx.AsyncClient(
            timeout=httpx.Timeout(20.0, connect=5.0, write=10.0, pool=5.0),
            limits=httpx.Limits(max_connections=40, max_keepalive_connections=20, keepalive_expiry=30.0),
            headers={"Accept": "application/json"},
            event_hooks={"request": [_wait_for_marketplace_slot], "response": [_observe_marketplace_response]},
        )
    yield _SHARED_HTTP_CLIENT


async def close_shared_http_client() -> None:
    """Close pooled sockets when the FastAPI process shuts down."""
    global _SHARED_HTTP_CLIENT
    if _SHARED_HTTP_CLIENT is not None and not _SHARED_HTTP_CLIENT.is_closed:
        await _SHARED_HTTP_CLIENT.aclose()
    _SHARED_HTTP_CLIENT = None


class WildberriesClient:
    BASE_URL = "https://marketplace-api.wildberries.ru"

    def __init__(self, token: str):
        self.token = token.strip()
        self.headers = {
            "Authorization": self.token,
            "Content-Type": "application/json",
            "Accept": "application/json"
        }

    def _parse_error(self, status_code: int, text: str, headers: Optional[httpx.Headers] = None) -> str:
        if "X-Client-Secret" in text:
            return "Хатои 403: Шумо 'Сервисный токен' ворид кардед. Дар кабинети фурӯшандаи WB (Настройки -> Доступ к API) токени 'Стандартный'-ро бо бахши 'Маркетплейс' интихоб кунед."
        if "read-only token" in text:
            return "Токени шумо ҳолати танҳо барои хондан (read-only) дорад. Барои эҷоди поставка дар WB токен бо ҳуқуқи пурра (запись) лозим аст."
        if status_code == 401:
            return "Хатои 401: Токен нодуруст аст ё мӯҳлаташ ба охир расидааст."
        if status_code == 403:
            return "Хатои 403: Дастрасӣ маҳдуд аст. Тафтиш кунед, ки токен ҳуқуқи 'Маркетплейс'-ро дорад."
        if status_code == 404:
            return "Хатои 404: Маълумот дар Wildberries ёфт нашуд."
        if status_code == 429:
            wait = _retry_after_seconds(headers or httpx.Headers())
            return f"Wildberries 429: лимити дархостҳо. {max(1, int(wait + 0.99))} сония интизор шавед ва баъд нав кунед."
        return f"Хатои WB API ({status_code}): {text}"

    async def test_connection(self) -> Dict[str, Any]:
        """Test token validity by requesting seller warehouses"""
        if not self.token:
            return {"valid": False, "message": "Токен ворид нашудааст"}

        async with shared_http_client() as client:
            try:
                res = await client.get(
                    f"{self.BASE_URL}/api/v3/warehouses",
                    headers=self.headers
                )
                if res.status_code == 200:
                    warehouses = res.json()
                    return {
                        "valid": True,
                        "message": f"Токен дуруст аст! Пайваст шуд. Анборҳо: {len(warehouses)}",
                        "warehouses": warehouses
                    }
                else:
                    return {
                        "valid": False,
                        "message": self._parse_error(res.status_code, res.text, res.headers)
                    }
            except httpx.RequestError as e:
                return {
                    "valid": False,
                    "message": f"Хатои шабака ҳангоми пайвастшавӣ ба Wildberries: {str(e)}"
                }

    async def get_warehouses(self) -> List[Dict[str, Any]]:
        """Get seller warehouses to map order warehouse IDs to names."""
        async with shared_http_client() as client:
            res = await client.get(f"{self.BASE_URL}/api/v3/warehouses", headers=self.headers)
            if res.status_code != 200:
                raise Exception(self._parse_error(res.status_code, res.text, res.headers))
            return res.json()

    async def get_new_orders(self) -> List[Dict[str, Any]]:
        """Get new FBS orders awaiting assembly: GET /api/v3/orders/new"""
        async with shared_http_client() as client:
            res = await client.get(
                f"{self.BASE_URL}/api/v3/orders/new",
                headers=self.headers
            )
            if res.status_code != 200:
                raise Exception(self._parse_error(res.status_code, res.text, res.headers))
            data = res.json()
            return data.get("orders", [])

    async def get_orders(self, limit: int = 100, next_id: int = 0, date_from: Optional[int] = None) -> Dict[str, Any]:
        """Get FBS orders list: GET /api/v3/orders"""
        params: Dict[str, Any] = {"limit": min(limit, 1000), "next": next_id}
        if date_from:
            params["dateFrom"] = date_from

        async with shared_http_client() as client:
            res = await client.get(
                f"{self.BASE_URL}/api/v3/orders",
                headers=self.headers,
                params=params
            )
            if res.status_code != 200:
                raise Exception(self._parse_error(res.status_code, res.text, res.headers))
            return res.json()

    async def get_order_statuses(self, order_ids: List[int]) -> List[Dict[str, Any]]:
        """Get status of specific FBS orders: POST /api/v3/orders/status"""
        if not order_ids:
            return []
        async with shared_http_client() as client:
            res = await client.post(
                f"{self.BASE_URL}/api/v3/orders/status",
                headers=self.headers,
                json={"orders": order_ids}
            )
            if res.status_code != 200:
                raise Exception(self._parse_error(res.status_code, res.text, res.headers))
            data = res.json()
            return data.get("orders", [])

    async def set_order_expiration(self, order_id: int, expiration: str) -> None:
        """Set the expiration date for one FBS assembly order."""
        async with shared_http_client() as client:
            res = await client.put(
                f"{self.BASE_URL}/api/v3/orders/{int(order_id)}/meta/expiration",
                headers=self.headers,
                json={"expiration": expiration},
            )
            if res.status_code not in (200, 204):
                raise Exception(self._parse_error(res.status_code, res.text, res.headers))

    async def get_stickers(self, order_ids: List[int], sticker_type: str = "svg", width: int = 58, height: int = 40) -> List[Dict[str, Any]]:
        """
        Get official WB order stickers with QR and barcode.
        POST /api/v3/orders/stickers?type=svg&width=58&height=40
        NOTE: WB returns stickers for orders in assembly (confirm) or delivery (complete) status.
        The returned 'file' is base64 SVG containing official WB QR and barcodes.
        """
        if not order_ids:
            return []

        params = {
            "type": sticker_type,
            "width": width,
            "height": height
        }

        # WB accepts at most 100 assembly order IDs per stickers request.
        stickers: List[Dict[str, Any]] = []
        async with shared_http_client() as client:
            for start in range(0, len(order_ids), 100):
                batch = order_ids[start:start + 100]
                res = await client.post(
                    f"{self.BASE_URL}/api/v3/orders/stickers",
                    headers=self.headers,
                    params=params,
                    json={"orders": batch}
                )
                if res.status_code != 200:
                    raise Exception(self._parse_error(res.status_code, res.text, res.headers))
                data = res.json()
                stickers.extend(data.get("stickers", data.get("data", [])))
        return stickers

    async def get_seller_cards(self, limit: int = 100) -> List[Dict[str, Any]]:
        """Fetch every active product card through WB Content API pagination."""
        page_size = min(max(int(limit), 1), 100)
        all_cards: List[Dict[str, Any]] = []
        seen_ids = set()
        cursor: Dict[str, Any] = {"limit": page_size}

        async with shared_http_client() as client:
            for page_number in range(10000):
                payload = {
                    "settings": {
                        "sort": {"ascending": True},
                        "cursor": cursor,
                        "filter": {"withPhoto": -1},
                    }
                }
                try:
                    res = await client.post(
                        "https://content-api.wildberries.ru/content/v2/get/cards/list",
                        headers=self.headers,
                        json=payload,
                    )
                except httpx.RequestError as exc:
                    raise Exception(
                        "Пайвастшавӣ ба Content API-и Wildberries қатъ шуд. "
                        "Интернетро санҷед ва дубора пахш кунед."
                    ) from exc

                if res.status_code != 200:
                    if res.status_code == 401:
                        raise Exception("Токени WB нодуруст аст ё мӯҳлаташ гузаштааст (401). Токени «Контент»-ро тафтиш кунед.")
                    if res.status_code == 403:
                        raise Exception(
                            "Токен иҷозати ин API-ро надорад (403). Барои каталоги пурра токени дорои ҳуқуқи «Контент» "
                            "ё «Продвижение» лозим аст."
                        )
                    raise Exception(self._parse_error(res.status_code, res.text, res.headers))

                data = res.json()
                page_cards = data.get("cards") or []
                for card in page_cards:
                    card_id = card.get("nmID") or card.get("nmId")
                    if card_id is None or card_id not in seen_ids:
                        all_cards.append(card)
                        if card_id is not None:
                            seen_ids.add(card_id)

                response_cursor = data.get("cursor") or {}
                reported_total = response_cursor.get("total", len(page_cards))
                if not page_cards or reported_total < page_size:
                    break

                updated_at = response_cursor.get("updatedAt")
                nm_id = response_cursor.get("nmID")
                if not updated_at or not nm_id:
                    raise Exception(
                        "WB саҳифаи навбатиро нишон дод, вале cursor-и пурра надод; "
                        "синхронизатсияро такрор кунед."
                    )
                next_cursor = {"limit": page_size, "updatedAt": updated_at, "nmID": nm_id}
                if next_cursor == cursor:
                    raise Exception("Cursor-и WB дигар нашуд; барои пешгирии натиҷаи нопурра синхронизатсия қатъ шуд.")
                cursor = next_cursor
                if page_number < 9999:
                    await asyncio.sleep(0.65)
            else:
                raise Exception("Шумораи саҳифаҳои WB аз ҳад зиёд шуд; маълумоти қисман сабт нашуд.")

        return all_cards

    # ── SUPPLIES (Поставки) ──────────────────────────────────────────────────

    async def get_all_supplies(self, active_only: bool = False, max_pages: int = 10) -> List[Dict[str, Any]]:
        """
        Retrieve supplies from WB: GET /api/v3/supplies
        Returns list of supplies with active ones prioritized.
        """
        async with shared_http_client() as client:
            nxt = 0
            all_supplies = []
            for _ in range(max_pages):
                res = None
                for attempt in range(2):
                    try:
                        res = await client.get(
                            f"{self.BASE_URL}/api/v3/supplies",
                            headers=self.headers,
                            params={"limit": 1000, "next": nxt}
                        )
                        break
                    except (httpx.TimeoutException, httpx.NetworkError) as exc:
                        if attempt == 1:
                            raise Exception(
                                "Windows не завершил HTTPS/TLS-соединение с marketplace-api.wildberries.ru:443. "
                                "Проверьте блокировку Python в firewall/антивирусе или VPN и разрешите исходящий HTTPS для "
                                "backend\\.venv\\Scripts\\python.exe. Это ошибка сетевого соединения, не токена WB."
                            ) from exc
                        await asyncio.sleep(1)
                if res.status_code != 200:
                    raise Exception(self._parse_error(res.status_code, res.text, res.headers))
                data = res.json()
                sups = data.get("supplies", [])
                all_supplies.extend(sups)
                next_cursor = data.get("next")
                # WB returns the next cursor even for the final (possibly empty) page.
                # Stop when there is no cursor or the API did not advance it.
                if next_cursor is None or next_cursor == nxt:
                    break
                nxt = next_cursor
                if not sups:
                    break

            if active_only:
                supplies = [s for s in all_supplies if not s.get("done")]
            else:
                active = [s for s in all_supplies if not s.get("done")]
                closed = [s for s in all_supplies if s.get("done")][-20:]
                supplies = active + list(reversed(closed))

            return supplies

    async def create_supply(self, name: str) -> Dict[str, Any]:
        """
        Create a new supply in Wildberries: POST /api/v3/supplies
        Returns: {"id": "WB-GI-XXXXXXXXX"}
        """
        async with shared_http_client() as client:
            res = await client.post(
                f"{self.BASE_URL}/api/v3/supplies",
                headers=self.headers,
                json={"name": name}
            )
            if res.status_code not in (200, 201):
                raise Exception(self._parse_error(res.status_code, res.text, res.headers))
            return res.json()

    async def add_orders_to_supply(self, supply_id: str, order_ids: List[int]) -> bool:
        """
        Add orders to supply: PATCH /api/marketplace/v3/supplies/{supplyId}/orders
        After this, orders enter 'confirm' (На сборке) and WB stickers become available.
        """
        async with shared_http_client() as client:
            res = await client.patch(
                f"{self.BASE_URL}/api/marketplace/v3/supplies/{supply_id}/orders",
                headers=self.headers,
                json={"orders": order_ids}
            )
            if res.status_code not in (200, 204):
                raise Exception(self._parse_error(res.status_code, res.text, res.headers))
            self._invalidate_supply_order_ids(supply_id)
            return True

    async def deliver_supply(self, supply_id: str) -> bool:
        """
        Transfer supply to delivery: PATCH /api/v3/supplies/{supplyId}/deliver
        """
        async with shared_http_client() as client:
            res = await client.patch(
                f"{self.BASE_URL}/api/v3/supplies/{supply_id}/deliver",
                headers=self.headers
            )
            if res.status_code not in (200, 204):
                raise Exception(self._parse_error(res.status_code, res.text, res.headers))
            return True

    async def get_supply_barcode(self, supply_id: str, barcode_type: str = "svg") -> str:
        """
        Get official QR barcode of the supply from WB:
        GET /api/v3/supplies/{supplyId}/barcode?type=svg
        Returns base64 encoded SVG/PNG/ZPL.
        """
        async with shared_http_client() as client:
            res = await client.get(
                f"{self.BASE_URL}/api/v3/supplies/{supply_id}/barcode",
                headers=self.headers,
                params={"type": barcode_type}
            )
            if res.status_code != 200:
                raise Exception(self._parse_error(res.status_code, res.text, res.headers))
            data = res.json()
            return data.get("file", "")

    async def get_supply_order_ids(self, supply_id: str) -> List[int]:
        """Get official assembly order IDs assigned to a supply."""
        cache_key = (self.token, str(supply_id))
        now = time.monotonic()
        cached = _SUPPLY_IDS_CACHE.get(cache_key)
        if cached and now - cached[0] < _SUPPLY_IDS_TTL_SECONDS:
            return list(cached[1])

        lock = _SUPPLY_IDS_LOCKS.setdefault(cache_key, asyncio.Lock())
        async with lock:
            now = time.monotonic()
            cached = _SUPPLY_IDS_CACHE.get(cache_key)
            if cached and now - cached[0] < _SUPPLY_IDS_TTL_SECONDS:
                return list(cached[1])
            async with shared_http_client() as client:
                res = await client.get(
                    f"{self.BASE_URL}/api/marketplace/v3/supplies/{supply_id}/order-ids",
                    headers=self.headers
                )
                if res.status_code != 200:
                    raise Exception(self._parse_error(res.status_code, res.text, res.headers))
                data = res.json()
                raw_ids = data.get("orders", data.get("orderIds", []))
                order_ids = []
                for value in raw_ids:
                    order_id = value.get("id") or value.get("orderId") if isinstance(value, dict) else value
                    if order_id is not None:
                        order_ids.append(int(order_id))

            _SUPPLY_IDS_CACHE[cache_key] = (time.monotonic(), order_ids)
            # Keep memory bounded when a seller has a long supply history.
            if len(_SUPPLY_IDS_CACHE) > 2000:
                cutoff = time.monotonic() - _SUPPLY_IDS_TTL_SECONDS
                for key, value in list(_SUPPLY_IDS_CACHE.items()):
                    if value[0] < cutoff:
                        _SUPPLY_IDS_CACHE.pop(key, None)
                        _SUPPLY_IDS_LOCKS.pop(key, None)
            return list(order_ids)

    def _invalidate_supply_order_ids(self, supply_id: str) -> None:
        cache_key = (self.token, str(supply_id))
        _SUPPLY_IDS_CACHE.pop(cache_key, None)
        _SUPPLY_IDS_LOCKS.pop(cache_key, None)


