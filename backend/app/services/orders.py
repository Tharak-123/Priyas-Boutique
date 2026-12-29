"""Pricing engine, stock reservations, idempotent checkout and the state machine.

Everything that mutates an order also appends an immutable ``order_events`` row
and pushes an SSE frame, so the tracking page advances without a refresh.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.models import (
    BESPOKE_SKU,
    DRAPE_CATEGORIES,
    ALL_STATUSES,
    Coupon,
    AppSetting,
    CommissionLedger,
    IdempotencyRecord,
    Order,
    OrderEvent,
    OrderItem,
    OrderStatus,
    Product,
    StockReservation,
    UtrRecord,
    WeavePart,
    can_move,
    utcnow,
)
from app.services import payments, signing
from app.services.sse import broadcaster


class DomainError(Exception):
    """Business-rule violation mapped to a 4xx by the router."""

    def __init__(self, message: str, code: int = 409, field: str = "") -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.field = field


# --------------------------------------------------------------------------- #
# Pricing
# --------------------------------------------------------------------------- #
def price_lines(db: Session, lines: list[dict[str, Any]], coupon_code: str = "") -> dict[str, Any]:
    """Compute subtotal / addons / GST / shipping / discount / total.

    Raises :class:`DomainError` for unknown SKUs or insufficient free stock.
    """
    if not lines:
        raise DomainError("Your bag is empty — add at least one piece before checkout.", 422)

    resolved: list[dict[str, Any]] = []
    subtotal = 0.0
    addons = 0.0

    for line in lines:
        product = db.get(Product, str(line["product_id"]))
        if product is None:
            raise DomainError(f"Unknown product: {line['product_id']}", 404, "product_id")
        qty = int(line.get("qty", 1))
        if qty < 1:
            raise DomainError("Quantity must be at least 1.", 422, "qty")
        if product.stock <= 0:
            raise DomainError(f"{product.name} is sold out.", 409, "stock")
        if product.available_stock < qty:
            raise DomainError(
                f"Only {product.available_stock} of {product.name} left — reduce the quantity.",
                409,
                "stock",
            )
        customization = dict(line.get("customization") or {})
        unit_price = product.price
        if product.id == BESPOKE_SKU:
            unit_price, _label = weave_line_price(db, customization.get("weave") or {}, qty)
        line_addons = 0.0
        if customization.get("fall_pico") and product.fall_pico_available:
            line_addons += settings.fall_pico_charge * qty
        subtotal += unit_price * qty
        addons += line_addons
        resolved.append(
            {
                "product_id": product.id,
                "name": product.name,
                "category": product.category,
                "size": line.get("size") or "Free",
                "qty": qty,
                "unit_price": unit_price,
                "image": (product.images[0] if product.images else ""),
                "customization": customization,
            }
        )

    applied_coupon = ""
    discount = 0.0
    if coupon_code:
        coupon = db.get(Coupon, coupon_code.upper())
        if coupon and coupon.active and subtotal >= coupon.min_order:
            applied_coupon = coupon.code
            discount = coupon.value if coupon.kind == "flat" else subtotal * coupon.value / 100.0
            discount = min(round(discount, 2), subtotal)

    taxable = max(0.0, subtotal + addons - discount)
    gst = round(taxable * settings.gst_rate, 2)
    shipping = 0.0 if taxable >= settings.free_shipping_above else settings.flat_shipping
    setting = db.get(AppSetting, "maintenance_fee_per_order")
    maintenance_fee = round(float(setting.value), 2) if setting else 12.0
    total = round(taxable + gst + shipping + maintenance_fee, 2)

    return {
        "lines": resolved,
        "subtotal": round(subtotal, 2),
        "addons": round(addons, 2),
        "gst": gst,
        "shipping": round(shipping, 2),
        "maintenance_fee": maintenance_fee,
        "discount": round(discount, 2),
        "total": total,
        "coupon_code": applied_coupon,
    }


def quote_weave(db: Session, body: str, border: str, pallu: str, qty: int = 1, fall_pico: bool = False) -> dict[str, Any]:
    """Sum the three loom layers server-side.

    The client only ever sends part *ids*. A hand-edited payload cannot change the
    price, and an unknown or inactive part is a hard 404 rather than a silent zero.
    """
    picked: dict[str, WeavePart] = {}
    for kind, part_id in (("body", body), ("border", border), ("pallu", pallu)):
        part = db.get(WeavePart, part_id)
        if part is None or not part.active:
            raise DomainError(f"Unknown {kind} weave part: {part_id}", 404, kind)
        if part.kind != kind:
            raise DomainError(f"{part_id} is a {part.kind}, not a {kind}", 422, kind)
        picked[kind] = part

    if len({body, border, pallu}) != 3:
        raise DomainError("Pick three different layers for body, border and pallu.", 422, "pallu")

    unit = round(sum(part.price for part in picked.values()), 2)
    addons = settings.fall_pico_charge * qty if fall_pico else 0.0
    line_total = unit * qty + addons
    return {
        "sku": BESPOKE_SKU,
        **{k: v for k, v in picked.items()},
        "unit_price": unit,
        "addons": round(addons, 2),
        "gst": round(line_total * settings.gst_rate, 2),
        "line_total": round(line_total, 2),
        "weight_gsm": sum(picked[k].weight_gsm for k in ("body", "border")) // 2 + picked["pallu"].weight_gsm // 3,
        "loom_days": max(picked[k].loom_days for k in ("body", "border", "pallu")),
        "label": f"{picked['body'].name} · {picked['border'].name} · {picked['pallu'].name}",
    }


def weave_line_price(db: Session, weave: dict[str, Any], qty: int) -> tuple[float, str]:
    """Price a bespoke line embedded in an order item."""
    body = str(weave.get("body", ""))
    border = str(weave.get("border", ""))
    pallu = str(weave.get("pallu", ""))
    if not (body and border and pallu):
        raise DomainError("A bespoke weave needs body, border and pallu.", 422, "weave")
    parts = [db.get(WeavePart, pid) for pid in (body, border, pallu)]
    if any(part is None or not part.active for part in parts):
        raise DomainError("One of the weave parts is no longer available.", 409, "weave")
    assert all(part is not None for part in parts)
    return round(sum(part.price for part in parts), 2), " · ".join(part.name for part in parts)



def validate_coupon(db: Session, code: str, subtotal: float) -> dict[str, Any]:
    coupon = db.get(Coupon, (code or "").strip().upper())
    if coupon is None or not coupon.active:
        raise DomainError(f"'{code}' is not a live offer.", 404, "code")
    if subtotal < coupon.min_order:
        raise DomainError(
            f"{coupon.code} needs a minimum order of ₹{coupon.min_order:,.0f}.",
            422,
            "subtotal",
        )
    discount = coupon.value if coupon.kind == "flat" else subtotal * coupon.value / 100.0
    return {
        "code": coupon.code,
        "discount": round(min(discount, subtotal), 2),
        "label": coupon.label,
        "kind": coupon.kind,
        "value": coupon.value,
        "min_order": coupon.min_order,
    }


# --------------------------------------------------------------------------- #
# Reservations (10-minute hold)
# --------------------------------------------------------------------------- #
def sweep_expired_reservations(db: Session) -> int:
    """Release every reservation past its TTL. Cheap enough to run per-request."""
    now = utcnow()
    stale = db.scalars(
        select(StockReservation).where(
            StockReservation.completed.is_(False),
            StockReservation.released.is_(False),
            StockReservation.expires_at < now,
        )
    ).all()
    for reservation in stale:
        reservation.released = True
        reservation.release_reason = "expired_10min_window"
    if stale:
        db.commit()
        for reservation in stale:
            broadcaster.publish(
                reservation.order_id or reservation.id,
                "reservation_expired",
                {"reservation_id": reservation.id, "released": True},
            )
    return len(stale)


def new_order_id() -> str:
    return f"PB{utcnow():%y%m%d}{signing.nonce(5)}"


def create_reservation(db: Session, lines: list[dict[str, Any]], coupon_code: str = "") -> tuple[StockReservation, dict[str, Any]]:
    sweep_expired_reservations(db)
    priced = price_lines(db, lines, coupon_code)

    reservation = StockReservation(
        id=f"RSV{signing.nonce(10)}",
        lines=priced["lines"],
        amount=priced["total"],
        expires_at=_expires_at(),
    )
    db.add(reservation)

    # Hard reserve: pull stock so a second shopper cannot take the same last piece.
    for line in priced["lines"]:
        product = db.get(Product, line["product_id"])
        assert product is not None
        if product.available_stock < line["qty"]:
            db.rollback()
            raise DomainError(f"{product.name} just sold out — please refresh the bag.", 409, "stock")
    db.flush()

    for line in priced["lines"]:
        product = db.get(Product, line["product_id"])
        assert product is not None
        product.stock = max(0, product.stock - line["qty"])

    db.commit()
    db.refresh(reservation)
    return reservation, priced


def _expires_at():
    from datetime import timedelta

    return utcnow() + timedelta(seconds=settings.reservation_ttl)


def release_reservation(db: Session, reservation: StockReservation, reason: str) -> None:
    if reservation.released or reservation.completed:
        return
    for line in (reservation.lines or []):
        product = db.get(Product, line["product_id"])
        if product is not None:
            product.stock = product.stock + int(line.get("qty", 0))
    reservation.released = True
    reservation.release_reason = reason
    db.commit()
    broadcaster.publish(
        reservation.order_id or reservation.id,
        "reservation_released",
        {"reservation_id": reservation.id, "reason": reason, "seconds_left": 0},
    )


def complete_reservation(db: Session, reservation: StockReservation, order_id: str, utr: str = "") -> None:
    reservation.completed = True
    reservation.order_id = order_id
    reservation.utr = utr
    db.commit()


# --------------------------------------------------------------------------- #
# Idempotent order creation
# --------------------------------------------------------------------------- #
def create_order(
    db: Session,
    *,
    customer: dict[str, Any],
    lines: list[dict[str, Any]],
    coupon_code: str = "",
    payment_method: str = "upi",
    reservation_id: str = "",
    utr: str = "",
    idempotency_key: str = "",
    simulate_payment: bool = False,
) -> tuple[Order, bool]:
    """Create (or replay) an order. Returns ``(order, replayed)``."""
    utr = payments.normalise_utr(utr)

    if idempotency_key:
        replay = db.get(IdempotencyRecord, idempotency_key)
        if replay is not None:
            order = db.get(Order, replay.order_id)
            if order is not None:
                return order, True, signing.sign_verify_token(order.id)

    reservation = db.get(StockReservation, reservation_id) if reservation_id else None
    if reservation is not None and reservation.expired and not reservation.released:
        release_reservation(db, reservation, "expired_10min_window")
        reservation = None

    if reservation is not None and reservation.active:
        priced = price_lines(db, lines, coupon_code)
    else:
        if reservation_id and reservation is None:
            raise DomainError(
                "Your 10-minute stock hold expired. Please re-reserve from the bag.",
                410,
                "reservation_id",
            )
        priced = price_lines(db, lines, coupon_code)

    if payment_method == "upi" and utr:
        existing = db.scalar(select(UtrRecord).where(UtrRecord.utr == utr))
        if existing is not None:
            raise DomainError(
                f"UTR {utr} was already used for order {existing.order_id}. Each payment "
                "reference can settle only one order.",
                409,
                "utr",
            )

    order_public_id = new_order_id()
    verify_token = signing.sign_verify_token(order_public_id)

    order = Order(
        id=order_public_id,
        short_code=payments.short_code(),
        customer_name=customer["name"],
        customer_phone=customer["phone"],
        customer_email=customer.get("email", ""),
        address=customer["address"],
        city=customer["city"],
        state=customer.get("state", "Andhra Pradesh"),
        pincode=customer["pincode"],
        notes=customer.get("notes", ""),
        subtotal=priced["subtotal"],
        addons=priced["addons"],
        gst=priced["gst"],
        shipping=priced["shipping"],
        discount=priced["discount"],
        maintenance_fee=priced["maintenance_fee"],
        total=priced["total"],
        status=OrderStatus.PLACED,
        payment_method=payment_method,
        payment_status="pending",
        utr=utr,
        txn_ref=f"UPI{signing.nonce(8)}",
        coupon_code=priced["coupon_code"],
        idempotency_key=idempotency_key,
        tracking_secret=signing.nonce(16).lower(),
        verify_token_issued_at=utcnow(),
        verify_token_hash=signing.token_fingerprint(verify_token),
    )

    for line in priced["lines"]:
        order.items.append(
            OrderItem(
                product_id=line["product_id"],
                name=line["name"],
                category=line["category"],
                size=line["size"],
                qty=line["qty"],
                unit_price=line["unit_price"],
                image=line["image"],
                customization=line["customization"],
            )
        )

    # Reserve stock when no explicit reservation was supplied.
    if reservation is None or not reservation.active:
        for line in priced["lines"]:
            product = db.get(Product, line["product_id"])
            assert product is not None
            product.stock = max(0, product.stock - line["qty"])
        reservation = StockReservation(
            id=f"RSV{signing.nonce(10)}",
            lines=priced["lines"],
            amount=priced["total"],
            expires_at=_expires_at(),
        )
        db.add(reservation)
        db.flush()

    _append_event(db, order, "", OrderStatus.PLACED, "customer", "Order placed from the boutique storefront")
    db.add(order)
    db.add(CommissionLedger(order=order, amount=priced["maintenance_fee"], payment_status="pending"))

    if utr:
        db.add(UtrRecord(utr=utr, order_id=order.id))
    if idempotency_key:
        db.add(
            IdempotencyRecord(
                key=idempotency_key,
                order_id=order.id,
                status_code=200,
                response_body={"order_id": order.id, "total": order.total},
            )
        )

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise DomainError("That UTR has already been recorded. Please use a different reference.", 409, "utr") from None

    reservation.order_id = order.id
    reservation.utr = utr
    if simulate_payment and payment_method == "upi":
        reservation.completed = True
    db.commit()
    db.refresh(order)

    if simulate_payment and payment_method == "upi":
        mark_paid(db, order, note="Demo mode — payment simulated at checkout")

    broadcaster.publish(
        order.id,
        "order_created",
        {"order_id": order.id, "status": order.status, "total": order.total, "utr": order.utr},
    )
    return order, False, verify_token


def peek_verify_token(order_public_id: str) -> str:
    """Mint a fresh single-use token (used by the owner console to re-send a link)."""
    return signing.sign_verify_token(order_public_id)


# --------------------------------------------------------------------------- #
# State transitions
# --------------------------------------------------------------------------- #
def _append_event(
    db: Session, order: Order, previous: str, new: str, actor: str, note: str
) -> OrderEvent:
    event = OrderEvent(
        order_id=order.id or previous, previous_status=previous, new_status=new, actor=actor, note=note
    )
    db.add(event)
    return event


def transition(
    db: Session,
    order: Order,
    new_status: str,
    *,
    actor: str = "admin",
    note: str = "",
    reason: str = "",
    courier: str = "",
) -> Order:
    if new_status not in ALL_STATUSES:
        raise DomainError(f"Unknown status '{new_status}'.", 422, "status")
    if not can_move(order.status, new_status):
        raise DomainError(
            f"Cannot move an order from {order.status} to {new_status}.", 409, "status"
        )

    previous = order.status
    order.status = new_status
    if courier:
        order.courier = courier
    _append_event(db, order, previous, new_status, actor, note or reason or f"Marked {new_status}")
    db.commit()
    db.refresh(order)

    broadcaster.publish(
        order.id,
        "order_status",
        {
            "order_id": order.id,
            "previous_status": previous,
            "status": new_status,
            "track_index": order.track_index,
            "note": note or reason,
            "courier": order.courier,
            "updated_at": order.updated_at.isoformat(),
        },
    )
    return order


def mark_paid(db: Session, order: Order, note: str = "") -> Order:
    order.payment_status = "verified"
    return transition(
        db, order, OrderStatus.PAYMENT_CONFIRMED, actor="admin", note=note or "UPI payment verified by the owner"
    )


def reject_payment(db: Session, order: Order, reason: str) -> Order:
    order.payment_status = "rejected"
    for item in order.items:
        product = db.get(Product, item.product_id)
        if product is not None:
            product.stock = product.stock + item.qty
    for reservation in db.scalars(
        select(StockReservation).where(StockReservation.order_id == order.id)
    ).all():
        reservation.released = True
        reservation.release_reason = "payment_rejected"
    return transition(
        db, order, OrderStatus.PAYMENT_REJECTED, actor="admin", note=reason or "UTR could not be verified"
    )


def attach_utr(db: Session, order: Order, utr: str) -> Order:
    utr = payments.normalise_utr(utr)
    clash = db.scalar(select(UtrRecord).where(UtrRecord.utr == utr, UtrRecord.order_id != order.id))
    if clash is not None:
        raise DomainError(f"UTR {utr} already belongs to order {clash.order_id}.", 409, "utr")
    order.utr = utr
    db.add(UtrRecord(utr=utr, order_id=order.id))
    _append_event(db, order, order.status, order.status, "customer", f"UTR {utr} submitted for verification")
    db.commit()
    db.refresh(order)
    broadcaster.publish(
        order.id, "utr_submitted", {"order_id": order.id, "utr": utr, "status": order.status}
    )
    return order


def stats(db: Session) -> dict[str, Any]:
    orders = db.scalars(select(Order).order_by(Order.created_at.desc())).all()
    live = [o for o in orders if o.status not in (OrderStatus.CANCELLED, OrderStatus.PAYMENT_REJECTED)]
    now = utcnow()

    by_category: dict[str, int] = {}
    for order in live:
        for item in order.items:
            by_category[item.category] = by_category.get(item.category, 0) + item.qty

    low_stock = [
        {"id": p.id, "name": p.name, "stock": p.stock, "category": p.category}
        for p in db.scalars(select(Product).order_by(Product.stock.asc()).limit(40)).all()
        if p.stock <= 4
    ]

    active_reservations = db.scalars(
        select(StockReservation).where(
            StockReservation.completed.is_(False),
            StockReservation.released.is_(False),
            StockReservation.expires_at > now,
        )
    ).all()

    return {
        "total_orders": len(orders),
        "revenue": round(sum(o.total for o in live), 2),
        "pending_verifications": sum(
            1 for o in orders if o.status == OrderStatus.PLACED and o.payment_method == "upi"
        ),
        "active_orders": sum(
            1
            for o in orders
            if o.status
            in (OrderStatus.PAYMENT_CONFIRMED, OrderStatus.PACKED, OrderStatus.OUT_FOR_DELIVERY)
        ),
        "active_reservations": len(active_reservations),
        "low_stock": low_stock,
        "units_by_category": [
            {"category": k, "units": v} for k, v in sorted(by_category.items(), key=lambda kv: -kv[1])
        ],
        "whatsapp_mode": "live" if settings.whatsapp_live_mode else "demo",
    }
