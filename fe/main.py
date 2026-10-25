from fastapi import FastAPI, File, UploadFile
from fastapi.responses import Response
import pandas as pd
import io
import textwrap
from datetime import datetime  # Барои гирифтани санаи имрӯза
from reportlab.pdfgen import canvas
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from createdb import router as excel_router

app = FastAPI()
app.include_router(excel_router)

# Барои хондани ҳарфҳои русӣ/тоҷикӣ шрифти Arial-ро бор мекунем.
try:
    pdfmetrics.registerFont(TTFont('Arial', 'arial.ttf'))
    font_regular = 'Arial'
    font_bold = 'Arial' 
except:
    font_regular = 'Helvetica'
    font_bold = 'Helvetica-Bold'

@app.post("/generate-labels/")
async def generate_labels(file: UploadFile = File(...)):
    # 1. Хондани файл
    contents = await file.read()
    
    try:
        df = pd.read_excel(io.BytesIO(contents))
    except Exception as e:
        return {"error": f"Хатогӣ ҳангоми хондани Excel: {str(e)}"}

    buffer = io.BytesIO()
    
    # Андозаи этикетка: 58 мм x 40 мм
    width, height = 58 * mm, 40 * mm
    c = canvas.Canvas(buffer, pagesize=(width, height))

    # Гирифтани санаи имрӯза
    today_date = datetime.now().strftime("%d.%m.%Y")

    # 2. Сохтани этикетка барои ҳар як қатор аз файли Excel
    for index, row in df.iterrows():
        nomi_tovar = str(row.get('Наименование', 'Ном наёфт'))
        narx = str(row.get('Стоимость', ''))
        valyuta = str(row.get('Валюта', '₽'))
        shtrixkod = str(row.get('Стикер', ''))
        artikul = str(row.get('Артикул продавца', ''))

        if narx.lower() == 'nan':
            narx_str = ""
        else:
            narx_str = f"{narx} {valyuta}"

        # --- КАШИДАНИ МАТНҲО ДАР PDF (ФОРМАТИ 58x40) ---
        
        # 1. Номи товар (Шрифти хурдтар, максимум 2 сатр)
        c.setFont(font_bold, 8)
        wrapped_name = textwrap.wrap(nomi_tovar, width=32) 
        y_text = height - 5 * mm
        for line in wrapped_name[:2]: 
            c.drawCentredString(width / 2.0, y_text, line)
            y_text -= 4 * mm

        # 2. Артикул
        c.setFont(font_regular, 7)
        c.drawCentredString(width / 2.0, height - 15 * mm, f"Арт: {artikul}")

        # 3. Нарх
        c.setFont(font_bold, 11)
        c.drawCentredString(width / 2.0, height - 21 * mm, narx_str)

        # 4. Санаи бастубанд (Дата упаковки)
        c.setFont(font_regular, 6)
        c.drawCentredString(width / 2.0, height - 27 * mm, f"Дата упаковки: {today_date}")

        # 5. Стикер (Штрихкод)
        c.setFont(font_regular, 8)
        c.drawCentredString(width / 2.0, height - 34 * mm, f"Стикер: {shtrixkod}")

        # Гузариш ба саҳифаи нав
        c.showPage()

    # 3. Сабти PDF
    c.save()
    pdf_bytes = buffer.getvalue()
    buffer.close()

    return Response(
        content=pdf_bytes, 
        media_type="application/pdf", 
        headers={"Content-Disposition": "attachment; filename=wb_labels_58x40.pdf"}
    )