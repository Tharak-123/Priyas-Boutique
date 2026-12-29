"""UPI intent construction and payment reference helpers."""

from __future__ import annotations

import secrets
from urllib.parse import urlencode

from app.config import settings


def build_upi_link(amount: float, order_ref: str, note: str = "", payer: str = "") -> str:
    """NPCI-compliant ``upi://pay`` intent.

    ``pa`` payee VPA · ``pn`` payee name · ``am`` amount · ``cu`` currency
    ``tn`` transaction note · ``tr`` transaction reference.
    """
    # Do NOT pre-encode anything: urlencode() would escape the '%' a second time
    # and produce pn=Priya%27s%2520Boutique, which UPI apps render literally.
    # safe="@" keeps the VPA readable — several PSP parsers reject an
    # percent-encoded payee address.
    params = {
        "pa": settings.merchant_upi_id,
        "pn": settings.merchant_name,
        "am": f"{amount:.2f}",
        "cu": "INR",
        "tn": (note or f"Order {order_ref}")[:70],
        "tr": order_ref,
    }
    if payer:
        params["mc"] = payer
    return f"upi://pay?{urlencode(params, safe='@')}"


def verification_code() -> str:
    return f"{secrets.randbelow(900000) + 100000:06d}"


def short_code() -> str:
    return secrets.token_hex(3).upper()


def normalise_utr(value: str) -> str:
    return (value or "").strip().upper().replace(" ", "")
