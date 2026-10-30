import json
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any, Optional
from app.core.config import BASE_DIR, get_user_storage_dir, get_request_user_id

SQLITE_PATH = BASE_DIR / "storage" / "products.sqlite3"


def get_db_connection() -> sqlite3.Connection:
    SQLITE_PATH.parent.mkdir(exist_ok=True)
    db_path = get_user_storage_dir() / "products.sqlite3" if get_request_user_id() else SQLITE_PATH
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    return conn


def init_sqlite_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS products (
        nm_id INTEGER PRIMARY KEY,
        vendor_code TEXT,
        title TEXT NOT NULL,
        country TEXT DEFAULT 'Россия',
        weight TEXT DEFAULT '500 гр.',
        shelf_life TEXT DEFAULT '12 месяцев',
        production_date DATE DEFAULT '09.2024 г.',
        composition TEXT,
        brand TEXT,
        email TEXT DEFAULT 'info@abcnuts.ru',
        website TEXT DEFAULT 'www.eastnuts.ru',
        photo_url TEXT,
        barcode TEXT,
        wb_card_json TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)
    columns = {row[1] for row in cursor.execute("PRAGMA table_info(products)").fetchall()}
    if "wb_card_json" not in columns:
        cursor.execute("ALTER TABLE products ADD COLUMN wb_card_json TEXT")
    conn.commit()

    # Check if empty, seed with initial catalog if needed
    cursor.execute("SELECT COUNT(*) FROM products")
    count = cursor.fetchone()[0]
    if count == 0 and not get_request_user_id():
        from app.core.product_db import DEFAULT_PRODUCTS
        for nm_id, p in DEFAULT_PRODUCTS.items():
            cursor.execute("""
            INSERT OR REPLACE INTO products (
                nm_id, vendor_code, title, country, weight, shelf_life, production_date, email, website
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                nm_id,
                p.get("vendorCode", ""),
                p.get("title", ""),
                p.get("country", "Россия"),
                p.get("weight", "500 гр."),
                p.get("shelfLife", "12 месяцев"),
                p.get("productionYear", "09.2024 г."),
                p.get("email", "info@abcnuts.ru"),
                p.get("website", "www.eastnuts.ru")
            ))
        conn.commit()

    conn.close()


def save_product_to_sqlite(product: Dict[str, Any]):
    conn = get_db_connection()
    cursor = conn.cursor()
    nm_id = product.get("nmId") or product.get("nmID") or product.get("nm_id")
    incoming_card = product.get("wb_card_data")
    if incoming_card is not None:
        wb_card_json = json.dumps(incoming_card, ensure_ascii=False, separators=(",", ":"))
    else:
        existing = cursor.execute(
            "SELECT wb_card_json FROM products WHERE nm_id = ?", (nm_id,)
        ).fetchone()
        wb_card_json = existing[0] if existing else None
    cursor.execute("""
    INSERT INTO products (
        nm_id, vendor_code, title, country, weight, shelf_life,
        production_date, composition, brand, email, website, photo_url, barcode, wb_card_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(nm_id) DO UPDATE SET
        vendor_code=excluded.vendor_code,
        title=excluded.title,
        country=excluded.country,
        weight=excluded.weight,
        shelf_life=excluded.shelf_life,
        production_date=excluded.production_date,
        composition=excluded.composition,
        brand=excluded.brand,
        email=excluded.email,
        website=excluded.website,
        photo_url=excluded.photo_url,
        barcode=excluded.barcode,
        wb_card_json=COALESCE(excluded.wb_card_json, products.wb_card_json),
        updated_at=excluded.updated_at
    """, (
        nm_id,
        product.get("vendorCode") or product.get("vendor_code", ""),
        product.get("title", ""),
        product.get("country", "Россия"),
        product.get("weight", "500 гр."),
        product.get("shelfLife") or product.get("shelf_life", "12 месяцев"),
        product.get("productionYear") or product.get("production_date", "09.2024 г."),
        product.get("composition", ""),
        product.get("brand", ""),
        product.get("email", "info@abcnuts.ru"),
        product.get("website", "www.eastnuts.ru"),
        product.get("photoUrl") or product.get("photo_url", ""),
        product.get("barcode", ""),
        wb_card_json,
        datetime.now().isoformat()
    ))
    conn.commit()
    conn.close()


def get_product_from_sqlite(nm_id: int) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM products WHERE nm_id = ?", (nm_id,))
    row = cursor.fetchone()
    conn.close()
    if row:
        return dict(row)
    return None


def get_all_products_from_sqlite() -> List[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM products ORDER BY title ASC")
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_product_titles_by_nms(nm_ids: List[int]) -> Dict[int, Dict[str, str]]:
    """Read cached titles/photos in batches to avoid one WB CDN call per product."""
    unique_ids = list(dict.fromkeys(int(nm_id) for nm_id in nm_ids if nm_id))
    if not unique_ids:
        return {}
    conn = get_db_connection()
    try:
        results: Dict[int, Dict[str, str]] = {}
        cursor = conn.cursor()
        for start in range(0, len(unique_ids), 900):
            batch = unique_ids[start:start + 900]
            placeholders = ",".join("?" for _ in batch)
            rows = cursor.execute(
                f"SELECT nm_id, title, photo_url FROM products WHERE nm_id IN ({placeholders})",
                batch,
            ).fetchall()
            for row in rows:
                results[int(row["nm_id"])] = {
                    "title": row["title"] or "",
                    "photoUrl": row["photo_url"] or "",
                }
        return results
    finally:
        conn.close()


def get_products_count_sqlite() -> int:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM products")
    cnt = cursor.fetchone()[0]
    conn.close()
    return cnt


def delete_product_from_sqlite(nm_id: int) -> bool:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM products WHERE nm_id = ?", (nm_id,))
    deleted = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return deleted


def update_product_in_sqlite(nm_id: int, fields: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    
    set_clauses = []
    values = []
    allowed_fields = [
        "title", "country", "weight", "shelf_life", "production_date",
        "vendor_code", "brand", "email", "website", "barcode"
    ]
    for k in allowed_fields:
        if k in fields and fields[k] is not None:
            set_clauses.append(f"{k} = ?")
            values.append(str(fields[k]).strip())
            
    if not set_clauses:
        conn.close()
        return get_product_from_sqlite(nm_id)
        
    set_clauses.append("updated_at = CURRENT_TIMESTAMP")
    sql = f"UPDATE products SET {', '.join(set_clauses)} WHERE nm_id = ?"
    values.append(nm_id)
    
    cursor.execute(sql, values)
    conn.commit()
    conn.close()
    return get_product_from_sqlite(nm_id)


def find_product_info_smart(
    nm_id: Optional[Any] = None,
    vendor_code: Optional[str] = None,
    title: Optional[str] = None,
    barcode: Optional[str] = None
) -> Dict[str, Any]:
    """
    Search our SQLite products database smartly by:
    1. nm_id (exact integer)
    2. vendor_code (exact or case-insensitive)
    3. barcode (exact)
    4. title keyword matching
    Returns dict with country, weight, shelf_life, title, vendor_code, etc.
    """
    conn = get_db_connection()
    cursor = conn.cursor()

    row = None

    # 1. Search by nm_id
    if nm_id:
        try:
            clean_nm = int(str(nm_id).strip())
            cursor.execute("SELECT * FROM products WHERE nm_id = ?", (clean_nm,))
            row = cursor.fetchone()
        except Exception:
            pass

    # 2. Search by vendor_code
    if not row and vendor_code and str(vendor_code).strip():
        art = str(vendor_code).strip()
        cursor.execute("SELECT * FROM products WHERE LOWER(vendor_code) = LOWER(?)", (art,))
        row = cursor.fetchone()
        if not row:
            cursor.execute("SELECT * FROM products WHERE LOWER(vendor_code) LIKE LOWER(?)", (f"%{art}%",))
            row = cursor.fetchone()

    # 3. Search by barcode
    if not row and barcode and str(barcode).strip():
        bc = str(barcode).strip()
        cursor.execute("SELECT * FROM products WHERE barcode = ?", (bc,))
        row = cursor.fetchone()

    # 4. Search by title keywords
    if not row and title and str(title).strip():
        t = str(title).strip()
        words = [w for w in t.split() if len(w) > 3]
        if words:
            query = "SELECT * FROM products WHERE " + " AND ".join(["LOWER(title) LIKE ?" for _ in words[:2]])
            cursor.execute(query, [f"%{w.lower()}%" for w in words[:2]])
            row = cursor.fetchone()

    conn.close()

    if row:
        d = dict(row)
        weight_val = d.get("weight") or "500 гр."
        # Standardize weight formatting
        w_str = str(weight_val).strip()
        if w_str.isdigit():
            num = int(w_str)
            w_str = f"{num // 1000} кг." if num >= 1000 and num % 1000 == 0 else f"{num} гр."
        elif "1000" in w_str and ("гр" in w_str or "г" in w_str):
            w_str = "1 кг."
        elif "2000" in w_str and ("гр" in w_str or "г" in w_str):
            w_str = "2 кг."
        elif "г" in w_str and not "гр." in w_str and not "кг" in w_str:
            w_str = w_str.replace("г", "гр.")
        return {
            "found": True,
            "nm_id": d.get("nm_id"),
            "vendor_code": d.get("vendor_code") or vendor_code or "",
            "title": d.get("title") or title or "",
            "country": d.get("country") or "Россия",
            "weight": w_str,
            "shelf_life": d.get("shelf_life") or "12 месяцев",
            "production_date": d.get("production_date") or "09.2024 г.",
            "brand": d.get("brand") or "ABCNUTS",
            "email": d.get("email") or "info@abcnuts.ru",
            "website": d.get("website") or "www.eastnuts.ru",
            "barcode": d.get("barcode") or barcode or "",
            "photo_url": d.get("photo_url") or "",
        }

    # Fallback if not found: extract weight & country intelligently from title
    fallback_weight = "500 гр."
    fallback_country = "Россия"

    if title:
        t_lower = title.lower()
        if "2 кг" in t_lower or "2000" in t_lower:
            fallback_weight = "2 кг."
        elif "1 кг" in t_lower or "1000" in t_lower:
            fallback_weight = "1 кг."
        elif "500" in t_lower or "0,5" in t_lower or "0.5" in t_lower:
            fallback_weight = "500 гр."
        elif "250" in t_lower:
            fallback_weight = "250 гр."
        elif "100" in t_lower:
            fallback_weight = "100 гр."

        if "чили" in t_lower:
            fallback_country = "Чили"
        elif "китай" in t_lower:
            fallback_country = "Китай"
        elif "азербайджан" in t_lower:
            fallback_country = "Азербайджан"
        elif "бразил" in t_lower:
            fallback_country = "Бразилия"
        elif "вьетнам" in t_lower:
            fallback_country = "Вьетнам"

    return {
        "found": False,
        "nm_id": nm_id,
        "vendor_code": vendor_code or "",
        "title": title or "",
        "country": fallback_country,
        "weight": fallback_weight,
        "shelf_life": "12 месяцев",
        "production_date": "09.2024 г.",
        "brand": "ABCNUTS",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru",
        "barcode": barcode or "",
        "photo_url": "",
    }


# Initialize on module import
init_sqlite_db()
