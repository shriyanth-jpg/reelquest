"""User profile and preferences API routes."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.database import get_db
from app.models import Review, Title, User, UserPreference, UserRating, Watchlist
from app.schemas.user import (
    ActivityItem,
    FavouriteTitleItem,
    UserProfileResponse,
    UserProfileUpdate,
    UserStats,
)

router = APIRouter(prefix="/api/users", tags=["Users"])


def _build_profile_response(user: User, db: Session) -> UserProfileResponse:
    """Aggregate stats, preferences, and recent activity for a user profile."""
    review_count = db.query(func.count(Review.id)).filter(Review.user_id == user.id).scalar() or 0
    avg_rating = db.query(func.avg(UserRating.rating)).filter(UserRating.user_id == user.id).scalar()

    watched_movies = (
        db.query(func.count(Watchlist.id))
        .join(Title, Watchlist.title_id == Title.id)
        .filter(Watchlist.user_id == user.id, Title.media_type == "movie", Watchlist.status == "Watched")
        .scalar()
        or 0
    )
    completed_series = (
        db.query(func.count(Watchlist.id))
        .join(Title, Watchlist.title_id == Title.id)
        .filter(Watchlist.user_id == user.id, Title.media_type == "series", Watchlist.status == "Completed")
        .scalar()
        or 0
    )
    completed_games = (
        db.query(func.count(Watchlist.id))
        .join(Title, Watchlist.title_id == Title.id)
        .filter(Watchlist.user_id == user.id, Title.media_type == "game", Watchlist.status == "Completed")
        .scalar()
        or 0
    )

    prefs = user.preferences
    favourite_genres = prefs.favourite_genres if prefs else []
    favourite_platforms = prefs.favourite_platforms if prefs else []

    activity: list[ActivityItem] = []

    recent_ratings = (
        db.query(UserRating, Title)
        .join(Title, UserRating.title_id == Title.id)
        .filter(UserRating.user_id == user.id)
        .order_by(UserRating.updated_at.desc())
        .limit(5)
        .all()
    )
    for rating, title in recent_ratings:
        activity.append(
            ActivityItem(
                type="rating",
                title_id=title.id,
                title=title.title,
                media_type=title.media_type,
                detail=f"Rated {rating.rating}/10",
                timestamp=rating.updated_at,
            )
        )

    recent_reviews = (
        db.query(Review, Title)
        .join(Title, Review.title_id == Title.id)
        .filter(Review.user_id == user.id)
        .order_by(Review.updated_at.desc())
        .limit(5)
        .all()
    )
    for review, title in recent_reviews:
        activity.append(
            ActivityItem(
                type="review",
                title_id=title.id,
                title=title.title,
                media_type=title.media_type,
                detail="Wrote a review",
                timestamp=review.updated_at,
            )
        )

    recent_library = (
        db.query(Watchlist, Title)
        .join(Title, Watchlist.title_id == Title.id)
        .filter(Watchlist.user_id == user.id)
        .order_by(Watchlist.added_at.desc())
        .limit(5)
        .all()
    )
    for entry, title in recent_library:
        activity.append(
            ActivityItem(
                type="library",
                title_id=title.id,
                title=title.title,
                media_type=title.media_type,
                detail=entry.status,
                timestamp=entry.added_at,
            )
        )

    activity.sort(key=lambda item: item.timestamp, reverse=True)

    top_rated_rows = (
        db.query(UserRating, Title)
        .join(Title, UserRating.title_id == Title.id)
        .filter(UserRating.user_id == user.id, UserRating.rating >= 7)
        .order_by(UserRating.rating.desc(), UserRating.updated_at.desc())
        .limit(18)
        .all()
    )
    fav_movies = [
        FavouriteTitleItem(id=t.id, title=t.title, media_type=t.media_type, poster_url=t.poster_url, rating=r.rating)
        for r, t in top_rated_rows
        if t.media_type == "movie"
    ][:4]
    fav_series = [
        FavouriteTitleItem(id=t.id, title=t.title, media_type=t.media_type, poster_url=t.poster_url, rating=r.rating)
        for r, t in top_rated_rows
        if t.media_type == "series"
    ][:4]
    fav_games = [
        FavouriteTitleItem(id=t.id, title=t.title, media_type=t.media_type, poster_url=t.poster_url, rating=r.rating)
        for r, t in top_rated_rows
        if t.media_type == "game"
    ][:4]

    return UserProfileResponse(
        id=user.id,
        username=user.username,
        profile_image=user.profile_image,
        bio=user.bio,
        created_at=user.created_at,
        favourite_genres=favourite_genres,
        favourite_platforms=favourite_platforms,
        favourite_movies=fav_movies,
        favourite_series=fav_series,
        favourite_games=fav_games,
        stats=UserStats(
            review_count=review_count,
            average_rating_given=round(float(avg_rating), 2) if avg_rating is not None else None,
            watched_movies=watched_movies,
            completed_series=completed_series,
            completed_games=completed_games,
        ),
        recent_activity=activity[:10],
    )


@router.put("/profile", response_model=UserProfileResponse)
def update_profile(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update the authenticated user's bio, avatar, and favourite genres/platforms."""
    if payload.bio is not None:
        current_user.bio = payload.bio.strip() or None
    if payload.profile_image is not None:
        current_user.profile_image = payload.profile_image.strip() or None

    prefs = current_user.preferences
    if prefs is None:
        prefs = UserPreference(user_id=current_user.id, favourite_genres=[], favourite_platforms=[])
        db.add(prefs)

    if payload.favourite_genres is not None:
        prefs.favourite_genres = [g.strip() for g in payload.favourite_genres if g.strip()]
    if payload.favourite_platforms is not None:
        prefs.favourite_platforms = [p.strip() for p in payload.favourite_platforms if p.strip()]

    db.commit()
    db.refresh(current_user)
    return _build_profile_response(current_user, db)


@router.get("/{username}", response_model=UserProfileResponse)
def get_user_profile(username: str, db: Session = Depends(get_db)):
    """Fetch a public user profile by username."""
    user = db.query(User).filter(User.username == username).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )
    return _build_profile_response(user, db)
