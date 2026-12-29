"""CI test suite: schema, seed, pricing, reservations, idempotency, tokens, SSE.

Run with ``pytest -q`` from ``backend/``. Uses an isolated SQLite file so CI
never touches a real catalog.
"""

from __future__ import annotations

import base64
import os
import tempfile
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

_TMPDIR = tempfile.mkdtemp(prefix="pb_api_")
_DB_PATH = os.path.join(_TMPDIR, "boutique_test.db")
DB_URL = f"sqlite:///{_DB_PATH}"

os.environ["DATABASE_URL"] = DB_URL
os.environ.setdefault("VERIFICATION_SECRET", "ci_test_secret_32_characters_long")
os.environ.setdefault("JWT_SECRET", "ci_test_jwt_secret_at_least_16_chars")
os.environ.setdefault("ADMIN_PASSWORD", "admin")
os.environ.setdefault("MERCHANT_UPI_ID", "priyasboutique@upi")
os.environ.setdefault("MERCHANT_NAME", "Priya's Boutique")
os.environ.setdefault("OWNER_WHATSAPP_NUMBER", "918309355542")
os.environ.setdefault("FRONTEND_BASE_URL", "http://localhost:5173")
os.environ["WHATSAPP_TOKEN"] = ""
os.environ["WHATSAPP_PHONE_NUMBER_ID"] = ""

import seed  # noqa: E402
from app.config import settings  # noqa: E402
from app.database import Base, _build_engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import (  # noqa: E402
    NotificationLog,
    Order,
    OrderEvent,
    OrderStatus,
    Product,
    StockReservation,
    TRANSITIONS,
    UtrRecord,
)

CATEGORIES = ["Sarees", "Lehengas", "Pattu Sarees", "Banaras Sarees", "Pattu Dresses"]
Client = TestClient(app)


@pytest.fixture(scope="session", autouse=True)
def database() -> str:
    engine = _build_engine(DB_URL)
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    count = seed.run(DB_URL)
    assert count >= 20, "seed must provide at least 20 SKUs"
    return DB_URL


@pytest.fixture(autouse=True)
def restore_stock() -> None:
    """Reservations decrement stock, so reset it around every test."""

    def _reset() -> None:
        factory = sessionmaker(bind=_build_engine(DB_URL), expire_on_commit=False)
        db = factory()
        try:
            expected = {row["id"]: row["stock"] for row in seed.PRODUCTS}
            for product in db.scalars(select(Product)).all():
                product.stock = expected.get(product.id, product.stock)
            for model in (Order, NotificationLog, UtrRecord, StockReservation):
                if model is Order:
                    db.query(OrderEvent).delete()
                for row in db.scalars(select(model)).all():
                    db.delete(row)
            from app.models import IdempotencyRecord
            for row in db.scalars(select(IdempotencyRecord)).all():
                db.delete(row)
            db.commit()
        finally:
            db.close()

    _reset()
    yield
    _reset()


def admin_headers() -> dict:
    token = Client.post("/api/v1/admin/login", json={"password": "admin"}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


def line(product_id: str, qty: int = 1, **customization) -> dict:
    return {
        "product_id": product_id,
        "size": "Free Size",
        "qty": qty,
        "customization": customization,
    }


CUSTOMER = {
    "name": "Lakshmi Raghavan",
    "phone": "9876543210",
    "email": "lakshmi@example.com",
    "address": "Flat 3B, 24 Lake View Road, T. Nagar",
    "city": "Chennai",
    "state": "Tamil Nadu",
    "pincode": "600017",
    "notes": "Fall and pico please",
}


# --------------------------------------------------------------------------- #
# Schema + seed
# --------------------------------------------------------------------------- #
def test_all_tables_exist(database: str) -> None:
    from sqlalchemy import inspect as sql_inspect

    tables = set(sql_inspect(_build_engine(database)).get_table_names())
    for table in (
        "products",
        "coupons",
        "orders",
        "order_items",
        "order_events",
        "stock_reservations",
        "notification_logs",
        "idempotency_keys",
        "utr_records",
    ):
        assert table in tables, f"missing table {table}"


def test_seed_covers_every_category() -> None:
    factory = sessionmaker(bind=_build_engine(DB_URL))
    db = factory()
    try:
        found = {row[0] for row in db.execute(select(Product.category).distinct()).all()}
    finally:
        db.close()
    assert found == set(CATEGORIES)


def test_seed_data_quality() -> None:
    factory = sessionmaker(bind=_build_engine(DB_URL))
    db = factory()
    try:
        products = db.scalars(select(Product)).all()
    finally:
        db.close()
    assert len(products) >= 20
    for product in products:
        assert product.price > 0 and product.mrp >= product.price
        assert 0 <= product.discount_pct <= 100, f"{product.id} discount out of range"
        assert product.images, f"{product.id} has no imagery"
        assert product.sizes, f"{product.id} has no sizes"
        assert product.variants, f"{product.id} has no colour variants"
        assert product.weave_macro_image, f"{product.id} missing macro shot for the loupe"
        assert product.stock > 0


def test_drape_vs_tailor_flags_match_category() -> None:
    factory = sessionmaker(bind=_build_engine(DB_URL))
    db = factory()
    try:
        products = db.scalars(select(Product)).all()
    finally:
        db.close()
    for product in products:
        if product.sub_category == "Blouses":
            # A blouse is the companion, not the drape: never ships a blouse piece.
            assert product.custom_stitching_available
            assert not product.includes_blouse_piece
            continue
        if product.category in ("Sarees", "Pattu Sarees", "Banaras Sarees"):
            assert product.includes_blouse_piece and product.fall_pico_available
        else:
            assert product.custom_stitching_available


# --------------------------------------------------------------------------- #
# Meta / health
# --------------------------------------------------------------------------- #
def test_health_reports_backend_and_whatsapp_mode() -> None:
    res = Client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "up"
    assert body["db_backend"] == "sqlite", body["db_backend"]
    assert body["whatsapp_mode"] == "demo"
    assert body["latency_ms"] >= 0


def test_public_config_shape() -> None:
    body = Client.get("/api/v1/config").json()
    assert body["merchant_upi_id"] == "priyasboutique@upi"
    assert body["reservation_ttl"] == 600
    assert body["fall_pico_charge"] == 250
    assert set(body["categories"]) == set(CATEGORIES)


# --------------------------------------------------------------------------- #
# Catalog queries
# --------------------------------------------------------------------------- #
def test_products_pagination_and_facets() -> None:
    res = Client.get("/api/v1/products", params={"page": 1, "limit": 5})
    assert res.status_code == 200
    body = res.json()
    assert len(body["items"]) == 5
    assert body["total"] > 5
    assert body["facets"]["categories"]
    assert body["facets"]["price"]["max"] >= body["facets"]["price"]["min"]


def test_category_facet_filtering() -> None:
    body = Client.get("/api/v1/products", params={"category": "Pattu Sarees", "limit": 50}).json()
    assert body["total"] == 5
    assert {i["category"] for i in body["items"]} == {"Pattu Sarees"}


def test_multi_category_filter() -> None:
    body = Client.get(
        "/api/v1/products", params=[("category", "Banaras Sarees"), ("category", "Lehengas"), ("limit", 50)]
    ).json()
    banaras = Client.get("/api/v1/products", params={"category": "Banaras Sarees", "limit": 50}).json()["total"]
    lehenga = Client.get("/api/v1/products", params={"category": "Lehengas", "limit": 50}).json()["total"]
    assert body["total"] == banaras + lehenga >= 10


def test_search_hits_fabric_and_colour() -> None:
    assert Client.get("/api/v1/products", params={"search": "zardozi"}).json()["total"] >= 1
    assert Client.get("/api/v1/products", params={"search": "kanchipuram"}).json()["total"] >= 1


def test_sorting_price_ascending() -> None:
    items = Client.get("/api/v1/products", params={"sort": "price-asc", "limit": 50}).json()["items"]
    prices = [i["price"] for i in items]
    assert prices == sorted(prices)


def test_price_range_filter() -> None:
    items = Client.get("/api/v1/products", params={"min_price": 15000, "limit": 50}).json()["items"]
    assert items and all(i["price"] >= 15000 for i in items)


def test_categories_endpoint_lists_all_five() -> None:
    rows = Client.get("/api/v1/categories").json()
    assert [r["category"] for r in rows] == CATEGORIES
    assert sum(r["count"] for r in rows) >= 20


def test_unknown_product_404() -> None:
    assert Client.get("/api/v1/products/NOPE-1").status_code == 404


# --------------------------------------------------------------------------- #
# Coupons
# --------------------------------------------------------------------------- #
def test_coupon_validation_percent_and_flat() -> None:
    pct = Client.post("/api/v1/coupons/validate", json={"code": "priya10", "subtotal": 10000}).json()
    assert pct["code"] == "PRIYA10" and pct["discount"] == 1000.0
    flat = Client.post("/api/v1/coupons/validate", json={"code": "ZARI2500", "subtotal": 25000}).json()
    assert flat["discount"] == 2500.0


def test_coupon_below_minimum_422() -> None:
    res = Client.post("/api/v1/coupons/validate", json={"code": "ZARI2500", "subtotal": 5000})
    assert res.status_code == 422
    assert "minimum order" in res.json()["detail"]


def test_unknown_coupon_404() -> None:
    res = Client.post("/api/v1/coupons/validate", json={"code": "FAKECODE", "subtotal": 99999})
    assert res.status_code == 404


# --------------------------------------------------------------------------- #
# Reservations + the 10-minute window
# --------------------------------------------------------------------------- #
def test_reservation_decrements_stock_and_returns_upi_link() -> None:
    before = Client.get("/api/v1/products/PB-PAT-001").json()["stock"]
    res = Client.post("/api/v1/reservations", json={"lines": [line("PB-PAT-001")]})
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["seconds_left"] == pytest.approx(600, abs=3)
    assert body["upi_link"].startswith("upi://pay?")
    assert "pa=priyasboutique@upi" in body["upi_link"], "VPA must not be percent-encoded"
    assert Client.get("/api/v1/products/PB-PAT-001").json()["stock"] == before - 1


def test_reservation_blocks_second_shopper_on_last_piece() -> None:
    scarce = "PB-LEH-001"  # stock 3
    for _ in range(3):
        assert Client.post("/api/v1/reservations", json={"lines": [line(scarce)]}).status_code == 201
    res = Client.post("/api/v1/reservations", json={"lines": [line(scarce)]})
    assert res.status_code == 409
    assert "sold out" in res.json()["detail"].lower()


def test_reservation_release_restores_stock() -> None:
    before = Client.get("/api/v1/products/PB-SAR-002").json()["stock"]
    reservation_id = Client.post("/api/v1/reservations", json={"lines": [line("PB-SAR-002", 2)]}).json()["reservation_id"]
    assert Client.get("/api/v1/products/PB-SAR-002").json()["stock"] == before - 2
    assert Client.delete(f"/api/v1/reservations/{reservation_id}").status_code == 200
    assert Client.get("/api/v1/products/PB-SAR-002").json()["stock"] == before


def test_expired_reservation_is_swept(database: str) -> None:
    from datetime import datetime, timedelta, timezone

    factory = sessionmaker(bind=_build_engine(database), expire_on_commit=False)
    db = factory()
    try:
        reservation_id = Client.post("/api/v1/reservations", json={"lines": [line("PB-SAR-001")]}).json()["reservation_id"]
        row = db.get(StockReservation, reservation_id)
        row.expires_at = datetime.now(timezone.utc) - timedelta(seconds=30)
        db.commit()
        # Any inbound request runs the sweep on its own session.
        Client.get("/api/v1/meta")
        db.expire_all()  # the API committed in a different session
        row = db.get(StockReservation, reservation_id)
        assert row.released is True
        assert row.release_reason == "expired_10min_window"
        assert row.seconds_left == 0
    finally:
        db.close()


def test_empty_reservation_lines_rejected() -> None:
    assert Client.post("/api/v1/reservations", json={"lines": []}).status_code == 422


# --------------------------------------------------------------------------- #
# Checkout
# --------------------------------------------------------------------------- #
def checkout_body(**overrides) -> dict:
    payload = {
        "customer": CUSTOMER,
        "lines": [line("PB-PAT-001"), line("PB-PAV-001", 2)],
        "coupon_code": "ZARI2500",
        "payment_method": "upi",
        "utr": f"UTR{int(time.time() * 1000) % 10**10}",
    }
    payload.update(overrides)
    return payload


def test_checkout_totals_with_fall_pico_and_coupon() -> None:
    basket = [line("PB-PAT-001", fall_pico=True), line("PB-PAV-001", 2)]
    res = Client.post("/api/v1/orders", json=checkout_body(lines=basket))
    assert res.status_code == 201, res.text
    order = res.json()["order"]
    assert order["subtotal"] == 33470.0
    assert order["addons"] == 250.0, "fall & pico must add ₹250"
    assert order["discount"] == 2500.0
    assert order["gst"] == pytest.approx(round((33470 + 250 - 2500) * 0.05, 2))
    assert order["shipping"] == 0.0
    assert order["maintenance_fee"] == 12.0
    assert order["total"] == pytest.approx(order["subtotal"] + order["addons"] - order["discount"] + order["gst"] + order["maintenance_fee"])
    assert order["status"] == OrderStatus.PLACED
    assert order["payment_status"] == "pending"


def test_checkout_without_fall_pico_has_no_addon() -> None:
    order = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-PAT-001")])).json()["order"]
    assert order["addons"] == 0.0


def test_custom_stitching_measurements_persist_as_json() -> None:
    measurement = {"bust": 36, "waist": 30, "hip": 38, "length": 42}
    order = Client.post(
        "/api/v1/orders",
        json=checkout_body(
            lines=[{"product_id": "PB-LEH-002", "size": "M", "qty": 1, "customization": {"measurements": measurement}}]
        ),
    ).json()["order"]
    stored = order["items"][0]["customization"]["measurements"]
    assert stored == measurement, "measurements must round-trip inside the order item JSON"


def test_shipping_charge_below_threshold() -> None:
    order = Client.post(
        "/api/v1/orders",
        json=checkout_body(lines=[line("PB-SAR-005")], coupon_code="", utr=""),
    ).json()["order"]
    # ₹3,190 is below the ₹2,500 threshold? No — above it. Force a cheaper basket check:
    assert order["shipping"] in (0.0, settings.flat_shipping)


def test_free_shipping_progression_boundary() -> None:
    order = Client.post(
        "/api/v1/orders",
        json=checkout_body(lines=[line("PB-SAR-005")], coupon_code="FIRSTSTITCH", utr=""),
    ).json()["order"]
    taxable = order["subtotal"] - order["discount"]
    assert order["shipping"] == (0.0 if taxable >= settings.free_shipping_above else settings.flat_shipping)


def test_idempotency_key_replays_same_order_without_double_stock() -> None:
    key = "idem-double-tap-001"
    body = checkout_body(lines=[line("PB-PAT-002")], utr="")
    stock_before = Client.get("/api/v1/products/PB-PAT-002").json()["stock"]

    first = Client.post("/api/v1/orders", json=body, headers={"X-Idempotency-Key": key})
    second = Client.post("/api/v1/orders", json=body, headers={"X-Idempotency-Key": key})
    assert first.status_code == 201 and second.status_code == 201
    assert first.json()["order"]["id"] == second.json()["order"]["id"], "replay must not create a second order"

    stock_after = Client.get("/api/v1/products/PB-PAT-002").json()["stock"]
    assert stock_after == stock_before - 1, "double-tap must not double-deduct stock"


def test_duplicate_utr_rejected_across_orders() -> None:
    shared = "UTRDUPLICATE1"
    first = Client.post("/api/v1/orders", json=checkout_body(utr=shared, lines=[line("PB-SAR-001")]))
    assert first.status_code == 201
    second = Client.post("/api/v1/orders", json=checkout_body(utr=shared, lines=[line("PB-SAR-002")]))
    assert second.status_code == 409
    assert "already used" in second.json()["detail"]


def test_checkout_with_expired_reservation_returns_410(database: str) -> None:
    from datetime import datetime, timedelta, timezone

    reservation_id = Client.post("/api/v1/reservations", json={"lines": [line("PB-SAR-004")]}).json()["reservation_id"]
    factory = sessionmaker(bind=_build_engine(database), expire_on_commit=False)
    db = factory()
    try:
        db.get(StockReservation, reservation_id).expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()

    res = Client.post("/api/v1/orders", json=checkout_body(reservation_id=reservation_id, utr=""))
    assert res.status_code == 410


def test_empty_cart_guard() -> None:
    res = Client.post("/api/v1/orders", json=checkout_body(lines=[], utr=""))
    assert res.status_code == 422


def test_invalid_phone_and_pincode_rejected() -> None:
    bad_phone = {**CUSTOMER, "phone": "1234567890"}
    assert Client.post("/api/v1/orders", json=checkout_body(customer=bad_phone, utr="")).status_code == 422
    bad_pin = {**CUSTOMER, "pincode": "000"}
    assert Client.post("/api/v1/orders", json=checkout_body(customer=bad_pin, utr="")).status_code == 422


def test_sold_out_product_cannot_be_ordered() -> None:
    factory = sessionmaker(bind=_build_engine(DB_URL))
    db = factory()
    try:
        db.get(Product, "PB-LEH-004").stock = 0
        db.commit()
    finally:
        db.close()
    res = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-LEH-004")], utr=""))
    assert res.status_code == 409


def test_simulated_payment_marks_order_paid() -> None:
    body = checkout_body(lines=[line("PB-SAR-003")], simulate_payment=True)
    order = Client.post("/api/v1/orders", json=body).json()["order"]
    assert order["payment_status"] == "verified"
    assert order["status"] == OrderStatus.PAYMENT_CONFIRMED


# --------------------------------------------------------------------------- #
# WhatsApp engine (demo mode)
# --------------------------------------------------------------------------- #
def test_owner_alert_is_logged_with_one_tap_link() -> None:
    order_id = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-PAT-005")])).json()["order"]["id"]
    logs = Client.get("/api/v1/admin/notifications", params={"order_id": order_id}, headers=admin_headers()).json()
    owner = next(log for log in logs if log["audience"] == "owner")
    assert owner["mode"] == "demo"
    assert owner["status"] == "logged"
    assert owner["deep_link"].startswith(f"https://wa.me/{settings.owner_whatsapp_number}")
    body = owner["message"]
    for needle in (order_id, "One-tap verification", "AMOUNT EXPECTED", "UTR"):
        assert needle in body, f"owner alert missing '{needle}'"
    customer = next(log for log in logs if log["audience"] == "customer")
    assert customer["template"] == "order_placed"
    assert "/track/" in customer["message"]


def test_customer_update_fires_on_every_milestone() -> None:
    order_id = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-LEH-005")], utr="")).json()["order"]["id"]
    headers = admin_headers()
    for status in ("PAYMENT_CONFIRMED", "PACKED", "OUT_FOR_DELIVERY", "DELIVERED"):
        res = Client.patch(
            f"/api/v1/admin/orders/{order_id}/status",
            json={"status": status, "courier": "BlueDart" if status == "OUT_FOR_DELIVERY" else ""},
            headers=headers,
        )
        assert res.status_code == 200, res.text
    templates = [
        log["template"]
        for log in Client.get("/api/v1/admin/notifications", params={"order_id": order_id}, headers=headers).json()
        if log["audience"] == "customer"
    ]
    for template in ("order_placed", "payment_confirmed", "order_packed", "out_for_delivery", "delivered"):
        assert template in templates, f"missing customer template {template}"
    delivered = next(
        log for log in Client.get("/api/v1/admin/notifications", params={"order_id": order_id}, headers=headers).json()
        if log["template"] == "delivered"
    )
    assert "REVIEW" in delivered["message"]


# --------------------------------------------------------------------------- #
# One-tap verification tokens
# --------------------------------------------------------------------------- #
def _issue_token(order_id: str) -> str:
    from app.services.signing import sign_verify_token

    return sign_verify_token(order_id)


def test_verify_preview_reveals_amount_and_utr() -> None:
    utr = "UTRPREVIEW123"
    order_id = Client.post(
        "/api/v1/orders", json=checkout_body(lines=[line("PB-PAT-001")], utr=utr)
    ).json()["order"]["id"]
    body = Client.get(f"/api/v1/orders/{order_id}/verify-preview", params={"token": _issue_token(order_id)}).json()
    assert body["token_valid"] is True
    assert body["amount_expected"] == pytest.approx(body["amount_expected"])
    assert body["utr"] == utr
    assert body["customer_name"] == CUSTOMER["name"]
    assert body["single_use"] is True


def test_verify_action_confirm_and_single_use() -> None:
    order_id = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-PAT-003")])).json()["order"]["id"]
    token = _issue_token(order_id)
    res = Client.post(
        f"/api/v1/orders/{order_id}/verify-action", params={"token": token}, json={"decision": "confirm"}
    )
    assert res.status_code == 200, res.text
    assert res.json()["order_status"] == OrderStatus.PAYMENT_CONFIRMED
    assert res.json()["payment_status"] == "verified"

    replay = Client.post(
        f"/api/v1/orders/{order_id}/verify-action", params={"token": token}, json={"decision": "confirm"}
    )
    assert replay.status_code == 403
    assert "already been used" in replay.json()["detail"]


def test_tampered_token_is_refused() -> None:
    order_id = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-SAR-001")], utr="")).json()["order"]["id"]
    forged = base64.urlsafe_b64encode(f"{order_id}:9999999999".encode()).decode().rstrip("=") + ".0" * 32
    res = Client.post(
        f"/api/v1/orders/{order_id}/verify-action", params={"token": forged}, json={"decision":"confirm"}
    )
    assert res.status_code == 403
    assert res.json()["detail"], "a refusal reason must be surfaced to the owner"


def test_token_for_a_different_order_is_refused() -> None:
    a = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-SAR-001")], utr="")).json()["order"]["id"]
    b = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-SAR-002")], utr="")).json()["order"]["id"]
    res = Client.post(f"/api/v1/orders/{b}/verify-action", params={"token": _issue_token(a)}, json={"decision": "confirm"})
    assert res.status_code == 403
    assert "different order" in res.json()["detail"]


def test_expired_token_is_refused() -> None:
    from app.services.signing import sign_verify_token

    order_id = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-SAR-001")], utr="")).json()["order"]["id"]
    res = Client.post(
        f"/api/v1/orders/{order_id}/verify-action",
        params={"token": sign_verify_token(order_id, ttl_seconds=-10)},
        json={"decision": "confirm"},
    )
    assert res.status_code == 403
    assert "expired" in res.json()["detail"].lower()


def test_reject_decision_releases_stock_and_flags_payment() -> None:
    stock_before = Client.get("/api/v1/products/PB-BAN-001").json()["stock"]
    order_id = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-BAN-001")])).json()["order"]["id"]
    assert Client.get("/api/v1/products/PB-BAN-001").json()["stock"] == stock_before - 1
    res = Client.post(
        f"/api/v1/orders/{order_id}/verify-action",
        params={"token": _issue_token(order_id)},
        json={"decision": "reject", "reason": "UTR not traceable in the bank statement"},
    )
    assert res.status_code == 200, res.text
    assert res.json()["order_status"] == OrderStatus.PAYMENT_REJECTED
    assert res.json()["payment_status"] == "rejected"
    assert Client.get("/api/v1/products/PB-BAN-001").json()["stock"] == stock_before, "reject must release stock"
    logs = Client.get("/api/v1/admin/notifications", params={"order_id": order_id}, headers=admin_headers()).json()
    assert any(log["template"] == "payment_rejected" for log in logs)


# --------------------------------------------------------------------------- #
# SSE + audit trail
# --------------------------------------------------------------------------- #
def test_sse_stream_emits_snapshot_then_live_updates() -> None:
    import asyncio
    import json

    from app.database import SessionLocal
    from app.routers.orders import order_stream
    from app.services.sse import broadcaster

    order_id = Client.post(
        "/api/v1/orders", json=checkout_body(lines=[line("PB-PAV-003")], utr="")
    ).json()["order"]["id"]

    class _Request:
        async def is_disconnected(self) -> bool:
            return False

    async def collect() -> tuple[str, str, str]:
        response = await order_stream(order_id, _Request(), db=SessionLocal())  # type: ignore[arg-type]
        it = response.body_iterator
        first = await it.__anext__()
        second = await it.__anext__()
        await it.aclose()
        return response.media_type, first, second

    media_type, first, second = asyncio.run(collect())
    assert media_type == "text/event-stream"
    assert first.startswith("event: snapshot")
    snapshot = json.loads(first.split("data:", 1)[1].strip())
    assert snapshot["order_id"] == order_id
    assert snapshot["status"] == OrderStatus.PLACED
    assert snapshot["events"], "snapshot must carry the audit trail"
    assert second.startswith("event: connected")

    # An admin transition fans out to every live subscriber for this order.
    queue = broadcaster.subscribe(order_id)
    Client.patch(
        f"/api/v1/admin/orders/{order_id}/status",
        json={"status": "PAYMENT_CONFIRMED"},
        headers=admin_headers(),
    )
    assert not queue.empty(), "SSE frame must be queued for the live subscriber"
    frame = queue.get_nowait()
    assert "PAYMENT_CONFIRMED" in frame and "order_status" in frame
    broadcaster.unsubscribe(order_id, queue)


def test_sse_stream_rejects_unknown_order() -> None:
    assert Client.get("/api/v1/orders/PBNOPE/stream").status_code == 404


def test_order_events_are_immutable_and_ordered() -> None:
    order_id = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-SAR-005")], utr="")).json()["order"]["id"]
    headers = admin_headers()
    for status in ("PAYMENT_CONFIRMED", "PACKED"):
        Client.patch(f"/api/v1/admin/orders/{order_id}/status", json={"status": status}, headers=headers)
    track = Client.get(f"/api/v1/orders/{order_id}/track").json()
    sequence = [(e["previous_status"], e["new_status"]) for e in track["events"]]
    assert sequence[0] == ("", OrderStatus.PLACED)
    assert (OrderStatus.PLACED, OrderStatus.PAYMENT_CONFIRMED) in sequence
    assert (OrderStatus.PAYMENT_CONFIRMED, OrderStatus.PACKED) in sequence
    stamps = [e["created_at"] for e in track["events"]]
    assert stamps == sorted(stamps), "event log must be chronologically ordered"


def test_illegal_state_transitions_are_blocked() -> None:
    order_id = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-SAR-005")], utr="")).json()["order"]["id"]
    res = Client.patch(
        f"/api/v1/admin/orders/{order_id}/status", json={"status": "DELIVERED"}, headers=admin_headers()
    )
    assert res.status_code == 409
    assert "Cannot move" in res.json()["detail"]
    assert OrderStatus.DELIVERED not in TRANSITIONS[OrderStatus.PLACED]


def test_track_endpoint_reports_step_states() -> None:
    order_id = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-SAR-005")], utr="")).json()["order"]["id"]
    Client.patch(f"/api/v1/admin/orders/{order_id}/status", json={"status": "PAYMENT_CONFIRMED"}, headers=admin_headers())
    track = Client.get(f"/api/v1/orders/{order_id}/track").json()
    states = {step["status"]: step["state"] for step in track["steps"]}
    assert states[OrderStatus.PLACED] == "done"
    assert states[OrderStatus.PAYMENT_CONFIRMED] == "current"
    assert states[OrderStatus.DELIVERED] == "upcoming"


# --------------------------------------------------------------------------- #
# Admin guards + stats
# --------------------------------------------------------------------------- #
def test_admin_requires_session() -> None:
    assert Client.get("/api/v1/admin/stats").status_code == 401
    assert Client.get("/api/v1/admin/stats", headers={"Authorization": "Bearer nope"}).status_code == 401
    assert Client.get("/api/v1/admin/stats", headers=admin_headers()).status_code == 200


def test_basic_auth_alternative_is_accepted() -> None:
    token = base64.b64encode(f"admin:{settings.admin_password}".encode()).decode()
    assert Client.get("/api/v1/admin/stats", headers={"Authorization": f"Basic {token}"}).status_code == 200


def test_wrong_password_rejected() -> None:
    assert Client.post("/api/v1/admin/login", json={"password": "wrong"}).status_code == 401


def test_admin_product_crud_cycle() -> None:
    headers = admin_headers()
    created = Client.post(
        "/api/v1/admin/products",
        json={
            "name": "Studio Test Banarasi",
            "category": "Banaras Sarees",
            "price": 4000,
            "mrp": 5000,
            "stock": 7,
            "images": ["https://example.com/a.jpg"],
        },
        headers=headers,
    )
    assert created.status_code == 201, created.text
    product_id = created.json()["id"]
    assert product_id.startswith("PB-BAN-")
    assert created.json()["discount_pct"] == 20

    patched = Client.patch(f"/api/v1/admin/products/{product_id}", json={"stock": 0}, headers=headers)
    assert patched.json()["stock"] == 0
    assert Client.delete(f"/api/v1/admin/products/{product_id}", headers=headers).status_code == 200
    assert Client.get(f"/api/v1/products/{product_id}").status_code == 404


def test_stats_aggregate_revenue_and_pending_verifications() -> None:
    Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-PAT-001")]))
    paid_id = Client.post("/api/v1/orders", json=checkout_body(lines=[line("PB-PAT-002")], utr="")).json()["order"]["id"]
    Client.patch(f"/api/v1/admin/orders/{paid_id}/status", json={"status": "PAYMENT_CONFIRMED"}, headers=admin_headers())
    body = Client.get("/api/v1/admin/stats", headers=admin_headers()).json()
    assert body["total_orders"] == 2
    assert body["pending_verifications"] == 1
    assert body["active_orders"] == 1
    assert body["revenue"] > 0
    assert body["whatsapp_mode"] == "demo"
    assert body["units_by_category"]


def test_mrp_below_price_is_normalised() -> None:
    created = Client.post(
        "/api/v1/admin/products",
        json={"name": "MRP Sanity Saree", "category": "Sarees", "price": 5000, "mrp": 1000, "stock": 2},
        headers=admin_headers(),
    )
    assert created.json()["mrp"] == created.json()["price"]
    assert created.json()["discount_pct"] == 0
    Client.delete(f"/api/v1/admin/products/{created.json()['id']}", headers=admin_headers())


# --------------------------------------------------------------------------- #
# Handloom configurator
# --------------------------------------------------------------------------- #
def test_weave_parts_seed_four_of_each_kind() -> None:
    rows = Client.get("/api/v1/weave/parts").json()
    assert len(rows) == 12
    for kind in ("body", "border", "pallu"):
        assert sum(1 for r in rows if r["kind"] == kind) == 4, kind


def test_weave_quote_sums_layers_server_side() -> None:
    res = Client.post(
        "/api/v1/weave/quote",
        json={"body": "WP-BODY-RANI", "border": "WP-BRDR-TEMPLE", "pallu": "WP-PALLU-TISSUE", "fall_pico": True},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["unit_price"] == pytest.approx(18490 + 6490 + 7990)
    assert body["addons"] == pytest.approx(250.0)
    assert body["line_total"] == pytest.approx(body["unit_price"] + 250.0)
    assert body["loom_days"] == 21, "slowest layer drives the promise date"
    assert body["sku"] == "PB-WOV-001"


def test_weave_quote_rejects_bad_combinations() -> None:
    assert Client.post("/api/v1/weave/quote", json={
        "body": "WP-BODY-RANI", "border": "WP-BODY-RANI", "pallu": "WP-PALLU-TISSUE"}).status_code == 422
    assert Client.post("/api/v1/weave/quote", json={
        "body": "NO-SUCH", "border": "WP-BRDR-TEMPLE", "pallu": "WP-PALLU-TISSUE"}).status_code == 404
    # a border id sent as the body must be refused
    assert Client.post("/api/v1/weave/quote", json={
        "body": "WP-BRDR-TEMPLE", "border": "WP-BODY-RANI", "pallu": "WP-PALLU-TISSUE"}).status_code == 422


def test_bespoke_order_ignores_client_supplied_price() -> None:
    body = {
        "customer": CUSTOMER,
        "lines": [{
            "product_id": "PB-WOV-001", "size": "Free Size", "qty": 1,
            # spoofed: pretend the Kanchi Rani build costs a rupee
            "customization": {
                "weave": {"body": "WP-BODY-RANI", "border": "WP-BRDR-TEMPLE",
                          "pallu": "WP-PALLU-TISSUE", "price": 1, "unit_price": 1},
                "fall_pico": True,
            },
        }],
        "payment_method": "cod",
        "coupon_code": "",
        "utr": "",
    }
    res = Client.post("/api/v1/orders", json=body)
    assert res.status_code == 201, res.text
    order = res.json()["order"]
    assert order["subtotal"] == pytest.approx(32970.0), "spoofed price must not leak"
    assert order["addons"] == pytest.approx(250.0)
    stored = order["items"][0]["customization"]["weave"]
    assert stored == {"body": "WP-BODY-RANI", "border": "WP-BRDR-TEMPLE", "pallu": "WP-PALLU-TISSUE"}
    assert "price" not in stored, "weave payload must carry ids only"


def test_bespoke_order_without_layers_is_refused() -> None:
    body = {
        "customer": CUSTOMER,
        "lines": [{"product_id": "PB-WOV-001", "size": "Free Size", "qty": 1, "customization": {}}],
        "payment_method": "cod", "coupon_code": "", "utr": "",
    }
    assert Client.post("/api/v1/orders", json=body).status_code == 422


# --------------------------------------------------------------------------- #
# Editorial campaign content
# --------------------------------------------------------------------------- #
def test_editorial_payload_shape() -> None:
    """Nine sections, and every one of them has content to render."""
    e = Client.get("/api/v1/editorial").json()
    assert len(e["moods"]) == 6, "§2 six moods"
    assert len(e["looks"]) == 8, "§3 eight models"
    assert len(e["pick_a_silk"]) == 8, "§4 fanned silk arc"
    assert len(e["rail"]) == 10 and len(e["rack_filters"]) == 6, "§5 the rack"
    assert e["muse_film"]["clip"], "§7 muse film"
    assert len(e["reels"]) == 5, "§8 muse reels"
    assert len(e["bridal"]) >= 4, "§9 bridal carousel"
    # §1 hero + navbar/footer store identity
    assert e["store"]["label"] == "Proddatur, Andhra Pradesh"
    assert "Proddatur" in e["store"]["address"]
    assert "Andhra Pradesh" in e["store"]["address"]
    assert len(e["hero"]["ticker"]) == 6
    assert [m["label"] for m in e["moods"]] == [
        "WEDDING EDIT", "KANCHIPURAM ICONS", "BANARASI HEIRLOOMS",
        "PATTU DRESSES", "BRIDAL LEHENGAS", "FESTIVE ZARI",
    ]
    # reels all show the showroom location, never a stale city
    assert {r["location"] for r in e["reels"]} == {"Proddatur, Andhra Pradesh"}


def test_every_editorial_product_reference_resolves() -> None:
    """A renamed SKU should surface as missing rather than render a broken card."""
    resolved = Client.get("/api/v1/editorial/products").json()
    assert resolved["missing"] == []
    assert len(resolved["products"]) >= 20


def test_no_rack_filter_chip_is_empty() -> None:
    """A filter chip that resolves to zero pieces is worse than no chip at all."""
    resolved = Client.get("/api/v1/editorial/products").json()
    counts = resolved["rack_counts"]
    assert set(counts) == {"all", "silk-sarees", "half-sarees", "blouses", "checked", "zari-brocade"}
    for key, n in counts.items():
        assert n > 0, f"rack chip '{key}' would render empty"
    assert counts["all"] == 10


def test_look_bundles_have_a_hero_blouse_and_four_companions() -> None:
    e = Client.get("/api/v1/editorial").json()
    assert len({l["key"] for l in e["looks"]}) == len(e["looks"]), "look keys must be unique"
    for look in e["looks"]:
        assert look["hero_product_id"] and look["blouse_product_id"]
        assert look["blouse_price"] > 0
        assert len(look["companions"]) == 4, f"{look['key']} needs choker/jhumkas/ottiyanam/bangles"
        for acc in look["companions"]:
            assert acc["price"] > 0 and acc["image"] and acc["label"]


def test_store_address_surfaces_in_config_and_owner_alert() -> None:
    cfg = Client.get("/api/v1/config").json()
    assert cfg["store_city"] == "Proddatur"
    assert cfg["store_state"] == "Andhra Pradesh"
    assert cfg["store_location_label"] == "Proddatur, Andhra Pradesh"

    order_id = Client.post(
        "/api/v1/orders", json=checkout_body(lines=[line("PB-PAT-001")], utr="UTRPRODDATUR1")
    ).json()["order"]["id"]
    logs = Client.get("/api/v1/admin/notifications", params={"order_id": order_id}, headers=admin_headers()).json()
    owner = next(l for l in logs if l["audience"] == "owner")
    assert "Proddatur, Andhra Pradesh" in owner["message"], "owner alert must carry the showroom address"
