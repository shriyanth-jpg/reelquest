"""Ratings API routes (1-10 scale, one rating per user per title)."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import get_current_user, get_optional_current_user
from app.db.database import get_db
from app.models import Title, User, UserRating
from app.schemas.rating import RatingSummaryResponse, RatingUpsertRequest

router = APIRouter(prefix="/api/ratings", tags=["Ratings"])


def _build_rating_summary(db: Session, title_id: int, current_user: User | None) -> RatingSummaryResponse:
    avg_rating, rating_count = (
        db.query(func.avg(UserRating.rating), func.count(UserRating.id))
        .filter(UserRating.title_id == title_id)
        .first()
    )
    user_rating = None
    if current_user is not None:
        existing = (
            db.query(UserRating)
            .filter(UserRating.user_id == current_user.id, UserRating.title_id == title_id)
            .first()
        )
        if existing:
            user_rating = existing.rating

    return RatingSummaryResponse(
        title_id=title_id,
        average_rating=round(float(avg_rating), 1) if avg_rating is not None else None,
        rating_count=int(rating_count or 0),
        user_rating=user_rating,
    )


@router.post("", response_model=RatingSummaryResponse)
def upsert_rating(
    payload: RatingUpsertRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create or update the authenticated user's 1-10 rating for a title."""
    title = db.query(Title).filter(Title.id == payload.title_id).first()
    if title is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Title not found.")

    existing = (
        db.query(UserRating)
        .filter(UserRating.user_id == current_user.id, UserRating.title_id == payload.title_id)
        .first()
    )
    if existing:
        existing.rating = payload.rating
    else:
        db.add(UserRating(user_id=current_user.id, title_id=payload.title_id, rating=payload.rating))

    db.commit()
    return _build_rating_summary(db, payload.title_id, current_user)


@router.get("/{title_id}", response_model=RatingSummaryResponse)
def get_title_ratings(
    title_id: int,
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """Get average community rating and the current user's rating (if logged in)."""
    title = db.query(Title).filter(Title.id == title_id).first()
    if title is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Title not found.")
    return _build_rating_summary(db, title_id, current_user)
