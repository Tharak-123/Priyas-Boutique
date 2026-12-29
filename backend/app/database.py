"""SQLAlchemy 2.0 engine, declarative base and session helpers."""

from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings


class Base(DeclarativeBase):
    pass


def _build_engine(database_url: str | None = None):
    url = database_url or settings.database_url
    if url.startswith("sqlite"):
        return create_engine(
            url,
            connect_args={"check_same_thread": False},
            pool_pre_ping=True,
            future=True,
        )
    return create_engine(url, pool_pre_ping=True, future=True)


engine = _build_engine()
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False, future=True)


def _make_factory(database_url: str | None):
    if database_url is None:
        return SessionLocal
    return sessionmaker(bind=_build_engine(database_url), expire_on_commit=False, future=True)


@event.listens_for(engine, "connect")  # pragma: no cover - SQLite FK enforcement
def _sqlite_pragmas(dbapi_connection, _record):
    if engine.url.get_backend_name() != "sqlite":
        return
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.close()


def get_db() -> Iterator[Session]:
    """FastAPI dependency yielding a scoped session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def session_scope(database_url: str | None = None) -> Iterator[Session]:
    """Unit-of-work used by the seeder, sweeper and test suite."""
    db = _make_factory(database_url)()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def init_db(database_url: str | None = None) -> None:
    """Create every declared table. Idempotent — safe on cold start and in CI."""
    from app import models  # noqa: F401  (registers all mappers on Base)

    target = engine if database_url is None else _build_engine(database_url)
    if target.url.get_backend_name() == "sqlite":

        @event.listens_for(target, "connect")
        def _fk(dbapi_connection, _record):  # pragma: no cover
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    Base.metadata.create_all(bind=target)
    # ``create_all`` does not add columns to an existing local SQLite database.
    # Keep the single-file development database upgradeable without requiring a
    # migration runner, while production databases get the normal DDL above.
    if target.url.get_backend_name() == "sqlite":
        with target.begin() as connection:
            columns = {column["name"] for column in inspect(target).get_columns("orders")}
            if "maintenance_fee" not in columns:
                connection.execute(text("ALTER TABLE orders ADD COLUMN maintenance_fee FLOAT DEFAULT 12.0"))
            connection.execute(text("INSERT OR IGNORE INTO app_settings (key, value) VALUES ('maintenance_fee_per_order', '12'), ('maintenance_mode', 'false')"))
    else:
        with target.begin() as connection:
            connection.execute(text("INSERT INTO app_settings (key, value, updated_at) VALUES ('maintenance_fee_per_order', '12', CURRENT_TIMESTAMP), ('maintenance_mode', 'false', CURRENT_TIMESTAMP) ON CONFLICT (key) DO NOTHING"))


def db_backend(database_url: str | None = None) -> str:
    url = database_url or settings.database_url
    return url.split(":", 1)[0].split("+", 1)[0] if ":" in url else "sqlite"
