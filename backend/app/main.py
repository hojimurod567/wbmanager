from contextlib import asynccontextmanager
from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi import Depends
from app.api.settings import router as settings_router
from app.api.orders import router as orders_router
from app.api.stickers import router as stickers_router
from app.api.products import router as products_router
from app.api.excel_orders import router as excel_orders_router, generate_labels_from_upload
from app.api.warehouse import router as warehouse_router
from app.api.finance import router as finance_router
from app.api.supplies import router as supplies_router
from app.api.market_research import router as market_research_router
from app.api.advertising import router as advertising_router
from app.api.image_tools import router as image_tools_router
from app.api.auth import router as auth_router, current_user
from app.services.wb_client import close_shared_http_client


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await close_shared_http_client()

app = FastAPI(
    title="Wildberries Orders & Stickers Manager API",
    description="Backend API барои идораи заказҳо ва чопи этикеткаҳои Wildberries (FBS)",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS configuration to allow requests from React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(settings_router, dependencies=[Depends(current_user)])
app.include_router(auth_router)
for protected_router in (orders_router, stickers_router, products_router, excel_orders_router, warehouse_router, finance_router, supplies_router, market_research_router, advertising_router, image_tools_router):
    app.include_router(protected_router, dependencies=[Depends(current_user)])

@app.post("/generate-labels/", dependencies=[Depends(current_user)])
async def legacy_generate_labels(file: UploadFile = File(...)):
    return await generate_labels_from_upload(file=file)

@app.get("/")
async def root():
    return {
        "status": "online",
        "service": "Wildberries Orders & Stickers Manager",
        "version": "1.0.0",
        "docs": "/docs"
    }


@app.get("/api/health")
async def health():
    return {"status": "healthy"}


import os
from fastapi.staticfiles import StaticFiles

frontend_dist = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist"))
if os.path.exists(frontend_dist):
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")
