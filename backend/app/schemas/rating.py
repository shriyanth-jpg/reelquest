"""Pydantic schemas for user ratings."""

from pydantic import BaseModel, Field


class RatingUpsertRequest(BaseModel):
    title_id: int
    rating: int = Field(..., ge=1, le=10)


class RatingSummaryResponse(BaseModel):
    title_id: int
    average_rating: float | None = None
    rating_count: int = 0
    user_rating: int | None = None
