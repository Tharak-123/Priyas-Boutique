"""Pydantic v2 request/response contracts for every endpoint."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CategoryName = Literal["Sarees", "Lehengas", "Pattu Sarees", "Banaras Sarees", "Pattu Dresses"]
PaymentMethod = Literal["upi", "cod"]


# --------------------------------------------------------------------------- #
# Catalog
# --------------------------------------------------------------------------- #
class Variant(BaseModel):
    name: str
    hex: str = "#6A0F2A"
    image: str = ""


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    category: CategoryName
    sub_category: str
    price: float
    mrp: float
    discount_pct: int
    fabric: str
    color_name: str
    color_hex: str
    variants: list[Variant]
    sizes: list[str]
    images: list[str]
    weave_macro_image: str
    occasion: str
    description: str
    care: str
    style_note: str
    tags: list[str]
    rating: float
    reviews: int
    stock: int
    available_stock: int
    includes_blouse_piece: bool
    fall_pico_available: bool
    custom_stitching_available: bool
    is_featured: bool
    is_new: bool


class ProductPage(BaseModel):
    items: list[ProductOut]
    total: int
    page: int
    limit: int
    facets: dict[str, Any] = Field(default_factory=dict)


class ProductIn(BaseModel):
    """Admin write payload — every field optional on update."""

    id: str | None = None
    name: str = Field(min_length=3, max_length=180)
    category: CategoryName
    sub_category: str = ""
    price: float = Field(gt=0)
    mrp: float = Field(gt=0)
    fabric: str = "Silk"
    color_name: str = "Deep Maroon"
    color_hex: str = "#6A0F2A"
    variants: list[Variant] = Field(default_factory=list)
    sizes: list[str] = Field(default_factory=lambda: ["Free"])
    images: list[str] = Field(default_factory=list)
    weave_macro_image: str = ""
    occasion: str = "Festive"
    description: str = ""
    care: str = "Dry clean only."
    style_note: str = ""
    tags: list[str] = Field(default_factory=list)
    rating: float = Field(default=4.6, ge=0, le=5)
    reviews: int = Field(default=0, ge=0)
    stock: int = Field(default=0, ge=0)
    includes_blouse_piece: bool = False
    fall_pico_available: bool = False
    custom_stitching_available: bool = False
    is_featured: bool = False
    is_new: bool = False

    @model_validator(mode="after")
    def _mrp_not_below_price(self) -> "ProductIn":
        if self.mrp < self.price:
            object.__setattr__(self, "mrp", self.price)
        return self


class ProductPatch(BaseModel):
    price: float | None = Field(default=None, gt=0)
    stock: int | None = Field(default=None, ge=0)
    is_featured: bool | None = None
    is_new: bool | None = None
    name: str | None = None
    description: str | None = None


class CategoryCount(BaseModel):
    category: str
    count: int
    from_price: float
    image: str


# --------------------------------------------------------------------------- #
# Cart / coupons
# --------------------------------------------------------------------------- #
class Measurements(BaseModel):
    bust: float | None = Field(default=None, gt=10, lt=80)
    waist: float | None = Field(default=None, gt=10, lt=80)
    hip: float | None = Field(default=None, gt=10, lt=80)
    length: float | None = Field(default=None, gt=10, lt=90)


class WeaveSelection(BaseModel):
    """Loom layer ids only.

    Deliberately no price field: totals are always recomputed from WeavePart rows,
    so a shopper cannot send ``"price": 1`` with a Kanchi Rani body and check out.
    """

    body: str = ""
    border: str = ""
    pallu: str = ""


class Customization(BaseModel):
    fall_pico: bool = False
    blouse_piece: bool = True
    measurements: Measurements | None = None
    stitching_notes: str = ""
    gift_wrap: bool = False
    weave: WeaveSelection | None = None


class CartLineIn(BaseModel):
    product_id: str
    size: str = "Free"
    qty: int = Field(default=1, ge=1, le=20)
    variant: str = ""
    customization: Customization = Field(default_factory=Customization)


class CouponIn(BaseModel):
    code: str
    subtotal: float = Field(ge=0)

    @field_validator("code")
    @classmethod
    def _norm(cls, value: str) -> str:
        return value.strip().upper()


class CouponOut(BaseModel):
    code: str
    discount: float
    label: str
    kind: str
    value: float
    min_order: float


# --------------------------------------------------------------------------- #
# Reservations
# --------------------------------------------------------------------------- #
class ReservationIn(BaseModel):
    lines: list[CartLineIn] = Field(min_length=1)
    coupon_code: str = ""
    hold_token: str = ""

    @field_validator("coupon_code")
    @classmethod
    def _norm(cls, value: str) -> str:
        return value.strip().upper()


class ReservationOut(BaseModel):
    reservation_id: str
    expires_at: datetime
    seconds_left: int
    subtotal: float
    addons: float
    gst: float
    shipping: float
    discount: float
    maintenance_fee: float
    total: float
    lines: list[dict[str, Any]]
    upi_link: str
    released: bool = False


# --------------------------------------------------------------------------- #
# Orders
# --------------------------------------------------------------------------- #
class CustomerIn(BaseModel):
    name: str = Field(min_length=3, max_length=120)
    phone: str = Field(min_length=10, max_length=15)
    email: str = ""
    address: str = Field(min_length=8, max_length=400)
    city: str = Field(min_length=2, max_length=90)
    state: str = Field(default="Andhra Pradesh", min_length=2, max_length=90)
    pincode: str = Field(pattern=r"^[1-9]\d{5}$")
    notes: str = ""

    @field_validator("phone")
    @classmethod
    def _digits(cls, value: str) -> str:
        digits = "".join(ch for ch in value if ch.isdigit())[-10:]
        if len(digits) != 10 or not digits[0] in "6789":
            raise ValueError("Enter a valid 10-digit Indian WhatsApp mobile number")
        return digits

    @field_validator("email")
    @classmethod
    def _email(cls, value: str) -> str:
        value = value.strip()
        if value and ("@" not in value or "." not in value.split("@")[-1]):
            raise ValueError("Enter a valid email address")
        return value


class OrderIn(BaseModel):
    customer: CustomerIn
    lines: list[CartLineIn] = Field(min_length=1)
    coupon_code: str = ""
    payment_method: PaymentMethod = "upi"
    reservation_id: str = ""
    utr: str = ""
    simulate_payment: bool = False

    @field_validator("coupon_code")
    @classmethod
    def _norm(cls, value: str) -> str:
        return value.strip().upper()

    @field_validator("utr")
    @classmethod
    def _utr(cls, value: str) -> str:
        value = value.strip().upper()
        if value and not (6 <= len(value) <= 22 and value.isalnum()):
            raise ValueError("UTR must be 6-22 letters/digits from your UPI app")
        return value


class OrderEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    previous_status: str
    new_status: str
    actor: str
    note: str
    created_at: datetime


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    product_id: str
    name: str
    category: str
    size: str
    qty: int
    unit_price: float
    line_total: float
    image: str
    customization: dict[str, Any]


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    short_code: str
    status: str
    track_index: int
    payment_method: str
    payment_status: str
    utr: str
    txn_ref: str
    courier: str
    coupon_code: str
    customer_name: str
    customer_phone: str
    customer_email: str
    address: str
    city: str
    state: str
    pincode: str
    notes: str
    subtotal: float
    addons: float
    gst: float
    shipping: float
    discount: float
    maintenance_fee: float
    total: float
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemOut]
    events: list[OrderEventOut]


class OrderCreated(BaseModel):
    order: OrderOut
    upi_link: str
    upi_amount: float
    verification_code: str
    verify_url: str
    tracking_url: str
    owner_whatsapp_url: str
    customer_whatsapp_url: str
    reservation_id: str
    reservation_expires_at: datetime
    notification_mode: str


class VerifyPreview(BaseModel):
    order_id: str
    token_valid: bool
    reason: str = ""
    expires_at: datetime | None = None
    already_used: bool = False
    single_use: bool = True
    customer_name: str = ""
    customer_phone: str = ""
    city: str = ""
    pincode: str = ""
    amount_expected: float = 0.0
    utr: str = ""
    items: list[OrderItemOut] = Field(default_factory=list)
    order_status: str = ""
    payment_status: str = "pending"
    owner_whatsapp_url: str = ""


class VerifyActionIn(BaseModel):
    decision: Literal["confirm", "reject"]
    reason: str = ""


class VerifyActionOut(BaseModel):
    order_id: str
    decision: str
    order_status: str
    payment_status: str
    message: str
    customer_whatsapp_url: str
    events: list[OrderEventOut]


class StatusIn(BaseModel):
    status: str
    note: str = ""
    courier: str = ""


class TrackingOut(BaseModel):
    order_id: str
    status: str
    track_index: int
    steps: list[dict[str, Any]]
    events: list[OrderEventOut]
    items: list[OrderItemOut]
    total: float
    customer_name: str
    courier: str
    reservation: dict[str, Any] | None = None


# --------------------------------------------------------------------------- #
# Admin
# --------------------------------------------------------------------------- #
class AdminLoginIn(BaseModel):
    password: str
    role: Literal["owner", "developer_admin"] = "owner"


class AdminSessionOut(BaseModel):
    token: str
    token_type: str = "bearer"
    expires_in: int
    mode: str
    role: Literal["owner", "developer_admin"] = "owner"


class CommissionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: str
    amount: float
    payment_status: Literal["pending", "settled"]
    settlement_utr: str
    created_at: datetime
    settled_at: datetime | None


class CommissionSettlementIn(BaseModel):
    settlement_utr: str = ""


class MaintenanceSettingsOut(BaseModel):
    maintenance_fee_per_order: float
    maintenance_mode: bool


class MaintenanceSettingsIn(BaseModel):
    maintenance_fee_per_order: float | None = Field(default=None, ge=0)
    maintenance_mode: bool | None = None


class CommissionDashboardOut(BaseModel):
    total_orders: int
    total_commission: float
    pending_dues: float
    settled_amount: float
    ledger: list[CommissionOut]
    settings: MaintenanceSettingsOut


class StatsOut(BaseModel):
    total_orders: int
    revenue: float
    pending_verifications: int
    active_orders: int
    active_reservations: int
    low_stock: list[dict[str, Any]]
    units_by_category: list[dict[str, Any]]
    whatsapp_mode: str


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: str
    audience: str
    template: str
    to_number: str
    message: str
    deep_link: str
    mode: str
    status: str
    created_at: datetime


# --------------------------------------------------------------------------- #
# Meta
# --------------------------------------------------------------------------- #
# --------------------------------------------------------------------------- #
# Handloom configurator + editorial campaign content
# --------------------------------------------------------------------------- #
class WeavePartOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    kind: Literal["body", "border", "pallu"]
    name: str
    fabric: str
    hex: str
    hex_secondary: str
    price: float
    weight_gsm: int
    loom_days: int
    image: str
    blurb: str


class WeaveQuoteIn(BaseModel):
    body: str
    border: str
    pallu: str
    fall_pico: bool = False
    qty: int = Field(default=1, ge=1, le=5)


class WeaveQuoteOut(BaseModel):
    sku: str
    body: WeavePartOut
    border: WeavePartOut
    pallu: WeavePartOut
    unit_price: float
    addons: float
    gst: float
    line_total: float
    weight_gsm: int
    loom_days: int
    label: str


class EditorialOut(BaseModel):
    store: dict
    hero: dict
    moods: list[dict]
    moods_tagline: str
    looks: list[dict]
    pick_a_silk: list[dict]
    rail: list[str]
    rack_filters: list[dict]
    rack_captions: dict
    muse_film: dict
    reels: list[dict]
    bridal: list[dict]
    weave: dict
    macros: dict


class HealthOut(BaseModel):
    status: str
    app: str
    app_env: str
    database: str
    db_backend: str
    whatsapp_mode: str
    merchant_upi_id: str
    version: str
    server_time: datetime
    latency_ms: float


class ErrorOut(BaseModel):
    error: str
    detail: str
    field: str = ""
