"""Tests for user registration, login, JWT protection, and user profiles."""

import uuid

import httpx
import pytest

from app.core.rate_limit import auth_rate_limiter
from app.db.database import Base, SessionLocal, engine
from app.main import app
from app.models import User


@pytest.fixture(autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    auth_rate_limiter.reset()
    yield


@pytest.mark.anyio
async def test_register_login_me_and_profile_flow():
    suffix = uuid.uuid4().hex[:8]
    username = f"user_{suffix}"
    email = f"user_{suffix}@example.com"
    password = "StrongPassword123!"

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        # 1. Register
        reg_res = await client.post(
            "/api/auth/register",
            json={"username": username, "email": email, "password": password},
        )
        assert reg_res.status_code == 201
        reg_data = reg_res.json()
        assert reg_data["user"]["username"] == username
        assert "password" not in reg_data["user"]
        assert "password_hash" not in reg_data["user"]
        token = reg_data["access_token"]

        # Verify password is hashed in DB
        db = SessionLocal()
        try:
            db_user = db.query(User).filter(User.email == email).first()
            assert db_user is not None
            assert db_user.password_hash != password
            assert db_user.password_hash.startswith("$2")
        finally:
            db.close()

        # 2. Duplicate registration fails with 409
        dup_res = await client.post(
            "/api/auth/register",
            json={"username": username, "email": email, "password": password},
        )
        assert dup_res.status_code == 409

        # 3. Wrong password fails login
        bad_login = await client.post(
            "/api/auth/login",
            json={"email": email, "password": "wrong-password"},
        )
        assert bad_login.status_code == 401

        # 4. Valid login succeeds
        login_res = await client.post(
            "/api/auth/login",
            json={"email": email, "password": password},
        )
        assert login_res.status_code == 200
        assert login_res.json()["access_token"]

        # 5. Protected /api/auth/me requires token
        unauth_me = await client.get("/api/auth/me")
        assert unauth_me.status_code == 401

        me_res = await client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert me_res.status_code == 200
        assert me_res.json()["email"] == email

        # 6. Update profile
        update_res = await client.put(
            "/api/users/profile",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "bio": "Sci-fi and RPG enthusiast.",
                "favourite_genres": ["Sci-Fi", "RPG"],
                "favourite_platforms": ["PC", "PS5"],
            },
        )
        assert update_res.status_code == 200
        updated = update_res.json()
        assert updated["bio"] == "Sci-fi and RPG enthusiast."
        assert updated["favourite_genres"] == ["Sci-Fi", "RPG"]

        # 7. Public profile lookup
        pub_res = await client.get(f"/api/users/{username}")
        assert pub_res.status_code == 200
        assert pub_res.json()["stats"]["review_count"] == 0

        missing_res = await client.get("/api/users/nonexistent_user_xyz")
        assert missing_res.status_code == 404
