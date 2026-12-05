"""External API integration for TMDB (movies & TV series) and RAWG (video games)."""

import time
from typing import Any

import httpx
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Title, UserRating
from app.schemas.title import PaginatedTitlesResponse, TitleCardSchema, TitleDetailSchema

TMDB_BASE_URL = "https://api.themoviedb.org/3"
TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w500"
TMDB_BACKDROP_BASE = "https://image.tmdb.org/t/p/original"
RAWG_BASE_URL = "https://api.rawg.io/api"

# Standard TMDB genre ID -> name mapping for list endpoints
TMDB_MOVIE_GENRES = {
    28: "Action",
    12: "Adventure",
    16: "Animation",
    35: "Comedy",
    80: "Crime",
    99: "Documentary",
    18: "Drama",
    10751: "Family",
    14: "Fantasy",
    36: "History",
    27: "Horror",
    10402: "Music",
    9648: "Mystery",
    10749: "Romance",
    878: "Sci-Fi",
    10770: "TV Movie",
    53: "Thriller",
    10752: "War",
    37: "Western",
}

TMDB_TV_GENRES = {
    10759: "Action & Adventure",
    16: "Animation",
    35: "Comedy",
    80: "Crime",
    99: "Documentary",
    18: "Drama",
    10751: "Family",
    10762: "Kids",
    9648: "Mystery",
    10763: "News",
    10764: "Reality",
    10765: "Sci-Fi & Fantasy",
    10766: "Soap",
    10767: "Talk",
    10768: "War & Politics",
    37: "Western",
}


class TTLCache:
    """Simple in-memory TTL cache to respect external API rate limits."""

    def __init__(self, ttl_seconds: int = 600):
        self.ttl_seconds = ttl_seconds
        self._store: dict[str, tuple[float, Any]] = {}

    def get(self, key: str) -> Any | None:
        entry = self._store.get(key)
        if not entry:
            return None
        expires_at, value = entry
        if time.monotonic() > expires_at:
            self._store.pop(key, None)
            return None
        return value

    def set(self, key: str, value: Any) -> None:
        self._store[key] = (time.monotonic() + self.ttl_seconds, value)


_api_cache = TTLCache(ttl_seconds=600)


def _extract_year(date_str: str | None) -> str | None:
    if not date_str or len(date_str) < 4:
        return None
    return date_str[:4]


def _community_ratings_map(db: Session, title_ids: list[int]) -> dict[int, float]:
    if not title_ids:
        return {}
    rows = (
        db.query(UserRating.title_id, func.avg(UserRating.rating))
        .filter(UserRating.title_id.in_(title_ids))
        .group_by(UserRating.title_id)
        .all()
    )
    return {title_id: round(float(avg), 1) for title_id, avg in rows}


def _upsert_titles(db: Session, normalized_items: list[dict[str, Any]]) -> list[Title]:
    """Persist or update external titles in the local database so each has a stable ID."""
    if not normalized_items:
        return []

    persisted: list[Title] = []
    for item in normalized_items:
        existing = (
            db.query(Title)
            .filter(
                Title.external_id == item["external_id"],
                Title.media_type == item["media_type"],
            )
            .first()
        )
        if existing:
            existing.title = item["title"]
            if item.get("description"):
                existing.description = item["description"]
            if item.get("poster_url"):
                existing.poster_url = item["poster_url"]
            if item.get("backdrop_url"):
                existing.backdrop_url = item["backdrop_url"]
            if item.get("release_date"):
                existing.release_date = item["release_date"]
            if item.get("genres"):
                existing.genres = item["genres"]
            if item.get("metadata_rating") is not None:
                existing.metadata_rating = item["metadata_rating"]
            persisted.append(existing)
        else:
            record = Title(
                external_id=item["external_id"],
                media_type=item["media_type"],
                title=item["title"],
                description=item.get("description"),
                poster_url=item.get("poster_url"),
                backdrop_url=item.get("backdrop_url"),
                release_date=item.get("release_date"),
                genres=item.get("genres", []),
                metadata_rating=item.get("metadata_rating"),
            )
            db.add(record)
            persisted.append(record)

    db.commit()
    for record in persisted:
        db.refresh(record)
    return persisted


def _to_card_schemas(db: Session, records: list[Title]) -> list[TitleCardSchema]:
    rating_map = _community_ratings_map(db, [r.id for r in records])
    return [
        TitleCardSchema(
            id=r.id,
            external_id=r.external_id,
            media_type=r.media_type,
            title=r.title,
            description=r.description,
            poster_url=r.poster_url,
            backdrop_url=r.backdrop_url,
            release_date=r.release_date,
            release_year=_extract_year(r.release_date),
            genres=r.genres or [],
            metadata_rating=r.metadata_rating,
            community_rating=rating_map.get(r.id),
        )
        for r in records
    ]


def _normalize_tmdb_item(raw: dict[str, Any], media_type: str) -> dict[str, Any]:
    genre_lookup = TMDB_MOVIE_GENRES if media_type == "movie" else TMDB_TV_GENRES
    genres = [genre_lookup[gid] for gid in raw.get("genre_ids", []) if gid in genre_lookup]
    if not genres and raw.get("genres"):
        genres = [g.get("name", "") for g in raw["genres"] if g.get("name")]

    poster_path = raw.get("poster_path")
    backdrop_path = raw.get("backdrop_path")
    vote = raw.get("vote_average")

    return {
        "external_id": str(raw["id"]),
        "media_type": media_type,
        "title": raw.get("title") or raw.get("name") or "Untitled",
        "description": raw.get("overview") or None,
        "poster_url": f"{TMDB_IMAGE_BASE}{poster_path}" if poster_path else None,
        "backdrop_url": f"{TMDB_BACKDROP_BASE}{backdrop_path}" if backdrop_path else None,
        "release_date": raw.get("release_date") or raw.get("first_air_date") or None,
        "genres": genres,
        "metadata_rating": round(float(vote), 1) if vote is not None else None,
    }


def _normalize_rawg_item(raw: dict[str, Any]) -> dict[str, Any]:
    genres = [g.get("name", "") for g in raw.get("genres", []) if g.get("name")]
    rating_raw = raw.get("rating")
    # RAWG uses 0-5 scale; normalize to 0-10 to stay consistent across movies, series & games
    normalized_rating = round(float(rating_raw) * 2, 1) if rating_raw else None

    return {
        "external_id": str(raw["id"]),
        "media_type": "game",
        "title": raw.get("name") or "Untitled Game",
        "description": raw.get("description_raw") or None,
        "poster_url": raw.get("background_image") or None,
        "backdrop_url": raw.get("background_image_additional") or raw.get("background_image") or None,
        "release_date": raw.get("released") or None,
        "genres": genres,
        "metadata_rating": normalized_rating,
    }


async def _fetch_json(url: str, params: dict[str, Any]) -> dict[str, Any]:
    cache_key = f"{url}:{sorted(params.items())}"
    cached = _api_cache.get(cache_key)
    if cached is not None:
        return cached

    async with httpx.AsyncClient(timeout=12.0) as client:
        response = await client.get(url, params=params)
        response.raise_for_status()
        data = response.json()

    _api_cache.set(cache_key, data)
    return data


def _fallback_db_titles(
    db: Session,
    media_type: str | None = None,
    query: str | None = None,
    page: int = 1,
    page_size: int = 20,
    source_status: str = "api_key_missing",
) -> PaginatedTitlesResponse:
    q = db.query(Title)
    if media_type and media_type != "all":
        q = q.filter(Title.media_type == media_type)
    if query:
        q = q.filter(Title.title.ilike(f"%{query}%"))

    total = q.count()
    records = q.offset((page - 1) * page_size).limit(page_size).all()
    total_pages = max(1, (total + page_size - 1) // page_size)
    return PaginatedTitlesResponse(
        items=_to_card_schemas(db, records),
        page=page,
        total_pages=total_pages,
        total_results=total,
        source_status=source_status,
    )


async def fetch_tmdb_list(
    db: Session,
    media_type: str,
    trending: bool = False,
    page: int = 1,
    genre: str | None = None,
    year: str | None = None,
    min_rating: float | None = None,
    sort_by: str = "popular",
) -> PaginatedTitlesResponse:
    """Fetch movies or TV series from TMDB and cache them in the database."""
    settings = get_settings()
    if not settings.TMDB_API_KEY:
        return _fallback_db_titles(db, media_type=media_type, page=page, source_status="tmdb_key_missing")

    tmdb_type = "movie" if media_type == "movie" else "tv"
    params: dict[str, Any] = {"api_key": settings.TMDB_API_KEY, "page": page}

    if trending:
        url = f"{TMDB_BASE_URL}/trending/{tmdb_type}/week"
    else:
        url = f"{TMDB_BASE_URL}/discover/{tmdb_type}"
        sort_map = {
            "popular": "popularity.desc",
            "rating": "vote_average.desc",
            "newest": "primary_release_date.desc" if tmdb_type == "movie" else "first_air_date.desc",
            "alpha": "original_title.asc" if tmdb_type == "movie" else "name.asc",
        }
        params["sort_by"] = sort_map.get(sort_by, "popularity.desc")
        if sort_by == "rating":
            params["vote_count.gte"] = 100
        if min_rating is not None:
            params["vote_average.gte"] = min_rating
        if year:
            if tmdb_type == "movie":
                params["primary_release_year"] = year
            else:
                params["first_air_date_year"] = year
        if genre:
            lookup = TMDB_MOVIE_GENRES if media_type == "movie" else TMDB_TV_GENRES
            matched_ids = [str(gid) for gid, name in lookup.items() if genre.lower() in name.lower()]
            if matched_ids:
                params["with_genres"] = ",".join(matched_ids)

    try:
        data = await _fetch_json(url, params)
    except httpx.HTTPError:
        return _fallback_db_titles(db, media_type=media_type, page=page, source_status="tmdb_unavailable")

    normalized = [_normalize_tmdb_item(item, media_type) for item in data.get("results", [])]
    records = _upsert_titles(db, normalized)
    return PaginatedTitlesResponse(
        items=_to_card_schemas(db, records),
        page=data.get("page", page),
        total_pages=min(data.get("total_pages", 1), 500),
        total_results=data.get("total_results", len(records)),
        source_status="ok",
    )


async def fetch_rawg_games(
    db: Session,
    trending: bool = False,
    page: int = 1,
    genre: str | None = None,
    year: str | None = None,
    min_rating: float | None = None,
    platform: str | None = None,
    sort_by: str = "popular",
) -> PaginatedTitlesResponse:
    """Fetch video games from RAWG and cache them in the database."""
    settings = get_settings()
    if not settings.RAWG_API_KEY:
        return _fallback_db_titles(db, media_type="game", page=page, source_status="rawg_key_missing")

    params: dict[str, Any] = {
        "key": settings.RAWG_API_KEY,
        "page": page,
        "page_size": 20,
    }

    if trending:
        params["ordering"] = "-added"
    else:
        sort_map = {
            "popular": "-added",
            "rating": "-rating",
            "newest": "-released",
            "alpha": "name",
        }
        params["ordering"] = sort_map.get(sort_by, "-added")

    if genre:
        params["genres"] = genre.lower().replace(" ", "-")
    if year:
        params["dates"] = f"{year}-01-01,{year}-12-31"
    if platform:
        params["platforms"] = platform

    try:
        data = await _fetch_json(f"{RAWG_BASE_URL}/games", params)
    except httpx.HTTPError:
        return _fallback_db_titles(db, media_type="game", page=page, source_status="rawg_unavailable")

    raw_results = data.get("results", [])
    if min_rating is not None:
        raw_results = [r for r in raw_results if (r.get("rating") or 0) * 2 >= min_rating]

    normalized = [_normalize_rawg_item(item) for item in raw_results]
    records = _upsert_titles(db, normalized)
    total_results = data.get("count", len(records))
    return PaginatedTitlesResponse(
        items=_to_card_schemas(db, records),
        page=page,
        total_pages=max(1, min((total_results + 19) // 20, 500)),
        total_results=total_results,
        source_status="ok",
    )


async def search_external_titles(
    db: Session,
    query: str,
    media_type: str = "all",
    page: int = 1,
) -> PaginatedTitlesResponse:
    """Search across TMDB (movies & series) and RAWG (games)."""
    settings = get_settings()
    combined_items: list[dict[str, Any]] = []
    statuses: list[str] = []

    if media_type in {"all", "movie"}:
        if settings.TMDB_API_KEY:
            try:
                data = await _fetch_json(
                    f"{TMDB_BASE_URL}/search/movie",
                    {"api_key": settings.TMDB_API_KEY, "query": query, "page": page},
                )
                combined_items.extend(_normalize_tmdb_item(r, "movie") for r in data.get("results", [])[:10])
            except httpx.HTTPError:
                statuses.append("tmdb_unavailable")
        else:
            statuses.append("tmdb_key_missing")

    if media_type in {"all", "series"}:
        if settings.TMDB_API_KEY:
            try:
                data = await _fetch_json(
                    f"{TMDB_BASE_URL}/search/tv",
                    {"api_key": settings.TMDB_API_KEY, "query": query, "page": page},
                )
                combined_items.extend(_normalize_tmdb_item(r, "series") for r in data.get("results", [])[:10])
            except httpx.HTTPError:
                statuses.append("tmdb_unavailable")
        elif "tmdb_key_missing" not in statuses:
            statuses.append("tmdb_key_missing")

    if media_type in {"all", "game"}:
        if settings.RAWG_API_KEY:
            try:
                data = await _fetch_json(
                    f"{RAWG_BASE_URL}/games",
                    {"key": settings.RAWG_API_KEY, "search": query, "page": page, "page_size": 10},
                )
                combined_items.extend(_normalize_rawg_item(r) for r in data.get("results", [])[:10])
            except httpx.HTTPError:
                statuses.append("rawg_unavailable")
        else:
            statuses.append("rawg_key_missing")

    if not combined_items:
        return _fallback_db_titles(
            db,
            media_type=media_type,
            query=query,
            page=page,
            source_status=",".join(statuses) if statuses else "ok",
        )

    records = _upsert_titles(db, combined_items)
    return PaginatedTitlesResponse(
        items=_to_card_schemas(db, records),
        page=page,
        total_pages=1,
        total_results=len(records),
        source_status=",".join(statuses) if statuses else "ok",
    )


async def fetch_title_detail(db: Session, title_record: Title) -> TitleDetailSchema:
    """Enrich a stored Title with cast/developers, runtime/platforms, and community rating."""
    settings = get_settings()
    runtime_minutes: int | None = None
    platforms: list[str] = []
    cast_or_developers: list[str] = []
    tagline: str | None = None

    if title_record.media_type in {"movie", "series"} and settings.TMDB_API_KEY:
        tmdb_type = "movie" if title_record.media_type == "movie" else "tv"
        try:
            detail = await _fetch_json(
                f"{TMDB_BASE_URL}/{tmdb_type}/{title_record.external_id}",
                {"api_key": settings.TMDB_API_KEY, "append_to_response": "credits"},
            )
            tagline = detail.get("tagline") or None
            if tmdb_type == "movie":
                runtime_minutes = detail.get("runtime")
            else:
                runtimes = detail.get("episode_run_time") or []
                runtime_minutes = runtimes[0] if runtimes else None

            cast = detail.get("credits", {}).get("cast", [])
            cast_or_developers = [member["name"] for member in cast[:8] if member.get("name")]
            if detail.get("overview") and not title_record.description:
                title_record.description = detail["overview"]
                db.commit()
        except httpx.HTTPError:
            pass

    elif title_record.media_type == "game" and settings.RAWG_API_KEY:
        try:
            detail = await _fetch_json(
                f"{RAWG_BASE_URL}/games/{title_record.external_id}",
                {"key": settings.RAWG_API_KEY},
            )
            platforms = [
                p["platform"]["name"]
                for p in detail.get("platforms", [])
                if p.get("platform", {}).get("name")
            ]
            cast_or_developers = [
                d["name"] for d in detail.get("developers", []) if d.get("name")
            ]
            if detail.get("description_raw"):
                title_record.description = detail["description_raw"]
                db.commit()
        except httpx.HTTPError:
            pass

    rating_stats = (
        db.query(func.avg(UserRating.rating), func.count(UserRating.id))
        .filter(UserRating.title_id == title_record.id)
        .first()
    )
    avg_comm = round(float(rating_stats[0]), 1) if rating_stats and rating_stats[0] is not None else None
    rating_count = int(rating_stats[1]) if rating_stats else 0

    return TitleDetailSchema(
        id=title_record.id,
        external_id=title_record.external_id,
        media_type=title_record.media_type,
        title=title_record.title,
        description=title_record.description,
        poster_url=title_record.poster_url,
        backdrop_url=title_record.backdrop_url,
        release_date=title_record.release_date,
        release_year=_extract_year(title_record.release_date),
        genres=title_record.genres or [],
        metadata_rating=title_record.metadata_rating,
        community_rating=avg_comm,
        runtime_minutes=runtime_minutes,
        platforms=platforms,
        cast_or_developers=cast_or_developers,
        tagline=tagline,
        rating_count=rating_count,
    )
