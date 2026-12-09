"""FastAPI application entrypoint for REELQUEST."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import auth, filmmakers, library, ratings, recommendations, reviews, series_submissions, titles, users
from app.core.config import get_settings
from app.db.database import Base, check_db_connection, engine
import app.models  # noqa: F401 - register ORM models before metadata.create_all

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Validate production security settings and initialize local dev DB tables."""
    if settings.ENVIRONMENT == "production":
        if settings.JWT_SECRET_KEY.startswith("dev-only") or len(settings.JWT_SECRET_KEY) < 32:
            raise RuntimeError("JWT_SECRET_KEY must be set to a strong 32+ character secret in production.")
    elif settings.ENVIRONMENT == "development":
        Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="AI-powered discovery and community for movies and TV series",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(filmmakers.router)
app.include_router(users.router)
app.include_router(titles.router)
app.include_router(ratings.router)
app.include_router(reviews.router)
app.include_router(library.router)
app.include_router(series_submissions.router)
app.include_router(recommendations.router)


@app.get("/")
def read_root():
    """Root endpoint returning basic API metadata."""
    return {
        "name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "running",
        "docs": "/docs",
    }


@app.get("/api/health")
def health_check():
    """Verify API availability and database connectivity."""
    db_ok, db_detail = check_db_connection()
    return {
        "status": "ok" if db_ok else "degraded",
        "app": settings.APP_NAME,
        "environment": settings.ENVIRONMENT,
        "database": {
            "connected": db_ok,
            "detail": db_detail,
        },
    }
