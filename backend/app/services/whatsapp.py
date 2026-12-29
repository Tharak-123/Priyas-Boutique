"""Dual WhatsApp engine: instant owner order alerts + customer delivery updates.

Two modes, switched by ``backend/.env``:

* **Live** — posts to the WhatsApp Business Cloud API with ``httpx.AsyncClient``
  when ``WHATSAPP_TOKEN`` and ``WHATSAPP_PHONE_NUMBER_ID`` are present.
* **Demo / fallback** — records the exact payload in ``notification_logs`` and
  returns a clickable ``https://wa.me/<phone>?text=<encoded>`` deep link, so the
  whole flow is demonstrable with zero third-party credentials.

Every message (live or demo) is persisted for the admin dashboard.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from urllib.parse import quote_plus

import httpx
from sqlalchemy.orm import Session

from app.config import settings
from app.models import NotificationLog, Order, OrderItem, OrderStatus

RUPEE = "Rs "


def _inr(value: float) -> str:
    return f"{RUPEE}{value:,.0f}"


def wa_link(phone: str, message: str) -> str:
    return f"https://wa.me/{phone}?text={quote_plus(message)}"


def _item_lines(items: list[OrderItem]) -> list[str]:
    lines: list[str] = []
    for item in items:
        flags: list[str] = []
        customization = item.customization or {}
        if customization.get("fall_pico"):
            flags.append("+ Fall & Pico")
        measurements = customization.get("measurements") or {}
        if any(measurements.values()):
            joined = ", ".join(
                f"{label[:1].upper()}{value:g}\""
                for label, value in (
                    ("bust", measurements.get("bust")),
                    ("waist", measurements.get("waist")),
                    ("hip", measurements.get("hip")),
                    ("length", measurements.get("length")),
                )
                if value
            )
            flags.append(f"+ Stitch {joined}")
        if customization.get("gift_wrap"):
            flags.append("+ Gift wrap")
        suffix = f"  ({'; '.join(flags)})" if flags else ""
        lines.append(f"• {item.name} · {item.size} × {item.qty} = {_inr(item.line_total)}{suffix}")
    return lines


# --------------------------------------------------------------------------- #
# Message templates
# --------------------------------------------------------------------------- #
def owner_alert_message(order: Order, verify_url: str, minutes: int) -> str:
    body = [
        "🔔 *NEW ORDER — PRIYA'S BOUTIQUE*",
        "━━━━━━━━━━━━━━━━━━",
        f"*Order:* {order.id}  (#{order.short_code})",
        f"*Placed:* {datetime.now(timezone.utc).strftime('%d %b %Y, %I:%M %p IST')}",
        "",
        "*👤 Customer*",
        f"{order.customer_name}",
        f"WhatsApp: +91 {order.customer_phone}",
        f"Deliver to: {order.address}, {order.city}, {order.state} — {order.pincode}",
        f"Showroom: {settings.store_address}",
        f"Studio line: {settings.store_phone} · {settings.store_hours}",
        "",
        "*🛍 Items*",
        *_item_lines(order.items),
        "",
        "*💰 Billing*",
        f"Subtotal {_inr(order.subtotal)}"
        + (f"  ·  Add-ons {_inr(order.addons)}" if order.addons else ""),
        f"GST {_inr(order.gst)}  ·  Shipping "
        + ("FREE" if order.shipping == 0 else _inr(order.shipping)),
        (f"Coupon {order.coupon_code} −{_inr(order.discount)}\n" if order.discount else ""),
        f"App maintenance {_inr(order.maintenance_fee)}",
        f"*AMOUNT EXPECTED: {_inr(order.total)}*",
        "",
        "*📲 Payment*",
        f"Method: {order.payment_method.upper()}",
        f"UPI UTR submitted: {order.utr or '— not yet captured —'}",
        "",
        "✅ *One-tap verification* (valid 24h, single use):",
        verify_url,
        "",
        f"⏱ Stock held for {minutes} minutes until the UTR is confirmed.",
    ]
    return "\n".join(line for line in body if line is not None)


def _track_link(order: Order) -> str:
    return f"{settings.frontend_base_url.rstrip('/')}/track/{order.id}"


def customer_message(order: Order, status: str, reason: str = "", courier: str = "") -> tuple[str, str]:
    """Return ``(template_name, whatsapp_body)`` for a fulfilment milestone."""
    first_name = order.customer_name.split(" ")[0]
    track = _track_link(order)
    items = "\n".join(_item_lines(order.items))

    if status == OrderStatus.PLACED:
        template = "order_placed"
        parts = [
            f"Namaste {first_name} 🙏",
            "",
            f"*{order.id}* is placed with Priya's Boutique.",
            "",
            items,
            "",
            f"App maintenance: {_inr(order.maintenance_fee)}",
            f"*Total payable:* {_inr(order.total)}",
            f"Payment: {order.payment_method.upper()}"
            + (f" · UTR {order.utr}" if order.utr else ""),
            "",
            "We verify every UPI payment by hand, so your confirmation will land here "
            "shortly — usually within a few minutes.",
            "",
            f"Track live: {track}",
            "",
            f"Dispatched from Priya's Boutique, {settings.store_address}",
        ]
    elif status == OrderStatus.PAYMENT_CONFIRMED:
        template = "payment_confirmed"
        parts = [
            f"✅ *Payment confirmed* — thank you, {first_name}!",
            "",
            f"Order {order.id} · {_inr(order.total)}",
            f"UTR received: {order.utr}" if order.utr else "",
            "",
            "Your pieces have moved to the stitching bench. Silk sarees are steamed, "
            "checked for zari pull and folded in muslin before dispatch.",
        ]
    elif status == OrderStatus.PACKED:
        template = "order_packed"
        parts = [
            "📦 *Packed & quality-checked!*",
            "",
            f"Order {order.id} is wrapped and ready for dispatch.",
            f"{_inr(order.total)} · {len(order.items)} piece(s)",
        ]
    elif status == OrderStatus.OUT_FOR_DELIVERY:
        template = "out_for_delivery"
        parts = [
            "🚚 *Out for delivery!*",
            "",
            f"Order {order.id} is on the way to {order.city} — {order.pincode}.",
            f"Courier / rider: {courier}" if courier else "",
            "Keep your phone handy for the OTP or signature.",
        ]
    elif status == OrderStatus.DELIVERED:
        template = "delivered"
        parts = [
            "🎉 *Delivered!*",
            "",
            f"Order {order.id} has arrived, {first_name}. We hope the drape feels as "
            "good as it looked on the loom.",
            "",
            "A moment to rate your piece? Reply *REVIEW* and tell us what you think — "
            "it genuinely helps a small studio like ours.",
            "",
            "— Priya",
        ]
    elif status == OrderStatus.PAYMENT_REJECTED:
        template = "payment_rejected"
        parts = [
            "⚠️ *Payment could not be verified*",
            "",
            f"Order {order.id}",
            f"Reason: {reason}" if reason else "",
            "",
            "Your reserved stock has been released. Please re-initiate the payment or "
            "message us and we'll sort it out.",
            "",
            track,
        ]
    else:  # CANCELLED
        template = "cancelled"
        parts = [
            f"Order {order.id} has been cancelled.",
            f"Reason: {reason}" if reason else "",
            "Any amount paid is refunded within 3 working days.",
        ]
    return template, "\n".join(part for part in parts if part)


def owner_followup_reject(order: Order, reason: str) -> str:
    return (
        f"Hi {order.customer_name.split(' ')[0]}, this is Priya's Boutique.\n"
        f"We couldn't verify UTR *{order.utr or 'N/A'}* for order {order.id}"
        + (f" ({reason})" if reason else "")
        + ". Could you share a screenshot or re-initiate payment? "
        f"Details: {_inr(order.total)} to {settings.merchant_upi_id}"
    )


# --------------------------------------------------------------------------- #
# Transport
# --------------------------------------------------------------------------- #
async def _post_cloud_api(phone: str, message: str) -> tuple[bool, str, str]:
    url = (
        f"https://graph.facebook.com/{settings.whatsapp_api_version}"
        f"/{settings.whatsapp_phone_number_id}/messages"
    )
    payload = {
        "messaging_product": "whatsapp",
        "to": phone,
        "type": "text",
        "text": {"preview_url": True, "body": message},
    }
    headers = {"Authorization": f"Bearer {settings.whatsapp_token}"}
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.post(url, json=payload, headers=headers)
        if response.status_code >= 400:
            return False, "", f"HTTP {response.status_code}: {response.text[:240]}"
        try:
            messages = response.json().get("messages", [])
            return True, str(messages[0].get("id", "")) if messages else "", ""
        except Exception:
            return True, "", ""
    except httpx.HTTPError as exc:  # pragma: no cover - network dependent
        return False, "", f"{type(exc).__name__}: {exc}"


def _log(
    db: Session,
    *,
    order_id: str,
    audience: str,
    template: str,
    to_number: str,
    message: str,
    mode: str,
    status: str,
    provider_message_id: str = "",
    error: str = "",
) -> NotificationLog:
    entry = NotificationLog(
        order_id=order_id,
        audience=audience,
        template=template,
        to_number=to_number,
        message=message,
        deep_link=wa_link(to_number, message),
        mode=mode,
        status=status,
        provider_message_id=provider_message_id,
        error=error,
    )
    db.add(entry)
    db.flush()
    return entry


async def send_owner_alert(
    db: Session, order: Order, verify_url: str, minutes: int | None = None
) -> NotificationLog:
    message = owner_alert_message(order, verify_url, minutes or settings.reservation_ttl // 60)
    phone = settings.owner_whatsapp_number
    if settings.whatsapp_live_mode:
        ok, provider_id, error = await _post_cloud_api(phone, message)
        return _log(
            db,
            order_id=order.id,
            audience="owner",
            template="owner_order_alert",
            to_number=phone,
            message=message,
            mode="live",
            status="sent" if ok else "failed",
            provider_message_id=provider_id,
            error=error,
        )
    return _log(
        db,
        order_id=order.id,
        audience="owner",
        template="owner_order_alert",
        to_number=phone,
        message=message,
        mode="demo",
        status="logged",
    )


async def send_customer_update(
    db: Session, order: Order, status: str, reason: str = "", courier: str = ""
) -> NotificationLog:
    template, message = customer_message(order, status, reason=reason, courier=courier)
    phone = order.customer_phone
    if settings.whatsapp_live_mode:
        ok, provider_id, error = await _post_cloud_api(phone, message)
        return _log(
            db,
            order_id=order.id,
            audience="customer",
            template=template,
            to_number=phone,
            message=message,
            mode="live",
            status="sent" if ok else "failed",
            provider_message_id=provider_id,
            error=error,
        )
    return _log(
        db,
        order_id=order.id,
        audience="customer",
        template=template,
        to_number=phone,
        message=message,
        mode="demo",
        status="logged",
    )


def fire_and_forget(coro) -> None:
    """Schedule a notification without blocking the API response.

    Falls back to a synchronous drain when no loop is running (Celery-less
    local dev, pytest), so notifications never get silently dropped.
    """
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        asyncio.run(coro)
        return
    loop.create_task(coro)
