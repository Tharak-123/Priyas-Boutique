"""HMAC signing for one-tap verification tokens, JWT sessions and UPI checks."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time

from app.config import settings


def _key() -> bytes:
    return settings.verification_secret.encode("utf-8")


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _unb64url(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


# --------------------------------------------------------------------------- #
# One-tap verification tokens: <order_id>.<expiry>.<signature>
# --------------------------------------------------------------------------- #
def sign_verify_token(order_id: str, ttl_seconds: int | None = None) -> str:
    ttl = ttl_seconds or settings.verify_token_ttl
    expires_at = int(time.time()) + ttl
    payload = f"{order_id}:{expires_at}"
    signature = hmac.new(_key(), payload.encode("utf-8"), hashlib.sha256).hexdigest()[:32]
    return f"{_b64url(payload.encode('utf-8'))}.{signature}"


def read_verify_token(order_id: str, token: str) -> tuple[bool, str, int | None]:
    """Return ``(valid, reason, expires_at)``. Constant-time signature compare."""
    if not token or "." not in token:
        return False, "Token is missing or malformed", None
    body, _, signature = token.rpartition(".")
    try:
        payload = _unb64url(body).decode("utf-8")
    except Exception:
        return False, "Token could not be decoded", None

    order_part, _, expires_part = payload.partition(":")
    if order_part != order_id:
        return False, "Token was issued for a different order", None
    try:
        expires_at = int(expires_part)
    except ValueError:
        return False, "Token expiry is unreadable", None

    expected = hmac.new(_key(), payload.encode("utf-8"), hashlib.sha256).hexdigest()[:32]
    if not hmac.compare_digest(expected, signature):
        return False, "Token signature is invalid (tampered)", None
    if expires_at < int(time.time()):
        return False, "Token expired — request a fresh link from the owner console", expires_at
    return True, "", expires_at


def token_fingerprint(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


# --------------------------------------------------------------------------- #
# UPI payment verification signature
# --------------------------------------------------------------------------- #
def upi_payload(order_id: str, amount: float, utr: str) -> str:
    return f"{order_id}|{amount:.2f}|{utr.strip().upper()}|{settings.merchant_upi_id}"


def sign(order_id: str, amount: float, utr: str) -> str:
    return hmac.new(_key(), upi_payload(order_id, amount, utr).encode("utf-8"), hashlib.sha256).hexdigest()


def verify_signature(order_id: str, amount: float, utr: str, signature: str) -> bool:
    return hmac.compare_digest(sign(order_id, amount, utr), signature or "")


# --------------------------------------------------------------------------- #
# Compact admin JWT (HS256, no external dependency)
# --------------------------------------------------------------------------- #
def _jwt_key() -> bytes:
    return settings.jwt_secret.encode("utf-8")


def issue_jwt(subject: str, ttl_seconds: int | None = None) -> str:
    ttl = ttl_seconds or settings.jwt_ttl
    header = _b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    body = _b64url(
        json.dumps(
            {"sub": subject, "iat": int(time.time()), "exp": int(time.time()) + ttl},
            separators=(",", ":"),
        ).encode()
    )
    signing_input = f"{header}.{body}".encode("utf-8")
    signature = _b64url(hmac.new(_jwt_key(), signing_input, hashlib.sha256).digest())
    return f"{header}.{body}.{signature}"


def read_jwt(token: str) -> tuple[bool, str]:
    if not token:
        return False, ""
    parts = token.split(".")
    if len(parts) != 3:
        return False, ""
    header, body, signature = parts
    signing_input = f"{header}.{body}".encode("utf-8")
    expected = _b64url(hmac.new(_jwt_key(), signing_input, hashlib.sha256).digest())
    if not hmac.compare_digest(expected, signature):
        return False, ""
    try:
        claims = json.loads(_unb64url(body))
    except Exception:
        return False, ""
    if int(claims.get("exp", 0)) < int(time.time()):
        return False, ""
    return True, str(claims.get("sub", ""))


def check_admin_password(candidate: str) -> bool:
    return hmac.compare_digest(candidate or "", settings.admin_password)


def nonce(length: int = 12) -> str:
    return secrets.token_hex(length // 2 + 1)[:length].upper()
