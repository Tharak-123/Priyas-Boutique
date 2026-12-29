"""Catalog queries, facet counts and admin mutations."""

from __future__ import annotations

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import CATEGORIES, Product

SORTERS = {
    "popular": (Product.reviews.desc(), Product.rating.desc()),
    "new": (Product.is_new.desc(), Product.created_at.desc()),
    "price-asc": (Product.price.asc(),),
    "price-desc": (Product.price.desc(),),
    "rating": (Product.rating.desc(), Product.reviews.desc()),
    "discount": (Product.price.asc(),),
}


def list_products(
    db: Session,
    *,
    categories: list[str] | None = None,
    fabrics: list[str] | None = None,
    colors: list[str] | None = None,
    occasions: list[str] | None = None,
    search: str = "",
    min_price: float | None = None,
    max_price: float | None = None,
    featured_only: bool = False,
    in_stock_only: bool = False,
    sort: str = "popular",
    page: int = 1,
    limit: int = 24,
) -> tuple[list[Product], int]:
    stmt = select(Product)

    if categories:
        stmt = stmt.where(Product.category.in_(categories))
    if fabrics:
        stmt = stmt.where(Product.fabric.in_(fabrics))
    if colors:
        stmt = stmt.where(Product.color_name.in_(colors))
    if occasions:
        stmt = stmt.where(Product.occasion.in_(occasions))
    if featured_only:
        stmt = stmt.where(Product.is_featured.is_(True))
    if in_stock_only:
        stmt = stmt.where(Product.stock > 0)
    if min_price is not None:
        stmt = stmt.where(Product.price >= min_price)
    if max_price is not None:
        stmt = stmt.where(Product.price <= max_price)
    if search:
        needle = f"%{search.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Product.name).like(needle),
                func.lower(Product.sub_category).like(needle),
                func.lower(Product.fabric).like(needle),
                func.lower(Product.color_name).like(needle),
                func.lower(Product.occasion).like(needle),
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    page = max(1, page)
    limit = max(1, min(limit, 100))
    order_by = SORTERS.get(sort, SORTERS["popular"])
    rows = db.scalars(stmt.order_by(*order_by).offset((page - 1) * limit).limit(limit)).all()
    return list(rows), int(total)


def facets(db: Session) -> dict:
    """Facet values + counts used by the storefront filter rail."""
    fabrics = db.execute(
        select(Product.fabric, func.count(Product.id)).group_by(Product.fabric).order_by(Product.fabric)
    ).all()
    colors = db.execute(
        select(Product.color_name, Product.color_hex, func.count(Product.id))
        .group_by(Product.color_name, Product.color_hex)
        .order_by(Product.color_name)
    ).all()
    occasions = db.execute(
        select(Product.occasion, func.count(Product.id)).group_by(Product.occasion).order_by(Product.occasion)
    ).all()
    price_band = db.execute(select(func.min(Product.price), func.max(Product.price))).one()
    return {
        "categories": [
            {
                "name": category,
                "count": db.scalar(select(func.count(Product.id)).where(Product.category == category)) or 0,
            }
            for category in CATEGORIES
        ],
        "fabrics": [{"name": name, "count": count} for name, count in fabrics],
        "colors": [{"name": name, "hex": hex_value, "count": count} for name, hex_value, count in colors],
        "occasions": [{"name": name, "count": count} for name, count in occasions],
        "price": {"min": round(price_band[0] or 0), "max": round(price_band[1] or 0)},
    }


def category_summary(db: Session) -> list[dict]:
    rows = db.execute(
        select(Product.category, func.count(Product.id), func.min(Product.price))
        .group_by(Product.category)
        .order_by(Product.category)
    ).all()
    summary: list[dict] = []
    for category, count, from_price in rows:
        hero = db.scalars(
            select(Product).where(Product.category == category).order_by(Product.is_featured.desc()).limit(1)
        ).first()
        summary.append(
            {
                "category": category,
                "count": count,
                "from_price": round(from_price or 0),
                "image": (hero.images[0] if hero and hero.images else ""),
            }
        )
    return summary


def get(db: Session, product_id: str) -> Product | None:
    return db.get(Product, product_id)


def upsert(db: Session, payload: dict) -> Product:
    product_id = payload.pop("id", None) or ""
    product = db.get(Product, product_id) if product_id else None
    if product is None:
        product = Product(id=product_id or _next_id(db, payload.get("category", "GEN")))
        db.add(product)
    for key, value in payload.items():
        if hasattr(product, key):
            setattr(product, key, value)
    db.commit()
    db.refresh(product)
    return product


def _next_id(db: Session, category: str) -> str:
    prefix = {
        "Sarees": "PB-SAR",
        "Lehengas": "PB-LEH",
        "Pattu Sarees": "PB-PAT",
        "Banaras Sarees": "PB-BAN",
        "Pattu Dresses": "PB-PAV",
    }.get(category, "PB-GEN")
    existing = db.scalars(select(Product.id).where(Product.id.like(f"{prefix}%"))).all()
    used = {int(str(i).rsplit("-", 1)[-1]) for i in existing if str(i).rsplit("-", 1)[-1].isdigit()}
    counter = 1
    while counter in used:
        counter += 1
    return f"{prefix}-{counter:03d}"


def remove(db: Session, product_id: str) -> bool:
    product = db.get(Product, product_id)
    if product is None:
        return False
    db.delete(product)
    db.commit()
    return True
