import io
import base64
from datetime import datetime, timedelta
from typing import List, Dict, Any
import barcode
from barcode.writer import SVGWriter

# Realistic mock orders matching user's inventory & TZ specifications
MOCK_ORDERS: List[Dict[str, Any]] = [
    {
        "id": 198273645,
        "rid": "rid_198273645",
        "createdAt": (datetime.now() - timedelta(minutes=18)).isoformat(),
        "warehouseId": 507,
        "warehouseName": "Склад Электросталь (FBS)",
        "supplyId": None,
        "nmId": 142970414,
        "article": "ABC-PomidCher1000",
        "title": "Томаты сушеные помидоры Кизил 1 кг.",
        "photoUrl": "https://basket-10.wbbasket.ru/vol1429/part142970/142970414/images/big/1.webp",
        "colorCode": "Красный",
        "size": "1 кг.",
        "price": 150000,
        "convertedPrice": 1500,
        "skus": ["2037368923786"],
        "orderUid": "198273645",
        "status": "new",
        "statusText": "Нав (Новый)",
        "deliveryType": "fbs",
        "cargoType": 1,
        "partA": "08",
        "partB": "3645"
    },
    {
        "id": 198273650,
        "rid": "rid_198273650",
        "createdAt": (datetime.now() - timedelta(minutes=25)).isoformat(),
        "warehouseId": 507,
        "warehouseName": "Склад Электросталь (FBS)",
        "supplyId": None,
        "nmId": 1280257979,
        "article": "ABC-Arakh1000",
        "title": "Арахис 1 кг",
        "photoUrl": "https://basket-45.wbbasket.ru/vol12802/part1280257/1280257979/images/big/1.webp",
        "colorCode": "Натуральный",
        "size": "1 кг.",
        "price": 38000,
        "convertedPrice": 380,
        "skus": ["2053610051120"],
        "orderUid": "198273650",
        "status": "new",
        "statusText": "Нав (Новый)",
        "deliveryType": "fbs",
        "cargoType": 1,
        "partA": "01",
        "partB": "3650"
    },
    {
        "id": 198273646,
        "rid": "rid_198273646",
        "createdAt": (datetime.now() - timedelta(hours=1, minutes=5)).isoformat(),
        "warehouseId": 507,
        "warehouseName": "Склад Электросталь (FBS)",
        "supplyId": None,
        "nmId": 141878453,
        "article": "ABC-MindalLEP500",
        "title": "Миндальные лепестки 0,5 кг",
        "photoUrl": "https://basket-10.wbbasket.ru/vol1418/part141878/141878453/images/big/1.webp",
        "colorCode": "Белый",
        "size": "500 гр.",
        "price": 257500,
        "convertedPrice": 2575,
        "skus": ["2037342417331"],
        "orderUid": "198273646",
        "status": "new",
        "statusText": "Нав (Новый)",
        "deliveryType": "fbs",
        "cargoType": 1,
        "partA": "12",
        "partB": "3646"
    },
    {
        "id": 198273651,
        "rid": "rid_198273651",
        "createdAt": (datetime.now() - timedelta(minutes=45)).isoformat(),
        "warehouseId": 507,
        "warehouseName": "Склад Коледино (FBS)",
        "supplyId": None,
        "nmId": 1280257979,
        "article": "ABC-Arakh1000",
        "title": "Арахис 1 кг",
        "photoUrl": "https://basket-45.wbbasket.ru/vol12802/part1280257/1280257979/images/big/1.webp",
        "colorCode": "Натуральный",
        "size": "1 кг.",
        "price": 38000,
        "convertedPrice": 380,
        "skus": ["2053610051120"],
        "orderUid": "198273651",
        "status": "new",
        "statusText": "Нав (Новый)",
        "deliveryType": "fbs",
        "cargoType": 1,
        "partA": "02",
        "partB": "3651"
    },
    {
        "id": 198273647,
        "rid": "rid_198273647",
        "createdAt": (datetime.now() - timedelta(hours=2, minutes=30)).isoformat(),
        "warehouseId": 507,
        "warehouseName": "Склад Электросталь (FBS)",
        "supplyId": "WB-GI-982341",
        "nmId": 140944434,
        "article": "ABC-GrecOreh2000",
        "title": "Грецкий орех в скорлупе 2 кг",
        "photoUrl": "https://basket-10.wbbasket.ru/vol1409/part140944/140944434/images/big/1.webp",
        "colorCode": "Коричневый",
        "size": "2 кг.",
        "price": 432300,
        "convertedPrice": 4323,
        "skus": ["2037370407120"],
        "orderUid": "198273647",
        "status": "new",
        "statusText": "Нав (Новый)",
        "deliveryType": "fbs",
        "cargoType": 1,
        "partA": "04",
        "partB": "3647"
    },
    {
        "id": 198273652,
        "rid": "rid_198273652",
        "createdAt": (datetime.now() - timedelta(minutes=50)).isoformat(),
        "warehouseId": 507,
        "warehouseName": "Склад Коледино (FBS)",
        "supplyId": None,
        "nmId": 1280257979,
        "article": "ABC-Arakh1000",
        "title": "Арахис 1 кг",
        "photoUrl": "https://basket-45.wbbasket.ru/vol12802/part1280257/1280257979/images/big/1.webp",
        "colorCode": "Натуральный",
        "size": "1 кг.",
        "price": 38000,
        "convertedPrice": 380,
        "skus": ["2053610051120"],
        "orderUid": "198273652",
        "status": "new",
        "statusText": "Нав (Новый)",
        "deliveryType": "fbs",
        "cargoType": 1,
        "partA": "03",
        "partB": "3652"
    },
    {
        "id": 198273648,
        "rid": "rid_198273648",
        "createdAt": (datetime.now() - timedelta(hours=3, minutes=10)).isoformat(),
        "warehouseId": 507,
        "warehouseName": "Склад Коледино (FBS)",
        "supplyId": "WB-GI-982340",
        "nmId": 141878455,
        "article": "ABC-MindalLEP1000",
        "title": "Миндальные лепестки 1 кг",
        "photoUrl": "https://basket-10.wbbasket.ru/vol1418/part141878/141878455/images/big/1.webp",
        "colorCode": "Белый",
        "size": "1 кг.",
        "price": 395000,
        "convertedPrice": 3950,
        "skus": ["2037342425640"],
        "orderUid": "198273648",
        "status": "new",
        "statusText": "Нав (Новый)",
        "deliveryType": "fbs",
        "cargoType": 1,
        "partA": "15",
        "partB": "3648"
    },
    {
        "id": 198273653,
        "rid": "rid_198273653",
        "createdAt": (datetime.now() - timedelta(minutes=5)).isoformat(),
        "warehouseId": 507,
        "warehouseName": "Склад Коледино (FBS)",
        "supplyId": None,
        "nmId": 1280257979,
        "article": "ABC-Arakh1000",
        "title": "Арахис 1 кг",
        "photoUrl": "https://basket-45.wbbasket.ru/vol12802/part1280257/1280257979/images/big/1.webp",
        "colorCode": "Натуральный",
        "size": "1 кг.",
        "price": 38000,
        "convertedPrice": 380,
        "skus": ["2053610051120"],
        "orderUid": "198273653",
        "status": "new",
        "statusText": "Нав (Новый)",
        "deliveryType": "fbs",
        "cargoType": 1,
        "partA": "05",
        "partB": "3653"
    }
]


def generate_barcode_svg_base64(code_value: str) -> str:
    """Generate Code128 Barcode as base64-encoded SVG"""
    try:
        code128 = barcode.get_barcode_class('code128')
        rv = io.BytesIO()
        bc = code128(code_value, writer=SVGWriter())
        bc.write(rv, options={"write_text": True, "module_height": 10.0, "module_width": 0.3})
        return base64.b64encode(rv.getvalue()).decode('utf-8')
    except Exception:
        svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 60">
            <rect width="200" height="60" fill="white"/>
            <text x="100" y="35" font-family="monospace" font-size="14" text-anchor="middle">{code_value}</text>
        </svg>'''
        return base64.b64encode(svg.encode('utf-8')).decode('utf-8')


def generate_qr_png_base64(data_text: str) -> str:
    """Generate high-contrast QR code as base64-encoded PNG data URL"""
    try:
        import qrcode
        qr = qrcode.QRCode(
            version=1,
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=4,
            border=1
        )
        qr.add_data(data_text)
        qr.make(fit=True)
        img = qr.make_image(fill_color="black", back_color="white")
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
        return f"data:image/png;base64,{b64}"
    except Exception:
        return ""


def get_mock_orders(status_filter: str = None) -> List[Dict[str, Any]]:
    if not status_filter or status_filter == "all":
        return MOCK_ORDERS
    return [o for o in MOCK_ORDERS if o["status"] == status_filter]


def get_mock_stickers(order_ids: List[int], sticker_type: str = "svg", width: int = 58, height: int = 40) -> List[Dict[str, Any]]:
    stickers = []
    order_map = {o["id"]: o for o in MOCK_ORDERS}

    for oid in order_ids:
        order = order_map.get(oid)
        barcode_num = order["skus"][0] if order and order.get("skus") else f"200{oid}"
        part_a = order.get("partA", f"{str(oid)[:2]}") if order else "01"
        part_b = order.get("partB", f"{str(oid)[-4:]}") if order else str(oid)[-4:]

        file_base64 = generate_barcode_svg_base64(barcode_num)
        qr_code_data = generate_qr_png_base64(f"{oid};{barcode_num}")

        stickers.append({
            "orderId": oid,
            "partA": part_a,
            "partB": part_b,
            "barcode": barcode_num,
            "file": file_base64,
            "qrCode": qr_code_data,
            "article": order.get("article", "") if order else "",
            "title": order.get("title", "") if order else f"Заказ #{oid}",
            "photoUrl": order.get("photoUrl", "") if order else "",
            "size": order.get("size", "") if order else "",
            "color": order.get("colorCode", "") if order else ""
        })

    return stickers
