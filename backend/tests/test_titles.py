"""Tests for external API integration, title caching, search, and detail endpoints."""

import httpx
import pytest

from app.db.database import Base, engine
from app.main import app
from app.services import external_apis


@pytest.fixture(autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    yield


@pytest.mark.anyio
async def test_missing_api_keys_graceful_fallback(monkeypatch):
    monkeypatch.setattr(external_apis, "get_settings", lambda: type("S", (), {"TMDB_API_KEY": "", "RAWG_API_KEY": ""})())

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        m_res = await client.get("/api/movies/trending")
        g_res = await client.get("/api/games/trending")

    assert m_res.status_code == 200
    assert m_res.json()["source_status"] == "tmdb_key_missing"
    assert g_res.status_code == 200
    assert g_res.json()["source_status"] == "rawg_key_missing"


@pytest.mark.anyio
async def test_mocked_tmdb_rawg_and_title_details(monkeypatch):
    monkeypatch.setattr(
        external_apis,
        "get_settings",
        lambda: type("S", (), {"TMDB_API_KEY": "fake-tmdb", "RAWG_API_KEY": "fake-rawg"})(),
    )

    async def fake_fetch_json(url: str, params: dict):
        if "/trending/movie/week" in url:
            return {
                "page": 1,
                "total_pages": 1,
                "total_results": 1,
                "results": [
                    {
                        "id": 157336,
                        "title": "Interstellar",
                        "overview": "A team of explorers travel through a wormhole in space.",
                        "poster_path": "/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg",
                        "backdrop_path": "/rAiYTfKGqDCRIIqo664sY9XZIvQ.jpg",
                        "release_date": "2014-11-05",
                        "genre_ids": [12, 18, 878],
                        "vote_average": 8.4,
                    }
                ],
            }
        if "/movie/157336" in url:
            return {
                "id": 157336,
                "tagline": "Mankind was born on Earth. It was never meant to die here.",
                "runtime": 169,
                "overview": "A team of explorers travel through a wormhole in space.",
                "credits": {"cast": [{"name": "Matthew McConaughey"}, {"name": "Anne Hathaway"}]},
            }
        if "api.rawg.io/api/games" in url:
            return {
                "count": 1,
                "results": [
                    {
                        "id": 3498,
                        "name": "Grand Theft Auto V",
                        "background_image": "https://example.com/gtav.jpg",
                        "released": "2013-09-17",
                        "genres": [{"name": "Action"}],
                        "rating": 4.47,
                    }
                ],
            }
        return {"results": []}

    monkeypatch.setattr(external_apis, "_fetch_json", fake_fetch_json)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        movies_res = await client.get("/api/movies/trending")
        assert movies_res.status_code == 200
        movies_data = movies_res.json()
        assert movies_data["source_status"] == "ok"
        assert len(movies_data["items"]) >= 1
        title_id = movies_data["items"][0]["id"]

        detail_res = await client.get(f"/api/titles/{title_id}")
        assert detail_res.status_code == 200
        detail = detail_res.json()
        assert detail["title"] == "Interstellar"
        assert detail["runtime_minutes"] == 169
        assert "Matthew McConaughey" in detail["cast_or_developers"]

        games_res = await client.get("/api/games/trending")
        assert games_res.status_code == 200
        assert games_res.json()["items"][0]["title"] == "Grand Theft Auto V"

        not_found = await client.get("/api/titles/9999999")
        assert not_found.status_code == 404
