import re
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple
from app.core.config import BASE_DIR, get_user_storage_dir, get_request_user_id

WAREHOUSE_DB_PATH = BASE_DIR / "storage" / "warehouse.sqlite3"


def get_warehouse_db() -> sqlite3.Connection:
    WAREHOUSE_DB_PATH.parent.mkdir(exist_ok=True)
    db_path = get_user_storage_dir() / "warehouse.sqlite3" if get_request_user_id() else WAREHOUSE_DB_PATH
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    return conn


def init_warehouse_db():
    conn = get_warehouse_db()
    cursor = conn.cursor()

    # 1. Склад (Остаткаи маҳсулот)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS warehouse_products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        article TEXT DEFAULT '',
        barcode TEXT DEFAULT '',
        unit TEXT DEFAULT 'кг',
        stock REAL DEFAULT 0.0,
        unit_weight REAL DEFAULT 1.0,
        last_purchase_price REAL DEFAULT 0.0,
        last_production_date TEXT DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)

    # 2. Воридоти бори нав (Приход на склад)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS warehouse_receipts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT DEFAULT 'кг',
        purchase_price REAL NOT NULL,
        production_date TEXT NOT NULL,
        supplier TEXT DEFAULT '',
        note TEXT DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(product_id) REFERENCES warehouse_products(id)
    )
    """)

    # 3. Хуруҷи бор (Авто-списание аз рӯи заказҳои Wildberries)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS warehouse_deductions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER,
        product_name TEXT NOT NULL,
        order_id INTEGER NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT DEFAULT 'кг',
        reason TEXT DEFAULT 'WB FBS Order',
        shop_id TEXT NOT NULL DEFAULT 'main',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(product_id) REFERENCES warehouse_products(id)
    )
    """)

    # 4. Сабти заказҳои коркардшуда (барои пешгирии такрори списание)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS processed_wb_orders (
        shop_id TEXT NOT NULL DEFAULT 'main',
        order_id INTEGER NOT NULL,
        product_name TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT DEFAULT 'кг',
        processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (shop_id, order_id)
    )
    """)

    # Upgrade databases created before multiple WB shops were supported.
    processed_columns = {row[1] for row in cursor.execute("PRAGMA table_info(processed_wb_orders)").fetchall()}
    if "shop_id" not in processed_columns:
        cursor.execute("ALTER TABLE processed_wb_orders RENAME TO processed_wb_orders_legacy")
        cursor.execute("""CREATE TABLE processed_wb_orders (
            shop_id TEXT NOT NULL DEFAULT 'main', order_id INTEGER NOT NULL,
            product_name TEXT NOT NULL, quantity REAL NOT NULL, unit TEXT DEFAULT 'кг',
            processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (shop_id, order_id))""")
        cursor.execute("""INSERT INTO processed_wb_orders (shop_id, order_id, product_name, quantity, unit, processed_at)
            SELECT 'main', order_id, product_name, quantity, unit, processed_at FROM processed_wb_orders_legacy""")
        cursor.execute("DROP TABLE processed_wb_orders_legacy")
    deduction_columns = {row[1] for row in cursor.execute("PRAGMA table_info(warehouse_deductions)").fetchall()}
    if "shop_id" not in deduction_columns:
        cursor.execute("ALTER TABLE warehouse_deductions ADD COLUMN shop_id TEXT NOT NULL DEFAULT 'main'")

    # 5. Артикулҳои фурӯшанда барои ҳар маҳсулот (multi-article per product)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS product_articles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        article TEXT NOT NULL,
        weight_kg REAL NOT NULL DEFAULT 1.0,
        note TEXT DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(product_id) REFERENCES warehouse_products(id),
        UNIQUE(article)
    )
    """)

    conn.commit()

    # Seed: auto-populate product_articles from existing warehouse_products.article field
    cursor.execute("SELECT id, article, unit_weight FROM warehouse_products WHERE article != '' AND article IS NOT NULL")
    for row in cursor.fetchall():
        cursor.execute(
            "INSERT OR IGNORE INTO product_articles (product_id, article, weight_kg) VALUES (?, ?, ?)",
            (row[0], row[1], row[2] or 1.0)
        )
    conn.commit()

    cursor.execute("SELECT COUNT(*) FROM warehouse_products")
    if cursor.fetchone()[0] == 0 and not get_request_user_id():
        seed_items = [
            ("Арахис 1 кг", "ABC-Arakh1000", "2053610051120", "кг", 99.0, 1.0, 180.0, "01.09.2026"),
            ("Томаты сушеные помидоры Кизил 1 кг", "ABC-PomidCher1000", "2037368923786", "кг", 50.0, 1.0, 450.0, "15.08.2026"),
            ("Миндальные лепестки 0,5 кг", "ABC-MindalLEP500", "2037342417331", "кг", 35.0, 0.5, 320.0, "20.08.2026"),
            ("Миндальные лепестки 1 кг", "ABC-MindalLEP1000", "2037342425640", "кг", 40.0, 1.0, 600.0, "20.08.2026"),
            ("Арахис в жемчужной глазури 100 г", "ABC-ArakhisJEM100", "2038809544744", "кг", 25.0, 0.1, 45.0, "10.09.2026"),
            ("Грецкий орех в скорлупе 2 кг", "ABC-GrecOreh2000", "2037370407120", "кг", 60.0, 2.0, 520.0, "05.09.2026"),
            ("Финики королевские 100 гр", "ABC-FinikiKor100", "2037341209871", "шт", 120.0, 0.1, 75.0, "01.08.2026"),
            ("Кешью очищенный сырой 100 гр", "ABC-KeshyuSyr100", "2037341209872", "шт", 95.0, 0.1, 85.0, "12.08.2026"),
            ("Макадамия в скорлупе 5А", "ABC-Makad5A", "2037341209873", "кг", 30.0, 1.0, 750.0, "25.08.2026"),
        ]
        for name, art, barcode, unit, stock, unit_weight, price, pdate in seed_items:
            cursor.execute("""
            INSERT INTO warehouse_products (
                name, article, barcode, unit, stock, unit_weight, last_purchase_price, last_production_date
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (name, art, barcode, unit, stock, unit_weight, price, pdate))
        conn.commit()

    conn.close()


def get_all_warehouse_products() -> List[Dict[str, Any]]:
    init_warehouse_db()
    conn = get_warehouse_db()
    cursor = conn.cursor()
    cursor.execute("""
    SELECT id, name, article, barcode, unit, stock, unit_weight, last_purchase_price, last_production_date, updated_at
    FROM warehouse_products
    ORDER BY name ASC
    """)
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_warehouse_summary() -> Dict[str, Any]:
    init_warehouse_db()
    conn = get_warehouse_db()
    cursor = conn.cursor()

    cursor.execute("SELECT COUNT(*), SUM(stock) FROM warehouse_products")
    total_products, total_stock = cursor.fetchone()

    cursor.execute("SELECT COUNT(*), SUM(quantity), SUM(quantity * purchase_price) FROM warehouse_receipts")
    receipts_count, receipts_total_qty, receipts_total_sum = cursor.fetchone()

    cursor.execute("SELECT COUNT(*), SUM(quantity) FROM warehouse_deductions")
    deductions_count, deductions_total_qty = cursor.fetchone()

    conn.close()
    return {
        "total_products": total_products or 0,
        "total_stock": round(total_stock or 0.0, 2),
        "receipts_count": receipts_count or 0,
        "receipts_total_qty": round(receipts_total_qty or 0.0, 2),
        "receipts_total_sum": round(receipts_total_sum or 0.0, 2),
        "deductions_count": deductions_count or 0,
        "deductions_total_qty": round(deductions_total_qty or 0.0, 2)
    }


def add_warehouse_receipt(
    product_name: str,
    quantity: float,
    purchase_price: float,
    production_date: str,
    unit: str = "кг",
    article: str = "",
    supplier: str = "",
    note: str = ""
) -> Dict[str, Any]:
    """
    Воридоти бори нав (Приход):
    Параметрҳо:
      - Таърихи истеҳсол (Date of manufacture)
      - Вазн/Миқдор (Weight / Quantity - бо кг ё шт)
      - Нархи харид (Purchase price)
    Ҷамъбасти остатка:
      Мисол: Агар 99 кг бошад ва 150 кг ворид кунем -> 249 кг мешавад.
    """
    init_warehouse_db()
    conn = get_warehouse_db()
    cursor = conn.cursor()

    # 1. Ёфтани маҳсулот ё эҷоди маҳсулоти нав дар база
    cursor.execute("SELECT id, stock, unit FROM warehouse_products WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))", (product_name,))
    existing = cursor.fetchone()

    if existing:
        prod_id = existing["id"]
        old_stock = existing["stock"]
        new_stock = old_stock + float(quantity)
        cursor.execute("""
        UPDATE warehouse_products
        SET stock = ?,
            last_purchase_price = ?,
            last_production_date = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """, (new_stock, purchase_price, production_date, prod_id))
    else:
        old_stock = 0.0
        new_stock = float(quantity)
        cursor.execute("""
        INSERT INTO warehouse_products (
            name, article, unit, stock, last_purchase_price, last_production_date
        ) VALUES (?, ?, ?, ?, ?, ?)
        """, (product_name.strip(), article.strip(), unit.strip(), new_stock, purchase_price, production_date))
        prod_id = cursor.lastrowid

    # 2. Сабти санад дар ҷадвали warehouse_receipts
    cursor.execute("""
    INSERT INTO warehouse_receipts (
        product_id, product_name, quantity, unit, purchase_price, production_date, supplier, note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (prod_id, product_name.strip(), float(quantity), unit, float(purchase_price), production_date, supplier, note))

    receipt_id = cursor.lastrowid
    conn.commit()
    conn.close()

    return {
        "success": True,
        "receipt_id": receipt_id,
        "product_id": prod_id,
        "product_name": product_name,
        "added_quantity": float(quantity),
        "previous_stock": round(old_stock, 2),
        "new_stock": round(new_stock, 2),
        "unit": unit,
        "purchase_price": purchase_price,
        "production_date": production_date,
        "message": f"Бори нав қабул шуд: +{quantity} {unit} ба «{product_name}». Остаткаи пештара: {old_stock} {unit} ➔ Остаткаи нав: {new_stock} {unit}"
    }


def parse_order_weight(title: str, size: str, article: str) -> Tuple[float, str]:
    """Parse weight or quantity from order title, size, or article"""
    combined = f"{title} {size} {article}".lower()

    # Check for "1 кг", "2 кг", "5 кг", "0.5 кг"
    m_kg = re.search(r'(\d+[\.,]?\d*)\s*(?:кг|kg)', combined)
    if m_kg:
        try:
            return float(m_kg.group(1).replace(',', '.')), "кг"
        except ValueError:
            pass

    # Check for "500 гр", "100 гр", "250 гр", "500 г", "100 г"
    m_gr = re.search(r'(\d+[\.,]?\d*)\s*(?:гр|г|g|gr)\b', combined)
    if m_gr:
        try:
            val_gr = float(m_gr.group(1).replace(',', '.'))
            return val_gr / 1000.0, "кг"
        except ValueError:
            pass

    # Default: 1.0 unit (кг ё дона)
    return 1.0, "кг"


def find_matching_warehouse_product(
    cursor: sqlite3.Cursor,
    article: str,
    title: str,
    skus: List[str]
) -> Optional[Dict[str, Any]]:
    """
    Find product in warehouse by article, barcode, or name similarity.
    Priority:
      1. product_articles table (seller article → exact weight_kg)
    2. warehouse_products.article field
      3. Barcode / SKU match
      4. Exact normalized product name
    Ambiguous substring matches are intentionally rejected to prevent deducting stock
    from a different product variant. Returns the per-item weight for kg inventory.
    """
    # 1. Match in product_articles table (most precise — seller article with exact weight)
    if article:
        cursor.execute("""
            SELECT wp.*, pa.weight_kg AS matched_weight_kg
            FROM product_articles pa
            JOIN warehouse_products wp ON wp.id = pa.product_id
            WHERE LOWER(TRIM(pa.article)) = LOWER(TRIM(?))
        """, (article,))
        row = cursor.fetchone()
        if row:
            return dict(row)

    # 2. Match by warehouse_products.article field
    if article:
        cursor.execute("""
            SELECT *, unit_weight AS matched_weight_kg
            FROM warehouse_products WHERE LOWER(TRIM(article)) = LOWER(TRIM(?))
        """, (article,))
        row = cursor.fetchone()
        if row:
            return dict(row)

    # 3. Match by barcode
    for sku in skus:
        if sku:
            cursor.execute("""
                SELECT *, unit_weight AS matched_weight_kg
                FROM warehouse_products WHERE barcode = ? AND barcode != ''
            """, (str(sku).strip(),))
            row = cursor.fetchone()
            if row:
                return dict(row)

    # 4. Match by name (exact then fuzzy)
    if title:
        cursor.execute("""
            SELECT *, unit_weight AS matched_weight_kg
            FROM warehouse_products WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))
        """, (title,))
        row = cursor.fetchone()
        if row:
            return dict(row)

    return None


def get_product_articles(product_id: int) -> List[Dict[str, Any]]:
    """Get all seller articles linked to a warehouse product"""
    init_warehouse_db()
    conn = get_warehouse_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, product_id, article, weight_kg, note, created_at
        FROM product_articles
        WHERE product_id = ?
        ORDER BY weight_kg DESC
    """, (product_id,))
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows


def add_product_article(product_id: int, article: str, weight_kg: float, note: str = "") -> Dict[str, Any]:
    """Link a seller article code to a warehouse product with its weight"""
    init_warehouse_db()
    conn = get_warehouse_db()
    cursor = conn.cursor()

    cursor.execute("SELECT id, name FROM warehouse_products WHERE id = ?", (product_id,))
    prod = cursor.fetchone()
    if not prod:
        conn.close()
        raise ValueError(f"Маҳсулот бо ID={product_id} ёфт нашуд")

    cursor.execute("""
        INSERT INTO product_articles (product_id, article, weight_kg, note)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(article) DO UPDATE SET
            product_id = excluded.product_id,
            weight_kg = excluded.weight_kg,
            note = excluded.note
    """, (product_id, article.strip(), float(weight_kg), note.strip()))
    conn.commit()
    conn.close()
    return {
        "success": True,
        "product_id": product_id,
        "product_name": prod["name"],
        "article": article.strip(),
        "weight_kg": float(weight_kg),
        "message": f"Артикул «{article}» бо вазни {weight_kg} кг ба «{prod['name']}» илова шуд"
    }


def delete_product_article(article_id: int) -> Dict[str, Any]:
    """Remove a seller article mapping"""
    init_warehouse_db()
    conn = get_warehouse_db()
    cursor = conn.cursor()
    cursor.execute("SELECT article FROM product_articles WHERE id = ?", (article_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise ValueError("Артикул ёфт нашуд")
    cursor.execute("DELETE FROM product_articles WHERE id = ?", (article_id,))
    conn.commit()
    conn.close()
    return {"success": True, "deleted_article": row["article"]}


def auto_deduct_for_orders(orders: List[Dict[str, Any]], shop_id: str = "main", shop_name: str = "") -> Dict[str, Any]:
    """
    Хуруҷи автоматии бор (Авто-списание):
    Ҳангоми коркарди супоришҳои нав аз Wildberries API,
    барнома миқдори фурӯхташударо аз остаткаи амбор худкор минус (каср) мекунад.
    Мисол: Агар 1 кг «Арахис» заказ шавад, остатка аз 100 кг ба 99 кг табдил меёбад.
    """
    init_warehouse_db()
    conn = get_warehouse_db()
    cursor = conn.cursor()
    deducted_records = []
    unmatched_orders = []

    try:
        # Serialize concurrent polls so one WB order can never be deducted twice.
        cursor.execute("BEGIN IMMEDIATE")
        for order in orders:
            try:
                order_id = int(order.get("id") or 0)
            except (TypeError, ValueError):
                continue
            if not order_id:
                continue

            title = str(order.get("title") or f"Моли WB #{order_id}")
            article = str(order.get("article") or "").strip()
            raw_skus = order.get("skus") or []
            skus = [str(s).strip() for s in raw_skus if s] if isinstance(raw_skus, (list, tuple)) else [str(raw_skus).strip()]
            prod_row = find_matching_warehouse_product(cursor, article, title, skus)
            if not prod_row:
                unmatched_orders.append({"order_id": order_id, "article": article, "title": title})
                continue

            # INSERT first; the PK makes repeat requests and concurrent polls idempotent.
            cursor.execute("""
                INSERT OR IGNORE INTO processed_wb_orders (shop_id, order_id, product_name, quantity, unit)
                VALUES (?, ?, ?, 0, ?)
            """, (shop_id, order_id, prod_row["name"], prod_row.get("unit") or "кг"))
            if cursor.rowcount != 1:
                continue

            unit = str(prod_row.get("unit") or "кг")
            try:
                order_count = max(1.0, float(order.get("quantity") or 1))
            except (TypeError, ValueError):
                order_count = 1.0
            if unit.lower() in ("шт", "штук", "piece", "pcs"):
                deduct_qty = order_count
            else:
                package_weight = prod_row.get("matched_weight_kg")
                if package_weight is None:
                    package_weight = prod_row.get("unit_weight")
                if package_weight is None:
                    unmatched_orders.append({"order_id": order_id, "article": article, "title": title, "reason": "Не задан вес упаковки артикула"})
                    cursor.execute("DELETE FROM processed_wb_orders WHERE shop_id = ? AND order_id = ?", (shop_id, order_id))
                    continue
                deduct_qty = float(package_weight) * order_count
            if deduct_qty <= 0:
                cursor.execute("DELETE FROM processed_wb_orders WHERE shop_id = ? AND order_id = ?", (shop_id, order_id))
                unmatched_orders.append({"order_id": order_id, "article": article, "title": title, "reason": "Некорректный вес упаковки"})
                continue

            prod_id = int(prod_row["id"])
            prod_name = str(prod_row["name"])
            prev_stock = float(prod_row["stock"] or 0)
            new_stock = prev_stock - deduct_qty
            cursor.execute("""
                UPDATE warehouse_products SET stock = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
            """, (new_stock, prod_id))
            cursor.execute("""
                INSERT INTO warehouse_deductions (product_id, product_name, order_id, quantity, unit, reason, shop_id)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (prod_id, prod_name, order_id, deduct_qty, unit, f"WB {shop_name or shop_id} · Заказ #{order_id}", shop_id))
            cursor.execute("""
                UPDATE processed_wb_orders SET product_name = ?, quantity = ?, unit = ? WHERE shop_id = ? AND order_id = ?
            """, (prod_name, deduct_qty, unit, shop_id, order_id))
            deducted_records.append({
                "order_id": order_id,
                "product_name": prod_name,
                "deducted_quantity": deduct_qty,
                "unit": unit,
                "previous_stock": round(prev_stock, 3),
                "new_stock": round(new_stock, 3),
            })

        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    count = len(deducted_records)
    return {
        "processed_count": count,
        "deductions": deducted_records,
        "unmatched_count": len(unmatched_orders),
        "unmatched_orders": unmatched_orders,
        "message": (f"Списано заказов: {count}. Не сопоставлено с товарами склада: {len(unmatched_orders)}."
                    if count or unmatched_orders else "Все эти заказы уже были списаны ранее.")
    }


def get_warehouse_history(limit: int = 50) -> Dict[str, Any]:
    """Retrieve combined history of receipts and deductions"""
    init_warehouse_db()
    conn = get_warehouse_db()
    cursor = conn.cursor()

    cursor.execute("""
    SELECT id, 'receipt' as type, product_name, quantity, unit, purchase_price, production_date, supplier, note, created_at
    FROM warehouse_receipts
    ORDER BY created_at DESC
    LIMIT ?
    """, (limit,))
    receipts = [dict(r) for r in cursor.fetchall()]

    cursor.execute("""
    SELECT id, 'deduction' as type, product_name, order_id, quantity, unit, reason, created_at
    FROM warehouse_deductions
    ORDER BY created_at DESC
    LIMIT ?
    """, (limit,))
    deductions = [dict(r) for r in cursor.fetchall()]

    conn.close()
    return {
        "receipts": receipts,
        "deductions": deductions
    }


def reset_warehouse_to_demo():
    """Reset warehouse stock for clean demonstration"""
    if WAREHOUSE_DB_PATH.exists():
        try:
            WAREHOUSE_DB_PATH.unlink()
        except Exception:
            pass
    init_warehouse_db()
