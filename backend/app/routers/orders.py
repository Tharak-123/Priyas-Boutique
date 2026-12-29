"""Checkout, live SSE tracking and the mobile one-tap verification flow."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import (
    Order,
    OrderStatus,
    StockReservation,
    TRACK_FLOW,
    can_move,
    utcnow,
)
from app.schemas import (
    OrderCreated,
    OrderIn,
    OrderOut,
    TrackingOut,
    VerifyActionIn,
    VerifyActionOut,
    VerifyPreview,
)
from app.services import payments, signing, whatsapp
from app.services.sse import broadcaster, stream_events
from app.services.orders import (
    DomainError,
    attach_utr,
    create_order,
    release_reservation,
    sweep_expired_reservations,
)

router = APIRouter(tags=["orders"])


def _verify_url(order_id: str, token: str) -> str:
    return f"{settings.frontend_base_url.rstrip('/')}/#/verify/{order_id}?token={token}"


def _tracking_url(order_id: str) -> str:
    return f"{settings.frontend_base_url.rstrip('/')}/#/track/{order_id}"


def _get_order(db: Session, order_id: str) -> Order:
    order = db.get(Order, order_id.strip().upper())
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Order {order_id} not found")
    return order


# --------------------------------------------------------------------------- #
# Checkout
# --------------------------------------------------------------------------- #
@router.post("", response_model=OrderCreated, status_code=status.HTTP_201_CREATED)
async def checkout(
    payload: OrderIn,
    request: Request,
    db: Session = Depends(get_db),
    x_idempotency_key: str | None = Header(default=None, alias="X-Idempotency-Key"),
) -> OrderCreated:
    """Create an order. Replays safely when the same idempotency key returns."""
    key = (x_idempotency_key or "").strip()[:80]
    lines = [line.model_dump() for line in payload.lines]

    try:
        order, replayed, verify_token = create_order(
            db,
            customer=payload.customer.model_dump(),
            lines=lines,
            coupon_code=payload.coupon_code,
            payment_method=payload.payment_method,
            reservation_id=payload.reservation_id,
            utr=payload.utr,
            idempotency_key=key,
            simulate_payment=payload.simulate_payment,
        )
    except DomainError as exc:
        raise HTTPException(exc.code, exc.message) from exc

    if replayed:
        verify_token = signing.sign_verify_token(order.id)

    # Both message bodies are pure string builders, so we always compute them for
    # the response payload — but only *send* on first creation. A replayed
    # idempotency key (double-tapped submit on a slow network) must not queue a
    # second identical WhatsApp alert to the owner.
    owner_message = whatsapp.owner_alert_message(
        order, _verify_url(order.id, verify_token), settings.reservation_ttl // 60
    )
    template, customer_body = whatsapp.customer_message(order, OrderStatus.PLACED)

    if not replayed:
        try:
            await whatsapp.send_owner_alert(db, order, _verify_url(order.id, verify_token))
            await whatsapp.send_customer_update(db, order, OrderStatus.PLACED)
            db.commit()
        except Exception:  # pragma: no cover - notification failure must not fail checkout
            db.rollback()

    reservation = db.scalar(
        select(StockReservation).where(StockReservation.order_id == order.id)
    )

    return OrderCreated(
        order=OrderOut.model_validate(order),
        upi_link=payments.build_upi_link(order.total, order.id, f"Order {order.id}"),
        upi_amount=order.total,
        verification_code=order.short_code,
        verify_url=_verify_url(order.id, verify_token),
        tracking_url=_tracking_url(order.id),
        owner_whatsapp_url=whatsapp.wa_link(settings.owner_whatsapp_number, owner_message),
        customer_whatsapp_url=whatsapp.wa_link(order.customer_phone, customer_body),
        reservation_id=reservation.id if reservation else "",
        reservation_expires_at=reservation.expires_at if reservation else utcnow(),
        notification_mode="live" if settings.whatsapp_live_mode else "demo",
    )


@router.get("/{order_id}", response_model=OrderOut)
def read_order(order_id: str, db: Session = Depends(get_db)) -> OrderOut:
    sweep_expired_reservations(db)
    return OrderOut.model_validate(_get_order(db, order_id))


@router.get("/{order_id}/track", response_model=TrackingOut)
def track_order(order_id: str, db: Session = Depends(get_db)) -> TrackingOut:
    sweep_expired_reservations(db)
    order = _get_order(db, order_id)
    index = order.track_index
    steps = []
    for position, step in enumerate(TRACK_FLOW):
        if order.status in (OrderStatus.PAYMENT_REJECTED, OrderStatus.CANCELLED):
            state = "blocked" if position > max(index, 0) else "done"
        elif position < index:
            state = "done"
        elif position == index:
            # A terminal positive step (DELIVERED) reads as complete, not "in progress".
            state = "done" if order.status == OrderStatus.DELIVERED else "current"
        else:
            state = "upcoming"
        stamp = next(
            (e.created_at for e in reversed(order.events) if e.new_status == step), None
        )
        steps.append({"status": step, "state": state, "at": stamp})
    reservation = db.scalar(select(StockReservation).where(StockReservation.order_id == order.id))
    return TrackingOut(
        order_id=order.id,
        status=order.status,
        track_index=index,
        steps=steps,
        events=order.events,
        items=order.items,
        total=order.total,
        customer_name=order.customer_name,
        courier=order.courier,
        reservation=(
            {
                "reservation_id": reservation.id,
                "seconds_left": reservation.seconds_left,
                "expires_at": reservation.expires_at.isoformat(),
                "released": reservation.released,
                "completed": reservation.completed,
            }
            if reservation
            else None
        ),
    )


@router.post("/{order_id}/utr", response_model=OrderOut)
async def submit_utr(
    order_id: str,
    utr: str = Query(min_length=6, max_length=22),
    db: Session = Depends(get_db),
) -> OrderOut:
    order = _get_order(db, order_id)
    if order.payment_status == "verified":
        raise HTTPException(status.HTTP_409_CONFLICT, "This order is already verified.")
    try:
        order = attach_utr(db, order, utr)
    except DomainError as exc:
        raise HTTPException(exc.code, exc.message) from exc
    verify_token = signing.sign_verify_token(order.id)
    try:
        await_owner = whatsapp.owner_alert_message(
            order, _verify_url(order.id, verify_token), settings.reservation_ttl // 60
        )
        await whatsapp.send_owner_alert(db, order, _verify_url(order.id, verify_token))
        db.commit()
    except Exception:  # pragma: no cover
        db.rollback()
        await_owner = ""
    return OrderOut.model_validate(order)


# --------------------------------------------------------------------------- #
# Live SSE tracking
# --------------------------------------------------------------------------- #
@router.get("/{order_id}/stream")
async def order_stream(
    order_id: str,
    request: Request,
    db: Session = Depends(get_db),
    last_event_id: str | None = Header(default=None, alias="Last-Event-ID"),
) -> StreamingResponse:
    """Server-Sent Events feed. Pushes status, UTR and reservation frames instantly."""
    order = _get_order(db, order_id)
    queue = broadcaster.subscribe(order.id)

    snapshot = {
        "order_id": order.id,
        "status": order.status,
        "track_index": order.track_index,
        "payment_status": order.payment_status,
        "utr": order.utr,
        "events": [
            {
                "previous_status": event.previous_status,
                "new_status": event.new_status,
                "actor": event.actor,
                "note": event.note,
                "created_at": event.created_at.isoformat(),
            }
            for event in order.events
        ],
    }

    async def generator():
        import json

        yield f"event: snapshot\ndata: {json.dumps(snapshot, default=str)}\n\n"
        try:
            async for frame in stream_events(order.id, queue):
                if await request.is_disconnected():
                    break
                yield frame
        finally:
            broadcaster.unsubscribe(order.id, queue)

    return StreamingResponse(
        generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# --------------------------------------------------------------------------- #
# Mobile one-tap verification (opened by the owner from WhatsApp)
# --------------------------------------------------------------------------- #
def _guard_token(db: Session, order: Order, token: str) -> tuple[bool, str, datetime | None]:
    valid, reason, expires_epoch = signing.read_verify_token(order.id, token)
    if not valid:
        return False, reason, None
    expires_at = datetime.fromtimestamp(expires_epoch, tz=timezone.utc) if expires_epoch else None
    if order.verify_token_used_at is not None:
        return False, "This link has already been used — request a fresh one.", expires_at
    if order.verify_token_hash and order.verify_token_hash != signing.token_fingerprint(token):
        return False, "Token does not match the one issued for this order.", expires_at
    if order.status not in (OrderStatus.PLACED, OrderStatus.PAYMENT_REJECTED):
        return False, f"Order is already {order.status}; no verification pending.", expires_at
    return True, "", expires_at


@router.get("/{order_id}/verify-preview", response_model=VerifyPreview)
def verify_preview(order_id: str, token: str = Query(...), db: Session = Depends(get_db)) -> VerifyPreview:
    order = _get_order(db, order_id)
    valid, reason, expires_at = _guard_token(db, order, token)
    return VerifyPreview(
        order_id=order.id,
        token_valid=valid,
        reason=reason,
        expires_at=expires_at,
        already_used=order.verify_token_used_at is not None,
        customer_name=order.customer_name,
        customer_phone=order.customer_phone,
        city=order.city,
        pincode=order.pincode,
        amount_expected=order.total,
        utr=order.utr,
        items=order.items,
        order_status=order.status,
        payment_status=order.payment_status,
        owner_whatsapp_url=whatsapp.wa_link(
            order.customer_phone,
            f"Hi {order.customer_name.split(' ')[0]}, this is Priya's Boutique re: order {order.id}.",
        ),
    )


@router.post("/{order_id}/verify-action", response_model=VerifyActionOut)
async def verify_action(
    order_id: str,
    payload: VerifyActionIn,
    token: str = Query(...),
    db: Session = Depends(get_db),
) -> VerifyActionOut:
    order = _get_order(db, order_id)
    valid, reason, _ = _guard_token(db, order, token)
    if not valid:
        raise HTTPException(status.HTTP_403_FORBIDDEN, reason or "Verification link is not valid.")

    try:
        if payload.decision == "confirm":
            from app.services.orders import mark_paid

            if not can_move(order.status, OrderStatus.PAYMENT_CONFIRMED):
                raise DomainError(f"Cannot confirm a {order.status} order.", 409)
            order = mark_paid(db, order, note="One-tap UPI confirmation from owner phone")
            template_status = OrderStatus.PAYMENT_CONFIRMED
            message = "Payment confirmed — packing has started."
        else:
            from app.services.orders import reject_payment

            order = reject_payment(db, order, payload.reason or "UTR not traceable")
            template_status = OrderStatus.PAYMENT_REJECTED
            message = "Payment flagged. Reserved stock released."
    except DomainError as exc:
        raise HTTPException(exc.code, exc.message) from exc

    order.verify_token_used_at = utcnow()
    reservation = db.scalar(select(StockReservation).where(StockReservation.order_id == order.id))
    if reservation is not None and payload.decision == "confirm":
        reservation.completed = True
    elif reservation is not None:
        release_reservation(db, reservation, "payment_rejected")
    db.commit()
    db.refresh(order)

    await whatsapp.send_customer_update(db, order, template_status, reason=payload.reason)
    db.commit()

    broadcaster.publish(
        order.id,
        "verification",
        {
            "order_id": order.id,
            "decision": payload.decision,
            "status": order.status,
            "payment_status": order.payment_status,
            "used_at": order.verify_token_used_at.isoformat(),
        },
    )

    return VerifyActionOut(
        order_id=order.id,
        decision=payload.decision,
        order_status=order.status,
        payment_status=order.payment_status,
        message=message,
        customer_whatsapp_url=whatsapp.wa_link(
            order.customer_phone, whatsapp.customer_message(order, template_status)[1]
        ),
        events=order.events,
    )
