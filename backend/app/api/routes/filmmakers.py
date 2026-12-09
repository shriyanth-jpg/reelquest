"""Short-film creator and critic community."""
from datetime import datetime, timezone
from pathlib import Path
import re
from urllib.parse import urlparse, parse_qs, quote
from uuid import uuid4

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, HttpUrl
from sqlalchemy import CheckConstraint, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, Session, mapped_column, relationship

from app.core.security import get_current_user, get_optional_current_user
from app.core.config import get_settings
from app.db.database import Base, get_db
from app.models import User

router = APIRouter(prefix="/api/films", tags=["Filmmaker Studio"])

class ShortFilm(Base):
    __tablename__ = "short_films"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    creator_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    logline: Mapped[str] = mapped_column(String(240), nullable=False)
    synopsis: Mapped[str] = mapped_column(Text, nullable=False)
    video_url: Mapped[str] = mapped_column(String(1000), nullable=False)
    genre: Mapped[str] = mapped_column(String(60), nullable=False)
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc))
    creator = relationship("User")

class FilmCritique(Base):
    __tablename__ = "film_critiques"
    __table_args__ = (
        UniqueConstraint("film_id", "critic_id", name="uq_film_critique_author"),
        CheckConstraint("rating >= 1 AND rating <= 10", name="ck_film_critique_rating"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    film_id: Mapped[int] = mapped_column(ForeignKey("short_films.id", ondelete="CASCADE"), index=True)
    critic_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    critique: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc))
    critic = relationship("User")

class FilmSubmission(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    logline: str = Field(min_length=8, max_length=240)
    synopsis: str = Field(min_length=20, max_length=4000)
    video_url: HttpUrl
    genre: str = Field(min_length=2, max_length=60)

class FilmUploadRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=180)
    content_type: str = Field(pattern="^video/(mp4|webm|quicktime|x-matroska)$")
    size: int = Field(gt=0, le=50 * 1024 * 1024)

class FilmUploadResponse(BaseModel):
    path: str
    token: str
    upload_url: HttpUrl
    public_url: HttpUrl

class CritiqueSubmission(BaseModel):
    rating: int = Field(ge=1, le=10)
    critique: str = Field(min_length=20, max_length=3000)

def embed_url(value: str) -> str:
    parsed = urlparse(value)
    host = (parsed.hostname or "").lower()
    if host == "youtu.be":
        key = parsed.path.strip("/")
        if key: return "https://www.youtube-nocookie.com/embed/" + key
    if host == "youtube.com" or host.endswith(".youtube.com"):
        if parsed.path == "/watch":
            key = parse_qs(parsed.query).get("v", [""])[0]
            if key: return "https://www.youtube-nocookie.com/embed/" + key
        if parsed.path.startswith("/embed/"): return "https://www.youtube-nocookie.com" + parsed.path
    if host == "vimeo.com" or host.endswith(".vimeo.com"):
        key = parsed.path.strip("/").split("/")[-1]
        if key.isdigit(): return "https://player.vimeo.com/video/" + key
    settings = get_settings()
    storage_host = (urlparse(settings.SUPABASE_URL).hostname or "").lower()
    public_prefix = f"/storage/v1/object/public/{settings.SUPABASE_FILM_BUCKET}/films/"
    if storage_host and host == storage_host and parsed.path.startswith(public_prefix):
        return value
    raise HTTPException(status_code=422, detail="Use a YouTube or Vimeo film link.")

@router.post("/upload-url", response_model=FilmUploadResponse)
async def create_film_upload_url(
    payload: FilmUploadRequest,
    current_user: User = Depends(get_current_user),
):
    """Create a one-use upload URL; video bytes go directly from browser to Storage."""
    settings = get_settings()
    if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_ROLE_KEY:
        raise HTTPException(status_code=503, detail="Video uploads are not configured yet. Set Supabase Storage credentials on the backend.")

    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", Path(payload.filename).name).strip("._") or "short-film"
    path = f"films/{current_user.id}/{uuid4().hex}_{safe_name}"
    bucket = settings.SUPABASE_FILM_BUCKET
    encoded_path = "/".join(quote(part, safe="") for part in path.split("/"))
    encoded_bucket = quote(bucket, safe="")
    base_url = settings.SUPABASE_URL.rstrip("/")
    endpoint = f"{base_url}/storage/v1/object/upload/sign/{encoded_bucket}/{encoded_path}"
    headers = {
        "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
        "Content-Type": "application/json",
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(endpoint, headers=headers, json={"upsert": False})
            response.raise_for_status()
            signed = response.json()
    except httpx.HTTPStatusError as exc:
        detail = "Supabase Storage could not create an upload link. Check that the short-films bucket exists."
        raise HTTPException(status_code=502, detail=detail) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Could not reach Supabase Storage.") from exc

    token = signed.get("token")
    if not token:
        raise HTTPException(status_code=502, detail="Supabase Storage returned no upload token.")
    upload_url = f"{endpoint}?token={token}"
    public_url = f"{base_url}/storage/v1/object/public/{encoded_bucket}/{encoded_path}"
    return FilmUploadResponse(path=path, token=token, upload_url=upload_url, public_url=public_url)

def film_card(db: Session, film: ShortFilm) -> dict:
    avg, count = db.query(func.avg(FilmCritique.rating), func.count(FilmCritique.id)).filter(FilmCritique.film_id == film.id).first()
    n = int(count or 0)
    mean = round(float(avg), 1) if avg is not None else None
    # Bayesian prior balances average rating and sample size to surface new films fairly.
    score = round(((mean or 6.5) * n + 19.5) / (n + 3), 2)
    critic_rows = db.query(FilmCritique).filter(FilmCritique.film_id == film.id).order_by(FilmCritique.created_at.desc()).all()
    critiques = [{"id":r.id,"username":r.critic.username,"rating":r.rating,"critique":r.critique,"created_at":r.created_at} for r in critic_rows]
    return {"critiques":critiques,"id":film.id,"title":film.title,"logline":film.logline,"synopsis":film.synopsis,"video_url":film.video_url,
            "genre":film.genre,"creator_id":film.creator_id,"creator_username":film.creator.username,
            "average_rating":mean,"critique_count":n,"discovery_score":score,"created_at":film.created_at,
            "ranking_explanation":"Bayesian community score balances ratings with critique count."}

@router.get("")
def list_films(q: str | None=Query(default=None,max_length=100), sort: str=Query(default="for_you",pattern="^(for_you|newest|top_rated)$"), db: Session=Depends(get_db), current_user: User | None=Depends(get_optional_current_user)):
    query=db.query(ShortFilm)
    if q:
        term="%"+q.strip()+"%"
        query=query.filter((ShortFilm.title.ilike(term))|(ShortFilm.logline.ilike(term))|(ShortFilm.synopsis.ilike(term)))
    cards=[film_card(db,film) for film in query.all()]
    if sort=="newest": cards.sort(key=lambda x:x["created_at"],reverse=True)
    elif sort=="top_rated": cards.sort(key=lambda x:(x["average_rating"] or 0,x["critique_count"]),reverse=True)
    else: cards.sort(key=lambda x:(x["discovery_score"],x["created_at"]),reverse=True)
    return {"items":cards,"total":len(cards),"ranking":"bayesian_community_score"}

@router.post("",status_code=status.HTTP_201_CREATED)
def submit_film(payload: FilmSubmission,current_user: User=Depends(get_current_user),db: Session=Depends(get_db)):
    film=ShortFilm(creator_id=current_user.id,title=payload.title.strip(),logline=payload.logline.strip(),synopsis=payload.synopsis.strip(),video_url=embed_url(str(payload.video_url)),genre=payload.genre.strip())
    db.add(film); db.commit(); db.refresh(film)
    return film_card(db,film)

@router.post("/{film_id}/critiques",status_code=status.HTTP_201_CREATED)
def critique_film(film_id:int,payload:CritiqueSubmission,current_user:User=Depends(get_current_user),db:Session=Depends(get_db)):
    film = db.query(ShortFilm).filter(ShortFilm.id==film_id).first()
    if not film:
        raise HTTPException(status_code=404,detail="Film not found.")
    if film.creator_id == current_user.id:
        raise HTTPException(status_code=403,detail="Creators cannot critique their own film.")
    if db.query(FilmCritique.id).filter_by(film_id=film_id,critic_id=current_user.id).first():
        raise HTTPException(status_code=409,detail="You have already critiqued this film.")
    row=FilmCritique(film_id=film_id,critic_id=current_user.id,rating=payload.rating,critique=payload.critique.strip())
    db.add(row); db.commit(); db.refresh(row)
    return {"id":row.id,"film_id":film_id,"rating":row.rating,"critique":row.critique,"username":current_user.username}
