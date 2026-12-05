"""Pydantic schemas for user profiles and preferences."""

from datetime import datetime

from pydantic import BaseModel, Field


class UserProfileUpdate(BaseModel):
    bio: str | None = Field(default=None, max_length=500)
    profile_image: str | None = Field(default=None, max_length=512)
    favourite_genres: list[str] | None = None
    favourite_platforms: list[str] | None = None


class UserStats(BaseModel):
    review_count: int = 0
    average_rating_given: float | None = None
    watched_movies: int = 0
    completed_series: int = 0
    completed_games: int = 0


class ActivityItem(BaseModel):
    type: str  # rating | review | library
    title_id: int
    title: str
    media_type: str
    detail: str
    timestamp: datetime


class FavouriteTitleItem(BaseModel):
    id: int
    title: str
    media_type: str
    poster_url: str | None = None
    rating: int


class UserProfileResponse(BaseModel):
    id: int
    username: str
    profile_image: str | None = None
    bio: str | None = None
    created_at: datetime
    favourite_genres: list[str] = Field(default_factory=list)
    favourite_platforms: list[str] = Field(default_factory=list)
    favourite_movies: list[FavouriteTitleItem] = Field(default_factory=list)
    favourite_series: list[FavouriteTitleItem] = Field(default_factory=list)
    favourite_games: list[FavouriteTitleItem] = Field(default_factory=list)
    stats: UserStats
    recent_activity: list[ActivityItem] = Field(default_factory=list)
