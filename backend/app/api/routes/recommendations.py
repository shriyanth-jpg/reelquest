"""Machine learning recommendation API routes."""

import json
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import get_optional_current_user
from app.db.database import get_db
from app.ml.content_based import ContentBasedRecommender
from app.ml.hybrid import HybridRecommender
from app.models import Title, User
from app.schemas.recommendation import RecommendedItemSchema, RecommendationsResponse
from app.services.external_apis import _to_card_schemas

router = APIRouter(prefix="/api/recommendations", tags=["Recommendations"])


class MoodRecommendationRequest(BaseModel):
    """A short natural-language request for catalogue recommendations."""

    prompt: str = Field(min_length=3, max_length=240)
    media_type: Literal["all", "movie", "series"] = "all"


def _recommendation_response(db: Session, picks: list[tuple[Title, float, str]], strategy: str) -> RecommendationsResponse:
    titles = [title for title, _, _ in picks]
    cards = {card.id: card for card in _to_card_schemas(db, titles)}
    return RecommendationsResponse(
        items=[
            RecommendedItemSchema(
                title=cards[title.id],
                score=score,
                explanation=reason,
            )
            for title, score, reason in picks
            if title.id in cards
        ],
        strategy=strategy,
    )


@router.post("/mood", response_model=RecommendationsResponse)
async def recommend_by_mood(
    request: MoodRecommendationRequest,
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """Match a mood prompt against real catalogue titles with optional local Ollama."""
    settings = get_settings()
    if current_user:
        recs, _ = HybridRecommender(db).recommend_for_user(current_user.id, top_k=60)
        ranked = [(rec.title, float(rec.score)) for rec in recs]
    else:
        ranked = [
            (title, float((title.metadata_rating or 5.0) / 10.0))
            for title in db.query(Title)
            .order_by(Title.metadata_rating.desc().nullslast(), Title.id.desc())
            .limit(60)
            .all()
        ]

    ranked = [
        (title, score) for title, score in ranked
        if title.media_type in {"movie", "series"}
        and (request.media_type == "all" or title.media_type == request.media_type)
    ]
    if not ranked:
        return RecommendationsResponse(items=[], strategy="mood_no_catalogue_matches")

    # No external service is required: use the app's own ML/popularity ranking.
    if not settings.OLLAMA_BASE_URL.strip():
        return _recommendation_response(
            db,
            [(title, score, "Catalogue pick; configure local Ollama for mood-aware matching.") for title, score in ranked[:6]],
            "mood_catalogue_fallback",
        )

    candidates = [
        {
            "id": title.id,
            "title": title.title,
            "media_type": title.media_type,
            "genres": title.genres or [],
            "description": (title.description or "")[:240],
            "rating": title.metadata_rating,
        }
        for title, _ in ranked[:40]
    ]
    schema = {
        "type": "object",
        "properties": {
            "picks": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "title_id": {"type": "integer"},
                        "reason": {"type": "string"},
                    },
                    "required": ["title_id", "reason"],
                },
            }
        },
        "required": ["picks"],
    }
    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(settings.OLLAMA_TIMEOUT_SECONDS, connect=3.0)
        ) as client:
            response = await client.post(
                f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat",
                json={
                    "model": settings.OLLAMA_MODEL,
                    "stream": False,
                    "format": schema,
                    "options": {"temperature": 0.2},
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                "Choose up to 6 titles only from the supplied catalogue that best fit "
                                "the user's mood. Never invent titles or IDs. Return concise, specific "
                                "reasons grounded in the catalogue details."
                            ),
                        },
                        {
                            "role": "user",
                            "content": json.dumps(
                                {"mood": request.prompt, "catalogue": candidates},
                                ensure_ascii=False,
                            ),
                        },
                    ],
                },
            )
            response.raise_for_status()
            payload = response.json()
        message = payload.get("message", {}).get("content", "")
        result = json.loads(message)
        by_id = {title.id: (title, score) for title, score in ranked[:40]}
        picks = []
        seen = set()
        for pick in result.get("picks", []):
            title_id = pick.get("title_id")
            if title_id not in by_id or title_id in seen:
                continue
            title, score = by_id[title_id]
            reason = str(pick.get("reason", "")).strip()[:240]
            if not reason:
                reason = "Matched to your mood from the ReelQuest catalogue."
            picks.append((title, score, reason))
            seen.add(title_id)
            if len(picks) == 6:
                break
        if picks:
            return _recommendation_response(db, picks, "ollama_mood_match")
    except (httpx.HTTPError, ValueError, TypeError, KeyError):
        # Keep discovery available if Ollama is stopped or returns invalid output.
        pass

    return _recommendation_response(
        db,
        [(title, score, "Catalogue pick; local Ollama was unavailable, so ReelQuest used its ranking.") for title, score in ranked[:6]],
        "mood_catalogue_fallback",
    )


@router.get("/for-you", response_model=RecommendationsResponse)
def get_personalized_recommendations(
    limit: int = Query(default=10, ge=1, le=30),
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """Return personalized hybrid ML recommendations for the user, or trending fallback."""
    if current_user is None:
        titles = (
            db.query(Title)
            .order_by(Title.metadata_rating.desc().nullslast(), Title.id.desc())
            .limit(limit)
            .all()
        )
        cards = {c.id: c for c in _to_card_schemas(db, titles)}
        return RecommendationsResponse(
            items=[
                RecommendedItemSchema(
                    title=cards[t.id],
                    score=round((t.metadata_rating or 5.0) / 10.0, 4),
                    explanation="Top-rated across REELQUEST (sign in for personalized ML picks)",
                )
                for t in titles
            ],
            strategy="anonymous_popular_fallback",
        )

    engine = HybridRecommender(db)
    recs, strategy = engine.recommend_for_user(current_user.id, top_k=limit)
    cards = {c.id: c for c in _to_card_schemas(db, [r.title for r in recs])}

    return RecommendationsResponse(
        items=[
            RecommendedItemSchema(
                title=cards[r.title.id],
                score=r.score,
                explanation=r.explanation,
                content_score=r.content_score,
                collaborative_score=r.collaborative_score,
            )
            for r in recs
        ],
        strategy=strategy,
    )


@router.get("/similar/{title_id}", response_model=RecommendationsResponse)
def get_similar_titles(
    title_id: int,
    limit: int = Query(default=8, ge=1, le=20),
    db: Session = Depends(get_db),
):
    """Return content-based similar titles using TF-IDF & cosine similarity."""
    target = db.query(Title).filter(Title.id == title_id).first()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Title not found.")

    all_titles = db.query(Title).all()
    title_map = {t.id: t for t in all_titles}
    cb_engine = ContentBasedRecommender(all_titles)
    matches = cb_engine.get_similar_titles(title_id, top_k=limit)

    matched_titles = [title_map[m.title_id] for m in matches if m.title_id in title_map]
    cards = {c.id: c for c in _to_card_schemas(db, matched_titles)}

    return RecommendationsResponse(
        items=[
            RecommendedItemSchema(
                title=cards[m.title_id],
                score=round(m.score, 4),
                explanation=f"Similar genres & themes to {target.title}",
                content_score=round(m.score, 4),
            )
            for m in matches
            if m.title_id in cards
        ],
        strategy="content_based_tfidf_cosine",
    )


@router.get("/trending", response_model=RecommendationsResponse)
def get_trending_recommendations(
    limit: int = Query(default=10, ge=1, le=30),
    db: Session = Depends(get_db),
):
    """Return top-rated titles currently in the REELQUEST catalogue."""
    titles = (
        db.query(Title)
        .order_by(Title.metadata_rating.desc().nullslast(), Title.id.desc())
        .limit(limit)
        .all()
    )
    cards = {c.id: c for c in _to_card_schemas(db, titles)}
    return RecommendationsResponse(
        items=[
            RecommendedItemSchema(
                title=cards[t.id],
                score=round((t.metadata_rating or 5.0) / 10.0, 4),
                explanation="Trending & top-rated in the community",
            )
            for t in titles
        ],
        strategy="trending_catalogue",
    )
