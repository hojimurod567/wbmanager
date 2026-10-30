from typing import List, Optional
from uuid import uuid4
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from app.core.warehouse_db import (
    get_all_warehouse_products,
    get_warehouse_summary,
    add_warehouse_receipt,
    auto_deduct_for_orders,
    get_warehouse_history,
    reset_warehouse_to_demo,
    get_product_articles,
    add_product_article,
    delete_product_article,
    init_warehouse_db
)
from app.api.orders import get_orders
from app.core.config import load_settings
from app.core.config import save_settings
from app.services.wb_client import WildberriesClient
from app.services.finance_client import WildberriesFinanceClient
from app.services.warehouse_shop_sync import sync_additional_warehouse_shops

router = APIRouter(prefix="/api/warehouse", tags=["Warehouse & Stock"])


class ReceiptCreateRequest(BaseModel):
    product_name: str = Field(..., description="Номи маҳсулот (e.g. 'Арахис 1 кг')")
    quantity: float = Field(..., gt=0, description="Вазн ё Миқдор (бо кг ё шт)")
    purchase_price: float = Field(..., ge=0, description="Нархи харид (бо сомонӣ ё рубл)")
    production_date: str = Field(..., description="Таърихи истеҳсол (e.g. '01.09.2026')")
    unit: str = Field("кг", description="Воҳиди ченак: 'кг' ё 'шт'")
    article: Optional[str] = Field("", description="Артикули фурӯшанда (асосӣ)")
    supplier: Optional[str] = Field("", description="Таъминкунанда")
    note: Optional[str] = Field("", description="Эзоҳ")
    # Артикулҳои иловагӣ бо вазн (multi-article mapping)
    articles: Optional[List[dict]] = Field(
        None,
        description="Рӯйхати артикулҳо: [{article: 'ABC-Arakh1000', weight_kg: 1.0}, ...]"
    )


class DeductRequest(BaseModel):
    order_ids: Optional[List[int]] = None


class ArticleCreateRequest(BaseModel):
    article: str = Field(..., description="Артикули фурӯшанда (e.g. 'ABC-Arakh1000')")
    weight_kg: float = Field(..., gt=0, description="Вазни 1 дона ин артикул ба кг (e.g. 1.0, 0.5, 0.25, 0.1)")
    note: Optional[str] = Field("", description="Эзоҳ (масалан: '1 кг арахис')")


class WarehouseShopRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    token: str = Field(..., min_length=20)
    finance_token: Optional[str] = Field(None, min_length=20)


class FinanceTokenRequest(BaseModel):
    finance_token: str = Field(..., min_length=20)


@router.get("/shops")
async def list_warehouse_shops():
    """List configured warehouse shops without returning secret tokens."""
    settings = load_settings()
    return {"shops": [{"id": a["id"], "name": a["name"], "token_hint": f"…{a['token'][-4:]}",
                        "finance_token_hint": f"…{a['finance_token'][-4:]}" if a.get("finance_token") else None,
                        "enabled": True}
                       for a in settings.warehouse_wb_accounts if a.get("id") and a.get("token")]}


@router.post("/shops")
async def add_warehouse_shop(payload: WarehouseShopRequest):
    settings = load_settings()
    token = payload.token.strip()
    try:
        token.encode("ascii")
    except UnicodeEncodeError:
        raise HTTPException(status_code=400, detail="Токени WB бояд бе аломатҳои ғайри ASCII бошад.")
    if any(a.get("token") == token for a in settings.warehouse_wb_accounts) or token == settings.wb_token:
        raise HTTPException(status_code=409, detail="Ин токен аллакай илова шудааст.")
    check = await WildberriesClient(token).test_connection()
    if not check.get("valid"):
        raise HTTPException(status_code=400, detail=f"Токени WB пайваст нашуд: {check.get('message', 'Хатои токен')}")
    finance_token = (payload.finance_token or "").strip()
    if finance_token:
        try:
            finance_token.encode("ascii")
        except UnicodeEncodeError:
            raise HTTPException(status_code=400, detail="Токени «Финансы» бояд бе аломатҳои ғайри ASCII бошад.")
        finance_check = await WildberriesFinanceClient(finance_token).ping()
        if not finance_check.get("valid"):
            raise HTTPException(status_code=400, detail=f"Токени «Финансы» санҷида нашуд: {finance_check.get('error', 'Хатои токен')}")
    account = {"id": uuid4().hex, "name": payload.name.strip(), "token": token}
    if finance_token:
        account["finance_token"] = finance_token
    settings.warehouse_wb_accounts.append(account)
    settings.demo_mode = False
    save_settings(settings)
    return {"id": account["id"], "name": account["name"], "token_hint": f"…{token[-4:]}",
            "finance_token_hint": f"…{finance_token[-4:]}" if finance_token else None,
            "message": "Мағоза пайваст шуд. Фармоишҳои нав ва ҳисоботи молиявии он барои ҳисобкунии умумӣ истифода мешаванд."}


@router.delete("/shops/{shop_id}")
async def delete_warehouse_shop(shop_id: str):
    settings = load_settings()
    old_count = len(settings.warehouse_wb_accounts)
    settings.warehouse_wb_accounts = [a for a in settings.warehouse_wb_accounts if a.get("id") != shop_id]
    if len(settings.warehouse_wb_accounts) == old_count:
        raise HTTPException(status_code=404, detail="Мағоза ёфт нашуд.")
    save_settings(settings)
    return {"success": True}


@router.put("/shops/{shop_id}/finance-token")
async def update_warehouse_shop_finance_token(shop_id: str, payload: FinanceTokenRequest):
    settings = load_settings()
    account = next((a for a in settings.warehouse_wb_accounts if a.get("id") == shop_id), None)
    if not account:
        raise HTTPException(status_code=404, detail="Мағоза ёфт нашуд.")
    token = payload.finance_token.strip()
    try:
        token.encode("ascii")
    except UnicodeEncodeError:
        raise HTTPException(status_code=400, detail="Токени «Финансы» бояд бе аломатҳои ғайри ASCII бошад.")
    check = await WildberriesFinanceClient(token).ping()
    if not check.get("valid"):
        raise HTTPException(status_code=400, detail=f"Токени «Финансы» санҷида нашуд: {check.get('error', 'Хатои токен')}")
    account["finance_token"] = token
    settings.demo_mode = False
    save_settings(settings)
    return {"success": True, "finance_token_hint": f"…{token[-4:]}"}


@router.get("/stock")
async def get_stock():
    """Гирифтани остаткаи ҷории ҳамаи маҳсулот ва омори умумии амбор"""
    init_warehouse_db()
    products = get_all_warehouse_products()
    summary = get_warehouse_summary()
    # Attach articles list to each product
    for p in products:
        p["articles"] = get_product_articles(p["id"])
    return {
        "products": products,
        "summary": summary
    }


@router.post("/receipt")
async def create_receipt(payload: ReceiptCreateRequest):
    """
    Воридоти бори нав (Приход):
    Остаткаи мавҷуда бо миқдори воридшуда худкор ҷамъ карда мешавад.
    Агар articles иловашуда бошад, онҳо ба product_articles сабт мешаванд.
    """
    try:
        result = add_warehouse_receipt(
            product_name=payload.product_name,
            quantity=payload.quantity,
            purchase_price=payload.purchase_price,
            production_date=payload.production_date,
            unit=payload.unit,
            article=payload.article or "",
            supplier=payload.supplier or "",
            note=payload.note or ""
        )

        # Save any multi-article mappings passed along with the receipt
        if payload.articles:
            prod_id = result["product_id"]
            saved_articles = []
            for art_item in payload.articles:
                art_code = str(art_item.get("article", "")).strip()
                art_weight = float(art_item.get("weight_kg", 1.0))
                if art_code and art_weight > 0:
                    try:
                        add_product_article(prod_id, art_code, art_weight, art_item.get("note", ""))
                        saved_articles.append(art_code)
                    except Exception:
                        pass
            result["saved_articles"] = saved_articles

        return result
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Хатогӣ ҳангоми воридоти бор: {str(e)}")


@router.get("/product/{product_id}/articles")
async def list_product_articles(product_id: int):
    """Гирифтани ҳамаи артикулҳои фурӯшандаи маҳсулот бо вазни онҳо"""
    try:
        return {"articles": get_product_articles(product_id)}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/product/{product_id}/articles")
async def create_product_article(product_id: int, payload: ArticleCreateRequest):
    """
    Иловакунии артикули фурӯшанда ба маҳсулоти амбор.
    Мисол: ABC-Arakh1000 → 1.0 кг, ABC-Arakh250 → 0.25 кг
    Вақти заказ аз WB омад, барнома артикулро дар ин ҷадвал меёбад ва вазни дурустро каср мекунад.
    """
    try:
        return add_product_article(
            product_id=product_id,
            article=payload.article,
            weight_kg=payload.weight_kg,
            note=payload.note or ""
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/articles/{article_id}")
async def remove_product_article(article_id: int):
    """Нест кардани артикули фурӯшанда аз рӯйхат"""
    try:
        return delete_product_article(article_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/auto-deduct")
async def auto_deduct(payload: Optional[DeductRequest] = None):
    """
    Хуруҷи автоматии бор (Авто-списание):
    Миқдори молҳо аз рӯи супоришҳои нав аз остаткаи амбор каср мешавад.
    Агар артикул дар product_articles мавҷуд бошад, вазни дақиқ истифода мешавад.
    """
    try:
        settings = load_settings()
        if settings.demo_mode or (not settings.wb_token and not settings.warehouse_wb_accounts):
            raise HTTPException(status_code=409, detail="Включите Live-режим и укажите токен WB для реального списания со склада.")
        results = []
        if settings.wb_token:
            orders_data = await get_orders(status="new")
            if orders_data.get("live_new_orders_fetched"):
                orders_list = orders_data.get("orders", [])
                if payload and payload.order_ids:
                    target_ids = set(payload.order_ids)
                    orders_list = [o for o in orders_list if o.get("id") in target_ids]
                results.append({"shop_name": "Мағозаи асосӣ", **auto_deduct_for_orders(orders_list, "main", "Мағозаи асосӣ")})
            elif not settings.warehouse_wb_accounts:
                raise HTTPException(status_code=503, detail="Не удалось получить актуальные заказы WB. Остатки не изменены.")
        results.extend(await sync_additional_warehouse_shops())
        return {"shops": results,
                "processed_count": sum(r.get("processed_count", 0) for r in results),
                "unmatched_count": sum(r.get("unmatched_count", 0) for r in results),
                "message": "; ".join(r.get("message", r.get("error", "")) for r in results if r.get("message") or r.get("error"))}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Хатогӣ ҳангоми списаниеи бор: {str(e)}")


@router.get("/history")
async def get_history(limit: int = Query(50, ge=1, le=200)):
    """Таърихи воридот (Приход) ва хуруҷи бор (Списание)"""
    return get_warehouse_history(limit=limit)


@router.post("/reset")
async def reset_stock():
    """Бозсозии амбор ба ҳолати санҷишӣ (Demo Reset)"""
    reset_warehouse_to_demo()
    return {"message": "Амбор ба маълумоти аввала бомуваффақият бозсозӣ шуд"}
