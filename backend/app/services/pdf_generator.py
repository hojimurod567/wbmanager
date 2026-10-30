import io
import os
import textwrap
from datetime import datetime
from typing import List, Dict, Any, Optional
import qrcode
from PIL import Image

from reportlab.pdfgen import canvas
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import barcode
from barcode.writer import ImageWriter

# Font registration with Cyrillic support
FONT_REGULAR = "Helvetica"
FONT_BOLD = "Helvetica-Bold"

for font_path in [
    r"C:\Windows\Fonts\arial.ttf",
    r"C:\Windows\Fonts\calibri.ttf",
    r"/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
]:
    if os.path.exists(font_path):
        try:
            pdfmetrics.registerFont(TTFont("ArialUnicode", font_path))
            FONT_REGULAR = "ArialUnicode"
            FONT_BOLD = "ArialUnicode"
            break
        except Exception:
            pass


def generate_qr_image(data_text: str, size_px: int = 150) -> Image.Image:
    """Generate high-contrast QR code image"""
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=4,
        border=1,
    )
    qr.add_data(data_text)
    qr.make(fit=True)
    return qr.make_image(fill_color="black", back_color="white").convert("RGB")


def generate_barcode_image(code_value: str) -> Optional[Image.Image]:
    """Generate Code128 barcode image via barcode library"""
    try:
        code128 = barcode.get_barcode_class('code128')
        rv = io.BytesIO()
        bc = code128(code_value, writer=ImageWriter())
        bc.write(rv, options={"write_text": False, "module_height": 8.0, "module_width": 0.25, "quiet_zone": 1.0})
        rv.seek(0)
        return Image.open(rv).convert("RGB")
    except Exception:
        return None


def generate_stickers_pdf_58x40(orders: List[Dict[str, Any]], sort_alphabetically: bool = True) -> bytes:
    """
    Генератсияи файли ягонаи PDF (58x40 мм) барои принтери термоэтикеткаҳо.
    Ҳамаи этикеткаҳо бо тартиби алифбо (А-Я) аз рӯи номи маҳсулот ҷобаҷо карда мешаванд.
    """
    if sort_alphabetically:
        # Strictly sort orders by product title (А-Я), then by ID
        orders = sorted(orders, key=lambda o: (str(o.get("title") or "").strip().lower(), int(o.get("id") or 0)))

    buffer = io.BytesIO()
    width, height = 58 * mm, 40 * mm
    c = canvas.Canvas(buffer, pagesize=(width, height))

    total_orders = len(orders)
    today_str = datetime.now().strftime("%d.%m.%Y")

    for idx, order in enumerate(orders, start=1):
        order_id = int(order.get("id") or 0)
        title = str(order.get("title") or f"Моли #{order_id}")
        article = str(order.get("article") or "")
        part_a = str(order.get("partA") or str(order_id)[:2])
        part_b = str(order.get("partB") or str(order_id)[-4:])

        skus = order.get("skus") or []
        barcode_val = str(skus[0]) if skus else str(order.get("barcode") or order_id)

        # 1. Background border / cut line (light subtle guide, 0.5mm margin)
        c.setStrokeColorRGB(0.85, 0.85, 0.85)
        c.setLineWidth(0.3)
        c.rect(1 * mm, 1 * mm, width - 2 * mm, height - 2 * mm)

        # 2. Header: Sequence № (№1/30) and Product Name (А-Я sorted)
        c.setFillColorRGB(0, 0, 0)
        c.setFont(FONT_BOLD, 7)
        c.drawString(2.5 * mm, height - 4.5 * mm, f"№{idx}/{total_orders}")

        # Wrap product title to fit top header (max 2 lines)
        c.setFont(FONT_BOLD, 7.5)
        wrapped_title = textwrap.wrap(title, width=30)
        y_pos = height - 4.5 * mm
        for line in wrapped_title[:2]:
            c.drawString(14 * mm, y_pos, line)
            y_pos -= 3.2 * mm

        # Horizontal separator line
        c.setStrokeColorRGB(0.2, 0.2, 0.2)
        c.setLineWidth(0.6)
        c.line(2.5 * mm, height - 11.5 * mm, width - 2.5 * mm, height - 11.5 * mm)

        # 3. Wildberries FBS Identification: Large Part A & Part B
        c.setFont(FONT_BOLD, 15)
        c.drawString(4 * mm, height - 18 * mm, part_a)
        c.setFont(FONT_BOLD, 17)
        c.drawRightString(width - 4 * mm, height - 18.5 * mm, part_b)

        # 4. QR-Code on Left side (16x16 mm)
        qr_img = generate_qr_image(f"{order_id};{barcode_val}", size_px=140)
        qr_buffer = io.BytesIO()
        qr_img.save(qr_buffer, format="PNG")
        qr_buffer.seek(0)
        c.drawImage(
            canvas.ImageReader(qr_buffer),
            x=3.5 * mm,
            y=4 * mm,
            width=15 * mm,
            height=15 * mm,
            preserveAspectRatio=True
        )

        # 5. Barcode (Code128) on Right side (34 mm wide)
        bc_img = generate_barcode_image(barcode_val)
        if bc_img:
            bc_buffer = io.BytesIO()
            bc_img.save(bc_buffer, format="PNG")
            bc_buffer.seek(0)
            c.drawImage(
                canvas.ImageReader(bc_buffer),
                x=20 * mm,
                y=10 * mm,
                width=35 * mm,
                height=9 * mm,
                preserveAspectRatio=False
            )

        # 6. Barcode digits under barcode
        c.setFont(FONT_REGULAR, 7)
        c.drawCentredString(37.5 * mm, 7.5 * mm, barcode_val)

        # 7. Bottom metadata: Article & Packing Date
        c.setFont(FONT_REGULAR, 6)
        c.drawString(20.5 * mm, 3.5 * mm, f"Арт: {article[:18]}")
        c.drawRightString(width - 3.5 * mm, 3.5 * mm, f"Сана: {today_str}")

        # Finish page
        c.showPage()

    c.save()
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
