import os
import io
import json
import sqlite3
import textwrap
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any, Optional
import pandas as pd
from fastapi import APIRouter, UploadFile, File, HTTPException, Query, Response
from pydantic import BaseModel

from reportlab.pdfgen import canvas
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from app.core.config import BASE_DIR, get_user_storage_dir, get_request_user_id

router = APIRouter(prefix="/api/excel", tags=["Excel Orders & Labels"])

EXCEL_DB_PATH = BASE_DIR / "storage" / "excel_orders.sqlite3"

# Register fonts for Cyrillic / Tajik support (matching этикетки.pdf typography)
FONT_REGULAR = "Helvetica"
FONT_BOLD = "Helvetica-Bold"

# 1. Times New Roman (exact match for этикетки.pdf)
times_reg_paths = [r"C:\Windows\Fonts\times.ttf", "/usr/share/fonts/truetype/msttcorefonts/times.ttf"]
times_bold_paths = [r"C:\Windows\Fonts\timesbd.ttf", "/usr/share/fonts/truetype/msttcorefonts/timesbd.ttf"]

for p in times_reg_paths:
    if os.path.exists(p):
        try:
            pdfmetrics.registerFont(TTFont("TimesNewRoman", p))
            FONT_REGULAR = "TimesNewRoman"
            break
        except Exception:
            pass

for p in times_bold_paths:
    if os.path.exists(p):
        try:
            pdfmetrics.registerFont(TTFont("TimesNewRoman-Bold", p))
            FONT_BOLD = "TimesNewRoman-Bold"
            break
        except Exception:
            pass

# Fallback to Arial if Times New Roman is not available
if FONT_REGULAR == "Helvetica":
    for font_path in [r"C:\Windows\Fonts\arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]:
        if os.path.exists(font_path):
            try:
                pdfmetrics.registerFont(TTFont("Arial", font_path))
                FONT_REGULAR = "Arial"
                break
            except Exception:
                pass

if FONT_BOLD == "Helvetica-Bold":
    for font_bold_path in [r"C:\Windows\Fonts\arialbd.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]:
        if os.path.exists(font_bold_path):
            try:
                pdfmetrics.registerFont(TTFont("Arial-Bold", font_bold_path))
                FONT_BOLD = "Arial-Bold"
                break
            except Exception:
                pass


def get_db():
    EXCEL_DB_PATH.parent.mkdir(exist_ok=True)
    db_path = get_user_storage_dir() / "excel_orders.sqlite3" if get_request_user_id() else EXCEL_DB_PATH
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    return conn


def init_excel_db():
    conn = get_db()
    cur = conn.cursor()
    cur.execute("""
    CREATE TABLE IF NOT EXISTS excel_orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id TEXT,
        nm_id TEXT,
        vendor_code TEXT,
        title TEXT NOT NULL,
        price TEXT,
        currency TEXT DEFAULT '₽',
        sticker TEXT,
        barcode TEXT,
        quantity INTEGER DEFAULT 1,
        size TEXT,
        color TEXT,
        raw_json TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)
    conn.commit()
    conn.close()


init_excel_db()


import openpyxl

def clean_val(val: Any) -> str:
    if val is None or pd.isna(val):
        return ""
    s = str(val).strip()
    return "" if s.lower() == "nan" else s


def read_excel_safely(file_source: Any) -> pd.DataFrame:
    """Read excel file safely using openpyxl read_only mode to avoid data validation bugs"""
    try:
        if isinstance(file_source, (str, Path)):
            wb = openpyxl.load_workbook(file_source, read_only=True, data_only=True)
        else:
            wb = openpyxl.load_workbook(io.BytesIO(file_source), read_only=True, data_only=True)

        sheet = wb["Товары"] if "Товары" in wb.sheetnames else wb.active
        rows = list(sheet.iter_rows(values_only=True))
        if not rows:
            return pd.DataFrame()

        # Find header row
        header_idx = 0
        for i in range(min(10, len(rows))):
            row = rows[i]
            if any(k in str(c) for c in row if c for k in ["Наименование", "Артикул", "Стикер", "Штрихкод", "Задание"]):
                header_idx = i
                break

        headers = [str(c).strip() if c is not None else f"col_{j}" for j, c in enumerate(rows[header_idx])]
        data = []
        for r in rows[header_idx + 1:]:
            # Skip instruction row if present
            if any("Это номер" in str(c) or "Уникальный" in str(c) for c in r if c):
                continue
            if any(cell is not None for cell in r):
                row_dict = {headers[j]: r[j] if j < len(r) else None for j in range(len(headers))}
                data.append(row_dict)
        return pd.DataFrame(data)
    except Exception:
        if isinstance(file_source, (str, Path)):
            return pd.read_excel(file_source)
        else:
            return pd.read_excel(io.BytesIO(file_source))


def extract_records_from_df(df: pd.DataFrame) -> List[Dict[str, Any]]:
    # Normalize column names for flexible detection
    col_map = {str(c).strip().lower(): c for c in df.columns}

    def find_col(*candidates):
        for cand in candidates:
            for k, original in col_map.items():
                if cand.lower() in k:
                    return original
        return None

    title_col = find_col("наименование", "название", "товар", "title")
    art_col = find_col("артикул продавца", "артикул", "article", "vendor_code")
    price_col = find_col("стоимость", "цена", "price", "сумма")
    curr_col = find_col("валюта", "currency")
    sticker_col = find_col("стикер", "номер стикера", "sticker")
    barcode_col = find_col("штрихкод", "баркод", "шк", "barcode")
    nm_col = find_col("артикул wb", "номенклатура", "nmid", "код товара")
    qty_col = find_col("количество", "кол-во", "кол", "qty")
    task_col = find_col("задание", "номер задания", "сборочное задание", "order_id")

    records = []
    for _, row in df.iterrows():
        title = clean_val(row.get(title_col)) if title_col else ""
        art = clean_val(row.get(art_col)) if art_col else ""
        price = clean_val(row.get(price_col)) if price_col else ""
        currency = clean_val(row.get(curr_col)) if curr_col else "₽"
        sticker = clean_val(row.get(sticker_col)) if sticker_col else ""
        barcode = clean_val(row.get(barcode_col)) if barcode_col else ""
        nm_id = clean_val(row.get(nm_col)) if nm_col else ""
        task_id = clean_val(row.get(task_col)) if task_col else ""
        qty_str = clean_val(row.get(qty_col)) if qty_col else "1"

        try:
            qty = int(float(qty_str)) if qty_str else 1
        except Exception:
            qty = 1

        # Skip rows with no title and no article
        if not title and not art and not sticker and not barcode:
            continue

        records.append({
            "taskId": task_id,
            "nmId": nm_id,
            "vendorCode": art,
            "title": title or f"Товар {art or nm_id}",
            "price": price,
            "currency": currency or "₽",
            "sticker": sticker or barcode,
            "barcode": barcode or sticker,
            "quantity": qty,
            "raw": row.to_dict()
        })

    return records


from app.core.sqlite_db import find_product_info_smart


def draw_professional_label(c, width: float, height: float,
                             nomi_tovar: str, final_nm_id: str,
                             country: str, weight_val: str, prod_year: str,
                             today_date: str, shelf_life: str,
                             email_val: str, website_val: str,
                             shtrixkod: str = ""):
    """
    Standard WB product marking label matching user's reference:
    - Centered bold title at top (serif)
    - 2 subheader columns (Артикул WB / Страна производитель)
    - Centered storage conditions text
    - 4-column Table (Дата производство | Срок годности | Дата упаковки | Вес)
    - Bottom row: Food Safe symbol + EAC logo on left, Code128 Barcode + digits on right
    """
    import barcode
    from barcode.writer import ImageWriter
    from reportlab.lib.utils import ImageReader

    # Canvas and text are measured in points. Convert the label's mm dimensions
    # and every geometric coordinate explicitly, keeping font sizes in points.
    def pt(value_mm: float) -> float:
        return value_mm * mm

    c.saveState()
    PAD = 2.0
    x0, y0 = pt(PAD), pt(PAD)
    x1, y1 = width - pt(PAD), height - pt(PAD)
    content_w = x1 - x0

    # Clean display values
    barcode_val = str(shtrixkod or final_nm_id or "2037533352038")
    nm_val = str(final_nm_id or "149006159")
    country_val = str(country or "Россия")
    weight_display = str(weight_val or "100 гр")
    if not any(u in weight_display.lower() for u in ["гр", "кг"]):
        weight_display = f"{weight_display} гр"
    prod_date_display = str(prod_year or "07.2026").replace(" г.", "")
    shelf_life_display = str(shelf_life or "6 мес.")
    pack_date_display = str(today_date or datetime.now().strftime("%d.%m.%Y")).replace(" г.", "")

    c.setFillColorRGB(0, 0, 0)
    c.setStrokeColorRGB(0, 0, 0)

    # Compact 58x40 mm layout. All geometry is in points; fonts remain in points.
    c.setFont(FONT_BOLD, 8.0)
    title = nomi_tovar.strip()
    while title and pdfmetrics.stringWidth(title, FONT_BOLD, 8.0) > content_w:
        title = title[:-1]
    if title != nomi_tovar.strip() and len(title) > 3:
        title = title[:-3] + "..."
    c.drawCentredString(width / 2, height - pt(5.0), title or "Товар")

    col_left = x0 + content_w * 0.24
    col_right = x0 + content_w * 0.76
    c.setFont(FONT_REGULAR, 5.2)
    c.drawCentredString(col_left, height - pt(10.0), "Артикул WB:")
    c.drawCentredString(col_right, height - pt(10.0), "Страна производитель:")
    c.setFont(FONT_BOLD, 7.5)
    c.drawCentredString(col_left, height - pt(14.0), nm_val)
    c.drawCentredString(col_right, height - pt(14.0), country_val[:14])

    c.setFont(FONT_REGULAR, 4.0)
    c.drawCentredString(width / 2, height - pt(15.7), "Условия хранения: хранить в сухом, чистом, прохладном месте")
    c.drawCentredString(width / 2, height - pt(17.4), "при температуре от +5°C до +25°C и относительной влажности воздуха не более 75%.")

    # 4-column table, with labels above values. Keep enough room above it for
    # the full storage notice and below it for the barcode on 58x40 mm paper.
    tbl_h = pt(8.5)
    tbl_y = height - pt(26.5)
    c.setLineWidth(pt(0.25))
    c.rect(x0, tbl_y, content_w, tbl_h, stroke=1, fill=0)

    # Dividing horizontal line
    mid_tbl_y = tbl_y + tbl_h * 0.48
    c.setLineWidth(pt(0.18))
    c.line(x0, mid_tbl_y, x1, mid_tbl_y)

    # Column widths
    col1_w = content_w * 0.29
    col2_w = content_w * 0.23
    col3_w = content_w * 0.28
    col4_w = content_w * 0.20

    c.line(x0 + col1_w, tbl_y, x0 + col1_w, tbl_y + tbl_h)
    c.line(x0 + col1_w + col2_w, tbl_y, x0 + col1_w + col2_w, tbl_y + tbl_h)
    c.line(x0 + col1_w + col2_w + col3_w, tbl_y, x0 + col1_w + col2_w + col3_w, tbl_y + tbl_h)

    # Table Headers (Top row)
    c.setFont(FONT_REGULAR, 4.0)
    c.drawCentredString(x0 + col1_w / 2, mid_tbl_y + pt(1.0), "Дата производство")
    c.drawCentredString(x0 + col1_w + col2_w / 2, mid_tbl_y + pt(1.0), "Срок годности")
    c.drawCentredString(x0 + col1_w + col2_w + col3_w / 2, mid_tbl_y + pt(1.0), "Дата упаковки")
    c.drawCentredString(x0 + col1_w + col2_w + col3_w + col4_w / 2, mid_tbl_y + pt(1.0), "Вес:")

    # Table Values (Bottom row)
    c.setFont(FONT_BOLD, 6.0)
    c.drawCentredString(x0 + col1_w / 2, tbl_y + pt(0.8), prod_date_display[:9])
    c.drawCentredString(x0 + col1_w + col2_w / 2, tbl_y + pt(0.8), shelf_life_display[:12])
    c.drawCentredString(x0 + col1_w + col2_w + col3_w / 2, tbl_y + pt(0.8), pack_date_display[:10])
    c.drawCentredString(x0 + col1_w + col2_w + col3_w + col4_w / 2, tbl_y + pt(0.8), weight_display[:8])

    # ── 5. Bottom Section: Food Safe + EAC on Left, Barcode on Right ───────
    bot_y = 2.0

    # Food Safe icon (Wine glass and fork in rounded box)
    icon_box_w, icon_box_h = pt(7.0), pt(7.0)
    icon_x = x0 + pt(3.0)
    icon_y = pt(bot_y + 0.5)

    c.setLineWidth(pt(0.2))
    c.roundRect(icon_x, icon_y, icon_box_w, icon_box_h, pt(0.7), stroke=1, fill=0)

    # Simplified wine glass on left
    c.line(icon_x + pt(2.0), icon_y + pt(6.0), icon_x + pt(4.0), icon_y + pt(6.0))
    c.line(icon_x + pt(3.0), icon_y + pt(6.0), icon_x + pt(3.0), icon_y + pt(2.0))
    c.line(icon_x + pt(2.0), icon_y + pt(2.0), icon_x + pt(4.0), icon_y + pt(2.0))

    # Simplified fork on right
    c.line(icon_x + pt(5.5), icon_y + pt(6.0), icon_x + pt(5.5), icon_y + pt(2.0))
    c.line(icon_x + pt(4.8), icon_y + pt(6.0), icon_x + pt(4.8), icon_y + pt(4.5))
    c.line(icon_x + pt(6.2), icon_y + pt(6.0), icon_x + pt(6.2), icon_y + pt(4.5))

    # EAC logo below icon
    c.setFont(FONT_BOLD, 9.0)
    c.drawString(icon_x - pt(1.5), pt(bot_y - 0.2), "EAC")

    # Barcode on Right
    bc_x = x0 + pt(16.0)
    bc_w = content_w - pt(18.0)
    bc_h = pt(7.0)
    bc_y = pt(bot_y + 2.4)

    try:
        code128_cls = barcode.get_barcode_class('code128')
        rv = io.BytesIO()
        bc_obj = code128_cls(barcode_val, writer=ImageWriter())
        bc_obj.write(rv, options={"write_text": False, "module_height": 6.5, "module_width": 0.22, "quiet_zone": 0.5})
        rv.seek(0)
        img = ImageReader(rv)
        c.drawImage(img, bc_x, bc_y, width=bc_w, height=bc_h, mask='auto')
    except Exception:
        pass

    # Digits below barcode
    c.setFont(FONT_BOLD, 7.0)
    c.drawCentredString(bc_x + bc_w / 2, pt(bot_y + 0.2), barcode_val)
    c.restoreState()


def build_pdf_labels_58x60(records: List[Dict[str, Any]], packaging_date: Optional[str] = None) -> bytes:
    """
    Generate professional 58×60 mm (164.4×170.16 pt) labels.
    Design: double border frame, pale header background, WB badge,
    section dividers, dark footer with contact info.
    Font: Times New Roman (Bold + Regular).
    """
    buffer = io.BytesIO()
    width  = 164.4
    height = 170.16
    c = canvas.Canvas(buffer, pagesize=(width, height))

    raw_date   = packaging_date or datetime.now().strftime("%d.%m.%Y")
    today_date = raw_date if ("г" in raw_date.lower()) else f"{raw_date} г."

    for rec in records:
        nomi_tovar  = rec.get("title") or rec.get("Наименование") or "Товар"
        artikul     = (rec.get("vendorCode") or rec.get("vendor_code")
                       or rec.get("Артикул продавца") or rec.get("article") or "")
        shtrixkod   = rec.get("sticker") or rec.get("Стикер") or rec.get("barcode") or ""
        nm_id       = rec.get("nmId") or rec.get("nm_id") or ""

        prod_info   = find_product_info_smart(
            nm_id=nm_id, vendor_code=artikul,
            title=nomi_tovar, barcode=shtrixkod or rec.get("barcode")
        )

        final_nm_id = nm_id or prod_info.get("nm_id") or artikul or shtrixkod
        country     = rec.get("country")  or prod_info.get("country")  or "Россия"
        weight_val  = rec.get("weight")   or prod_info.get("weight")   or "500 гр."
        prod_year   = rec.get("productionYear") or rec.get("production_date") or rec.get("prod_year") or prod_info.get("production_date") or "09.2024 г."
        shelf_life  = rec.get("shelfLife") or rec.get("shelf_life") or prod_info.get("shelf_life") or "12 месяцев"
        email_val   = prod_info.get("email")   or "info@abcnuts.ru"
        website_val = prod_info.get("website") or "www.eastnuts.ru"

        draw_professional_label(
            c, width, height,
            nomi_tovar=nomi_tovar,
            final_nm_id=str(final_nm_id),
            country=str(country),
            weight_val=str(weight_val),
            prod_year=str(prod_year),
            today_date=today_date,
            shelf_life=str(shelf_life),
            email_val=str(email_val),
            website_val=str(website_val),
            shtrixkod=str(shtrixkod),
        )
        c.showPage()

    c.save()
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes


def build_product_marking_pdf_58x40(records: List[Dict[str, Any]], packaging_date: Optional[str] = None) -> bytes:
    """Generate one true 58×40 mm PDF page for each product marking label."""
    buffer = io.BytesIO()
    width, height = 58 * mm, 40 * mm
    c = canvas.Canvas(buffer, pagesize=(width, height), pageCompression=1)

    raw_date = packaging_date or datetime.now().strftime("%d.%m.%Y")
    today_date = raw_date if ("г" in raw_date.lower()) else f"{raw_date} г."
    for rec in records:
        nm_id = rec.get("nmId") or rec.get("nm_id") or ""
        article = (rec.get("vendorCode") or rec.get("vendor_code")
                   or rec.get("Артикул продавца") or rec.get("article") or "")
        title = rec.get("title") or rec.get("Наименование") or "Товар"
        product = find_product_info_smart(
            nm_id=nm_id, vendor_code=article, title=title,
            barcode=rec.get("sticker") or rec.get("Стикер") or rec.get("barcode") or "",
        )
        final_nm_id = nm_id or product.get("nm_id") or article or ""
        draw_professional_label(
            c, width, height,
            nomi_tovar=title,
            final_nm_id=str(final_nm_id),
            country=str(rec.get("country") or product.get("country") or "Россия"),
            weight_val=str(rec.get("weight") or product.get("weight") or "500 гр."),
            prod_year=str(rec.get("productionYear") or rec.get("production_date") or product.get("production_date") or "09.2024 г."),
            today_date=today_date,
            shelf_life=str(rec.get("shelfLife") or rec.get("shelf_life") or product.get("shelf_life") or "12 месяцев"),
            email_val=str(product.get("email") or "info@abcnuts.ru"),
            website_val=str(product.get("website") or "www.eastnuts.ru"),
            shtrixkod=str(rec.get("sticker") or rec.get("Стикер") or rec.get("barcode") or ""),
        )
        c.showPage()

    c.save()
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes


@router.post("/upload")
async def upload_excel_orders(file: UploadFile = File(...)):
    """Upload an Excel supply or orders file, parse it and store in SQLite"""
    try:
        contents = await file.read()
        df = pd.read_excel(io.BytesIO(contents))
        records = extract_records_from_df(df)

        if not records:
            raise HTTPException(status_code=400, detail="Дар файл ягон сатри дурусти заказҳо ёфт нашуд")

        conn = get_db()
        cur = conn.cursor()
        for r in records:
            cur.execute("""
            INSERT INTO excel_orders (
                task_id, nm_id, vendor_code, title, price, currency,
                sticker, barcode, quantity, raw_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                r.get("taskId", ""),
                r.get("nmId", ""),
                r.get("vendorCode", ""),
                r.get("title", ""),
                r.get("price", ""),
                r.get("currency", "₽"),
                r.get("sticker", ""),
                r.get("barcode", ""),
                r.get("quantity", 1),
                json.dumps(r.get("raw", {}), ensure_ascii=False)
            ))
        conn.commit()
        conn.close()

        return {
            "status": "Муваффақият",
            "message": f"{len(records)} сатр ба базаи SQLite муваффақона дохил шуд!",
            "count": len(records)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Хатогӣ ҳангоми хондани Excel: {str(e)}")


@router.get("/orders")
def get_excel_orders_endpoint(
    limit: int = 100,
    offset: int = 0,
    search: Optional[str] = None
):
    """Retrieve uploaded Excel orders from SQLite with search and pagination"""
    conn = get_db()
    cur = conn.cursor()

    where_clause = ""
    params = []
    if search and isinstance(search, str) and search.strip():
        term = f"%{search.strip()}%"
        where_clause = "WHERE title LIKE ? OR vendor_code LIKE ? OR sticker LIKE ? OR barcode LIKE ?"
        params = [term, term, term, term]

    cur.execute(f"SELECT COUNT(*) FROM excel_orders {where_clause}", params)
    total = cur.fetchone()[0]

    cur.execute(
        f"SELECT * FROM excel_orders {where_clause} ORDER BY id DESC LIMIT ? OFFSET ?",
        params + [limit, offset]
    )
    rows = cur.fetchall()
    conn.close()

    enriched_data = []
    for r in rows:
        d = dict(r)
        prod_info = find_product_info_smart(
            nm_id=d.get("nm_id"),
            vendor_code=d.get("vendor_code"),
            title=d.get("title"),
            barcode=d.get("barcode") or d.get("sticker")
        )
        d["country"] = prod_info.get("country") or "Россия"
        d["weight"] = prod_info.get("weight") or "500 гр."
        d["shelf_life"] = prod_info.get("shelf_life") or "12 месяцев"
        enriched_data.append(d)

    return {
        "status": "Муваффақият",
        "total": total,
        "count": len(enriched_data),
        "data": enriched_data
    }


@router.post("/generate-labels")
async def generate_labels_from_upload(
    file: Optional[UploadFile] = File(None),
    packaging_date: Optional[str] = Query(None)
):
    """Generate 58x40 mm PDF stickers from uploaded Excel file (direct match for fe/main.py)"""
    if file is None:
        conn = get_db()
        cur = conn.cursor()
        cur.execute("SELECT * FROM excel_orders ORDER BY id ASC")
        rows = cur.fetchall()
        conn.close()
        if not rows:
            raise HTTPException(status_code=400, detail="Лутфан файли Excel бор кунед ё аввал маълумот сабт кунед")
        records = [dict(r) for r in rows]
    else:
        contents = await file.read()
        df = read_excel_safely(contents)
        records = extract_records_from_df(df)

    pdf_bytes = build_product_marking_pdf_58x40(records, packaging_date)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=wb_labels_58x40.pdf"}
    )


class LabelBatchIdsRequest(BaseModel):
    ids: List[int]
    packagingDate: Optional[str] = None


@router.post("/generate-from-db")
def generate_labels_from_db(payload: LabelBatchIdsRequest):
    """Generate 58x40 mm PDF stickers for selected records from SQLite DB"""
    conn = get_db()
    cur = conn.cursor()
    if payload.ids:
        placeholders = ",".join("?" for _ in payload.ids)
        cur.execute(f"SELECT * FROM excel_orders WHERE id IN ({placeholders})", payload.ids)
    else:
        cur.execute("SELECT * FROM excel_orders ORDER BY id ASC")
    rows = cur.fetchall()
    conn.close()

    if not rows:
        raise HTTPException(status_code=404, detail="Ягон сатр интихоб нашудааст ё дар база нест")

    records = [dict(r) for r in rows]
    pdf_bytes = build_product_marking_pdf_58x40(records, payload.packagingDate)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=wb_labels_58x40.pdf"}
    )


@router.delete("/orders")
def clear_excel_orders_endpoint():
    """Clear all records from excel_orders table"""
    conn = get_db()
    cur = conn.cursor()
    cur.execute("DELETE FROM excel_orders")
    conn.commit()
    conn.close()
    return {"status": "Муваффақият", "message": "Базаи заказҳои Excel тоза карда шуд"}


@router.post("/load-local")
def load_local_excel_files():
    """Scan fe directory or Downloads for any available supply / products excel files and auto-import"""
    fe_dir = BASE_DIR.parent / "fe"
    search_paths = [
        fe_dir / "wb-gi-266694059 (1).xlsx",
        *fe_dir.glob("*.xlsx"),
        Path(r"C:\Users\hojim\Downloads\Telegram Desktop") / "Продукты-2026-08-17T15_22_06.128Z.xlsx",
        *Path(r"C:\Users\hojim\Downloads\Telegram Desktop").glob("*.xlsx")
    ]

    imported_total = 0
    loaded_files = []

    for fpath in search_paths:
        if fpath.exists() and fpath.suffix == ".xlsx":
            try:
                df = read_excel_safely(fpath)
                records = extract_records_from_df(df)
                if records:
                    conn = get_db()
                    cur = conn.cursor()
                    for r in records:
                        cur.execute("""
                        INSERT INTO excel_orders (
                            task_id, nm_id, vendor_code, title, price, currency,
                            sticker, barcode, quantity, raw_json
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """, (
                            r.get("taskId", ""),
                            r.get("nmId", ""),
                            r.get("vendorCode", ""),
                            r.get("title", ""),
                            r.get("price", ""),
                            r.get("currency", "₽"),
                            r.get("sticker", ""),
                            r.get("barcode", ""),
                            r.get("quantity", 1),
                            json.dumps(r.get("raw", {}), ensure_ascii=False)
                        ))
                    conn.commit()
                    conn.close()
                    imported_total += len(records)
                    loaded_files.append(fpath.name)
            except Exception as e:
                print(f"Error loading {fpath}: {e}")

    return {
        "status": "Муваффақият",
        "imported_total": imported_total,
        "loaded_files": loaded_files,
        "message": f"Муваффақ! {imported_total} сатр аз файлҳои {', '.join(loaded_files) if loaded_files else 'ёфт нашуд'} бор карда шуд."
    }
