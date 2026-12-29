"""Priya's Boutique — FastAPI application entry point.

Run locally::

    uvicorn app.main:app --reload   # http://localhost:8000/docs
"""

from __future__ import annotations

import asyncio
import time
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.config import settings
from app.database import db_backend, get_db, init_db
from app.models import AppSetting, Product, StockReservation, utcnow
from app.routers import (
    admin,
    coupons,
    editorial,
    orders as orders_router,
    products,
    reservations,
    weave,
)
from app.schemas import ErrorOut, HealthOut
from app.services.sse import broadcaster
from app.services.orders import sweep_expired_reservations

SWEEP_INTERVAL_SECONDS = 20


async def _reservation_sweeper() -> None:
    """Background release loop for expired 10-minute stock holds."""
    from app.database import SessionLocal

    while True:
        try:
            db = SessionLocal()
            try:
                released = sweep_expired_reservations(db)
                if released:
                    print(f"[sweeper] released {released} expired reservation(s)")
            finally:
                db.close()
        except asyncio.CancelledError:  # pragma: no cover
            raise
        except Exception as exc:  # pragma: no cover - keep the loop alive
            print(f"[sweeper] {exc}")
        await asyncio.sleep(SWEEP_INTERVAL_SECONDS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    broadcaster.bind_loop(asyncio.get_running_loop())
    sweep_task = asyncio.create_task(_reservation_sweeper())
    print(f"[startup] {settings.app_name} · {db_backend()} · whatsapp={settings.whatsapp_live_mode and 'live' or 'demo'}")
    try:
        yield
    finally:
        sweep_task.cancel()
        try:
            await sweep_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description=(
        "Catalog, coupon, reservation, checkout, live SSE tracking and admin APIs "
        "behind Priya's Boutique. Prices are INR; GST 5%; free shipping above ₹2,500."
    ),
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=r"https://.*github(st)?pages\.io|https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Last-Event-ID"],
)


@app.middleware("http")
async def timing_header(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    response.headers["X-Process-Time-Ms"] = f"{(time.perf_counter() - started) * 1000:.1f}"
    return response


# --------------------------------------------------------------------------- #
# Consistent error envelope
# --------------------------------------------------------------------------- #
@app.exception_handler(RequestValidationError)
async def on_validation(request: Request, exc: RequestValidationError) -> JSONResponse:
    first = (exc.errors() or [{}])[0]
    field = " · ".join(str(part) for part in first.get("loc", [])[1:]) or ""
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "error": "validation_failed",
            "detail": first.get("msg", "Invalid request"),
            "field": field.replace(".", "["),
        },
    )


@app.exception_handler(Exception)
async def on_unexpected(request: Request, exc: Exception) -> JSONResponse:  # pragma: no cover
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"error": "server_error", "detail": str(exc), "field": ""},
    )


# --------------------------------------------------------------------------- #
# Routing
# --------------------------------------------------------------------------- #
prefix = settings.api_prefix

app.include_router(products.router, prefix=prefix)
app.include_router(coupons.router, prefix=f"{prefix}/coupons")
app.include_router(reservations.router, prefix=f"{prefix}/reservations")
app.include_router(orders_router.router, prefix=f"{prefix}/orders")
app.include_router(admin.router, prefix=f"{prefix}/admin")
app.include_router(weave.router, prefix=f"{prefix}/weave")
app.include_router(editorial.router, prefix=f"{prefix}/editorial")


@app.get("/", include_in_schema=False)
def index() -> dict:
    return {
        "service": settings.app_name,
        "docs": "/docs",
        "health": "/health",
        "catalog": f"{prefix}/products",
        "version": "1.0.0",
    }


@app.get("/health", response_model=HealthOut, tags=["meta"])
@app.get("/healthz", response_model=HealthOut, tags=["meta"], include_in_schema=False)
def health(db: Session = Depends(get_db)) -> HealthOut:
    started = time.perf_counter()
    try:
        db.execute(text("SELECT 1"))
        database = "up"
    except Exception:  # pragma: no cover
        database = "down"
    return HealthOut(
        status="ok" if database == "up" else "degraded",
        app=settings.app_name,
        app_env=settings.app_env,
        database=database,
        db_backend=db_backend(),
        whatsapp_mode="live" if settings.whatsapp_live_mode else "demo",
        merchant_upi_id=settings.merchant_upi_id,
        version="1.0.0",
        server_time=utcnow(),
        latency_ms=round((time.perf_counter() - started) * 1000, 2),
    )


@app.get(f"{prefix}/config", tags=["meta"])
def public_config() -> dict:
    """Values the storefront needs at boot — safe to expose."""
    # Keep this endpoint dependency-free for the existing callers; the settings
    # table is read below through a short-lived session.
    from app.database import SessionLocal
    with SessionLocal() as session:
        fee_row = session.get(AppSetting, "maintenance_fee_per_order")
        mode_row = session.get(AppSetting, "maintenance_mode")
    return {
        "merchant_name": settings.merchant_name,
        "merchant_upi_id": settings.merchant_upi_id,
        "owner_whatsapp_number": settings.owner_whatsapp_number,
        "store_city": settings.store_city,
        "store_state": settings.store_state,
        "store_address": settings.store_address,
        "store_phone": settings.store_phone,
        "store_hours": settings.store_hours,
        "store_location_label": f"{settings.store_city}, {settings.store_state}",
        "gst_rate": settings.gst_rate,
        "free_shipping_above": settings.free_shipping_above,
        "flat_shipping": settings.flat_shipping,
        "fall_pico_charge": settings.fall_pico_charge,
        "maintenance_fee_per_order": float(fee_row.value) if fee_row else 12.0,
        "maintenance_mode": mode_row.value.lower() == "true" if mode_row else False,
        "reservation_ttl": settings.reservation_ttl,
        "categories": [
            "Sarees",
            "Lehengas",
            "Pattu Sarees",
            "Banaras Sarees",
            "Pattu Dresses",
        ],
        "whatsapp_mode": "live" if settings.whatsapp_live_mode else "demo",
    }


@app.get(f"{prefix}/meta", tags=["meta"])
def meta(db: Session = Depends(get_db)) -> dict:
    sweep_expired_reservations(db)
    return {
        "products": db.scalar(select(func.count(Product.id))) or 0,
        "live_reservations": db.scalar(
            select(func.count(StockReservation.id)).where(
                StockReservation.completed.is_(False),
                StockReservation.released.is_(False),
                StockReservation.expires_at > utcnow(),
            )
        )
        or 0,
        "subscribers": broadcaster.total(),
    }
