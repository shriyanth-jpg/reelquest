"""Pydantic schemas for ML recommendations."""

from pydantic import BaseModel

from app.schemas.title import TitleCardSchema


class RecommendedItemSchema(BaseModel):
    title: TitleCardSchema
    score: float
    explanation: str
    content_score: float = 0.0
    collaborative_score: float = 0.0


class RecommendationsResponse(BaseModel):
    items: list[RecommendedItemSchema]
    strategy: str
