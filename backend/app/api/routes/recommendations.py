"""Machine learning recommendation API routes."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.security import get_optional_current_user
from app.db.database import get_db
from app.ml.content_based import ContentBasedRecommender
from app.ml.hybrid import HybridRecommender
from app.models import Title, User
from app.schemas.recommendation import RecommendedItemSchema, RecommendationsResponse
from app.services.external_apis import _to_card_schemas

router = APIRouter(prefix="/api/recommendations", tags=["Recommendations"])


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
