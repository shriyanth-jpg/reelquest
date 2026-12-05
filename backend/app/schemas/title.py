"""Pydantic schemas for unified entertainment titles."""

from pydantic import BaseModel, Field


class TitleCardSchema(BaseModel):
    id: int
    external_id: str
    media_type: str
    title: str
    description: str | None = None
    poster_url: str | None = None
    backdrop_url: str | None = None
    release_date: str | None = None
    release_year: str | None = None
    genres: list[str] = Field(default_factory=list)
    metadata_rating: float | None = None
    community_rating: float | None = None

    model_config = {"from_attributes": True}


class TitleDetailSchema(TitleCardSchema):
    runtime_minutes: int | None = None
    platforms: list[str] = Field(default_factory=list)
    cast_or_developers: list[str] = Field(default_factory=list)
    tagline: str | None = None
    rating_count: int = 0


class PaginatedTitlesResponse(BaseModel):
    items: list[TitleCardSchema]
    page: int
    total_pages: int
    total_results: int
    source_status: str = "ok"
