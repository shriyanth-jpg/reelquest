"""Hybrid Recommendation Engine combining Content-Based (60%) and Collaborative (40%) Filtering."""

from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.ml.collaborative import CollaborativeRecommender
from app.ml.content_based import ContentBasedRecommender
from app.models import Title, UserPreference, UserRating, Watchlist


@dataclass
class HybridRecommendation:
    title: Title
    score: float
    explanation: str
    content_score: float = 0.0
    collaborative_score: float = 0.0


class HybridRecommender:
    """Combines content-based and collaborative signals with cold-start fallback."""

    CONTENT_WEIGHT = 0.60
    COLLAB_WEIGHT = 0.40

    def __init__(self, db: Session):
        self.db = db
        self.titles = db.query(Title).all()
        self.title_map: dict[int, Title] = {t.id: t for t in self.titles}
        self.content_engine = ContentBasedRecommender(self.titles)
        all_ratings = db.query(UserRating).all()
        self.collab_engine = CollaborativeRecommender(all_ratings, min_interactions=2)

    def recommend_for_user(self, user_id: int, top_k: int = 12) -> tuple[list[HybridRecommendation], str]:
        """Generate personalized recommendations and real signal-derived explanations."""
        if not self.titles:
            return [], "no_titles_in_catalogue"

        user_ratings = self.db.query(UserRating).filter(UserRating.user_id == user_id).all()
        user_library = self.db.query(Watchlist).filter(Watchlist.user_id == user_id).all()
        prefs = self.db.query(UserPreference).filter(UserPreference.user_id == user_id).first()

        exclude_ids = {r.title_id for r in user_ratings} | {w.title_id for w in user_library}

        # Build liked-title weights from ratings >= 7 and active/completed library entries
        liked_weights: dict[int, float] = {}
        for r in user_ratings:
            if r.rating >= 7:
                liked_weights[r.title_id] = (r.rating - 5) / 5.0  # 7->0.4, 10->1.0
        for w in user_library:
            if w.status in {"Watched", "Completed", "Currently Watching", "Currently Playing"}:
                liked_weights.setdefault(w.title_id, 0.5)

        content_matches = self.content_engine.recommend_from_liked(liked_weights, exclude_ids, top_k=top_k * 2)
        has_collab = self.collab_engine.has_sufficient_data(user_id)
        collab_scores = (
            self.collab_engine.recommend_for_user(user_id, exclude_ids, top_k=top_k * 2)
            if has_collab
            else {}
        )

        # Cold-start fallback if user has neither content signals nor collaborative neighbors
        if not content_matches and not collab_scores:
            return self._cold_start_fallback(prefs, exclude_ids, top_k)

        # Dynamically adjust weights if collaborative data is insufficient
        if content_matches and collab_scores:
            w_content, w_collab = self.CONTENT_WEIGHT, self.COLLAB_WEIGHT
            strategy = "hybrid_60_40"
        elif content_matches:
            w_content, w_collab = 1.0, 0.0
            strategy = "content_only_insufficient_collab"
        else:
            w_content, w_collab = 0.0, 1.0
            strategy = "collaborative_only"

        candidate_ids = set(content_matches.keys()) | set(collab_scores.keys())
        results: list[HybridRecommendation] = []

        for tid in candidate_ids:
            title_obj = self.title_map.get(tid)
            if title_obj is None:
                continue

            c_match = content_matches.get(tid)
            c_score = c_match.score if c_match else 0.0
            cf_score = collab_scores.get(tid, 0.0)
            final_score = round((w_content * c_score) + (w_collab * cf_score), 4)

            explanation = self._build_explanation(title_obj, c_match, cf_score, prefs)
            results.append(
                HybridRecommendation(
                    title=title_obj,
                    score=final_score,
                    explanation=explanation,
                    content_score=c_score,
                    collaborative_score=cf_score,
                )
            )

        results.sort(key=lambda item: item.score, reverse=True)
        return results[:top_k], strategy

    def _build_explanation(self, title_obj: Title, c_match, cf_score: float, prefs: UserPreference | None) -> str:
        if c_match and c_match.source_title and cf_score > 0:
            return f"Similar to {c_match.source_title} & popular with similar users"
        if c_match and c_match.source_title:
            return f"Similar to your highly rated title: {c_match.source_title}"
        if cf_score > 0:
            return "Popular among users with similar preferences"
        if prefs and prefs.favourite_genres:
            overlap = set(g.lower() for g in prefs.favourite_genres) & set(
                g.lower() for g in (title_obj.genres or [])
            )
            if overlap:
                return f"Because you enjoy {next(iter(overlap)).title()}"
        return "Recommended based on your entertainment activity"

    def _cold_start_fallback(
        self,
        prefs: UserPreference | None,
        exclude_ids: set[int],
        top_k: int,
    ) -> tuple[list[HybridRecommendation], str]:
        fav_genres = {g.lower() for g in (prefs.favourite_genres if prefs else [])}
        scored: list[HybridRecommendation] = []

        for title_obj in self.titles:
            if title_obj.id in exclude_ids:
                continue
            title_genres = {g.lower() for g in (title_obj.genres or [])}
            overlap = fav_genres & title_genres
            base_pop = (title_obj.metadata_rating or 5.0) / 10.0
            genre_boost = 0.4 * len(overlap)
            score = round(base_pop + genre_boost, 4)

            if overlap:
                matched_genre = next(iter(overlap)).title()
                explanation = f"Because you enjoy {matched_genre}"
            else:
                explanation = "Top-rated & trending across REELQUEST"

            scored.append(HybridRecommendation(title=title_obj, score=score, explanation=explanation))

        scored.sort(key=lambda item: item.score, reverse=True)
        return scored[:top_k], "cold_start_fallback"
