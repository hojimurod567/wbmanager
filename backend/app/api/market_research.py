"""Wildberries public catalog search through the free ru-marketplace-mcp server."""

import math
import time
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from app.services.wb_mcp_client import (
    categories as get_wb_categories,
    category_products as get_wb_category_products,
    recommend as recommend_wb_products,
    review_sample as get_wb_review_sample,
    search as search_wb_mcp,
)

router = APIRouter(prefix="/api/market-research", tags=["Market research"])
_recommendation_cache: dict[str, Any] = {"updated_at": 0.0, "products": []}

def _product(item: dict[str, Any]) -> dict[str, Any]:
    price_value = item.get("price_rub") or item.get("price") or item.get("sale_price") or item.get("salePriceU") or 0
    price = float(price_value)
    # WB raw fields are expressed in kopecks; the connector's normalized schema uses RUB.
    if item.get("salePriceU") and not item.get("price_rub") and not item.get("price") and not item.get("sale_price"):
        price /= 100

    product_id = item.get("nm_id") or item.get("id") or item.get("nmId")
    rating = item.get("review_rating") or item.get("rating") or item.get("reviewRating") or 0
    reviews = item.get("feedbacks") or item.get("reviews") or item.get("feedback_count") or 0
    stock = item.get("total_quantity") or item.get("stock") or item.get("totalQuantity") or 0
    image = item.get("image") or item.get("photo") or ""
    if not image and product_id:
        from app.api.orders import get_wb_image_url
        image = get_wb_image_url(int(product_id))
    return {
        "id": product_id,
        "name": item.get("name") or item.get("title") or "Номи мол нест",
        "brand": item.get("brand") or "",
        "seller": item.get("seller") or item.get("supplier") or "",
        "seller_id": item.get("supplier_id") or item.get("seller_id") or "",
        "price": round(price, 2),
        "old_price": round(float(item.get("price_original_rub") or item.get("old_price") or item.get("priceU") or 0) / (100 if item.get("priceU") else 1), 2),
        "rating": round(float(rating or 0), 2),
        "reviews": int(reviews or 0),
        "stock": int(stock or 0),
        "url": item.get("url") or (f"https://www.wildberries.ru/catalog/{product_id}/detail.aspx" if product_id else ""),
        "image": image,
        "category": item.get("category") or "",
        "recommendation_score": item.get("recommendation_score"),
        "sales_count": item.get("sales_count") if item.get("sales_count") is not None else item.get("orders_count"),
    }


@router.get("/categories")
async def get_market_categories(
    root: str = Query("top", min_length=1, max_length=100),
    max_depth: int = Query(2, ge=1, le=4),
):
    """Return listable WB categories with the exact shard/query selectors from WB."""
    try:
        payload = await get_wb_categories(root=root, max_depth=max_depth)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail="Сервери ройгони WB MCP ёфт нашуд.") from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Категорияҳои Wildberries ҳоло дастрас нестанд.") from exc

    categories: list[dict[str, Any]] = []
    def walk(nodes: list[Any], parents: list[str] | None = None) -> None:
        for node in nodes:
            if not isinstance(node, dict):
                continue
            name = str(node.get("name") or "Категория")
            path = [*(parents or []), name]
            shard = str(node.get("shard") or "")
            query = str(node.get("query") or "")
            children_count = int(node.get("children_count") or 0)
            can_analyze = bool(shard and shard != "blackhole" and query)
            if can_analyze or children_count > 0:
                categories.append({
                    "id": str(node.get("id") or f"{shard}:{query}"),
                    "name": name,
                    "path": " / ".join(path),
                    "url": str(node.get("url") or ""),
                    "shard": shard,
                    "query": query,
                    "children_count": children_count,
                    "available": can_analyze,
                })
            walk(node.get("children") or [], path)

    walk(payload.get("items") or [])
    return {
        "categories": categories,
        "truncated": bool(payload.get("truncated")),
        "notice": "Феҳристи категорияҳоро бо интихоби бахш танг кунед." if payload.get("truncated") else "",
    }


@router.get("/niche")
async def analyze_niche(
    shard: str = Query(..., min_length=1, max_length=80),
    category_query: str = Query(..., min_length=1, max_length=500),
    category_name: str = Query("Ниша", max_length=160),
    pages: int = Query(3, ge=1, le=5),
):
    """Analyze a live WB category sample; do not invent unavailable competitor sales."""
    if shard == "blackhole":
        raise HTTPException(status_code=422, detail="Барои ин бахши WB рӯйхати маҳсулоти кушода мавҷуд нест.")
    try:
        raw_products, used_browser_fallback = await get_wb_category_products(
            shard, category_query, pages, category_name=category_name,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail="Сервери ройгони WB MCP ёфт нашуд.") from exc
    except TimeoutError as exc:
        raise HTTPException(status_code=504, detail="Таҳлили категория аз вақти интизорӣ гузашт.") from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Wildberries маълумоти ин категорияро надод. Категорияро аз рӯйхати WB интихоб карда, дубора кӯшиш кунед.") from exc

    products: list[dict[str, Any]] = []
    for rank, raw in enumerate(raw_products):
        product = _product({**raw, "category": category_name})
        if not product["id"]:
            continue
        # Public catalog cards provide price, rating, feedback and stock, but not competitor sales.
        rating_signal = min(max(product["rating"], 0.0), 5.0) / 5.0
        review_signal = min(math.log1p(product["reviews"]) / math.log1p(1000), 1.0)
        popularity_signal = max(0.0, 1 - rank / max(len(raw_products), 1))
        product["recommendation_score"] = round(100 * (0.45 * rating_signal + 0.35 * review_signal + 0.20 * popularity_signal))
        products.append(product)

    priced = [product for product in products if product["price"] > 0]
    stocked = [product for product in products if product["stock"] > 0]
    ratings = [product["rating"] for product in products if product["rating"] > 0]
    sellers = {str(product["seller_id"] or product["seller"]).strip() for product in products if product["seller_id"] or product["seller"]}
    brands: dict[str, int] = {}
    for product in products:
        brand = product["brand"].strip()
        if brand:
            brands[brand] = brands.get(brand, 0) + 1

    sales_values = [product.get("sales_count") for product in products if product.get("sales_count") is not None]
    products_with_sales = sum(1 for value in sales_values if value > 0)
    notice = "Ин ҳисоб аз рӯи намунаи маҳсулоти болоии каталоги категория аст. Арзиши захира = нарх × остаток ва даромади фурӯш нест. Фурӯш/закази рақибон аз манбаи кушода дастрас нест, бинобар ин фоизи маҳсулоти дорои фурӯш ҳисоб карда намешавад."
    if used_browser_fallback:
        notice += " API-и категорияи WB дастрас набуд; рӯйхат бо ҷустуҷӯи саҳифаи зиндаи Wildberries дар браузер гирифта шуд (то 40 натиҷа)."
    elif sales_values:
        notice = "Ин ҳисоб аз рӯи намунаи маҳсулоти болоии каталоги категория аст. Арзиши захира = нарх × остаток ва даромади фурӯш нест. API-и кушодаи WB фурӯши рақибон ва ҳиссаи маҳсулоти фурӯхташударо намедиҳад."
    return {
        "category": category_name,
        "sample_pages": 1 if used_browser_fallback else pages,
        "sample_count": len(products),
        "metrics": {
            "catalog_products_sampled": len(products),
            "active_sellers_sampled": len(sellers),
            "unique_brands_sampled": len(brands),
            "in_stock_products": len(stocked),
            "in_stock_percent": round(100 * len(stocked) / len(products), 1) if products else 0,
            "average_price": round(sum(p["price"] for p in priced) / len(priced), 2) if priced else 0,
            "average_rating": round(sum(ratings) / len(ratings), 2) if ratings else 0,
            "average_reviews": round(sum(p["reviews"] for p in products) / len(products), 1) if products else 0,
            "review_total_in_sample": sum(p["reviews"] for p in products),
            "stock_value_estimate": round(sum(p["price"] * p["stock"] for p in products), 2),
            "products_with_sales_percent": round(100 * products_with_sales / len(sales_values), 1) if sales_values else None,
            "products_with_sales_known": len(sales_values),
        },
        "top_brands": sorted([{"name": name, "products": count} for name, count in brands.items()], key=lambda row: row["products"], reverse=True)[:10],
        "products": products,
        "notice": notice,
    }


@router.get("/reviews/{nm_id}")
async def analyze_product_reviews(nm_id: int, limit: int = Query(100, ge=1, le=100)):
    try:
        payload = await get_wb_review_sample(nm_id, limit)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail="Сервери ройгони WB MCP ёфт нашуд.") from exc
    except TimeoutError as exc:
        raise HTTPException(status_code=504, detail="Гирифтани отзывҳо аз вақти интизорӣ гузашт.") from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Отзывҳои ин мол ҳоло дастрас нестанд.") from exc

    feedbacks = payload.get("feedbacks") or []
    ratings = [int(review.get("rating") or review.get("valuation") or 0) for review in feedbacks if isinstance(review, dict)]
    positive = sum(rating >= 4 for rating in ratings)
    negative = sum(0 < rating <= 2 for rating in ratings)
    neutral = sum(rating == 3 for rating in ratings)
    complaint_rules = {
        "Брак ё вайроншавӣ": ("брак", "слом", "сломал", "не работает", "дефект", "поврежд"),
        "Бастабандӣ": ("упаков", "коробк", "пакет", "упакован"),
        "Андоза мувофиқ нест": ("размер", "маломер", "большемер", "не подош", "мало", "велик"),
        "Сифат": ("качеств", "плох", "тонкий", "дешев", "развали"),
        "Ба тавсиф мувофиқ нест": ("не соответствует", "не тот", "описан", "цвет не", "ожидал"),
        "Расонидан": ("доставк", "курьер", "пвз", "привезли"),
    }
    complaint_texts: list[str] = []
    for review in feedbacks:
        if not isinstance(review, dict):
            continue
        rating = int(review.get("rating") or review.get("valuation") or 0)
        text = " ".join(str(review.get(key) or "") for key in ("text", "pros", "cons")).strip()
        if rating <= 3 and text:
            complaint_texts.append(text.lower())
    themes = [{"name": name, "count": sum(any(term in text for term in terms) for text in complaint_texts)}
              for name, terms in complaint_rules.items()]
    themes = sorted((theme for theme in themes if theme["count"]), key=lambda item: item["count"], reverse=True)
    return {
        "nm_id": nm_id,
        "feedback_count": int(payload.get("feedback_count") or 0),
        "sample_count": len(feedbacks),
        "positive": positive,
        "neutral": neutral,
        "negative": negative,
        "positive_percent": round(100 * positive / len(ratings), 1) if ratings else 0,
        "negative_percent": round(100 * negative / len(ratings), 1) if ratings else 0,
        "complaint_themes": themes[:6],
        "reviews": [{"rating": review.get("rating") or review.get("valuation") or 0,
                     "text": review.get("text") or "", "pros": review.get("pros") or "",
                     "cons": review.get("cons") or "", "date": review.get("date") or ""}
                    for review in feedbacks if isinstance(review, dict)],
        "notice": "Тақсимот аз рӯи баҳогузории намунаи отзывҳои гирифташуда ҳисоб шудааст; гурӯҳбандии шикоятҳо бо калимаҳои калидӣ анҷом шудааст." if feedbacks else "Барои ин мол отзывҳои кушода ёфт нашуданд.",
    }


@router.get("/recommendations")
async def get_market_recommendations():
    """Recommend popular items across several live WB catalog categories."""
    now = time.time()
    if now - _recommendation_cache["updated_at"] < 900 and _recommendation_cache["products"]:
        return {"products": _recommendation_cache["products"], "updated_at": _recommendation_cache["updated_at"], "cached": True,
                "notice": "Тавсияҳо аз рӯи категорияҳои маъруфи WB, рейтинги фурӯшандагон ва шумораи отзывҳо тартиб дода шудаанд. WB фурӯши рақибонро рақами дақиқ намедиҳад."}
    try:
        feeds = await recommend_wb_products()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail="Сервери ройгони WB MCP ёфт нашуд.") from exc
    except TimeoutError as exc:
        raise HTTPException(status_code=504, detail="Гирифтани тавсияҳо аз Wildberries аз вақти интизорӣ гузашт.") from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Тавсияҳои Wildberries ҳоло дастрас нестанд. Баъдтар нав кунед.") from exc

    ranked: dict[int, dict[str, Any]] = {}
    for feed in feeds:
        items = feed.get("items") or []
        count = max(len(items), 1)
        for rank, raw in enumerate(items):
            if not isinstance(raw, dict):
                continue
            product = _product({**raw, "category": feed.get("category")})
            product_id = product.get("id")
            if not product_id or not product["price"]:
                continue
            popularity = max(0.0, 1 - rank / count)
            review_signal = min(math.log1p(product["reviews"]) / math.log1p(1000), 1.0)
            rating_signal = min(max(product["rating"], 0.0), 5.0) / 5.0
            product["recommendation_score"] = round(100 * (0.45 * rating_signal + 0.35 * review_signal + 0.20 * popularity))
            previous = ranked.get(int(product_id))
            if previous is None or product["recommendation_score"] > previous["recommendation_score"]:
                ranked[int(product_id)] = product

    recommendations = sorted(ranked.values(), key=lambda product: (
        product["recommendation_score"], product["reviews"], product["rating"]
    ), reverse=True)[:120]
    _recommendation_cache.update({"updated_at": now, "products": recommendations})
    return {"products": recommendations, "updated_at": now, "cached": False,
            "notice": "Тавсияҳо аз молҳои машҳури чанд категорияи WB интихоб шудаанд. Баҳо рейтинг, отзывҳо ва ҷойи мол дар рӯйхати маъруфи категорияро якҷо мекунад; фурӯши воқеии рақибон аз WB дастрас нест."}


@router.get("/search")
async def search_market(
    query: str = Query(..., min_length=2, max_length=120),
    page: int = Query(1, ge=1, le=20),
):
    try:
        payload = await search_wb_mcp(query, page)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail="Сервери ройгони WB MCP ёфт нашуд. WB_MCP_COMMAND-ро тафтиш кунед.") from exc
    except TimeoutError as exc:
        raise HTTPException(status_code=504, detail="Ҷустуҷӯи Wildberries аз вақти интизорӣ гузашт.") from exc
    except Exception as exc:
        # Do not expose local executable paths or protocol details to the browser.
        raise HTTPException(
            status_code=502,
            detail="Сервери ройгони Wildberries MCP маълумот надод. Эҳтимол WB муваққатан маҳдуд кардааст.",
        ) from exc

    items = payload.get("items") or []
    if payload.get("status") == "no_results":
        items = []
    if not isinstance(items, list):
        raise HTTPException(status_code=502, detail="Формати ҷавоби WB MCP ғайричашмдошт аст.")

    products = [_product(item) for item in items if isinstance(item, dict)]
    return {
        "query": query,
        "page": page,
        "total": payload.get("total_ids") or payload.get("total") or len(products),
        "has_more": page < 20 and (
            page * int(payload.get("page_size") or len(products) or 30) < int(payload.get("total_ids") or payload.get("total") or 0)
            if (payload.get("total_ids") or payload.get("total")) is not None
            else len(products) >= 30
        ),
        "products": products,
        "source": "ru-marketplace-mcp · wb_search (MIT, open source)",
        "notice": "Ҷустуҷӯ тамоми каталоги оммавии WB-ро барои ин дархост мегирад. Тартиби «Маъмултарин» аз рейтинги ҷустуҷӯи WB истифода мебарад; шумораи дақиқи фурӯши рақибон дар API-и кушода дастрас нест. Отзыв ва рейтинг нишондиҳандаи талаботанд, на рақами фурӯш.",
    }
