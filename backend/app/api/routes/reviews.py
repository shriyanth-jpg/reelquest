"""Community reviews and review likes API routes."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user, get_optional_current_user
from app.db.database import get_db
from app.models import Review, ReviewLike, Title, User, UserRating
from app.schemas.review import (
    ReviewCreateRequest,
    ReviewLikeResponse,
    ReviewResponse,
    ReviewUpdateRequest,
)

router = APIRouter(prefix="/api/reviews", tags=["Reviews"])


def _serialize_review(
    review: Review,
    db: Session,
    current_user: User | None,
) -> ReviewResponse:
    like_count = db.query(ReviewLike).filter(ReviewLike.review_id == review.id).count()
    liked_by_me = False
    if current_user is not None:
        liked_by_me = (
            db.query(ReviewLike)
            .filter(ReviewLike.review_id == review.id, ReviewLike.user_id == current_user.id)
            .first()
            is not None
        )

    user_rating_row = (
        db.query(UserRating)
        .filter(UserRating.user_id == review.user_id, UserRating.title_id == review.title_id)
        .first()
    )

    return ReviewResponse(
        id=review.id,
        user_id=review.user_id,
        username=review.user.username,
        profile_image=review.user.profile_image,
        title_id=review.title_id,
        review_text=review.review_text,
        user_rating=user_rating_row.rating if user_rating_row else None,
        like_count=like_count,
        liked_by_me=liked_by_me,
        created_at=review.created_at,
        updated_at=review.updated_at,
    )


@router.post("", response_model=ReviewResponse, status_code=status.HTTP_201_CREATED)
def create_review(
    payload: ReviewCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a written review for a title (one review per user per title)."""
    title = db.query(Title).filter(Title.id == payload.title_id).first()
    if title is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Title not found.")

    existing = (
        db.query(Review)
        .filter(Review.user_id == current_user.id, Review.title_id == payload.title_id)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already reviewed this title. Edit your existing review instead.",
        )

    review = Review(
        user_id=current_user.id,
        title_id=payload.title_id,
        review_text=payload.review_text,
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    return _serialize_review(review, db, current_user)


@router.get("/{title_id}", response_model=list[ReviewResponse])
def list_reviews(
    title_id: int,
    sort_by: str = Query(default="newest", pattern="^(newest|most_liked|highest_rated)$"),
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """List community reviews for a title, sorted by newest, most_liked, or highest_rated."""
    title = db.query(Title).filter(Title.id == title_id).first()
    if title is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Title not found.")

    reviews = (
        db.query(Review)
        .filter(Review.title_id == title_id)
        .order_by(Review.created_at.desc())
        .all()
    )
    serialized = [_serialize_review(r, db, current_user) for r in reviews]

    if sort_by == "most_liked":
        serialized.sort(key=lambda r: (r.like_count, r.created_at), reverse=True)
    elif sort_by == "highest_rated":
        serialized.sort(key=lambda r: (r.user_rating or 0, r.created_at), reverse=True)

    return serialized


@router.put("/{review_id}", response_model=ReviewResponse)
def update_review(
    review_id: int,
    payload: ReviewUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Edit the authenticated user's own review."""
    review = db.query(Review).filter(Review.id == review_id).first()
    if review is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Review not found.")
    if review.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only edit your own reviews.")

    review.review_text = payload.review_text
    db.commit()
    db.refresh(review)
    return _serialize_review(review, db, current_user)


@router.delete("/{review_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_review(
    review_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete the authenticated user's own review."""
    review = db.query(Review).filter(Review.id == review_id).first()
    if review is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Review not found.")
    if review.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only delete your own reviews.")

    db.delete(review)
    db.commit()


@router.post("/{review_id}/like", response_model=ReviewLikeResponse)
def toggle_review_like(
    review_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Toggle a like on a community review."""
    review = db.query(Review).filter(Review.id == review_id).first()
    if review is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Review not found.")

    existing = (
        db.query(ReviewLike)
        .filter(ReviewLike.review_id == review_id, ReviewLike.user_id == current_user.id)
        .first()
    )
    if existing:
        db.delete(existing)
        liked = False
    else:
        db.add(ReviewLike(review_id=review_id, user_id=current_user.id))
        liked = True

    db.commit()
    like_count = db.query(ReviewLike).filter(ReviewLike.review_id == review_id).count()
    return ReviewLikeResponse(review_id=review_id, liked=liked, like_count=like_count)
