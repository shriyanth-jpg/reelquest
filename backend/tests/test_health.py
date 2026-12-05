"""Backend health and database connectivity tests using HTTPX ASGITransport."""

import httpx
import pytest

from app.db.database import Base, engine
from app.main import app


@pytest.fixture(autouse=True)
def setup_test_db():
    """Ensure database tables exist before running API tests."""
    Base.metadata.create_all(bind=engine)
    yield


@pytest.mark.anyio
async def test_root_endpoint():
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        response = await client.get("/")

    assert response.status_code == 200
    data = response.json()
    assert data["name"] == "REELQUEST"
    assert data["status"] == "running"


@pytest.mark.anyio
async def test_health_check_endpoint():
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        response = await client.get("/api/health")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["database"]["connected"] is True
    assert data["database"]["detail"] in {"sqlite", "postgresql"}


def test_postgres_url_normalization():
    from app.core.config import Settings

    s = Settings(DATABASE_URL="postgres://user:pass@host:5432/db")
    assert s.normalized_database_url == "postgresql://user:pass@host:5432/db"
