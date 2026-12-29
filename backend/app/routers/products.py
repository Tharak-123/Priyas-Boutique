"""Catalog endpoints: listing with facets, single SKU, taxonomy helpers."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import CATEGORIES, Product
from app.schemas import CategoryCount, ProductOut, ProductPage
from app.services import catalog

router = APIRouter(tags=["catalog"])


@router.get("/products", response_model=ProductPage)
def list_products(
    db: Session = Depends(get_db),
    category: list[str] | None = Query(default=None, alias="category"),
    fabric: list[str] | None = Query(default=None),
    color: list[str] | None = Query(default=None),
    occasion: list[str] | None = Query(default=None),
    search: str = "",
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    featured: bool = False,
    in_stock: bool = False,
    sort: str = Query(default="popular", pattern="^(popular|new|price-asc|price-desc|rating|discount)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=24, ge=1, le=100),
) -> ProductPage:
    rows, total = catalog.list_products(
        db,
        categories=category,
        fabrics=fabric,
        colors=color,
        occasions=occasion,
        search=search,
        min_price=min_price,
        max_price=max_price,
        featured_only=featured,
        in_stock_only=in_stock,
        sort=sort,
        page=page,
        limit=limit,
    )
    return ProductPage(
        items=[ProductOut.model_validate(p) for p in rows],
        total=total,
        page=page,
        limit=limit,
        facets=catalog.facets(db),
    )


@router.get("/products/{product_id}", response_model=ProductOut)
def get_product(product_id: str, db: Session = Depends(get_db)) -> ProductOut:
    product = catalog.get(db, product_id)
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Product {product_id} not found")
    return ProductOut.model_validate(product)


@router.get("/categories", response_model=list[CategoryCount])
def categories(db: Session = Depends(get_db)) -> list[CategoryCount]:
    summary = {row["category"]: row for row in catalog.category_summary(db)}
    return [
        CategoryCount(
            category=name,
            count=summary.get(name, {}).get("count", 0),
            from_price=summary.get(name, {}).get("from_price", 0),
            image=summary.get(name, {}).get("image", ""),
        )
        for name in CATEGORIES
    ]


@router.get("/facets")
def facets(db: Session = Depends(get_db)) -> dict:
    return catalog.facets(db)


@router.get("/featured", response_model=list[ProductOut])
def featured(db: Session = Depends(get_db), limit: int = Query(default=8, ge=1, le=24)) -> list[ProductOut]:
    rows = db.scalars(
        select(Product).where(Product.is_featured.is_(True)).order_by(Product.reviews.desc()).limit(limit)
    ).all()
    return [ProductOut.model_validate(p) for p in rows]
