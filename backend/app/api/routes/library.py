"""Watchlist and game backlog (My Library) API routes."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.database import get_db
from app.models import Title, User, Watchlist
from app.schemas.library import (
    VALID_STATUSES_BY_MEDIA,
    LibraryAddRequest,
    LibraryEntryResponse,
    LibraryUpdateRequest,
)
from app.services.external_apis import _to_card_schemas

router = APIRouter(prefix="/api/library", tags=["Library"])


def _validate_status_for_media(media_type: str, status_value: str) -> None:
    allowed = VALID_STATUSES_BY_MEDIA.get(media_type, [])
    if status_value not in allowed:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Invalid status '{status_value}' for {media_type}. Allowed: {', '.join(allowed)}",
        )


def _serialize_entries(db: Session, entries: list[Watchlist]) -> list[LibraryEntryResponse]:
    if not entries:
        return []
    titles = [entry.title for entry in entries]
    card_map = {card.id: card for card in _to_card_schemas(db, titles)}
    return [
        LibraryEntryResponse(
            id=entry.id,
            title_id=entry.title_id,
            status=entry.status,
            added_at=entry.added_at,
            title=card_map[entry.title_id],
        )
        for entry in entries
    ]


@router.get("", response_model=list[LibraryEntryResponse])
def get_library(
    media_type: str | None = Query(default=None, pattern="^(movie|series|game)$"),
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List the authenticated user's watchlist and game backlog items."""
    query = (
        db.query(Watchlist)
        .join(Title, Watchlist.title_id == Title.id)
        .filter(Watchlist.user_id == current_user.id)
    )
    if media_type:
        query = query.filter(Title.media_type == media_type)
    if status_filter:
        query = query.filter(Watchlist.status == status_filter)

    entries = query.order_by(Watchlist.added_at.desc()).all()
    return _serialize_entries(db, entries)


@router.post("", response_model=LibraryEntryResponse, status_code=status.HTTP_201_CREATED)
def add_to_library(
    payload: LibraryAddRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Add a title to the user's library or update its status if already present."""
    title = db.query(Title).filter(Title.id == payload.title_id).first()
    if title is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Title not found.")

    _validate_status_for_media(title.media_type, payload.status)

    existing = (
        db.query(Watchlist)
        .filter(Watchlist.user_id == current_user.id, Watchlist.title_id == payload.title_id)
        .first()
    )
    if existing:
        existing.status = payload.status
        entry = existing
    else:
        entry = Watchlist(
            user_id=current_user.id,
            title_id=payload.title_id,
            status=payload.status,
        )
        db.add(entry)

    db.commit()
    db.refresh(entry)
    return _serialize_entries(db, [entry])[0]


@router.put("/{entry_id}", response_model=LibraryEntryResponse)
def update_library_entry(
    entry_id: int,
    payload: LibraryUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update the status of a library entry."""
    entry = db.query(Watchlist).filter(Watchlist.id == entry_id).first()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Library entry not found.")
    if entry.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to modify this entry.")

    _validate_status_for_media(entry.title.media_type, payload.status)
    entry.status = payload.status
    db.commit()
    db.refresh(entry)
    return _serialize_entries(db, [entry])[0]


@router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_from_library(
    entry_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove a title from the user's library."""
    entry = db.query(Watchlist).filter(Watchlist.id == entry_id).first()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Library entry not found.")
    if entry.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to remove this entry.")

    db.delete(entry)
    db.commit()
