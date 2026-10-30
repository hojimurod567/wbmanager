from typing import List, Dict, Any, Optional
import httpx
from datetime import datetime, timedelta
import json
import hashlib
from pathlib import Path
from app.core.config import BASE_DIR, get_user_storage_dir, get_request_user_id

UNIT_ECONOMICS_FILE = BASE_DIR / "storage" / "unit_economics.json"
FINANCE_CACHE_FILE = BASE_DIR / "storage" / "finance_cache.json"


def get_finance_cache() -> Dict[str, Any]:
    """Read cached financial data from disk"""
    cache_file = get_user_storage_dir() / "finance_cache.json" if get_request_user_id() else FINANCE_CACHE_FILE
    if cache_file.exists():
        try:
            with open(cache_file, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {}


def save_finance_cache(data: Dict[str, Any]):
    """Update and persist cached financial data to disk"""
    try:
        current = get_finance_cache()
        current.update(data)
        cache_file = get_user_storage_dir() / "finance_cache.json" if get_request_user_id() else FINANCE_CACHE_FILE
        cache_file.parent.mkdir(parents=True, exist_ok=True)
        with open(cache_file, "w", encoding="utf-8") as f:
            json.dump(current, f, ensure_ascii=False, indent=2)
    except Exception:
        pass


class WildberriesFinanceClient:
    """
    Wildberries Finance API Client
    Documentation: https://dev.wildberries.ru/docs/openapi/documents-and-accounting
    Base URL: https://finance-api.wildberries.ru
    Required token category: 'Финансы'
    """
    BASE_URL = "https://finance-api.wildberries.ru"

    def __init__(self, token: str):
        self.token = token.strip()
        self.headers = {
            "Authorization": self.token,
            "Content-Type": "application/json",
            "Accept": "application/json"
        }

    async def ping(self) -> Dict[str, Any]:
        """
        GET /ping
        Checks if the token is authenticated and accepted by WB ag-finance gateway.
        Does not consume the strict 1-req/day rate limit of /balance.
        """
        if not self.token:
            return {"valid": False, "error": "Токен ворид нашудааст"}

        async with httpx.AsyncClient(timeout=10.0) as client:
            try:
                res = await client.get(
                    f"{self.BASE_URL}/ping",
                    headers=self.headers
                )
                if res.status_code == 200:
                    return {"valid": True, "status": "OK"}
                elif res.status_code == 401:
                    return {"valid": False, "error": "Токен нодуруст ё беэътибор аст (401 Unauthorized)."}
                elif res.status_code == 403:
                    return {"valid": False, "error": "Токен ҳуқуқи дастрасӣ ба «Финансы»-ро надорад (403 Forbidden)."}
                else:
                    return {"valid": False, "error": f"Хатои сервери WB ({res.status_code})"}
            except Exception as e:
                # Some httpx transport exceptions (notably ConnectTimeout) have
                # an empty string representation. Keep the failure actionable
                # and make clear that the token itself was not checked.
                if isinstance(e, httpx.ConnectTimeout):
                    detail = "пайвастшавӣ ба finance-api.wildberries.ru зиёда аз 10 сония ҷавоб надод"
                elif isinstance(e, httpx.ConnectError):
                    detail = "ба finance-api.wildberries.ru пайваст нашуд"
                elif isinstance(e, httpx.ReadTimeout):
                    detail = "сервери finance-api.wildberries.ru дар вақти муайяншуда ҷавоб надод"
                else:
                    detail = str(e).strip() or type(e).__name__
                return {
                    "valid": False,
                    "error": f"Хатои шабака: {detail}. Токен санҷида нашуд; интернет, VPN ё firewall-ро тафтиш кунед."
                }

    async def get_balance(self) -> Dict[str, Any]:
        """
        GET /api/v1/account/balance
        Returns current balance widget data: currency, current, for_withdraw
        Gracefully handles WB 429 rate limit (1 req/day) using cached balance.
        """
        if not self.token:
            return {"error": "Токени категорияи «Финансы» ворид нашудааст", "token_required": True}

        cache = get_finance_cache()
        cached_balance = cache.get("balance")

        # If cache was updated recently, return cached to avoid burning rate limit
        last_updated = cache.get("balance_updated_at")
        if cached_balance and last_updated:
            try:
                up_dt = datetime.fromisoformat(last_updated)
                if (datetime.now() - up_dt).total_seconds() < 600:
                    return {**cached_balance, "is_cached": True}
            except Exception:
                pass

        async with httpx.AsyncClient(timeout=15.0) as client:
            try:
                res = await client.get(
                    f"{self.BASE_URL}/api/v1/account/balance",
                    headers=self.headers
                )
                if res.status_code == 200:
                    data = res.json()
                    save_finance_cache({
                        "balance": data,
                        "balance_updated_at": datetime.now().isoformat()
                    })
                    return {**data, "is_cached": False}
                elif res.status_code == 429:
                    # WB 429 Too Many Requests: use cached balance or fallback seamlessly
                    if not cached_balance:
                        return {
                            "error": "WB маҳдудияти дархости балансро фаъол кард; барои ин мағоза баланси захирашуда нест.",
                            "rate_limited": True,
                            "token_required": False,
                        }
                    return {
                        **cached_balance,
                        "is_cached": True,
                        "rate_limited": True,
                        "notice": "Сервери Wildberries маҳдудияти дархости балансро (1 дархост дар як шабонарӯз) ба кор андохт. Баланси захирашуда истифода мешавад."
                    }
                elif res.status_code == 403:
                    return {
                        "error": "Хатои 403: Токени ҷорӣ ҳуқуқи «Финансы»-ро надорад. Дар кабинети фурӯшанда токени нав созед.",
                        "status_code": 403,
                        "token_required": True
                    }
                elif res.status_code == 401:
                    return {"error": "Хатои 401: Токен беэътибор аст.", "status_code": 401, "token_required": True}
                else:
                    if cached_balance:
                        return {**cached_balance, "is_cached": True}
                    return {"error": f"Хатои WB API ({res.status_code})", "status_code": res.status_code}
            except Exception as e:
                if cached_balance:
                    return {**cached_balance, "is_cached": True}
                return {"error": f"Хатои пайвастшавӣ: {str(e)}"}

    async def get_sales_reports_list(
        self,
        date_from: str,
        date_to: str,
        limit: int = 100,
        offset: int = 0,
        period: str = "weekly",
        *,
        with_status: bool = False,
    ) -> List[Dict[str, Any]] | Dict[str, Any]:
        """
        POST /api/finance/v1/sales-reports/list
        Returns list of sales reports (отчёты реализации) with summary financial sums:
        retailAmountSum, forPaySum, deliveryServiceSum, paidStorageSum, paidAcceptanceSum, penaltySum, etc.
        Cached to prevent hitting the strict 1 request / minute rate limit.
        """
        def result(reports: List[Dict[str, Any]], error: str | None = None, status_code: int | None = None, cached: bool = False):
            if with_status:
                return {"reports": reports, "error": error, "status_code": status_code, "is_cached": cached}
            return reports

        if not self.token:
            return result([], "Токени категорияи «Финансы» ворид нашудааст.")

        cache = get_finance_cache()
        token_key = hashlib.sha256(self.token.encode()).hexdigest()[:16]
        request_key = hashlib.sha256(f"{date_from}|{date_to}|{period}|{limit}|{offset}".encode()).hexdigest()[:16]
        cache_prefix = f"reports_{token_key}_{request_key}"
        cached_reports = cache.get(cache_prefix)
        cache_time = cache.get(f"{cache_prefix}_updated_at")

        # Return cached reports if fetched within 10 minutes to respect 1 req/min limit
        if cached_reports and cache_time:
            try:
                t = datetime.fromisoformat(cache_time)
                if (datetime.now() - t).total_seconds() < 600:
                    return result(cached_reports, cached=True)
            except Exception:
                pass

        # Convert simple YYYY-MM-DD to RFC3339 format required by WB
        df = date_from if "T" in date_from else f"{date_from}T00:00:00Z"
        dt = date_to if "T" in date_to else f"{date_to}T23:59:59Z"

        payload = {
            "dateFrom": df,
            "dateTo": dt,
            "limit": min(limit, 1000),
            "offset": offset,
            "period": period
        }

        async with httpx.AsyncClient(timeout=25.0) as client:
            try:
                res = await client.post(
                    f"{self.BASE_URL}/api/finance/v1/sales-reports/list",
                    headers=self.headers,
                    json=payload
                )
                if res.status_code == 200:
                    data = res.json()
                    if isinstance(data, list):
                        save_finance_cache({cache_prefix: data, f"{cache_prefix}_updated_at": datetime.now().isoformat()})
                        return result(data)
                    return result([], "WB ҷавоби ғайричашмдошт фиристод.", 200)
                elif res.status_code == 204:
                    return result(cached_reports or [])
                elif res.status_code == 401:
                    return result(cached_reports or [], "WB токенро қабул накард (401). Токени «Финансы»-и ҳамин мағозаро нав кунед.", 401, bool(cached_reports))
                elif res.status_code == 403:
                    return result(cached_reports or [], "Токени интихобшуда ҳуқуқи «Финансы» надорад (403). Барои ҳамин мағоза Finance-token илова кунед.", 403, bool(cached_reports))
                elif res.status_code == 429:
                    return result(cached_reports or [], "WB маҳдудияти дархостҳоро фаъол кард (429). Камаш як дақиқа интизор шуда, боз нав кунед.", 429, bool(cached_reports))
                else:
                    return result(cached_reports or [], f"WB API хатои {res.status_code} баргардонд.", res.status_code, bool(cached_reports))
            except Exception as exc:
                return result(cached_reports or [], f"Ба finance-api.wildberries.ru пайваст нашуд: {str(exc).strip() or type(exc).__name__}.", None, bool(cached_reports))

    async def get_sales_report_detailed(
        self,
        report_id: int,
        limit: int = 1000,
        rrd_id: int = 0
    ) -> List[Dict[str, Any]]:
        """
        POST /api/finance/v1/sales-reports/detailed/{reportId}
        Returns row-by-row breakdown of sales, logistics, penalties, deductions, acquiring per product.
        """
        if not self.token:
            return []

        payload = {
            "limit": min(limit, 10000),
            "rrdId": rrd_id
        }

        async with httpx.AsyncClient(timeout=30.0) as client:
            try:
                res = await client.post(
                    f"{self.BASE_URL}/api/finance/v1/sales-reports/detailed/{report_id}",
                    headers=self.headers,
                    json=payload
                )
                if res.status_code == 200:
                    return res.json()
                return []
            except Exception:
                return []

    async def get_sales_reports_detailed_by_period(
        self,
        date_from: str,
        date_to: str,
        limit: int = 1000,
        rrd_id: int = 0,
        period: str = "weekly"
    ) -> List[Dict[str, Any]]:
        """
        POST /api/finance/v1/sales-reports/detailed
        Returns detailed report rows across a date period.
        """
        if not self.token:
            return []

        payload = {
            "dateFrom": date_from,
            "dateTo": date_to,
            "limit": min(limit, 10000),
            "rrdId": rrd_id,
            "period": period
        }

        async with httpx.AsyncClient(timeout=30.0) as client:
            try:
                res = await client.post(
                    f"{self.BASE_URL}/api/finance/v1/sales-reports/detailed",
                    headers=self.headers,
                    json=payload
                )
                if res.status_code == 200:
                    return res.json()
                return []
            except Exception:
                return []

    async def get_product_sales_details(
        self,
        date_from: str,
        date_to: str,
        limit: int = 10000,
        period: str = "weekly",
    ) -> List[Dict[str, Any]]:
        """Fetch actual per-product sales, payout, logistics and penalty rows for a period."""
        if not self.token:
            raise ValueError("Токени категории «Финансы» не задан")

        payload = {
            "dateFrom": date_from if "T" in date_from else f"{date_from}T00:00:00Z",
            "dateTo": date_to if "T" in date_to else f"{date_to}T23:59:59Z",
            "limit": min(limit, 10000),
            "rrdId": 0,
            "period": period,
        }
        async with httpx.AsyncClient(timeout=45.0) as client:
            response = await client.post(
                f"{self.BASE_URL}/api/finance/v1/sales-reports/detailed",
                headers=self.headers,
                json=payload,
            )
        if response.status_code == 204:
            return []
        if response.status_code != 200:
            # Do not turn API/token/rate-limit errors into a misleading zero result.
            detail = response.text[:500]
            raise RuntimeError(f"WB API {response.status_code}: {detail}")
        data = response.json()
        if not isinstance(data, list):
            raise RuntimeError("WB API вернул неожиданный формат детализации")
        return data


def load_unit_economics_catalog() -> List[Dict[str, Any]]:
    """Load pre-parsed unit economics dataset extracted from user's Excel file"""
    catalog_file = get_user_storage_dir() / "unit_economics.json" if get_request_user_id() else UNIT_ECONOMICS_FILE
    if catalog_file.exists():
        try:
            with open(catalog_file, "r", encoding="utf-8") as f:
                catalog = json.load(f)
            # The calculator keeps a separate WB nmId for each shop in columns C:E.
            # Attach all of them so sales from every connected shop map to the same Excel cost row.
            workbook_path = BASE_DIR.parent / "Калькулятор 07.08.2026 (1).xlsx" if not get_request_user_id() else None
            if workbook_path and workbook_path.exists():
                try:
                    import openpyxl
                    workbook = openpyxl.load_workbook(workbook_path, read_only=True, data_only=True)
                    sheet = workbook["WB absnuts"] if "WB absnuts" in workbook.sheetnames else workbook[workbook.sheetnames[0]]
                    by_article = {str(item.get("article") or "").strip().casefold(): item for item in catalog if item.get("article")}
                    # Product rows begin below the three-row header. Cap the scan because the sheet
                    # has full-column formatting that makes its reported max_row one million.
                    for values in sheet.iter_rows(min_row=4, max_row=5000, min_col=2, max_col=5, values_only=True):
                        article = str(values[0] or "").strip().casefold()
                        item = by_article.get(article)
                        if not item:
                            continue
                        ids = set(str(value).strip() for value in values[1:4] if value and str(value).strip().isdigit())
                        ids.discard(str(item.get("nm_id") or ""))
                        existing = {str(value) for value in item.get("alternate_nm_ids", [])}
                        item["alternate_nm_ids"] = sorted(existing | ids)
                    workbook.close()
                except Exception:
                    pass
            return catalog
        except Exception:
            pass
    return []


def get_demo_finance_data(catalog_items: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Generate realistic demo financial reports based on the user's real products and Excel metrics
    when a live WB Finance token is not yet connected.
    """
    # Demo balance
    balance = {
        "currency": "RUB",
        "current": 184520.45,
        "for_withdraw": 142380.00
    }

    # Generate 4 weekly reports (Sept 2026)
    weeks = [
        ("2026-09-22", "2026-09-28", "2026-09-29", 3074501),
        ("2026-09-15", "2026-09-21", "2026-09-22", 3071280),
        ("2026-09-08", "2026-09-14", "2026-09-15", 3068940),
        ("2026-09-01", "2026-09-07", "2026-09-08", 3065112),
    ]

    reports = []
    base_retail = [148500.0, 162300.0, 139800.0, 155400.0]
    base_delivery = [16200.0, 18400.0, 15100.0, 17200.0]
    base_storage = [1840.0, 2100.0, 1750.0, 1920.0]
    base_acceptance = [450.0, 600.0, 350.0, 500.0]
    base_penalty = [750.0, 1200.0, 450.0, 900.0]

    for idx, (df, dt, cd, rid) in enumerate(weeks):
        retail = base_retail[idx]
        delivery = base_delivery[idx]
        storage = base_storage[idx]
        acceptance = base_acceptance[idx]
        penalty = base_penalty[idx]
        commission = round(retail * 0.18, 2)
        for_pay = round(retail - commission - delivery - storage - acceptance - penalty, 2)

        reports.append({
            "reportId": rid,
            "sellerFinanceName": "ABCNUTS & MIXNUTS",
            "dateFrom": df,
            "dateTo": dt,
            "createDate": cd,
            "currency": "RUB",
            "reportType": 1,
            "retailAmountSum": str(retail),
            "forPaySum": str(for_pay),
            "avgSalePercent": 0,
            "deliveryServiceSum": str(delivery),
            "paidStorageSum": str(storage),
            "paidAcceptanceSum": str(acceptance),
            "deductionSum": "250.00",
            "penaltySum": str(penalty),
            "additionalPaymentSum": "0.00",
            "cashbackAmountSum": "0.00",
            "bankPaymentSum": str(for_pay)
        })

    # Sample detailed rows for the latest week
    detailed_rows = []
    sample_prods = catalog_items[:15] if catalog_items else [
        {"article": "ABC-KuragaKor500", "title": "Курага отборная Джамбо королевская 500 гр", "final_sale_price": 2390, "cost_price": 429.45, "wb_logistics": 126, "wb_commission_pct": 20},
        {"article": "ABC-Arakh1000", "title": "Арахис 1 кг", "final_sale_price": 1090, "cost_price": 227.5, "wb_logistics": 81.6, "wb_commission_pct": 20},
        {"article": "ABC-MindalLEP500", "title": "Миндальные лепестки 0.5 кг", "final_sale_price": 2690, "cost_price": 444.5, "wb_logistics": 126, "wb_commission_pct": 20},
        {"article": "ABC-KeshyKozh500", "title": "Кешью жареный в кожуре 500 гр", "final_sale_price": 3490, "cost_price": 403.55, "wb_logistics": 126, "wb_commission_pct": 20}
    ]

    for i, p in enumerate(sample_prods):
        price = p.get("final_sale_price", 1000.0)
        comm_pct = p.get("wb_commission_pct", 20.0)
        comm_val = round(price * comm_pct / 100.0, 2)
        logistics = p.get("wb_logistics", 85.0)
        has_penalty = (i == 2 or i == 7)
        penalty_val = 350.0 if has_penalty else 0.0
        penalty_reason = "Штраф МП: Несвоевременная передача на доставку (FBS)" if has_penalty else ""

        detailed_rows.append({
            "reportId": 3074501,
            "nmId": p.get("nm_id") or (140000000 + i),
            "vendorCode": p.get("article", f"ABC-ART{i}"),
            "title": p.get("title", f"Товар {i}"),
            "docTypeName": "Продажа",
            "quantity": 1,
            "retailPrice": str(price),
            "retailAmount": str(price),
            "commissionPercent": comm_pct,
            "ppvzSalesCommission": str(comm_val),
            "deliveryService": str(logistics),
            "penalty": str(penalty_val),
            "bonusTypeName": penalty_reason,
            "paidStorage": "12.50",
            "paidAcceptance": "15.00",
            "deduction": "0.00",
            "forPay": str(round(price - comm_val - logistics - penalty_val - 27.5, 2)),
            "currency": "RUB",
            "saleDt": f"2026-09-{20 + (i % 8):02d}T12:00:00Z"
        })

    return {
        "balance": balance,
        "reports": reports,
        "detailed_sample": detailed_rows,
        "is_mock": True
    }
