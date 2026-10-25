from fastapi import APIRouter, UploadFile, File
import pandas as pd
from sqlalchemy import create_engine
import os
import io

# 1. Сохтани Router
router = APIRouter(
    prefix="/excel",
    tags=["Excel Management"]
)

# 2. Пайваст ба базаи додаҳо
DATABASE_URL = "sqlite:///wildberries_orders.db"
engine = create_engine(DATABASE_URL)

@router.on_event("startup")
async def load_local_excel():
    """
    Ин функсия ҳангоми ба кор даромадани барнома файли Excel-ро мехонад.
    """
    file_name = "wb-gi-266694059 (1).xlsx"
    if os.path.exists(file_name):
        try:
            df = pd.read_excel(file_name)
            df.to_sql('orders', con=engine, if_exists='append', index=False)
            print(f"Маълумот аз файли {file_name} ба базаи SQLite муваффақона дохил шуд!")
        except Exception as e:
            print(f"Хатогӣ ҳангоми хондани файл: {e}")

@router.post("/upload/")
async def upload_excel(file: UploadFile = File(...)):
    """
    Бор кардани файли нави Excel тариқи API.
    """
    try:
        # We must 'await' the async read() method in FastAPI
        contents = await file.read() 
        
        # Истифодаи io.BytesIO барои дуруст хондани файл аз хотира
        df = pd.read_excel(io.BytesIO(contents))
        
        df.to_sql('orders', con=engine, if_exists='append', index=False)
        
        return {
            "status": "Муваффақият", 
            "message": f"{len(df)} сатр ба базаи SQLite дохил шуд."
        }
    except Exception as e:
        return {"status": "Хатогӣ", "message": str(e)}

@router.get("/orders/")
def get_orders(limit: int = 100, offset: int = 0):
    """
    Гирифтани маълумот аз базаи додаҳо.
    limit: миқдори сатрҳо барои баровардан (бо нобаёнӣ 100)
    offset: аз кадом сатр сар карда баровардан
    """
    try:
        # Дархост (SQL query) ба базаи додаҳо
        query = f"SELECT * FROM orders LIMIT {limit} OFFSET {offset}"
        
        # Хондани маълумот ба воситаи Pandas
        df = pd.read_sql(query, con=engine)
        
        # Табдил додани DataFrame ба рӯйхати луғатҳо (барои JSON)
        records = df.to_dict(orient="records")
        
        return {
            "status": "Муваффақият",
            "count": len(records),
            "data": records
        }
    except Exception as e:
        return {"status": "Хатогӣ", "message": str(e)}