"""Community pitches for original series."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.security import get_current_user
from app.db.database import get_db
from app.models import SeriesSubmission, User
from app.schemas.series_submission import SeriesSubmissionCreate, SeriesSubmissionResponse

router = APIRouter(prefix="/api/series-submissions", tags=["Community Series"])


def serialize(row: SeriesSubmission) -> SeriesSubmissionResponse:
    return SeriesSubmissionResponse(
        id=row.id,
        creator_id=row.creator_id,
        creator_username=row.creator.username,
        title=row.title,
        logline=row.logline,
        synopsis=row.synopsis,
        genre=row.genre,
        poster_url=row.poster_url,
        created_at=row.created_at,
    )


@router.get("", response_model=list[SeriesSubmissionResponse])
def list_submissions(
    mine: bool = False,
    q: str | None = Query(default=None, max_length=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(SeriesSubmission).options(joinedload(SeriesSubmission.creator))
    if mine:
        query = query.filter(SeriesSubmission.creator_id == current_user.id)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            SeriesSubmission.title.ilike(term)
            | SeriesSubmission.logline.ilike(term)
            | SeriesSubmission.synopsis.ilike(term)
        )
    return [serialize(row) for row in query.order_by(SeriesSubmission.created_at.desc()).all()]


@router.post("", response_model=SeriesSubmissionResponse, status_code=status.HTTP_201_CREATED)
def create_submission(
    payload: SeriesSubmissionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = SeriesSubmission(
        creator_id=current_user.id,
        title=payload.title.strip(),
        logline=payload.logline.strip(),
        synopsis=payload.synopsis.strip(),
        genre=payload.genre.strip(),
        poster_url=str(payload.poster_url) if payload.poster_url else None,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return serialize(row)


@router.delete("/{submission_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_submission(
    submission_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.query(SeriesSubmission).filter(SeriesSubmission.id == submission_id).first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Series pitch not found.")
    if row.creator_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only remove your own pitches.")
    db.delete(row)
    db.commit()
