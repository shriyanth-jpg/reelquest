"""Pydantic schemas for community reviews and review likes."""

from datetime import datetime

from pydantic import BaseModel, Field, field_validator


class ReviewCreateRequest(BaseModel):
    title_id: int
    review_text: str = Field(..., min_length=3, max_length=5000)

    @field_validator("review_text")
    @classmethod
    def strip_and_validate(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Review text must be at least 3 non-whitespace characters.")
        return cleaned


class ReviewUpdateRequest(BaseModel):
    review_text: str = Field(..., min_length=3, max_length=5000)

    @field_validator("review_text")
    @classmethod
    def strip_and_validate(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Review text must be at least 3 non-whitespace characters.")
        return cleaned


class ReviewResponse(BaseModel):
    id: int
    user_id: int
    username: str
    profile_image: str | None = None
    title_id: int
    review_text: str
    user_rating: int | None = None
    like_count: int = 0
    liked_by_me: bool = False
    created_at: datetime
    updated_at: datetime


class ReviewLikeResponse(BaseModel):
    review_id: int
    liked: bool
    like_count: int
