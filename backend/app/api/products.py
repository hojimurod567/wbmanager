import os
import re
import tempfile
from datetime import datetime
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, HTTPException, Query, Response, UploadFile, File
from pydantic import BaseModel, Field
from app.core.sqlite_db import (
    get_product_from_sqlite,
    get_all_products_from_sqlite,
    get_products_count_sqlite,
    save_product_to_sqlite,
    delete_product_from_sqlite,
    update_product_in_sqlite,
    find_product_info_smart,
)
from app.services.product_sync import sync_wb_cards_to_sqlite
from app.core.config import load_settings, get_request_wb_token
from app.services.wb_client import WildberriesClient
from app.services.finance_client import get_finance_cache
from app.core.warehouse_db import get_warehouse_db, find_matching_warehouse_product

router = APIRouter(prefix="/api/products", tags=["Products"])


class CreateProductRequest(BaseModel):
    nm_id: int
    title: str
    vendor_code: Optional[str] = None
    country: Optional[str] = "Россия"
    weight: Optional[str] = "500 гр."
    shelf_life: Optional[str] = "12 месяцев"
    production_date: Optional[str] = "09.2024 г."
    brand: Optional[str] = "ABCNUTS"
    email: Optional[str] = "info@abcnuts.ru"
    website: Optional[str] = "www.eastnuts.ru"
    barcode: Optional[str] = None


class UpdateProductRequest(BaseModel):
    title: Optional[str] = None
    vendor_code: Optional[str] = None
    country: Optional[str] = None
    weight: Optional[str] = None
    shelf_life: Optional[str] = None
    production_date: Optional[str] = None
    brand: Optional[str] = None
    email: Optional[str] = None
    website: Optional[str] = None
    barcode: Optional[str] = None


class ProductLabelBatchRequest(BaseModel):
    orders: List[int]
    packagingDate: Optional[str] = None
    productionYear: Optional[str] = None
    orderDetails: List[Dict[str, Any]] = Field(default_factory=list)


def infer_label_weight(title: str, catalog_weight: Optional[str]) -> str:
    """Use an explicit package size in the selected order title over a generic catalog default."""
    text = str(title or "")
    kg = re.search(r"(?<!\d)(\d+(?:[.,]\d+)?)\s*(?:кг|kg)\b", text, flags=re.IGNORECASE)
    if kg:
        amount = kg.group(1).replace(",", ".")
        amount = amount.rstrip("0").rstrip(".") if "." in amount else amount
        return f"{amount} кг"

    grams = re.search(r"(?<!\d)(\d+(?:[.,]\d+)?)\s*(?:гр\.?|грамм(?:а|ов)?|г\.?|g)\b", text, flags=re.IGNORECASE)
    if grams:
        amount = grams.group(1).replace(",", ".")
        amount = amount.rstrip("0").rstrip(".") if "." in amount else amount
        return f"{amount} гр."

    return str(catalog_weight or "500 гр.")


def _finance_product_index() -> tuple[Dict[int, Dict[str, Any]], Dict[str, Dict[str, Any]]]:
    """Index product names already returned by WB finance reports."""
    by_nm_id: Dict[int, Dict[str, Any]] = {}
    by_vendor_code: Dict[str, Dict[str, Any]] = {}
    cache = get_finance_cache()
    for rows in cache.values():
        if not isinstance(rows, list):
            continue
        for row in rows:
            if not isinstance(row, dict) or not row.get("title"):
                continue
            nm_id = row.get("nmId") or row.get("nm_id")
            if nm_id:
                try:
                    by_nm_id.setdefault(int(nm_id), row)
                except (TypeError, ValueError):
                    pass
            vendor_code = str(row.get("vendorCode") or row.get("article") or "").strip().casefold()
            if vendor_code:
                by_vendor_code.setdefault(vendor_code, row)
    return by_nm_id, by_vendor_code


@router.get("")
async def get_all_products():
    """Get all saved products from SQLite database"""
    prods = get_all_products_from_sqlite()
    return {
        "products": prods,
        "total": len(prods)
    }


@router.get("/{nm_id}")
async def get_product(nm_id: int):
    p = get_product_from_sqlite(nm_id)
    if not p:
        raise HTTPException(status_code=404, detail="Мол дар база ёфт нашуд")
    return p


@router.post("")
async def create_product_endpoint(payload: CreateProductRequest):
    """Add a new product card to SQLite database"""
    existing = get_product_from_sqlite(payload.nm_id)
    if existing:
        raise HTTPException(status_code=400, detail=f"Мол бо ин артикул ({payload.nm_id}) аллакай дар база мавҷуд аст")
    
    save_product_to_sqlite(payload.dict())
    p = get_product_from_sqlite(payload.nm_id)
    return {"status": "success", "message": "Моли нав муваффақона илова шуд", "product": p}


@router.put("/{nm_id}")
async def update_product_endpoint(nm_id: int, payload: UpdateProductRequest):
    """Update attributes of a product in SQLite database"""
    existing = get_product_from_sqlite(nm_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Мол дар база ёфт нашуд")
    
    updated = update_product_in_sqlite(nm_id, payload.dict(exclude_unset=True))
    return {"status": "success", "message": "Маълумоти мол бомуваффақият нав карда шуд", "product": updated}


@router.delete("/{nm_id}")
async def delete_product_endpoint(nm_id: int):
    """Delete a product from SQLite database"""
    existing = get_product_from_sqlite(nm_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Мол дар база ёфт нашуд")
    
    deleted = delete_product_from_sqlite(nm_id)
    return {"status": "success", "message": f"Моли #{nm_id} аз база ҳазф карда шуд", "deleted": deleted}


@router.post("/{nm_id}/label-pdf")
def generate_single_product_label(
    nm_id: int,
    packaging_date: Optional[str] = Query(None),
    production_date: Optional[str] = Query(None),
    quantity: int = Query(1, ge=1, le=500),
):
    """Generate the requested number of identical 58x40 mm product labels."""
    p = get_product_from_sqlite(nm_id)
    if not p:
        raise HTTPException(status_code=404, detail="Мол дар база ёфт нашуд")

    if production_date is not None:
        p["production_date"] = production_date.strip()
        
    from app.api.excel_orders import build_product_marking_pdf_58x40
    pdf_bytes = build_product_marking_pdf_58x40([p] * quantity, packaging_date)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=labels_{nm_id}_{quantity}_58x40.pdf"}
    )


@router.post("/sync-all")
async def sync_all_products_endpoint():
    """
    Fetch every active product card from WB Content API pages and store both
    label-friendly fields and the complete raw WB card in SQLite.
    """
    settings = load_settings()
    if settings.demo_mode:
        raise HTTPException(
            status_code=400,
            detail="Дар Demo режим боргирии воқеӣ имкон надорад. Аввал Demo-ро хомӯш кунед.",
        )
    content_token = settings.wb_content_token
    if not content_token or not content_token.isascii():
        request_token = get_request_wb_token() or settings.wb_token
        content_token = request_token if request_token.isascii() else ""
    if not content_token:
        raise HTTPException(
            status_code=401,
            detail="Аввал токени Wildberries-ро сабт кунед. Барои рӯйхати пурраи молҳо ҳуқуқи «Контент» ё «Продвижение» лозим аст.",
        )
    # HTTP header values must be ASCII. Catch a damaged token so the user gets
    # a useful message instead of httpx's low-level codec error.
    if not content_token.isascii():
        raise HTTPException(
            status_code=400,
            detail="Токени «Контент» аломати ғайри ASCII дорад ва ба WB фиристода намешавад. Токенро аз кабинети Wildberries нусха карда, дар Танзими токен аз нав сабт кунед.",
        )

    client = WildberriesClient(content_token)
    try:
        cards = await client.get_seller_cards(limit=100)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc) or "Аз WB карточкаи молҳоро гирифтан нашуд.") from exc

    synced_count = sync_wb_cards_to_sqlite(cards)
    total_db = get_products_count_sqlite()

    return {
        "status": "success",
        "synced_count": synced_count,
        "cards_from_wb": len(cards),
        "total_in_db": total_db,
        "message": (
            f"Синхронизатсия анҷом ёфт: {synced_count} карточкаи WB нав шуд. "
            f"Маълумоти пурраи карточкаҳо низ дар SQLite нигоҳ дошта шуд; "
            f"дар база ҳамагӣ {total_db} мол ҳаст. "
            "Молҳои қаблии маҳаллӣ ҳазф нашуданд."
        ),
    }


@router.post("/import-excel")
async def import_products_from_excel(
    file: Optional[UploadFile] = File(None),
    file_path: Optional[str] = Query(None)
):
    """
    Import official Wildberries product catalog export (Продукты-*.xlsx)
    and update all fields (photos, barcodes, weight, shelf_life, country, composition) in SQLite.
    """
    import openpyxl

    target_path = file_path
    if not target_path and not file:
        default_p = r"C:\Users\hojim\Downloads\Telegram Desktop\Продукты-2026-08-17T15_22_06.128Z.xlsx"
        if os.path.exists(default_p):
            target_path = default_p
        else:
            raise HTTPException(status_code=400, detail="Лутфан файли Excel-ро интихоб кунед")

    temp_path = None
    if file:
        suffix = os.path.splitext(file.filename or "")[1] or ".xlsx"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(await file.read())
            temp_path = tmp.name
            target_path = temp_path

    try:
        wb = openpyxl.load_workbook(target_path, read_only=True, data_only=True)
        sheet_name = 'Товары' if 'Товары' in wb.sheetnames else wb.sheetnames[0]
        ws = wb[sheet_name]
        rows = list(ws.iter_rows(values_only=True))
        if len(rows) < 4:
            raise HTTPException(status_code=400, detail="Файли Excel маълумоти кофӣ надорад")

        header = rows[2] if len(rows) > 2 else rows[0]
        col_map = {str(h).strip(): i for i, h in enumerate(header) if h}

        imported = 0
        start_row = 4 if len(rows) > 4 and ('Артикул' in str(rows[2])) else 1
        for r in range(start_row, len(rows)):
            row = rows[r]
            art = row[col_map.get('Артикул продавца', 1)]
            nm_id_val = row[col_map.get('Артикул WB', 2)]
            if not art and not nm_id_val:
                continue
            try:
                nm_id = int(nm_id_val)
            except Exception:
                continue

            title = str(row[col_map.get('Наименование', 3)] or '').strip()
            brand = str(row[col_map.get('Бренд', 5)] or 'ABCNUTS').strip()
            barcode = str(row[col_map.get('Баркоды', 19)] or '').strip()
            photos = str(row[col_map.get('Фото', 7)] or '').strip()
            first_photo = photos.split(';')[0] if photos else ''

            w = row[col_map.get('Вес с упаковкой (кг)', 10)] if 'Вес с упаковкой (кг)' in col_map else row[10]
            if w:
                weight_str = f"{w} кг" if isinstance(w, (int, float)) and w >= 1 else f"{int(float(w)*1000)} гр." if str(w).replace('.', '', 1).isdigit() else str(w)
            else:
                weight_str = "500 гр."

            shelf_life = str(row[col_map.get('Срок годности', 244)] or '12 месяцев').strip()
            country = str(row[col_map.get('Страна производства', 249)] or 'Россия').strip()
            composition = str(row[col_map.get('Состав', 17)] or '').strip()

            save_product_to_sqlite({
                "nm_id": nm_id,
                "vendor_code": str(art or '').strip(),
                "title": title,
                "country": country,
                "weight": weight_str,
                "shelf_life": shelf_life,
                "production_date": "09.2024 г.",
                "composition": composition,
                "brand": brand,
                "email": "info@abcnuts.ru",
                "website": "www.eastnuts.ru",
                "photo_url": first_photo,
                "barcode": barcode
            })
            imported += 1

        total_db = get_products_count_sqlite()
        return {
            "status": "success",
            "imported_count": imported,
            "total_in_db": total_db,
            "message": f"Муваффақ! {imported} мол аз файли Excel («{sheet_name}») хонда шуда, дар SQLite сабт гардид. Ҳамагӣ дар база: {total_db} мол."
        }
    finally:
        if temp_path and os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except Exception:
                pass


@router.post("/labels")
async def generate_product_labels(payload: ProductLabelBatchRequest):
    """
    Generate exact product labels (marking) for selected order IDs
    using data stored in the SQLite database (Title, Country, Weight, Dates, Email, Website)
    """
    if not payload.orders:
        raise HTTPException(status_code=400, detail="Лутфан ҳадди аққал як заказро интихоб кунед")

    settings = load_settings()
    today_formatted = payload.packagingDate or datetime.now().strftime("%d.%m.%Y г.")

    # Prefer the exact orders already shown and selected in the UI. Refetching
    # a single WB page here can miss orders and previously substituted a
    # hard-coded macadamia product for every missing order.
    orders_map: Dict[int, Dict[str, Any]] = {
        int(order.get("id")): order
        for order in payload.orderDetails
        if order.get("id") is not None and int(order.get("id")) in payload.orders
    }
    request_token = get_request_wb_token() or settings.wb_token
    if settings.demo_mode or not request_token:
        pass
    else:
        client = WildberriesClient(request_token)
        try:
            missing = [oid for oid in payload.orders if oid not in orders_map]
            wb_new = await client.get_new_orders() if missing else []
            for o in wb_new:
                if o["id"] in missing:
                    orders_map[o["id"]] = o

            missing = [oid for oid in payload.orders if oid not in orders_map]
            if missing:
                all_res = await client.get_orders(limit=100)
                for o in all_res.get("orders", []):
                    if o["id"] in missing:
                        orders_map[o["id"]] = o
        except Exception:
            pass

    missing_order_ids = [oid for oid in payload.orders if oid not in orders_map]
    if missing_order_ids:
        raise HTTPException(
            status_code=404,
            detail=f"Не найдены данные для заказов: {', '.join(map(str, missing_order_ids[:10]))}. Этикетки не созданы, чтобы не подставить другой товар."
        )

    labels = []
    finance_products_by_nm, finance_products_by_article = _finance_product_index()
    for oid in payload.orders:
        o = orders_map[oid]
        nm_id = o.get("nmId") or 0
        skus = o.get("skus", [])
        barcode = skus[0] if skus else str(o.get("barcode") or "")

        # Resolve by WB nmId first, then seller article/barcode. Orders may refer
        # to a newer nmId than the locally imported catalog, while the seller
        # article and EAN barcode still map to the correct product name.
        prod = get_product_from_sqlite(nm_id) if nm_id else None
        vendor_code = str(o.get("article") or "").strip()
        if not prod:
            product_info = find_product_info_smart(
                nm_id=nm_id,
                vendor_code=vendor_code,
                barcode=barcode,
            )
            if product_info.get("found"):
                prod = {
                    "nm_id": product_info.get("nm_id") or nm_id,
                    "vendor_code": product_info.get("vendor_code") or vendor_code,
                    "title": product_info.get("title"),
                    "country": product_info.get("country"),
                    "weight": product_info.get("weight"),
                    "shelf_life": product_info.get("shelf_life"),
                    "production_date": product_info.get("production_date"),
                    "email": product_info.get("email"),
                    "website": product_info.get("website"),
                    "photo_url": product_info.get("photo_url"),
                    "barcode": product_info.get("barcode"),
                }

        # The warehouse knows the human-readable product name by seller article
        # and often has it even if the product catalog was not synced to nmId.
        if not prod or not str(prod.get("title") or "").strip() or str(prod.get("title") or "").strip().casefold() == vendor_code.casefold():
            try:
                warehouse_conn = get_warehouse_db()
                try:
                    warehouse_product = find_matching_warehouse_product(
                        warehouse_conn.cursor(), vendor_code, str(o.get("title") or ""), [str(s) for s in skus]
                    )
                finally:
                    warehouse_conn.close()
                if warehouse_product:
                    prod = {
                        **(prod or {}),
                        "nm_id": (prod or {}).get("nm_id") or nm_id,
                        "title": warehouse_product.get("name"),
                        "country": (prod or {}).get("country") or "Россия",
                        "weight": (prod or {}).get("weight") or f"{warehouse_product.get('matched_weight_kg') or warehouse_product.get('unit_weight') or 0.5} кг.",
                    }
            except Exception:
                pass

        # Finance sales reports also contain WB's real product card title. Use it
        # when the local label/warehouse catalog does not have this nmId/article.
        current_title = str((prod or {}).get("title") or "").strip()
        if not current_title or current_title.casefold() == vendor_code.casefold() or current_title.startswith("Моли WB #"):
            finance_product = finance_products_by_nm.get(int(nm_id)) if nm_id else None
            finance_product = finance_product or finance_products_by_article.get(vendor_code.casefold())
            finance_title = str((finance_product or {}).get("title") or "").strip()
            if finance_title and finance_title.casefold() != vendor_code.casefold():
                prod = {
                    **(prod or {}),
                    "nm_id": (prod or {}).get("nm_id") or nm_id,
                    "title": finance_title,
                    "country": (prod or {}).get("country") or finance_product.get("country") or "Россия",
                    "weight": (prod or {}).get("weight") or "500 гр.",
                    "shelf_life": (prod or {}).get("shelf_life") or "12 месяцев",
                    "production_date": (prod or {}).get("production_date") or "09.2024 г.",
                    "email": (prod or {}).get("email") or "info@abcnuts.ru",
                    "website": (prod or {}).get("website") or "www.eastnuts.ru",
                    "photo_url": (prod or {}).get("photo_url") or "",
                }

        if not prod:
            prod = {
                "nm_id": nm_id,
                "title": (
                    o.get("title")
                    if str(o.get("title") or "").strip().casefold() != vendor_code.casefold()
                    else f"Моли WB #{nm_id}"
                ),
                "country": "Россия",
                "weight": "500 гр.",
                "shelf_life": "12 месяцев",
                "production_date": payload.productionYear or "09.2024 г.",
                "email": "info@abcnuts.ru",
                "website": "www.eastnuts.ru"
            }
        # Never print the seller code as if it were the product name. If neither
        # catalog nor warehouse can resolve a human name, keep an explicit WB ID
        # fallback so the mismatch is visible and can be corrected in the catalog.
        if str(prod.get("title") or "").strip().casefold() == vendor_code.casefold():
            prod["title"] = f"Моли WB #{nm_id}"
        # Prefer the human-readable product title for package-size parsing too;
        # seller articles such as ABC-ArakhLEP2000 do not contain a unit suffix.
        order_title = str(prod.get("title") or o.get("title") or o.get("article") or "")
        label_weight = infer_label_weight(order_title, prod.get("weight"))

        labels.append({
            "orderId": oid,
            "nmId": prod.get("nm_id", nm_id),
            "title": prod.get("title", "Мол"),
            "country": prod.get("country", "Россия"),
            "weight": label_weight,
            "shelfLife": prod.get("shelf_life", "12 месяцев"),
            "productionYear": payload.productionYear or prod.get("production_date", "09.2024 г."),
            "packagingDate": today_formatted,
            "email": prod.get("email", "info@abcnuts.ru"),
            "website": prod.get("website", "www.eastnuts.ru"),
            "barcode": barcode,
            "partA": o.get("partA", str(oid)[:2]),
            "partB": o.get("partB", str(oid)[-4:]),
            "photoUrl": prod.get("photo_url", "")
        })

    return {
        "labels": labels,
        "count": len(labels),
        "packagingDate": today_formatted
    }


@router.post("/labels-pdf")
async def generate_product_labels_pdf(payload: ProductLabelBatchRequest):
    """
    Генератсияи файли PDF бо андозаи дақиқи 58x40 мм барои термопринтер.
    """
    labels_data = await generate_product_labels(payload)
    labels_list = labels_data.get("labels", [])
    if not labels_list:
        raise HTTPException(status_code=404, detail="Ҳеҷ як маълумот барои сохтани этикетка ёфт нашуд")

    from app.api.excel_orders import build_product_marking_pdf_58x40
    for label in labels_list:
        label["production_date"] = payload.productionYear or label.get("productionYear")
        label["shelf_life"] = label.get("shelfLife")
    pdf_bytes = build_product_marking_pdf_58x40(labels_list, payload.packagingDate)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": "inline; filename=product_labels_58x40.pdf"
        }
    )
