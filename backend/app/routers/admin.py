"""Protected admin console: session, order pipeline, catalog CRUD, logs."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import AppSetting, CommissionLedger, NotificationLog, Order, OrderStatus, Product, StockReservation, TRACK_FLOW, utcnow
from app.schemas import (
    AdminLoginIn,
    AdminSessionOut,
    NotificationOut,
    OrderOut,
    ProductIn,
    ProductOut,
    ProductPatch,
    StatsOut,
    StatusIn,
    CommissionDashboardOut,
    CommissionSettlementIn,
    MaintenanceSettingsIn,
    MaintenanceSettingsOut,
)
from app.services import signing, whatsapp
from app.services.orders import DomainError, stats as compute_stats, transition
from app.services import catalog

router = APIRouter(tags=["admin"])


def require_admin(authorization: Annotated[str | None, Header(alias="Authorization")] = None) -> str:
    """Accepts ``Authorization: Bearer <jwt>`` (from /admin/login) or Basic auth."""
    if not authorization:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "Sign in with the studio password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    scheme, _, token = authorization.partition(" ")
    lowered = scheme.lower()
    if lowered == "bearer":
        ok, subject = signing.read_jwt(token)
        if ok and subject in {"owner", "developer_admin", "admin"}:
            return subject
    if lowered == "basic":
        import base64

        try:
            decoded = base64.b64decode(token).decode("utf-8")
        except Exception:
            decoded = ""
        user, _, password = decoded.partition(":")
        if user in {"admin", "owner", "developer_admin"} and signing.check_admin_password(password):
            return "owner" if user in {"admin", "owner"} else "developer_admin"
    raise HTTPException(
        status.HTTP_401_UNAUTHORIZED, "Invalid or expired admin session.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def require_maintenance_role(actor: str = Depends(require_admin)) -> str:
    if actor not in {"owner", "developer_admin", "admin"}:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Maintenance controls require owner or developer admin access.")
    return actor


@router.post("/login", response_model=AdminSessionOut)
def login(payload: AdminLoginIn) -> AdminSessionOut:
    valid = (
        payload.role == "owner" and signing.check_admin_password(payload.password)
    ) or (payload.role == "developer_admin" and payload.password == settings.developer_admin_password)
    if not valid:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong password.")
    return AdminSessionOut(
        token=signing.issue_jwt(payload.role),
        expires_in=settings.jwt_ttl,
        mode="live" if settings.whatsapp_live_mode else "demo",
        role=payload.role,
    )


def _maintenance_settings(db: Session) -> MaintenanceSettingsOut:
    fee = db.get(AppSetting, "maintenance_fee_per_order")
    mode = db.get(AppSetting, "maintenance_mode")
    return MaintenanceSettingsOut(
        maintenance_fee_per_order=float(fee.value) if fee else 12.0,
        maintenance_mode=(mode.value.lower() == "true") if mode else False,
    )


@router.get("/maintenance", response_model=CommissionDashboardOut)
def commission_dashboard(
    _actor: str = Depends(require_maintenance_role), db: Session = Depends(get_db)
) -> CommissionDashboardOut:
    ledger = db.scalars(select(CommissionLedger).order_by(CommissionLedger.created_at.desc())).all()
    return CommissionDashboardOut(
        total_orders=db.scalar(select(func.count(Order.id))) or 0,
        total_commission=round(sum(row.amount for row in ledger), 2),
        pending_dues=round(sum(row.amount for row in ledger if row.payment_status == "pending"), 2),
        settled_amount=round(sum(row.amount for row in ledger if row.payment_status == "settled"), 2),
        ledger=ledger,
        settings=_maintenance_settings(db),
    )


@router.patch("/maintenance/settings", response_model=MaintenanceSettingsOut)
def update_maintenance_settings(
    payload: MaintenanceSettingsIn,
    _actor: str = Depends(require_maintenance_role),
    db: Session = Depends(get_db),
) -> MaintenanceSettingsOut:
    if payload.maintenance_fee_per_order is not None:
        row = db.get(AppSetting, "maintenance_fee_per_order") or AppSetting(key="maintenance_fee_per_order", value="12")
        row.value = f"{payload.maintenance_fee_per_order:.2f}"
        db.add(row)
    if payload.maintenance_mode is not None:
        row = db.get(AppSetting, "maintenance_mode") or AppSetting(key="maintenance_mode", value="false")
        row.value = str(payload.maintenance_mode).lower()
        db.add(row)
    db.commit()
    return _maintenance_settings(db)


@router.patch("/maintenance/ledger/{ledger_id}/settle", response_model=CommissionDashboardOut)
def settle_commission(
    ledger_id: int,
    payload: CommissionSettlementIn,
    _actor: str = Depends(require_maintenance_role),
    db: Session = Depends(get_db),
) -> CommissionDashboardOut:
    row = db.get(CommissionLedger, ledger_id)
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Commission entry not found")
    row.payment_status = "settled"
    row.settlement_utr = payload.settlement_utr.strip().upper()
    row.settled_at = utcnow()
    db.commit()
    return commission_dashboard(_actor=_actor, db=db)


@router.get("/maintenance/ledger.csv")
def export_commission_csv(
    _actor: str = Depends(require_maintenance_role), db: Session = Depends(get_db)
) -> Response:
    import csv
    from io import StringIO
    output = StringIO()
    writer = csv.writer(output)
    writer.writerow(["id", "order_id", "amount", "payment_status", "settlement_utr", "created_at", "settled_at"])
    for row in db.scalars(select(CommissionLedger).order_by(CommissionLedger.created_at.desc())).all():
        writer.writerow([row.id, row.order_id, row.amount, row.payment_status, row.settlement_utr, row.created_at.isoformat(), row.settled_at.isoformat() if row.settled_at else ""])
    return Response(output.getvalue(), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=commission-ledger.csv"})


@router.get("/orders", response_model=list[OrderOut])
def list_orders(
    _actor: str = Depends(require_admin),
    db: Session = Depends(get_db),
    status_filter: str = Query(default="", alias="status"),
    limit: int = Query(default=60, ge=1, le=200),
) -> list[OrderOut]:
    stmt = select(Order).order_by(Order.created_at.desc()).limit(limit)
    if status_filter:
        stmt = stmt.where(Order.status == status_filter.upper())
    return [OrderOut.model_validate(o) for o in db.scalars(stmt).all()]


@router.patch("/orders/{order_id}/status", response_model=OrderOut)
async def set_status(
    order_id: str,
    payload: StatusIn,
    _actor: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> OrderOut:
    order = db.get(Order, order_id.upper())
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Order {order_id} not found")
    try:
        order = transition(
            db,
            order,
            payload.status.upper(),
            actor="admin",
            note=payload.note,
            courier=payload.courier,
        )
    except DomainError as exc:
        raise HTTPException(exc.code, exc.message) from exc

    # Every customer-facing milestone fires its own WhatsApp update.
    if payload.status.upper() in TRACK_FLOW[1:]:
        try:
            await whatsapp.send_customer_update(
                db, order, payload.status.upper(), reason=payload.note, courier=payload.courier
            )
            db.commit()
        except Exception:  # pragma: no cover
            db.rollback()
    return OrderOut.model_validate(order)


@router.post("/orders/{order_id}/resend-alert")
async def resend_alert(
    order_id: str,
    _actor: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    order = db.get(Order, order_id.upper())
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Order {order_id} not found")
    token = signing.sign_verify_token(order.id)
    verify_url = f"{settings.frontend_base_url.rstrip('/')}/#/verify/{order.id}?token={token}"
    # Re-issuing a link must re-bind the stored fingerprint, otherwise the guard
    # compares against the *original* token and rejects the fresh one. This also
    # invalidates any earlier copy of the link that may have been forwarded.
    if order.payment_status == "pending" and order.status in (
        OrderStatus.PLACED,
        OrderStatus.PAYMENT_REJECTED,
    ):
        order.verify_token_hash = signing.token_fingerprint(token)
        order.verify_token_issued_at = utcnow()
        order.verify_token_used_at = None
    db.commit()
    db.refresh(order)
    log = await whatsapp.send_owner_alert(db, order, verify_url)
    db.commit()
    return {
        "order_id": order.id,
        "deep_link": log.deep_link,
        "mode": log.mode,
        "status": log.status,
        "verify_url": verify_url,
    }


@router.get("/stats", response_model=StatsOut)
def dashboard(_actor: str = Depends(require_admin), db: Session = Depends(get_db)) -> StatsOut:
    from app.services.orders import sweep_expired_reservations

    sweep_expired_reservations(db)
    return StatsOut.model_validate(compute_stats(db))


@router.get("/reservations", response_model=list[dict])
def reservations(
    _actor: str = Depends(require_admin),
    db: Session = Depends(get_db),
    live_only: bool = True,
) -> list[dict]:
    stmt = select(StockReservation).order_by(StockReservation.created_at.desc()).limit(80)
    if live_only:
        stmt = stmt.where(
            StockReservation.completed.is_(False), StockReservation.released.is_(False)
        )
    return [
        {
            "reservation_id": r.id,
            "order_id": r.order_id,
            "amount": r.amount,
            "utr": r.utr,
            "seconds_left": r.seconds_left,
            "expires_at": r.expires_at.isoformat(),
            "released": r.released,
            "completed": r.completed,
            "release_reason": r.release_reason,
            "lines": r.lines,
        }
        for r in db.scalars(stmt).all()
    ]


@router.get("/notifications", response_model=list[NotificationOut])
def notifications(
    _actor: str = Depends(require_admin),
    db: Session = Depends(get_db),
    order_id: str = "",
    audience: str = "",
    limit: int = Query(default=80, ge=1, le=300),
) -> list[NotificationOut]:
    stmt = select(NotificationLog).order_by(NotificationLog.created_at.desc()).limit(limit)
    if order_id:
        stmt = stmt.where(NotificationLog.order_id == order_id.upper())
    if audience:
        stmt = stmt.where(NotificationLog.audience == audience.lower())
    return list(db.scalars(stmt).all())


# --------------------------------------------------------------------------- #
# Catalog CRUD
# --------------------------------------------------------------------------- #
@router.get("/products", response_model=list[ProductOut])
def admin_products(
    _actor: str = Depends(require_admin),
    db: Session = Depends(get_db),
    category: str = "",
) -> list[ProductOut]:
    stmt = select(Product).order_by(Product.category, Product.id)
    rows = db.scalars(stmt).all()
    return [
        ProductOut.model_validate(p) for p in rows if not category or p.category == category
    ]


@router.post("/products", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductIn,
    _actor: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ProductOut:
    data = payload.model_dump()
    data["variants"] = [v.model_dump() for v in payload.variants]
    product = catalog.upsert(db, data)
    return ProductOut.model_validate(product)


@router.patch("/products/{product_id}", response_model=ProductOut)
def patch_product(
    product_id: str,
    payload: ProductPatch,
    _actor: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ProductOut:
    product = catalog.get(db, product_id)
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Product {product_id} not found")
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    product = catalog.upsert(db, {**updates, "id": product_id})
    return ProductOut.model_validate(product)


@router.delete("/products/{product_id}")
def delete_product(
    product_id: str,
    _actor: str = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    if not catalog.remove(db, product_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Product {product_id} not found")
    return {"deleted": product_id, "ok": True}
