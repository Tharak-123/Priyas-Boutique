"""Typed environment contract for the Priya's Boutique API."""

from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Application
    app_name: str = "Priya's Boutique API"
    app_env: str = "development"
    debug: bool = True
    api_prefix: str = "/api/v1"
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    frontend_base_url: str = "http://localhost:5173"
    frontend_url: str = "http://localhost:5173"

    # Persistence
    database_url: str = "sqlite:///./priyas_boutique.db"

    # Boutique / payments
    merchant_upi_id: str = "priyasboutique@upi"
    merchant_name: str = "Priya's Boutique"
    owner_whatsapp_number: str = "918309355542"

    # Showroom — surfaces in the navbar, footer, invoices and WhatsApp alerts.
    store_city: str = "Proddatur"
    store_state: str = "Andhra Pradesh"
    store_address: str = "No. 42, Old Bus Stand Road, Proddatur, Andhra Pradesh 516360"
    store_phone: str = "+91 83093 55542"
    store_hours: str = "Mon-Sat, 10:00-20:00 IST"
    gst_rate: float = 0.05
    free_shipping_above: float = 2500.0
    flat_shipping: float = 99.0
    fall_pico_charge: float = 250.0

    # Reservation / token lifetimes (seconds)
    reservation_ttl: int = 600  # 10 minutes
    verify_token_ttl: int = 86400  # 24 hours

    # Auth & signing
    verification_secret: str = "change_me_32_characters_minimum_"
    admin_password: str = "Priya@1999"
    developer_admin_password: str = "Priya@1999"
    jwt_secret: str = "change_me_jwt_signing_secret_too_"
    jwt_ttl: int = 43200  # 12 hours

    # WhatsApp Business Cloud API (empty => demo / fallback mode)
    whatsapp_token: str = ""
    whatsapp_phone_number_id: str = ""
    whatsapp_api_version: str = "v21.0"

    @field_validator("verification_secret")
    @classmethod
    def _long_secret(cls, value: str) -> str:
        if len(value) < 16:
            raise ValueError("VERIFICATION_SECRET must be at least 16 characters")
        return value

    @property
    def cors_origins(self) -> list[str]:
        return list(dict.fromkeys([o.strip() for o in f"{self.allowed_origins},{self.frontend_url}".split(",") if o.strip()]))

    @property
    def whatsapp_live_mode(self) -> bool:
        return bool(self.whatsapp_token and self.whatsapp_phone_number_id)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
