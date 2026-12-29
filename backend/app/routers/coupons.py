"""Coupon endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Coupon
from app.schemas import CouponIn, CouponOut
from app.services.orders import DomainError, validate_coupon

router = APIRouter(tags=["coupons"])


@router.get("", response_model=list[CouponOut])
def list_coupons(db: Session = Depends(get_db)) -> list[CouponOut]:
    rows = db.scalars(select(Coupon).where(Coupon.active.is_(True))).all()
    return [
        CouponOut(
            code=c.code,
            discount=0.0,
            label=c.label,
            kind=c.kind,
            value=c.value,
            min_order=c.min_order,
        )
        for c in rows
    ]


@router.post("/validate", response_model=CouponOut)
def check_coupon(payload: CouponIn, db: Session = Depends(get_db)) -> CouponOut:
    try:
        result = validate_coupon(db, payload.code, payload.subtotal)
    except DomainError as exc:
        from fastapi import HTTPException, status

        raise HTTPException(exc.code, exc.message) from None
    return CouponOut(**result)
