"""Movie and TV series discovery and search routes."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models import Title
from app.schemas.title import PaginatedTitlesResponse, TitleDetailSchema
from app.services.external_apis import (
    _to_card_schemas,
    fetch_title_detail,
    fetch_tmdb_list,
    search_external_titles,
)

router = APIRouter(tags=["Titles & Discovery"])


@router.get("/api/titles", response_model=PaginatedTitlesResponse)
async def list_titles(
    media_type: str = Query(default="all", pattern="^(all|movie|series)$"),
    genre: str | None = None,
    year: str | None = None,
    min_rating: float | None = Query(default=None, ge=0, le=10),
    sort_by: str = Query(default="popular", pattern="^(popular|rating|newest|alpha)$"),
    page: int = Query(default=1, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """Unified discovery endpoint across movies and TV series."""
    if media_type == "movie":
        return await fetch_tmdb_list(
            db, "movie", page=page, genre=genre, year=year, min_rating=min_rating, sort_by=sort_by
        )
    if media_type == "series":
        return await fetch_tmdb_list(
            db, "series", page=page, genre=genre, year=year, min_rating=min_rating, sort_by=sort_by
        )
    # Combined 'all' view: fetch a balanced page from movies and series
    movies = await fetch_tmdb_list(db, "movie", page=page, genre=genre, year=year, min_rating=min_rating, sort_by=sort_by)
    series = await fetch_tmdb_list(db, "series", page=page, genre=genre, year=year, min_rating=min_rating, sort_by=sort_by)
    combined = movies.items[:10] + series.items[:10]
    if sort_by == "rating":
        combined.sort(key=lambda x: x.metadata_rating or 0, reverse=True)
    elif sort_by == "newest":
        combined.sort(key=lambda x: x.release_date or "", reverse=True)
    elif sort_by == "alpha":
        combined.sort(key=lambda x: x.title.lower())

    statuses = {movies.source_status, series.source_status} - {"ok"}
    return PaginatedTitlesResponse(
        items=combined,
        page=page,
        total_pages=max(movies.total_pages, series.total_pages),
        total_results=movies.total_results + series.total_results,
        source_status=",".join(sorted(statuses)) if statuses else "ok",
    )


@router.get("/api/titles/search", response_model=PaginatedTitlesResponse)
async def search_titles(
    q: str = Query(..., min_length=1, max_length=120),
    media_type: str = Query(default="all", pattern="^(all|movie|series)$"),
    page: int = Query(default=1, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """Search movies and TV series."""
    return await search_external_titles(db, query=q.strip(), media_type=media_type, page=page)


@router.get("/api/titles/{title_id}", response_model=TitleDetailSchema)
async def get_title_details(title_id: int, db: Session = Depends(get_db)):
    """Get full details for a single title by internal ID."""
    record = db.query(Title).filter(Title.id == title_id).first()
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Title not found.",
        )
    return await fetch_title_detail(db, record)


@router.get("/api/movies", response_model=PaginatedTitlesResponse)
async def list_movies(
    genre: str | None = None,
    year: str | None = None,
    min_rating: float | None = Query(default=None, ge=0, le=10),
    sort_by: str = Query(default="popular", pattern="^(popular|rating|newest|alpha)$"),
    page: int = Query(default=1, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return await fetch_tmdb_list(
        db, "movie", page=page, genre=genre, year=year, min_rating=min_rating, sort_by=sort_by
    )


@router.get("/api/movies/trending", response_model=PaginatedTitlesResponse)
async def trending_movies(page: int = Query(default=1, ge=1, le=50), db: Session = Depends(get_db)):
    return await fetch_tmdb_list(db, "movie", trending=True, page=page)


@router.get("/api/series", response_model=PaginatedTitlesResponse)
async def list_series(
    genre: str | None = None,
    year: str | None = None,
    min_rating: float | None = Query(default=None, ge=0, le=10),
    sort_by: str = Query(default="popular", pattern="^(popular|rating|newest|alpha)$"),
    page: int = Query(default=1, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return await fetch_tmdb_list(
        db, "series", page=page, genre=genre, year=year, min_rating=min_rating, sort_by=sort_by
    )


@router.get("/api/series/trending", response_model=PaginatedTitlesResponse)
async def trending_series(page: int = Query(default=1, ge=1, le=50), db: Session = Depends(get_db)):
    return await fetch_tmdb_list(db, "series", trending=True, page=page)


