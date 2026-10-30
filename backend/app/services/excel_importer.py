import os
import glob
from pathlib import Path
from typing import List, Dict, Any, Optional, Union
import openpyxl
from app.core.sqlite_db import save_product_to_sqlite, get_products_count_sqlite


def format_weight(weight_val: Any) -> str:
    """Standardize weight formatting to match thermal label standards (1 кг., 500 гр., 100 гр.)"""
    if weight_val is None:
        return "500 гр."
    
    val_str = str(weight_val).strip()
    try:
        num = float(val_str.replace(",", ".").replace("г", "").replace("гр", "").replace("кг", "").strip())
        if num >= 1000:
            kg = num / 1000
            if kg == int(kg):
                return f"{int(kg)} кг."
            return f"{kg:.1f} кг."
        elif num <= 10:  # e.g. 1 or 2 entered as kg
            if num == int(num):
                return f"{int(num)} кг."
            return f"{num:.1f} кг."
        else:
            return f"{int(num)} гр."
    except Exception:
        pass

    if "кг" in val_str:
        return val_str if val_str.endswith(".") else f"{val_str}."
    if "гр" in val_str or "г" in val_str:
        return val_str if "гр." in val_str else val_str.replace("г", "гр.")
    return f"{val_str} гр."


def format_shelf_life(shelf_val: Any) -> str:
    """Format shelf life cleanly (e.g. '1 год', '18 месяцев', '12 месяцев')"""
    if not shelf_val:
        return "12 месяцев"
    s = str(shelf_val).strip()
    if s == "18 мес":
        return "18 месяцев"
    if s == "12 мес":
        return "12 месяцев"
    if s == "24 мес":
        return "24 месяцев"
    if s == "1 год":
        return "1 год"
    return s


def parse_products_excel(file_source: Union[str, Path, bytes]) -> List[Dict[str, Any]]:
    """Parse Wildberries products export Excel file and return structured product dicts"""
    if isinstance(file_source, (str, Path)):
        wb = openpyxl.load_workbook(file_source, read_only=True, data_only=True)
    else:
        import io
        wb = openpyxl.load_workbook(io.BytesIO(file_source), read_only=True, data_only=True)

    sheet_name = "Товары" if "Товары" in wb.sheetnames else wb.sheetnames[0]
    sheet = wb[sheet_name]

    rows = list(sheet.iter_rows(values_only=True))
    if len(rows) < 3:
        return []

    header_idx = None
    col_map: Dict[str, int] = {}
    for r_idx in range(min(10, len(rows))):
        row = rows[r_idx]
        for c_idx, cell in enumerate(row):
            if cell and any(keyword in str(cell) for keyword in ["Артикул WB", "Артикул продавца", "Наименование"]):
                header_idx = r_idx
                break
        if header_idx is not None:
            break

    if header_idx is None:
        header_idx = 2

    header_row = rows[header_idx]
    for c_idx, cell in enumerate(header_row):
        if cell:
            col_map[str(cell).strip()] = c_idx

    def get_col_index(*candidates: str) -> Optional[int]:
        for c in candidates:
            if c in col_map:
                return col_map[c]
        for k, v in col_map.items():
            for c in candidates:
                if c.lower() in k.lower():
                    return v
        return None

    nm_idx = get_col_index("Артикул WB", "nm_id", "Номенклатура")
    art_idx = get_col_index("Артикул продавца", "Артикул")
    title_idx = get_col_index("Наименование", "Название")
    brand_idx = get_col_index("Бренд", "Торговая марка")
    cat_idx = get_col_index("Категория продавца", "Категория", "Предмет")
    country_idx = get_col_index("Страна производства", "Страна")
    shelf_idx = get_col_index("Срок годности")
    weight_netto_idx = get_col_index("Вес товара без упаковки (г)", "Вес (г)", "Вес товара")
    weight_pack_idx = get_col_index("Вес с упаковкой (кг)", "Вес товара с упаковкой (г)")
    barcode_idx = get_col_index("Баркоды", "Баркод", "Штрихкод")
    comp_idx = get_col_index("Состав")
    photo_idx = get_col_index("Фото", "Ссылки на фото")

    products = []
    start_row = header_idx + 1
    if start_row < len(rows) and any("Это номер" in str(c) or "Уникальный" in str(c) for c in rows[start_row] if c):
        start_row += 1

    for r_idx in range(start_row, len(rows)):
        row = rows[r_idx]
        if not row:
            continue

        raw_nm = row[nm_idx] if nm_idx is not None and nm_idx < len(row) else None
        if not raw_nm:
            continue

        try:
            nm_id = int(str(raw_nm).strip())
        except (ValueError, TypeError):
            continue

        vendor_code = str(row[art_idx]).strip() if art_idx is not None and art_idx < len(row) and row[art_idx] is not None else ""
        title = str(row[title_idx]).strip() if title_idx is not None and title_idx < len(row) and row[title_idx] is not None else f"Моли WB #{nm_id}"
        brand = str(row[brand_idx]).strip() if brand_idx is not None and brand_idx < len(row) and row[brand_idx] is not None else "ABCNUTS"
        category = str(row[cat_idx]).strip() if cat_idx is not None and cat_idx < len(row) and row[cat_idx] is not None else "Орехи и сухофрукты"
        country = str(row[country_idx]).strip() if country_idx is not None and country_idx < len(row) and row[country_idx] is not None else "Россия"
        shelf_life_raw = row[shelf_idx] if shelf_idx is not None and shelf_idx < len(row) else None
        shelf_life = format_shelf_life(shelf_life_raw)

        raw_weight = None
        if weight_netto_idx is not None and weight_netto_idx < len(row) and row[weight_netto_idx] is not None:
            raw_weight = row[weight_netto_idx]
        elif weight_pack_idx is not None and weight_pack_idx < len(row) and row[weight_pack_idx] is not None:
            raw_weight = row[weight_pack_idx]
        weight = format_weight(raw_weight)

        barcodes_raw = str(row[barcode_idx]).strip() if barcode_idx is not None and barcode_idx < len(row) and row[barcode_idx] is not None else ""
        barcode = barcodes_raw.split(";")[0].strip() if barcodes_raw else ""

        composition = str(row[comp_idx]).strip() if comp_idx is not None and comp_idx < len(row) and row[comp_idx] is not None else ""
        
        photos_raw = str(row[photo_idx]).strip() if photo_idx is not None and photo_idx < len(row) and row[photo_idx] is not None else ""
        photo_url = photos_raw.split(";")[0].strip() if photos_raw else ""

        prod_info = {
            "nmId": nm_id,
            "nm_id": nm_id,
            "vendorCode": vendor_code,
            "vendor_code": vendor_code,
            "title": title,
            "brand": brand,
            "category": category,
            "country": country,
            "weight": weight,
            "shelfLife": shelf_life,
            "shelf_life": shelf_life,
            "barcode": barcode,
            "composition": composition,
            "photoUrl": photo_url,
            "photo_url": photo_url,
            "productionYear": "09.2024 г.",
            "production_date": "09.2024 г.",
            "email": "info@abcnuts.ru",
            "website": "www.eastnuts.ru"
        }
        products.append(prod_info)

    return products


def find_telegram_or_downloads_excel() -> Optional[str]:
    """Find the user's uploaded WB products Excel file in Downloads or Telegram folder"""
    possible_patterns = [
        r"C:\Users\hojim\Downloads\Telegram Desktop\*Продукты*.xlsx",
        r"C:\Users\hojim\Downloads\*Продукты*.xlsx",
        r"C:\Users\hojim\Downloads\Telegram Desktop\*.xlsx",
        r"C:\Users\hojim\Downloads\*.xlsx",
    ]
    for pattern in possible_patterns:
        matched = glob.glob(pattern)
        for path in matched:
            if "Продукты" in os.path.basename(path):
                return path
    return None


def import_excel_file(file_path_or_bytes: Optional[Union[str, Path, bytes]] = None) -> Dict[str, Any]:
    """Import products from Excel file into SQLite database"""
    if file_path_or_bytes is None:
        found_path = find_telegram_or_downloads_excel()
        if not found_path:
            raise FileNotFoundError("Файли Excel дар папкаи Downloads ё Telegram Desktop ёфт нашуд")
        file_path_or_bytes = found_path

    products = parse_products_excel(file_path_or_bytes)
    if not products:
        return {
            "status": "warning",
            "imported_count": 0,
            "message": "Дар файл ягон моли дуруст бо Артикул WB ёфт нашуд"
        }

    imported_ids = []
    for prod in products:
        save_product_to_sqlite(prod)
        imported_ids.append(prod["nm_id"])

    total_in_db = get_products_count_sqlite()
    return {
        "status": "success",
        "imported_count": len(products),
        "imported_ids": imported_ids,
        "total_in_db": total_in_db,
        "products": products,
        "message": f"Муваффақ! {len(products)} мол аз файли Excel бо тамоми маълумотҳо (ном, кишвар, вазн, штрихкод, мӯҳлат) ба базаи SQLite сабт шуд."
    }
