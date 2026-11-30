import asyncio
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, HTTPException, Query, Body
from pydantic import BaseModel, Field
from datetime import datetime, timedelta
import hashlib
from app.core.config import load_settings, save_settings, get_request_wb_token
from app.services.finance_client import (
    WildberriesFinanceClient,
    load_unit_economics_catalog,
    get_finance_cache,
    save_finance_cache,
)

router = APIRouter(prefix="/api/finance", tags=["Finance & Accounting"])


def _selected_finance_token(settings) -> str:
    """Select the finance token belonging to the active shop, if one is active."""
    marketplace_token = get_request_wb_token()
    if marketplace_token:
        fingerprint = hashlib.sha256(marketplace_token.encode()).hexdigest()
        for account in settings.warehouse_wb_accounts:
            account_token = str(account.get("token") or "")
            if account_token and hashlib.sha256(account_token.encode()).hexdigest() == fingerprint:
                return str(account.get("finance_token") or "")
        # Active shop is a Google-managed shop; its finance token lives in wb_shops.
        from app.api.auth import get_shop_finance_token_for_request
        database_token = get_shop_finance_token_for_request(marketplace_token)
        if database_token:
            return database_token
        return ""
    return settings.wb_finance_token


class TokenUpdateRequest(BaseModel):
    wb_finance_token: str = Field(..., description="Токени нав барои категорияи «Финансы»")


class ReportsFilterRequest(BaseModel):
    date_from: Optional[str] = None
    date_to: Optional[str] = None
    period: str = Field("weekly", description="'weekly' ё 'daily'")
    limit: int = Field(50, ge=1, le=1000)


@router.get("/balance")
async def get_balance():
    """
    Гирифтани баланси ҷорӣ ва маблағи озод барои гирифтан (для вывода).
    URL: GET https://finance-api.wildberries.ru/api/v1/account/balance
    """
    settings = load_settings()
    token = _selected_finance_token(settings)

    if not token or settings.demo_mode:
        return {
            "balance": None,
            "is_mock": False,
            "has_token": bool(token),
            "message": "Барои дидани баланси воқеӣ токени «Финансы»-и мағозаи худро пайваст кунед."
        }

    client = WildberriesFinanceClient(token)
    res = await client.get_balance()

    if "error" in res:
        return {
            "balance": None,
            "is_mock": False,
            "has_token": bool(token),
            "error": res.get("error"),
            "token_required": res.get("token_required", False)
        }

    return {
        "balance": res,
        "is_mock": False,
        "is_cached": res.get("is_cached", False),
        "has_token": True,
        "notice": res.get("notice")
    }


@router.post("/reports")
async def get_sales_reports(filter_req: Optional[ReportsFilterRequest] = None):
    """
    Рӯйхати ҳисоботҳои фурӯш (Отчёты реализации):
    URL: POST https://finance-api.wildberries.ru/api/finance/v1/sales-reports/list
    Дар бар мегирад:
      - Маблағи умумии фурӯш (retailAmountSum)
      - Маблағ ба пардохт ба фурӯшанда (forPaySum)
      - Хароҷоти логистикаи WB (deliveryServiceSum)
      - Нигаҳдории пулакӣ (paidStorageSum)
      - Қабули пулакӣ (paidAcceptanceSum)
      - Штрафҳо (penaltySum)
      - Удержания (deductionSum)
    """
    settings = load_settings()
    token = _selected_finance_token(settings)

    # Default dates: past 60 days
    now = datetime.now()
    default_from = (now - timedelta(days=60)).strftime("%Y-%m-%d")
    default_to = now.strftime("%Y-%m-%d")

    date_from = (filter_req.date_from if filter_req and filter_req.date_from else default_from)
    date_to = (filter_req.date_to if filter_req and filter_req.date_to else default_to)
    period = (filter_req.period if filter_req and filter_req.period else "weekly")
    limit = (filter_req.limit if filter_req and filter_req.limit else 50)

    if not token or settings.demo_mode:
        return {
            "reports": [],
            "is_mock": False,
            "has_token": bool(token),
            "date_from": date_from,
            "date_to": date_to,
            "notice": "Аввал токени категорияи «Финансы»-и мағозаи интихобшударо пайваст кунед." if not token else "Ҳисоботи воқеӣ дар режими намоишӣ дастрас нест."
        }

    client = WildberriesFinanceClient(token)
    result = await client.get_sales_reports_list(
        date_from=date_from,
        date_to=date_to,
        limit=limit,
        offset=0,
        period=period,
        with_status=True,
    )
    reports = result["reports"]

    return {
        "reports": reports,
        "is_mock": False,
        "has_token": bool(token),
        "count": len(reports),
        "notice": "" if reports else ("Дар ин давра ҳисобот нест." if not result["error"] else None),
        "error": result["error"],
        "status_code": result["status_code"],
        "is_cached": result["is_cached"],
        "date_from": date_from,
        "date_to": date_to,
    }


@router.get("/sales-trend")
async def get_sales_trend(scope: str = Query("annually", pattern="^(daily|weekly|annually)$")):
    """Aggregate actual WB realization reports for a chart and equal prior period."""
    settings = load_settings()
    token = _selected_finance_token(settings)
    today = datetime.now().date()
    if scope == "daily":
        period, span_days = "daily", 60
    elif scope == "weekly":
        period, span_days = "weekly", 168
    else:
        period, span_days = "weekly", 730
    date_from = (today - timedelta(days=span_days)).isoformat()
    date_to = today.isoformat()
    if not token:
        return {"scope": scope, "points": [], "total": 0, "previous_total": 0, "change_pct": None,
                "is_mock": False, "has_data": False, "notice": "Барои ин ҳисобот токени WB бо иҷозати «Финансы» лозим аст."}

    reports = await WildberriesFinanceClient(token).get_sales_reports_list(
        date_from=date_from, date_to=date_to, limit=1000, offset=0, period=period
    )
    buckets: dict[str, float] = {}
    for report in reports:
        raw_date = report.get("dateFrom") or report.get("dateTo") or report.get("createDate") or report.get("create_dt") or ""
        try:
            report_date = datetime.fromisoformat(str(raw_date).replace("Z", "+00:00")).date()
        except (ValueError, TypeError):
            continue
        if scope == "daily":
            key = report_date.isoformat()
        elif scope == "weekly":
            key = (report_date - timedelta(days=report_date.weekday())).isoformat()
        else:
            key = report_date.strftime("%Y-%m")
        amount = report.get("retailAmountSum", report.get("retail_amount", 0))
        try:
            buckets[key] = buckets.get(key, 0.0) + float(amount or 0)
        except (ValueError, TypeError):
            continue

    if scope == "daily":
        current_start = today - timedelta(days=29)
        previous_start = current_start - timedelta(days=30)
        current_keys = [(current_start + timedelta(days=i)).isoformat() for i in range(30)]
        previous_keys = [(previous_start + timedelta(days=i)).isoformat() for i in range(30)]
        labels = [(current_start + timedelta(days=i)).strftime("%d %b") for i in range(30)]
    elif scope == "weekly":
        this_monday = today - timedelta(days=today.weekday())
        current_start = this_monday - timedelta(weeks=11)
        previous_start = current_start - timedelta(weeks=12)
        current_keys = [(current_start + timedelta(weeks=i)).isoformat() for i in range(12)]
        previous_keys = [(previous_start + timedelta(weeks=i)).isoformat() for i in range(12)]
        labels = [(current_start + timedelta(weeks=i)).strftime("%d %b") for i in range(12)]
    else:
        current_month = today.replace(day=1)
        months = [((current_month.year * 12 + current_month.month - 1 - (11 - i)) // 12,
                   (current_month.year * 12 + current_month.month - 1 - (11 - i)) % 12 + 1) for i in range(12)]
        current_keys = [f"{year:04d}-{month:02d}" for year, month in months]
        previous_keys = [f"{year - 1:04d}-{month:02d}" for year, month in months]
        labels = [datetime(year, month, 1).strftime("%b") for year, month in months]

    points = [{"label": label, "key": key, "value": round(buckets.get(key, 0.0), 2),
               "previous_value": round(buckets.get(prev, 0.0), 2)}
              for label, key, prev in zip(labels, current_keys, previous_keys)]
    total = round(sum(point["value"] for point in points), 2)
    previous_total = round(sum(point["previous_value"] for point in points), 2)
    change_pct = round((total - previous_total) / previous_total * 100, 1) if previous_total else None
    return {"scope": scope, "points": points, "total": total, "previous_total": previous_total,
            "change_pct": change_pct, "is_mock": False, "has_data": bool(reports),
            "date_from": date_from, "date_to": date_to,
            "notice": "Гардиши умумии фурӯш аз ҳисоботи реалии WB (retailAmountSum). Ин фоидаи соф нест." if reports else "Дар ин фосила WB ҳисоботи фурӯш надод ё токен иҷозати «Финансы» надорад."}


@router.post("/report/{report_id}/details")
async def get_report_details(
    report_id: int,
    limit: int = Query(1000, ge=1, le=1000),
    rrd_id: int = Query(0)
):
    """
    Тафсилоти сатрии ҳисоботи фурӯш аз рӯи ID (Детализация отчёта):
    URL: POST https://finance-api.wildberries.ru/api/finance/v1/sales-reports/detailed/{reportId}
    Ҳар як моли фурӯхташуда, баргардонидашуда, штрафҳо ва логистика бо сабабҳо нишон дода мешавад.
    """
    settings = load_settings()
    token = _selected_finance_token(settings)

    if not token or settings.demo_mode:
        return {
            "rows": [],
            "is_mock": False,
            "report_id": report_id
        }

    client = WildberriesFinanceClient(token)
    rows = await client.get_sales_report_detailed(
        report_id=report_id,
        limit=limit,
        rrd_id=rrd_id
    )

    if not rows:
        return {
            "rows": [],
            "is_mock": False,
            "report_id": report_id,
            "notice": "Тафсилоти воқеии ин ҳисобот ёфт нашуд."
        }

    return {
        "rows": rows,
        "is_mock": False,
        "report_id": report_id,
        "count": len(rows)
    }


@router.get("/unit-economics")
async def get_unit_economics(
    search: Optional[str] = Query(None, description="Ҷустуҷӯ бо ном ё артикул"),
    category: Optional[str] = Query(None, description="Филтри категория"),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0)
):
    """
    Ҷадвали пурраи Юнит-Экономика ва Ҳисобкунии Фоида:
    Маълумотҳо аз файли мукаммали Excel истихроҷ шудаанд:
      - Закупочная цена (Нархи харид)
      - Себестоимость
      - Комиссия WB (%)
      - Логистика WB (₽)
      - Налоги (₽)
      - Цена продажи (Нархи фурӯш)
      - Маржинальность (%)
      - Соф фоида барои 1 дона (Чистая прибыль / ед.)
    """
    catalog = load_unit_economics_catalog()

    # Filter by search
    if search:
        s = search.strip().lower()
        catalog = [
            item for item in catalog
            if s in item.get("title", "").lower()
            or s in item.get("article", "").lower()
            or (item.get("nm_id") and s in str(item["nm_id"]))
        ]

    # Filter by category
    if category and category != "Ҳама":
        catalog = [item for item in catalog if item.get("category") == category]

    total_count = len(catalog)

    # Categories list
    all_items = load_unit_economics_catalog()
    categories = sorted(list({i.get("category") for i in all_items if i.get("category")}))

    # Summary analytics
    avg_margin = round(sum(i.get("margin_pct", 0) for i in all_items) / max(len(all_items), 1), 2)
    avg_price = round(sum(i.get("final_sale_price", 0) for i in all_items) / max(len(all_items), 1), 2)
    avg_profit = round(sum(i.get("net_profit", 0) for i in all_items) / max(len(all_items), 1), 2)

    # Paginate
    paged_items = catalog[offset : offset + limit]

    return {
        "items": paged_items,
        "total": total_count,
        "categories": categories,
        "summary": {
            "total_skus": len(all_items),
            "avg_margin_pct": avg_margin,
            "avg_sale_price": avg_price,
            "avg_profit_per_unit": avg_profit,
            "profitable_count": sum(1 for i in all_items if i.get("net_profit", 0) > 0)
        }
    }


def _number(value: Any) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _aggregate_product_finance(
    catalog: List[Dict[str, Any]],
    detail_rows: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Join WB actual detail rows to Excel seller articles, retaining every catalog item."""
    products: Dict[str, Dict[str, Any]] = {}
    article_index: Dict[str, str] = {}
    nm_index: Dict[str, Optional[str]] = {}

    def add_nm_mapping(nm_id: Any, product_key: str):
        value = str(nm_id or "").strip()
        if not value:
            return
        if value not in nm_index:
            nm_index[value] = product_key
        elif nm_index[value] != product_key:
            # A shared WB card ID can cover several seller articles/pack sizes. Never
            # guess a cost row from an ambiguous nmId; the vendorCode match is preferred.
            nm_index[value] = None

    for item in catalog:
        article = str(item.get("article") or "").strip()
        nm_id = str(item.get("nm_id") or "").strip()
        key = f"article:{article.lower()}" if article else f"nm:{nm_id}"
        row = {
            "article": article,
            "nm_id": item.get("nm_id"),
            "title": item.get("title") or article or "Товар",
            "size": item.get("size") or "",
            "category": item.get("category") or "",
            "purchase_price": item.get("purchase_price"),
            "cost_price": item.get("cost_price", _number(item.get("purchase_price")) + _number(item.get("internal_cost"))),
            "tax_per_unit": item.get("taxes", 0),
            "units_sold": 0.0,
            "revenue": 0.0,
            "commission": 0.0,
            "logistics": 0.0,
            "storage": 0.0,
            "acceptance": 0.0,
            "penalties": 0.0,
            "deductions": 0.0,
            "taxes": 0.0,
            "wb_payout": 0.0,
            "cost_of_goods": 0.0,
            "total_expenses": 0.0,
            "profit_loss": 0.0,
            "shops": set(),
            "estimated_profit_per_unit": item.get("estimated_profit_per_unit", item.get("net_profit")),
            "has_actuals": False,
        }
        products[key] = row
        if article:
            article_index[article.lower()] = key
        if nm_id:
            add_nm_mapping(nm_id, key)
        for alt_nm_id in item.get("alternate_nm_ids", []):
            add_nm_mapping(alt_nm_id, key)

    for detail in detail_rows:
        article = str(detail.get("vendorCode") or detail.get("article") or "").strip()
        nm_id = str(detail.get("nmId") or detail.get("nmID") or "").strip()
        key = article_index.get(article.lower()) if article else None
        if not key and nm_id:
            key = nm_index.get(nm_id)
        if not key:
            key = f"article:{article.lower()}" if article else f"nm:{nm_id or 'unknown'}"
            if key not in products:
                products[key] = {
                    "article": article,
                    "nm_id": int(nm_id) if nm_id.isdigit() else None,
                    "title": detail.get("title") or article or f"WB #{nm_id}",
                    "size": "",
                    "category": "",
                    "purchase_price": None,
                    "cost_price": None,
                    "tax_per_unit": None,
                    "units_sold": 0.0,
                    "revenue": 0.0,
                    "commission": 0.0,
                    "logistics": 0.0,
                    "storage": 0.0,
                    "acceptance": 0.0,
                    "penalties": 0.0,
                    "deductions": 0.0,
                    "taxes": 0.0,
                    "wb_payout": 0.0,
                    "cost_of_goods": 0.0,
                    "total_expenses": 0.0,
                    "profit_loss": 0.0,
                    "shops": set(),
                    "estimated_profit_per_unit": None,
                    "has_actuals": False,
                }
        product = products[key]
        doc_type = str(detail.get("docTypeName") or "").lower()
        sign = -1.0 if "возврат" in doc_type or "return" in doc_type else 1.0

        def signed_amount(field: str) -> float:
            amount = _number(detail.get(field))
            return sign * abs(amount) if sign < 0 else amount

        qty = _number(detail.get("quantity"))
        product["units_sold"] += sign * abs(qty) if sign < 0 else qty
        product["revenue"] += signed_amount("retailAmount")
        product["commission"] += signed_amount("ppvzSalesCommission")
        product["logistics"] += signed_amount("deliveryService")
        product["storage"] += signed_amount("paidStorage")
        product["acceptance"] += signed_amount("paidAcceptance")
        product["penalties"] += signed_amount("penalty")
        product["deductions"] += signed_amount("deduction")
        product["wb_payout"] += signed_amount("forPay")
        if detail.get("_shop_name"):
            product["shops"].add(str(detail["_shop_name"]))
        product["has_actuals"] = True

    for product in products.values():
        unit_cost = product.get("cost_price")
        product["cost_of_goods"] = (
            product["units_sold"] * _number(unit_cost)
            if product["has_actuals"] and unit_cost is not None else None
        )
        product["taxes"] = (
            product["units_sold"] * _number(product.get("tax_per_unit"))
            if product["has_actuals"] and product.get("tax_per_unit") is not None else None
        )
        # forPay is already net of WB's charges; avoid subtracting their components twice.
        product["total_expenses"] = (
            product["revenue"] - product["wb_payout"] + product["cost_of_goods"] + product["taxes"]
            if product["cost_of_goods"] is not None else None
        )
        product["profit_loss"] = (
            product["wb_payout"] - product["cost_of_goods"] - product["taxes"]
            if product["cost_of_goods"] is not None else None
        )
        product["wb_expenses"] = product["revenue"] - product["wb_payout"] if product["has_actuals"] else 0.0
        product["shops"] = sorted(product["shops"])
        for field in (
            "units_sold", "revenue", "commission", "logistics", "storage",
            "acceptance", "penalties", "deductions", "wb_payout", "cost_of_goods",
            "taxes", "wb_expenses", "total_expenses", "profit_loss",
        ):
            if product[field] is not None:
                product[field] = round(product[field], 2)

    rows = sorted(products.values(), key=lambda row: (str(row.get("title") or "").lower(), str(row.get("article") or "")))
    return {"rows": rows, "summary": {
        "products": len(rows),
        "matched_products": sum(1 for row in rows if row["has_actuals"]),
        "unmatched_products": sum(1 for row in rows if row["has_actuals"] and row["purchase_price"] is None),
        "units_sold": round(sum(row["units_sold"] for row in rows), 2),
        "revenue": round(sum(row["revenue"] for row in rows), 2),
        "commission": round(sum(row["commission"] for row in rows), 2),
        "logistics": round(sum(row["logistics"] for row in rows), 2),
        "storage": round(sum(row["storage"] for row in rows), 2),
        "acceptance": round(sum(row["acceptance"] for row in rows), 2),
        "penalties": round(sum(row["penalties"] for row in rows), 2),
        "deductions": round(sum(row["deductions"] for row in rows), 2),
        "taxes": round(sum(row["taxes"] or 0 for row in rows), 2),
        "wb_payout": round(sum(row["wb_payout"] for row in rows), 2),
        "wb_expenses": round(sum(row.get("wb_expenses", 0) for row in rows), 2),
        "cost_of_goods": round(sum(row["cost_of_goods"] or 0 for row in rows), 2),
        "total_expenses": round(sum(row["total_expenses"] or 0 for row in rows), 2),
        "profit_loss": round(sum(row["profit_loss"] or 0 for row in rows), 2),
    }}


@router.get("/product-profit")
async def get_product_profit(
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    period: str = Query("weekly", pattern="^(weekly|daily)$"),
    refresh: bool = False,
):
    """Actual income, WB fees, penalties and profit/loss by product for a date range."""
    now = datetime.now()
    end = date_to or now.strftime("%Y-%m-%d")
    start = date_from or (now - timedelta(days=60)).strftime("%Y-%m-%d")
    try:
        start_dt = datetime.fromisoformat(start[:10])
        end_dt = datetime.fromisoformat(end[:10])
    except ValueError:
        raise HTTPException(status_code=400, detail="Даты должны быть в формате ГГГГ-ММ-ДД")
    if start_dt > end_dt:
        raise HTTPException(status_code=400, detail="Начальная дата позже конечной")

    settings = load_settings()
    catalog = load_unit_economics_catalog()
    if settings.demo_mode:
        result = _aggregate_product_finance(catalog, [])
        return {
            **result, "is_mock": True, "is_cached": False, "has_actuals": False,
            "date_from": start, "date_to": end,
            "notice": "Нет фактических данных WB. Оценочная прибыль за единицу показана по Excel; для доходов, штрафов и прибыли по периоду подключите токен «Финансы».",
        }

    sources = []
    if get_request_wb_token() or settings.wb_finance_token or settings.wb_token:
        sources.append({"id": "main", "name": "Мағозаи асосӣ", "token": get_request_wb_token() or settings.wb_finance_token or settings.wb_token})
    sources.extend({"id": str(account.get("id") or ""), "name": str(account.get("name") or "Мағозаи иловагӣ"),
                    "token": account.get("finance_token") or account.get("token")}
                   for account in settings.warehouse_wb_accounts if account.get("finance_token") or account.get("token"))
    unique_sources = []
    seen_tokens = set()
    for source in sources:
        token = str(source.get("token") or "").strip()
        if not token:
            continue
        fingerprint = hashlib.sha256(token.encode("utf-8")).hexdigest()[:16]
        if fingerprint in seen_tokens:
            continue
        seen_tokens.add(fingerprint)
        unique_sources.append({**source, "token": token, "fingerprint": fingerprint})
    if not unique_sources:
        result = _aggregate_product_finance(catalog, [])
        return {
            **result, "is_mock": True, "is_cached": False, "has_actuals": False,
            "date_from": start, "date_to": end,
            "notice": "Барои дидани фоидаи воқеӣ токени WB бо ҳуқуқи «Финансы»-ро ба мағозаҳо илова кунед. Арзиши мол аз Excel истифода мешавад.",
        }

    cache = get_finance_cache()
    async def fetch_shop(source: Dict[str, Any]) -> Dict[str, Any]:
        cache_key = f"product_profit:{source['fingerprint']}:{period}:{start}:{end}"
        timestamp_key = f"{cache_key}:updated_at"
        cached_rows = cache.get(cache_key)
        cached_at = cache.get(timestamp_key)
        use_cache = False
        if cached_rows is not None and cached_at and not refresh:
            try:
                use_cache = (now - datetime.fromisoformat(cached_at)).total_seconds() < 600
            except ValueError:
                pass
        rows_for_shop = cached_rows if use_cache else None
        if rows_for_shop is None:
            last_request = cache.get(f"product_profit:last_request:{source['fingerprint']}")
            if last_request:
                try:
                    if (now - datetime.fromisoformat(last_request)).total_seconds() < 60:
                        if cached_rows is not None:
                            rows_for_shop, use_cache = cached_rows, True
                        else:
                            return {"id": source["id"], "name": source["name"], "success": False,
                                    "error": "WB барои ин мағоза ҳисоботи молиявиро танҳо як бор дар дақиқа иҷозат медиҳад; баъдтар такрор кунед."}
                except ValueError:
                    pass
        if rows_for_shop is None:
            save_finance_cache({f"product_profit:last_request:{source['fingerprint']}": now.isoformat()})
            try:
                rows_for_shop = await WildberriesFinanceClient(source["token"]).get_product_sales_details(start, end, period=period)
            except Exception as exc:
                error = str(exc)
                if "403" in error:
                    error = "Токен ҳуқуқи «Финансы» надорад. Дар саҳифаи Склад Finance-token-и ҳамин мағозаро ворид кунед."
                return {"id": source["id"], "name": source["name"], "success": False, "error": error}
            save_finance_cache({cache_key: rows_for_shop, timestamp_key: now.isoformat()})
        return {"id": source["id"], "name": source["name"], "success": True, "rows": rows_for_shop, "is_cached": use_cache}

    shop_results = await asyncio.gather(*(fetch_shop(source) for source in unique_sources))
    combined_rows: List[Dict[str, Any]] = []
    errors = []
    for shop in shop_results:
        if not shop["success"]:
            errors.append(f"{shop['name']}: {shop['error']}")
            continue
        combined_rows.extend({**detail, "_shop_name": shop["name"]} for detail in shop["rows"])
    if not any(shop["success"] for shop in shop_results) and errors:
        raise HTTPException(status_code=502, detail="Ҳисоботи молиявӣ аз мағозаҳо гирифта нашуд: " + "; ".join(errors))

    result = _aggregate_product_finance(catalog, combined_rows)
    return {
        **result, "is_mock": False, "is_cached": all(shop["is_cached"] for shop in shop_results if shop["success"]), "has_actuals": bool(combined_rows),
        "date_from": start, "date_to": end,
        "shops": [{key: value for key, value in shop.items() if key != "rows"} for shop in shop_results],
        "notice": ("Баъзе мағозаҳо ҳисобот надоданд: " + "; ".join(errors)) if errors else None,
    }


@router.post("/token")
async def save_finance_token(payload: TokenUpdateRequest):
    """
    Сабти токени нави категорияи «Финансы» ва санҷиши пайвастшавӣ ба API.
    Аз /ping барои санҷиши бехатар истифода мебарад, то лимити /balance сӯхта нашавад.
    """
    cleaned = payload.wb_finance_token.strip()

    if not cleaned:
        settings = load_settings()
        active_token = get_request_wb_token()
        if active_token:
            updated = False
            for account in settings.warehouse_wb_accounts:
                if account.get("token") == active_token:
                    account["finance_token"] = ""
                    updated = True
            if updated:
                save_settings(settings)
            from app.api.auth import save_shop_finance_token_for_request
            if save_shop_finance_token_for_request(active_token, "") or updated:
                return {"success": True, "message": "Токени молияи мағозаи интихобшуда тоза карда шуд."}
            return {"success": False, "message": "Мағозаи интихобшуда ёфт нашуд."}
        settings.wb_finance_token = ""
        save_settings(settings)
        return {"success": True, "message": "Токен тоза карда шуд."}

    # 1. Санҷиши дурустии токен тавассути /ping дар сервери Finance
    client = WildberriesFinanceClient(cleaned)
    ping_res = await client.ping()

    if not ping_res.get("valid"):
        return {
            "success": False,
            "message": ping_res.get("error", "Токен беэътибор аст ё қабул нашуд."),
            "status_code": 401
        }

    # 2. Сабти токен дар танзимот
    settings = load_settings()
    active_token = get_request_wb_token()
    if active_token:
        settings.demo_mode = False
        updated = False
        for account in settings.warehouse_wb_accounts:
            if account.get("token") == active_token:
                account["finance_token"] = cleaned
                updated = True
        if updated:
            save_settings(settings)
        from app.api.auth import save_shop_finance_token_for_request
        db_updated = save_shop_finance_token_for_request(active_token, cleaned)
        if db_updated or updated:
            save_settings(settings)
            return {
                "success": True,
                "message": "Токени «Финансы» барои мағозаи интихобшуда фаъол гардид!",
            }
        return {"success": False, "message": "Мағозаи интихобшуда ёфт нашуд."}
    settings.wb_finance_token = cleaned
    settings.demo_mode = False
    save_settings(settings)

    return {
        "success": True,
        "message": "Токени «Финансы» бо муваффақият санҷида ва фаъол гардид! Пайвастшавӣ ба сервери Wildberries барқарор аст."
    }
