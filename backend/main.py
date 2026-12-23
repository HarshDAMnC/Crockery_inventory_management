from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import dashboard, products, sales
from app.core.config import settings
from app.database.supabase import SupabaseError

app = FastAPI(
    title="Crockery Store Inventory API",
    version="1.0.0",
    description="Authenticated inventory and sales API. Stock-changing operations are transactional PostgreSQL RPCs.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "apikey", "Prefer"],
)

@app.exception_handler(SupabaseError)
async def supabase_error_handler(_: Request, exc: SupabaseError) -> JSONResponse:
    message = exc.message or "Database request failed"
    lowered = message.lower()
    if "insufficient stock" in lowered or "stock adjustment" in lowered:
        status = 409
    elif exc.code == "P0002":
        status = 404
    elif exc.status_code in (401, 403):
        status = exc.status_code
    elif exc.status_code == 400 or exc.code == "22023":
        status = 422
    else:
        status = 502 if exc.status_code >= 500 else 400
    return JSONResponse(status_code=status, content={"detail": message})

@app.get("/", tags=["health"])
async def root() -> dict[str, str]:
    return {"name": "Crockery Store Inventory API", "status": "ok", "docs": "/docs"}

@app.get("/health", tags=["health"])
async def health() -> dict[str, str]:
    return {"status": "healthy"}

app.include_router(products.router, prefix="/api")
app.include_router(sales.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
