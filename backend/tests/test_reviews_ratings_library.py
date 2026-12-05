"""Tests for ratings, community reviews, review likes, and library/watchlist CRUD."""

import uuid

import httpx
import pytest

from app.core.rate_limit import auth_rate_limiter
from app.db.database import Base, SessionLocal, engine
from app.main import app
from app.models import Title


@pytest.fixture(autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    auth_rate_limiter.reset()
    yield


def _create_sample_title(media_type: str = "movie") -> int:
    db = SessionLocal()
    try:
        ext_id = f"test-{uuid.uuid4().hex[:8]}"
        t = Title(
            external_id=ext_id,
            media_type=media_type,
            title=f"Sample {media_type.title()} {ext_id}",
            description="Test description",
            genres=["Sci-Fi", "Action"],
            metadata_rating=8.5,
        )
        db.add(t)
        db.commit()
        db.refresh(t)
        return t.id
    finally:
        db.close()


async def _register_user(client: httpx.AsyncClient, label: str) -> tuple[str, int]:
    suffix = uuid.uuid4().hex[:8]
    res = await client.post(
        "/api/auth/register",
        json={
            "username": f"{label}_{suffix}",
            "email": f"{label}_{suffix}@example.com",
            "password": "Password123!",
        },
    )
    assert res.status_code == 201
    data = res.json()
    return data["access_token"], data["user"]["id"]


@pytest.mark.anyio
async def test_ratings_reviews_likes_and_library():
    movie_id = _create_sample_title("movie")
    game_id = _create_sample_title("game")

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        token1, _ = await _register_user(client, "alice")
        token2, _ = await _register_user(client, "bob")
        h1 = {"Authorization": f"Bearer {token1}"}
        h2 = {"Authorization": f"Bearer {token2}"}

        # 1. Ratings: invalid range rejected, valid ratings averaged
        bad_rate = await client.post("/api/ratings", headers=h1, json={"title_id": movie_id, "rating": 11})
        assert bad_rate.status_code == 422

        r1 = await client.post("/api/ratings", headers=h1, json={"title_id": movie_id, "rating": 8})
        assert r1.status_code == 200
        assert r1.json()["average_rating"] == 8.0

        r2 = await client.post("/api/ratings", headers=h2, json={"title_id": movie_id, "rating": 10})
        assert r2.status_code == 200
        assert r2.json()["average_rating"] == 9.0
        assert r2.json()["rating_count"] == 2

        # Update alice's rating from 8 -> 6 (avg becomes (6+10)/2 = 8.0)
        r1_upd = await client.post("/api/ratings", headers=h1, json={"title_id": movie_id, "rating": 6})
        assert r1_upd.json()["average_rating"] == 8.0

        # 2. Reviews: create, duplicate prevention, ownership, likes, sorting
        rev1 = await client.post(
            "/api/reviews",
            headers=h1,
            json={"title_id": movie_id, "review_text": "Great visuals and soundtrack."},
        )
        assert rev1.status_code == 201
        rev1_id = rev1.json()["id"]

        dup_rev = await client.post(
            "/api/reviews",
            headers=h1,
            json={"title_id": movie_id, "review_text": "Trying to post a second review."},
        )
        assert dup_rev.status_code == 409

        rev2 = await client.post(
            "/api/reviews",
            headers=h2,
            json={"title_id": movie_id, "review_text": "An absolute masterpiece!"},
        )
        assert rev2.status_code == 201
        rev2_id = rev2.json()["id"]

        # Bob cannot edit Alice's review
        forbidden_edit = await client.put(
            f"/api/reviews/{rev1_id}",
            headers=h2,
            json={"review_text": "Hacked text"},
        )
        assert forbidden_edit.status_code == 403

        # Alice can edit her review
        own_edit = await client.put(
            f"/api/reviews/{rev1_id}",
            headers=h1,
            json={"review_text": "Updated: Great visuals and score!"},
        )
        assert own_edit.status_code == 200
        assert "Updated:" in own_edit.json()["review_text"]

        # Alice likes Bob's review
        like_res = await client.post(f"/api/reviews/{rev2_id}/like", headers=h1)
        assert like_res.status_code == 200
        assert like_res.json()["liked"] is True
        assert like_res.json()["like_count"] == 1

        # Sort by most_liked puts Bob's review first
        sorted_revs = await client.get(f"/api/reviews/{movie_id}?sort_by=most_liked")
        assert sorted_revs.status_code == 200
        assert sorted_revs.json()[0]["id"] == rev2_id

        # Delete Alice's review
        del_rev = await client.delete(f"/api/reviews/{rev1_id}", headers=h1)
        assert del_rev.status_code == 204

        # 3. Library (watchlist + game backlog)
        bad_status = await client.post(
            "/api/library",
            headers=h1,
            json={"title_id": game_id, "status": "Watched"},  # invalid for game
        )
        assert bad_status.status_code == 422

        lib_add = await client.post(
            "/api/library",
            headers=h1,
            json={"title_id": game_id, "status": "Want to Play"},
        )
        assert lib_add.status_code == 201
        entry_id = lib_add.json()["id"]

        lib_upd = await client.put(
            f"/api/library/{entry_id}",
            headers=h1,
            json={"status": "Completed"},
        )
        assert lib_upd.status_code == 200
        assert lib_upd.json()["status"] == "Completed"

        lib_list = await client.get("/api/library?media_type=game", headers=h1)
        assert lib_list.status_code == 200
        assert len(lib_list.json()) == 1

        lib_del = await client.delete(f"/api/library/{entry_id}", headers=h1)
        assert lib_del.status_code == 204
