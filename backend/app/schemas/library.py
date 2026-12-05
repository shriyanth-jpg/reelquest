"""Pydantic schemas for watchlists and game backlogs."""

from datetime import datetime

from pydantic import BaseModel

from app.schemas.title import TitleCardSchema

VALID_STATUSES_BY_MEDIA = {
    "movie": ["Want to Watch", "Currently Watching", "Watched"],
    "series": ["Want to Watch", "Currently Watching", "Completed", "Dropped"],
    "game": ["Want to Play", "Currently Playing", "Completed", "Abandoned"],
}


class LibraryAddRequest(BaseModel):
    title_id: int
    status: str


class LibraryUpdateRequest(BaseModel):
    status: str


class LibraryEntryResponse(BaseModel):
    id: int
    title_id: int
    status: str
    added_at: datetime
    title: TitleCardSchema
