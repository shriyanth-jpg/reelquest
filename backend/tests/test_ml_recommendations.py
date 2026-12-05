"""Tests for Content-Based, Collaborative, Hybrid ML recommendations and evaluation metrics."""

import uuid

import httpx
import pytest

from app.core.rate_limit import auth_rate_limiter
from app.db.database import Base, SessionLocal, engine
from app.main import app
from app.ml.evaluation import (
    mean_average_precision,
    precision_at_k,
    recall_at_k,
)
from app.models import Title, User, UserPreference, UserRating


@pytest.fixture(autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    auth_rate_limiter.reset()
    yield


def _seed_catalogue(db) -> dict[str, int]:
    """Insert deterministic titles for ML similarity & collaborative filtering tests."""
    tag = uuid.uuid4().hex[:6]
    items = [
        ("interstellar", "movie", f"Interstellar {tag}", "Space explorers travel through a wormhole in deep space.", ["Sci-Fi", "Drama"], 8.6),
        ("inception", "movie", f"Inception {tag}", "A thief enters shared dreams to plant an idea.", ["Sci-Fi", "Action"], 8.8),
        ("martian", "movie", f"The Martian {tag}", "An astronaut stranded on Mars fights to survive in space.", ["Sci-Fi", "Adventure"], 8.0),
        ("chef", "movie", f"Chef Special {tag}", "A chef opens a food truck and cooks Cuban sandwiches.", ["Comedy", "Drama"], 7.3),
    ]
    ids: dict[str, int] = {}
    for key, mtype, title, desc, genres, rating in items:
        obj = Title(
            external_id=f"{key}-{tag}",
            media_type=mtype,
            title=title,
            description=desc,
            genres=genres,
            metadata_rating=rating,
        )
        db.add(obj)
        db.flush()
        ids[key] = obj.id
    db.commit()
    return ids


@pytest.mark.anyio
async def test_content_based_collaborative_hybrid_and_cold_start():
    db = SessionLocal()
    try:
        title_ids = _seed_catalogue(db)
    finally:
        db.close()

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        # 1. Content-based similar titles for Interstellar should rank The Martian/Inception above Chef Special
        sim_res = await client.get(f"/api/recommendations/similar/{title_ids['interstellar']}")
        assert sim_res.status_code == 200
        sim_data = sim_res.json()
        assert sim_data["strategy"] == "content_based_tfidf_cosine"
        sim_ids = [item["title"]["id"] for item in sim_data["items"]]
        assert title_ids["martian"] in sim_ids
        if title_ids["chef"] in sim_ids:
            assert sim_ids.index(title_ids["martian"]) < sim_ids.index(title_ids["chef"])

        # 2. Register two users: Alice (target) and Bob (similar taste)
        suffix = uuid.uuid4().hex[:6]
        r_a = await client.post(
            "/api/auth/register",
            json={"username": f"ml_a_{suffix}", "email": f"mla_{suffix}@example.com", "password": "Password123!"},
        )
        r_b = await client.post(
            "/api/auth/register",
            json={"username": f"ml_b_{suffix}", "email": f"mlb_{suffix}@example.com", "password": "Password123!"},
        )
        token_a = r_a.json()["access_token"]
        token_b = r_b.json()["access_token"]
        h_a = {"Authorization": f"Bearer {token_a}"}
        h_b = {"Authorization": f"Bearer {token_b}"}

        # 3. Cold-start user with favourite genre Sci-Fi
        await client.put("/api/users/profile", headers=h_a, json={"favourite_genres": ["Sci-Fi"]})
        cold_res = await client.get("/api/recommendations/for-you", headers=h_a)
        assert cold_res.status_code == 200
        cold_data = cold_res.json()
        assert cold_data["strategy"] == "cold_start_fallback"
        assert any("Sci-Fi" in item["explanation"] for item in cold_data["items"])

        # 4. Add ratings for Alice & Bob so hybrid (60% content + 40% collab) activates
        await client.post("/api/ratings", headers=h_a, json={"title_id": title_ids["interstellar"], "rating": 9})
        await client.post("/api/ratings", headers=h_a, json={"title_id": title_ids["inception"], "rating": 9})

        await client.post("/api/ratings", headers=h_b, json={"title_id": title_ids["interstellar"], "rating": 10})
        await client.post("/api/ratings", headers=h_b, json={"title_id": title_ids["inception"], "rating": 9})
        await client.post("/api/ratings", headers=h_b, json={"title_id": title_ids["martian"], "rating": 9})

        hybrid_res = await client.get("/api/recommendations/for-you", headers=h_a)
        assert hybrid_res.status_code == 200
        hybrid_data = hybrid_res.json()
        assert hybrid_data["strategy"] == "hybrid_60_40"
        rec_ids = [item["title"]["id"] for item in hybrid_data["items"]]
        assert title_ids["martian"] in rec_ids
        martian_rec = next(item for item in hybrid_data["items"] if item["title"]["id"] == title_ids["martian"])
        assert martian_rec["content_score"] > 0
        assert martian_rec["collaborative_score"] > 0
        assert martian_rec["explanation"]


def test_recommendation_evaluation_metrics():
    recommended = [10, 20, 30, 40, 50]
    relevant = {10, 30, 60}

    assert precision_at_k(recommended, relevant, k=5) == 0.4
    assert recall_at_k(recommended, relevant, k=5) == round(2 / 3, 4)

    map_score = mean_average_precision({1: recommended}, {1: relevant}, k=5)
    assert map_score > 0.0
