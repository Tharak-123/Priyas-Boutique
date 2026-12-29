"""Bespoke handloom configurator: layer catalogue + live server-side quote."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import BESPOKE_SKU, WeavePart
from app.schemas import WeavePartOut, WeaveQuoteIn, WeaveQuoteOut
from app.services.orders import DomainError, quote_weave

router = APIRouter(tags=["handloom"])


@router.get("/parts", response_model=list[WeavePartOut])
def parts(kind: str = "", db: Session = Depends(get_db)) -> list[WeavePartOut]:
    stmt = select(WeavePart).where(WeavePart.active.is_(True))
    if kind:
        stmt = stmt.where(WeavePart.kind == kind.lower())
    rows = db.scalars(stmt.order_by(WeavePart.kind, WeavePart.sort_order)).all()
    return [WeavePartOut.model_validate(r) for r in rows]


@router.post("/quote", response_model=WeaveQuoteOut)
def quote(payload: WeaveQuoteIn, db: Session = Depends(get_db)) -> WeaveQuoteOut:
    """Price a body + border + pallu combination.

    Only part ids are trusted; every rupee is looked up from the database.
    """
    try:
        result = quote_weave(
            db,
            body=payload.body,
            border=payload.border,
            pallu=payload.pallu,
            qty=payload.qty,
            fall_pico=payload.fall_pico,
        )
    except DomainError as exc:
        raise HTTPException(exc.code, exc.message) from exc
    return WeaveQuoteOut.model_validate(result)


@router.get("/bespoke-sku")
def bespoke_sku(db: Session = Depends(get_db)) -> dict:
    from app.models import Product

    product = db.get(Product, BESPOKE_SKU)
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Bespoke SKU not seeded")
    return {"sku": BESPOKE_SKU, "name": product.name, "sizes": product.sizes}
