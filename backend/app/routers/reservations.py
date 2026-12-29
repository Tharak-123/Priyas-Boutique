"""10-minute stock reservation endpoints shown on the UPI payment screen."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.schemas import ReservationIn, ReservationOut
from app.services import payments
from app.services.orders import DomainError, create_reservation, release_reservation, sweep_expired_reservations

router = APIRouter(tags=["reservations"])


def _as_out(reservation, priced: dict) -> ReservationOut:
    return ReservationOut(
        reservation_id=reservation.id,
        expires_at=reservation.expires_at,
        seconds_left=reservation.seconds_left,
        subtotal=priced["subtotal"],
        addons=priced["addons"],
        gst=priced["gst"],
        shipping=priced["shipping"],
        discount=priced["discount"],
        maintenance_fee=priced["maintenance_fee"],
        total=priced["total"],
        lines=priced["lines"],
        upi_link=payments.build_upi_link(
            priced["total"], reservation.id, f"Boutique hold {reservation.id}"
        ),
        released=reservation.released,
    )


@router.post("", response_model=ReservationOut, status_code=status.HTTP_201_CREATED)
def hold_stock(payload: ReservationIn, db: Session = Depends(get_db)) -> ReservationOut:
    """Reserve quantities inside a SQLite transaction for ``RESERVATION_TTL`` seconds."""
    try:
        lines = [line.model_dump() for line in payload.lines]
        reservation, priced = create_reservation(db, lines, payload.coupon_code)
    except DomainError as exc:
        raise HTTPException(exc.code, exc.message) from None
    return _as_out(reservation, priced)


@router.get("/{reservation_id}", response_model=ReservationOut)
def read_reservation(reservation_id: str, db: Session = Depends(get_db)) -> ReservationOut:
    from app.models import AppSetting, StockReservation

    sweep_expired_reservations(db)
    reservation = db.get(StockReservation, reservation_id)
    if reservation is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Reservation {reservation_id} not found")
    return ReservationOut(
        reservation_id=reservation.id,
        expires_at=reservation.expires_at,
        seconds_left=reservation.seconds_left,
        subtotal=sum(line["unit_price"] * line["qty"] for line in (reservation.lines or [])),
        addons=0.0,
        gst=round(reservation.amount * settings.gst_rate, 2),
        shipping=0.0,
        discount=0.0,
        maintenance_fee=float((db.get(AppSetting, "maintenance_fee_per_order") or AppSetting(key="maintenance_fee_per_order", value="12")).value),
        total=reservation.amount,
        lines=reservation.lines or [],
        upi_link=payments.build_upi_link(reservation.amount, reservation.id),
        released=reservation.released,
    )


@router.delete("/{reservation_id}", response_model=dict)
def drop_reservation(reservation_id: str, db: Session = Depends(get_db)) -> dict:
    from app.models import StockReservation

    reservation = db.get(StockReservation, reservation_id)
    if reservation is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Reservation {reservation_id} not found")
    release_reservation(db, reservation, "released_by_customer")
    return {"reservation_id": reservation_id, "released": True, "seconds_left": 0}
