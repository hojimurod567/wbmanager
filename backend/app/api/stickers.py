from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import asyncio
from app.core.config import load_settings
from app.services.wb_client import WildberriesClient
from app.services.pdf_generator import generate_stickers_pdf_58x40
from app.api.orders import (
    get_wb_image_url,
    get_orders,
    normalize_wb_order,
    enrich_orders_with_wb_titles,
    get_cached_order
)

router = APIRouter(prefix="/api/stickers", tags=["Stickers"])


class StickerRequest(BaseModel):
    orders: Optional[List[int]] = None
    type: str = "svg"
    width: int = 58
    height: int = 40


@router.post("")
async def get_stickers(payload: StickerRequest):
    if not payload.orders:
        raise HTTPException(status_code=400, detail="Лутфан ҳадди аққал як заказро интихоб кунед")

    settings = load_settings()

    if settings.demo_mode or not settings.wb_token:
        raise HTTPException(status_code=409, detail="Барои чопи стикери фармоиши худ токени WB-и мағозаро пайваст кунед.")

    client = WildberriesClient(settings.wb_token)
    try:
        # ── Step 1: Get order metadata (cache first, then WB) ────────────────
        orders_map: Dict[int, Any] = {}
        for oid in payload.orders:
            cached = get_cached_order(int(oid))
            if cached:
                orders_map[int(oid)] = cached

        # Fetch any orders not in cache from WB new orders
        missing_ids = [int(oid) for oid in payload.orders if int(oid) not in orders_map]
        if missing_ids:
            try:
                raw_new = await asyncio.wait_for(client.get_new_orders(), timeout=15.0)
                matched_new = [o for o in raw_new if int(o.get("id", 0)) in missing_ids]
                if matched_new:
                    await enrich_orders_with_wb_titles(matched_new)
                    for o in matched_new:
                        norm = normalize_wb_order(o, "new")
                        orders_map[int(norm.get("id", 0))] = norm
            except Exception:
                pass

        # ── Step 2: Request WB official stickers with QR from Wildberries API ──
        # POST /api/v3/orders/stickers?type=svg&width=58&height=40
        # Returns official Wildberries sticker SVG containing official WB QR and barcodes.
        wb_stickers: List[Dict] = []
        try:
            wb_stickers = await asyncio.wait_for(
                client.get_stickers(
                    order_ids=payload.orders,
                    sticker_type=payload.type,
                    width=payload.width,
                    height=payload.height
                ),
                timeout=max(20.0, 20.0 * ((len(payload.orders) + 99) // 100))
            )
        except Exception as e:
            raise HTTPException(
                status_code=502,
                detail=f"Стикери расмии WB дастрас нашуданд. Заказ бояд дар поставка бошад ва токени Marketplace иҷозати лозим дошта бошад: {str(e)}"
            )

        wb_stickers_map = {
            int(s.get("orderId", 0)): s
            for s in wb_stickers
            if s.get("orderId") and s.get("file")
        }

        missing_ids = [int(order_id) for order_id in payload.orders if int(order_id) not in wb_stickers_map]
        if missing_ids:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"WB барои {len(missing_ids)} заказ стикери расмӣ надод. "
                    "Санҷед, ки заказ дар поставкаи фаъол ва ҳолати «На сборке» ё «В доставке» бошад. "
                    "Стикери сохта чоп карда намешавад."
                )
            )

        # ── Step 3: Build final sticker list ─────────────────────────────────
        formatted_stickers = []
        for order_id in payload.orders:
            oid = int(order_id)
            s = wb_stickers_map.get(oid)   # Official WB sticker from API
            o = orders_map.get(oid, {})    # Order metadata

            if s and s.get("file"):
                # ── WB official sticker DIRECTLY from Wildberries API ──
                # The WB sticker file (SVG/PNG) contains the real official WB QR code and barcode.
                part_a = s.get("partA") or o.get("partA") or str(oid)[:2]
                part_b = s.get("partB") or o.get("partB") or str(oid)[-4:]
                barcode_val = s.get("barcode") or (o.get("skus", [""])[0] if o.get("skus") else str(oid))
                file_data = s.get("file", "")
                nm_id = s.get("nmId") or o.get("nmId", 0)
                photo_url = s.get("photoUrl") or o.get("photoUrl") or (get_wb_image_url(nm_id) if nm_id else "")
                title = o.get("title") or s.get("title") or f"Заказ #{oid}"
                article = o.get("article") or s.get("article") or ""
                size = o.get("size") or s.get("size") or ""
                color = o.get("colorCode") or s.get("color") or ""
                from_wb = True
            else:
                # Never represent a locally generated draft as an official WB sticker.
                continue

            formatted_stickers.append({
                "orderId": oid,
                "partA": part_a,
                "partB": part_b,
                "barcode": barcode_val,
                "file": file_data,            # Official WB sticker file with QR/barcode
                "qrCode": None,               # Real QR is inside file from WB!
                "photoUrl": photo_url,
                "title": title,
                "article": article,
                "size": size,
                "color": color,
                "type": payload.type,
                "fromWB": from_wb
            })

        return {
            "stickers": formatted_stickers,
            "count": len(formatted_stickers),
            "width": payload.width,
            "height": payload.height,
            "type": payload.type,
            "is_mock": False
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Хатои гирифтани этикеткаҳо: {str(e)}")


@router.post("/pdf")
async def download_stickers_pdf(payload: Optional[StickerRequest] = None):
    """
    Генератсияи як файли ягонаи PDF (58x40 мм).
    Ҳамаи этикеткаҳо бо тартиби алифбо (А-Я) аз рӯи номи маҳсулот ҷобаҷо шудаанд.
    """
    orders_res = await get_orders(status="new", sort="alphabet")
    all_orders = orders_res.get("orders", [])
    if not all_orders:
        orders_res = await get_orders(status="all", sort="alphabet")
        all_orders = orders_res.get("orders", [])

    if payload and payload.orders:
        target_ids = set(payload.orders)
        selected_orders = [o for o in all_orders if o.get("id") in target_ids]
        if len(selected_orders) < len(target_ids):
            all_status_res = await get_orders(status="all", sort="alphabet")
            selected_orders = [o for o in all_status_res.get("orders", []) if o.get("id") in target_ids]
    else:
        selected_orders = all_orders

    if not selected_orders:
        raise HTTPException(status_code=404, detail="Ҳеҷ як заказ барои сохтани PDF ёфт нашуд")

    pdf_bytes = generate_stickers_pdf_58x40(selected_orders, sort_alphabetically=True)

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": "inline; filename=wb_stickers_sorted_58x40.pdf"
        }
    )


@router.get("/pdf")
async def download_stickers_pdf_get(order_ids: Optional[str] = Query(None, description="Comma separated order IDs")):
    """GET endpoint for easy opening in browser or direct download"""
    ids_list = [int(x.strip()) for x in order_ids.split(",") if x.strip().isdigit()] if order_ids else None
    payload = StickerRequest(orders=ids_list) if ids_list else None
    return await download_stickers_pdf(payload)
