"""ORM models: catalog, orders, fulfilment audit, reservations and notifications."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    TypeDecorator,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UTCDateTime(TypeDecorator):
    """Portable UTC column.

    SQLite has no native timezone type, so naive/aware values would otherwise
    crash comparisons like ``expires_at < utcnow()``. We always bind naive UTC
    (which is what SQLite stores) and always hand back aware UTC.
    """

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value
        return value.astimezone(timezone.utc).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, dialect) -> datetime | None:
        if value is None:
            return None
        return value.replace(tzinfo=timezone.utc)


# --------------------------------------------------------------------------- #
# Status machine
# --------------------------------------------------------------------------- #
class OrderStatus:
    PLACED = "PLACED"
    PAYMENT_CONFIRMED = "PAYMENT_CONFIRMED"
    PACKED = "PACKED"
    OUT_FOR_DELIVERY = "OUT_FOR_DELIVERY"
    DELIVERED = "DELIVERED"
    PAYMENT_REJECTED = "PAYMENT_REJECTED"
    CANCELLED = "CANCELLED"


ALL_STATUSES = (
    OrderStatus.PLACED,
    OrderStatus.PAYMENT_CONFIRMED,
    OrderStatus.PACKED,
    OrderStatus.OUT_FOR_DELIVERY,
    OrderStatus.DELIVERED,
    OrderStatus.PAYMENT_REJECTED,
    OrderStatus.CANCELLED,
)

# Tracking stepper order (excludes terminal negatives).
TRACK_FLOW = (
    OrderStatus.PLACED,
    OrderStatus.PAYMENT_CONFIRMED,
    OrderStatus.PACKED,
    OrderStatus.OUT_FOR_DELIVERY,
    OrderStatus.DELIVERED,
)

TRANSITIONS: dict[str, tuple[str, ...]] = {
    OrderStatus.PLACED: (
        OrderStatus.PAYMENT_CONFIRMED,
        OrderStatus.PAYMENT_REJECTED,
        OrderStatus.CANCELLED,
    ),
    OrderStatus.PAYMENT_CONFIRMED: (
        OrderStatus.PACKED,
        OrderStatus.CANCELLED,
    ),
    OrderStatus.PACKED: (
        OrderStatus.OUT_FOR_DELIVERY,
        OrderStatus.CANCELLED,
    ),
    OrderStatus.OUT_FOR_DELIVERY: (OrderStatus.DELIVERED,),
    OrderStatus.DELIVERED: (),
    OrderStatus.PAYMENT_REJECTED: (OrderStatus.PLACED, OrderStatus.CANCELLED),
    OrderStatus.CANCELLED: (),
}


def can_move(current: str, new: str) -> bool:
    return new in TRANSITIONS.get(current, ())


# --------------------------------------------------------------------------- #
# Catalog
# --------------------------------------------------------------------------- #
CATEGORIES = ("Sarees", "Lehengas", "Pattu Sarees", "Banaras Sarees", "Pattu Dresses")
# Categories whose items ship with an unstitched blouse piece + optional fall & pico.
DRAPE_CATEGORIES = ("Sarees", "Pattu Sarees", "Banaras Sarees")
TAILOR_CATEGORIES = ("Lehengas", "Pattu Dresses")


class Product(Base):
    __tablename__ = "products"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(180), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    sub_category: Mapped[str] = mapped_column(String(80), default="")
    price: Mapped[float] = mapped_column(Float, nullable=False)
    mrp: Mapped[float] = mapped_column(Float, nullable=False)
    fabric: Mapped[str] = mapped_column(String(140), nullable=False)
    color_name: Mapped[str] = mapped_column(String(80), nullable=False)
    color_hex: Mapped[str] = mapped_column(String(9), default="#6A0F2A")
    variants: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    sizes: Mapped[list[str]] = mapped_column(JSON, default=list)
    images: Mapped[list[str]] = mapped_column(JSON, default=list)
    weave_macro_image: Mapped[str] = mapped_column(Text, default="")
    occasion: Mapped[str] = mapped_column(String(90), default="Festive")
    description: Mapped[str] = mapped_column(Text, default="")
    care: Mapped[str] = mapped_column(Text, default="Dry clean only.")
    style_note: Mapped[str] = mapped_column(Text, default="")
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    rating: Mapped[float] = mapped_column(Float, default=4.6)
    reviews: Mapped[int] = mapped_column(Integer, default=0)
    stock: Mapped[int] = mapped_column(Integer, default=0)
    includes_blouse_piece: Mapped[bool] = mapped_column(Boolean, default=False)
    fall_pico_available: Mapped[bool] = mapped_column(Boolean, default=False)
    custom_stitching_available: Mapped[bool] = mapped_column(Boolean, default=False)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    is_new: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    order_items: Mapped[list[OrderItem]] = relationship(back_populates="product")

    @property
    def discount_pct(self) -> int:
        if self.mrp <= 0 or self.mrp <= self.price:
            return 0
        return max(0, min(100, round((self.mrp - self.price) / self.mrp * 100)))

    @property
    def available_stock(self) -> int:
        """Sellable quantity.

        ``stock`` is decremented when a 10-minute hold is taken and restored
        when the hold expires or is released, so this column already represents
        *free* stock rather than warehouse stock on hand.
        """
        return max(0, self.stock)

    @property
    def low_stock(self) -> bool:
        return self.stock <= 4


class Coupon(Base):
    __tablename__ = "coupons"

    code: Mapped[str] = mapped_column(String(32), primary_key=True)
    kind: Mapped[str] = mapped_column(String(8), nullable=False)  # flat | pct
    value: Mapped[float] = mapped_column(Float, nullable=False)
    min_order: Mapped[float] = mapped_column(Float, default=0.0)
    label: Mapped[str] = mapped_column(String(200), default="")
    active: Mapped[bool] = mapped_column(Boolean, default=True)


# --------------------------------------------------------------------------- #
# Orders
# --------------------------------------------------------------------------- #
class Order(Base):
    __tablename__ = "orders"

    id: Mapped[str] = mapped_column(String(24), primary_key=True)
    short_code: Mapped[str] = mapped_column(String(10), unique=True, index=True)

    customer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(20), nullable=False)
    customer_email: Mapped[str] = mapped_column(String(160), default="")
    address: Mapped[str] = mapped_column(Text, nullable=False)
    city: Mapped[str] = mapped_column(String(90), nullable=False)
    state: Mapped[str] = mapped_column(String(90), default="Andhra Pradesh")
    pincode: Mapped[str] = mapped_column(String(6), nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="")

    subtotal: Mapped[float] = mapped_column(Float, default=0.0)
    addons: Mapped[float] = mapped_column(Float, default=0.0)
    gst: Mapped[float] = mapped_column(Float, default=0.0)
    shipping: Mapped[float] = mapped_column(Float, default=0.0)
    discount: Mapped[float] = mapped_column(Float, default=0.0)
    maintenance_fee: Mapped[float] = mapped_column(Float, default=12.0)
    total: Mapped[float] = mapped_column(Float, default=0.0)

    status: Mapped[str] = mapped_column(String(28), default=OrderStatus.PLACED, index=True)
    payment_method: Mapped[str] = mapped_column(String(8), default="upi")
    payment_status: Mapped[str] = mapped_column(String(12), default="pending")  # pending|verified|rejected
    utr: Mapped[str] = mapped_column(String(24), default="", index=True)
    txn_ref: Mapped[str] = mapped_column(String(40), default="")
    courier: Mapped[str] = mapped_column(String(80), default="")

    coupon_code: Mapped[str] = mapped_column(String(32), default="")
    idempotency_key: Mapped[str] = mapped_column(String(80), default="", index=True)

    verify_token_hash: Mapped[str] = mapped_column(String(80), default="")
    verify_token_issued_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    verify_token_used_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    tracking_secret: Mapped[str] = mapped_column(String(32), default="")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, default=utcnow, onupdate=utcnow
    )

    items: Mapped[list[OrderItem]] = relationship(
        back_populates="order", cascade="all, delete-orphan", lazy="selectin"
    )
    events: Mapped[list[OrderEvent]] = relationship(
        back_populates="order",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="OrderEvent.created_at",
    )
    commission: Mapped[CommissionLedger | None] = relationship(
        back_populates="order", uselist=False, cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("ix_orders_status_created", "status", "created_at"),
    )

    def can_transition(self, new_status: str) -> bool:
        return can_move(self.status, new_status)

    @property
    def track_index(self) -> int:
        try:
            return TRACK_FLOW.index(self.status)
        except ValueError:
            return -1

    def verify_link(self, base_url: str, ttl_seconds: int) -> str:
        from app.services.signing import sign_verify_token

        token = sign_verify_token(self.id, ttl_seconds)
        return f"{base_url.rstrip('/')}/verify/{self.id}?token={token}"

    def seconds_since(self) -> int:
        return int((utcnow() - self.created_at).total_seconds())


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"))

    name: Mapped[str] = mapped_column(String(180), nullable=False)
    category: Mapped[str] = mapped_column(String(40), default="")
    size: Mapped[str] = mapped_column(String(16), default="Free")
    qty: Mapped[int] = mapped_column(Integer, default=1)
    unit_price: Mapped[float] = mapped_column(Float, default=0.0)
    image: Mapped[str] = mapped_column(Text, default="")
    customization: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)

    order: Mapped[Order] = relationship(back_populates="items")
    product: Mapped[Product] = relationship(back_populates="order_items")

    @property
    def line_total(self) -> float:
        return round(self.unit_price * self.qty, 2)


class OrderEvent(Base):
    """Immutable fulfilment audit log."""

    __tablename__ = "order_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    previous_status: Mapped[str] = mapped_column(String(28), default="")
    new_status: Mapped[str] = mapped_column(String(28), nullable=False)
    actor: Mapped[str] = mapped_column(String(24), default="system")  # system|customer|admin|whatsapp
    note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    order: Mapped[Order] = relationship(back_populates="events")


class AppSetting(Base):
    """Small, editable runtime settings kept in the application database."""

    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[str] = mapped_column(String(240), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)


class CommissionLedger(Base):
    """One maintenance commission record per order."""

    __tablename__ = "commission_ledger"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), unique=True, index=True)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    payment_status: Mapped[str] = mapped_column(String(12), default="pending", index=True)
    settlement_utr: Mapped[str] = mapped_column(String(40), default="")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    settled_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    order: Mapped[Order] = relationship(back_populates="commission")


# --------------------------------------------------------------------------- #
# Stock reservations (10-minute hold while the shopper pays)
# --------------------------------------------------------------------------- #
class StockReservation(Base):
    __tablename__ = "stock_reservations"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    order_id: Mapped[str] = mapped_column(String(24), default="", index=True)
    lines: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    amount: Mapped[float] = mapped_column(Float, default=0.0)
    utr: Mapped[str] = mapped_column(String(24), default="")
    completed: Mapped[bool] = mapped_column(Boolean, default=False)
    released: Mapped[bool] = mapped_column(Boolean, default=False)
    release_reason: Mapped[str] = mapped_column(String(60), default="")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)

    @property
    def expired(self) -> bool:
        return self.expires_at <= utcnow()

    @property
    def active(self) -> bool:
        """Held stock is only live before completion, release *or* expiry."""
        return not self.completed and not self.released and not self.expired

    @property
    def seconds_left(self) -> int:
        delta = (self.expires_at - utcnow()).total_seconds()
        return int(delta) if delta > 0 else 0


# --------------------------------------------------------------------------- #
# Idempotency + notifications
# --------------------------------------------------------------------------- #
class IdempotencyRecord(Base):
    __tablename__ = "idempotency_keys"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    order_id: Mapped[str] = mapped_column(String(24), default="")
    response_body: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    status_code: Mapped[int] = mapped_column(Integer, default=200)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class NotificationLog(Base):
    """Every WhatsApp payload — live-sent or demo-logged — is recorded here."""

    __tablename__ = "notification_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str] = mapped_column(String(24), default="", index=True)
    audience: Mapped[str] = mapped_column(String(12), default="owner")  # owner|customer
    template: Mapped[str] = mapped_column(String(60), default="")
    to_number: Mapped[str] = mapped_column(String(24), default="")
    message: Mapped[str] = mapped_column(Text, default="")
    deep_link: Mapped[str] = mapped_column(Text, default="")
    mode: Mapped[str] = mapped_column(String(8), default="demo")  # live|demo
    status: Mapped[str] = mapped_column(String(12), default="logged")  # logged|sent|failed
    provider_message_id: Mapped[str] = mapped_column(String(80), default="")
    error: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class UtrRecord(Base):
    """Guarantees a UPI reference number can only settle one order."""

    __tablename__ = "utr_records"
    __table_args__ = (UniqueConstraint("utr", name="uq_utr_unique"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    utr: Mapped[str] = mapped_column(String(24), nullable=False, unique=True, index=True)
    order_id: Mapped[str] = mapped_column(String(24), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


def ttl(seconds: int) -> datetime:
    return utcnow() + timedelta(seconds=seconds)

class WeavePart(Base):
    """A single layer of the bespoke handloom configurator.

    Three kinds compose a saree: ``body`` + ``border`` + ``pallu``. Prices are
    summed server-side at quote and checkout time — never trusted from the
    client — so a tampered payload cannot buy a Kanchi Rani body for the price
    of a cotton base.
    """

    __tablename__ = "weave_parts"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    kind: Mapped[str] = mapped_column(String(12), nullable=False, index=True)  # body|border|pallu
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    fabric: Mapped[str] = mapped_column(String(140), default="")
    hex: Mapped[str] = mapped_column(String(9), default="#6B0F1A")
    hex_secondary: Mapped[str] = mapped_column(String(9), default="#D4AF37")
    price: Mapped[float] = mapped_column(Float, default=0.0)
    weight_gsm: Mapped[int] = mapped_column(Integer, default=420)
    loom_days: Mapped[int] = mapped_column(Integer, default=7)
    image: Mapped[str] = mapped_column(Text, default="")
    blurb: Mapped[str] = mapped_column(String(300), default="")
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    KINDS = ("body", "border", "pallu")


BESPOKE_SKU = "PB-WOV-001"
