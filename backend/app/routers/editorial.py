"""Read-only editorial campaign content powering the ten homepage sections."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.content import editorial_payload
from app.database import get_db
from app.schemas import EditorialOut, ProductOut
from app.services import catalog

router = APIRouter(tags=["editorial"])


@router.get("", response_model=EditorialOut)
def editorial() -> EditorialOut:
    """Moods, styled looks, reels, bridal slides, rail order and hero silks."""
    return EditorialOut.model_validate(editorial_payload())


@router.get("/products", response_model=dict)
def editorial_products(db: Session = Depends(get_db)) -> dict:
    """Resolve every product id referenced by the campaign into real rows.

    One round-trip so the storefront can render rails, reels, arches and the
    bridal stage without N+1 fetches, and so a renamed SKU degrades to the
    remaining pieces instead of a broken card.
    """
    payload = editorial_payload()
    wanted: set[str] = set()
    wanted.update(payload["rail"])
    wanted.update(item["product_id"] for item in payload["reels"])
    wanted.update(item["product_id"] for item in payload["bridal"])
    wanted.update(item["product_id"] for item in payload["moods"])
    for look in payload["looks"]:
        wanted.add(look["hero_product_id"])
        if look.get("blouse_product_id"):
            wanted.add(look["blouse_product_id"])
    for entry in payload["pick_a_silk"]:
        wanted.add(entry["product_id"])
    for group in payload["rack_filters"]:
        wanted.update(group["product_ids"])

    rows = {p.id: p for p in catalog.list_products(db, limit=100)[0]}
    resolved = {pid: rows[pid] for pid in wanted if pid in rows}
    return {
        "products": [ProductOut.model_validate(p).model_dump() for p in resolved.values()],
        "missing": sorted(wanted - set(resolved)),
        "rack_counts": {
            group["key"]: sum(1 for pid in group["product_ids"] if pid in rows)
            for group in payload["rack_filters"]
        },
    }
