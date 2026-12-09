from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator


class SeriesSubmissionCreate(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    logline: str = Field(min_length=8, max_length=240)
    synopsis: str = Field(min_length=20, max_length=4000)
    genre: str = Field(min_length=2, max_length=60)
    poster_url: HttpUrl | None = None

    @field_validator("poster_url", mode="before")
    @classmethod
    def empty_poster_is_none(cls, value):
        return None if value == "" else value


class SeriesSubmissionResponse(BaseModel):
    id: int
    creator_id: int
    creator_username: str
    title: str
    logline: str
    synopsis: str
    genre: str
    poster_url: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
