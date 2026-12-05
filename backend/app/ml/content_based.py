"""Content-Based Filtering using TF-IDF Vectorization and Cosine Similarity."""

from dataclasses import dataclass
from typing import Sequence

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.models import Title


def build_feature_soup(title: Title) -> str:
    """Combine title metadata (genres, media_type, title, description) into one text document.

    Genres are repeated twice to give category alignment stronger weight than incidental words.
    """
    genres_text = " ".join(title.genres or [])
    media_token = f"media_{title.media_type}"
    parts = [
        title.title or "",
        media_token,
        genres_text,
        genres_text,
        title.description or "",
    ]
    return " ".join(part for part in parts if part).strip()


@dataclass
class ContentMatch:
    title_id: int
    score: float
    source_title: str | None = None


class ContentBasedRecommender:
    """Computes item-item similarity using TF-IDF + Cosine Similarity."""

    def __init__(self, titles: Sequence[Title]):
        self.titles = list(titles)
        self.id_to_idx: dict[int, int] = {t.id: idx for idx, t in enumerate(self.titles)}
        self.idx_to_title: dict[int, Title] = {idx: t for idx, t in enumerate(self.titles)}
        self.similarity_matrix: np.ndarray | None = None

        if len(self.titles) >= 2:
            corpus = [build_feature_soup(t) for t in self.titles]
            vectorizer = TfidfVectorizer(
                stop_words="english",
                ngram_range=(1, 2),
                max_features=5000,
            )
            tfidf_matrix = vectorizer.fit_transform(corpus)
            self.similarity_matrix = cosine_similarity(tfidf_matrix, tfidf_matrix)

    def get_similar_titles(self, title_id: int, top_k: int = 10) -> list[ContentMatch]:
        """Return top-K most similar titles to a given title_id."""
        if self.similarity_matrix is None or title_id not in self.id_to_idx:
            return []

        idx = self.id_to_idx[title_id]
        target_title = self.idx_to_title[idx].title
        scores = self.similarity_matrix[idx]

        ranked_indices = np.argsort(scores)[::-1]
        matches: list[ContentMatch] = []
        for candidate_idx in ranked_indices:
            if candidate_idx == idx:
                continue
            sim_score = float(scores[candidate_idx])
            if sim_score <= 0.0:
                continue
            matches.append(
                ContentMatch(
                    title_id=self.idx_to_title[int(candidate_idx)].id,
                    score=sim_score,
                    source_title=target_title,
                )
            )
            if len(matches) >= top_k:
                break
        return matches

    def recommend_from_liked(
        self,
        liked_title_weights: dict[int, float],
        exclude_ids: set[int],
        top_k: int = 20,
    ) -> dict[int, ContentMatch]:
        """Score candidate titles based on weighted cosine similarity to liked titles."""
        if self.similarity_matrix is None or not liked_title_weights:
            return {}

        valid_liked = {tid: w for tid, w in liked_title_weights.items() if tid in self.id_to_idx}
        if not valid_liked:
            return {}

        scores_by_candidate: dict[int, float] = {}
        best_source_by_candidate: dict[int, tuple[float, str]] = {}

        for liked_id, weight in valid_liked.items():
            liked_idx = self.id_to_idx[liked_id]
            liked_name = self.idx_to_title[liked_idx].title
            row = self.similarity_matrix[liked_idx]

            for cand_idx, sim in enumerate(row):
                cand_id = self.idx_to_title[cand_idx].id
                if cand_id in exclude_ids:
                    continue
                weighted_sim = float(sim) * weight
                if weighted_sim <= 0.0:
                    continue

                scores_by_candidate[cand_id] = scores_by_candidate.get(cand_id, 0.0) + weighted_sim
                prev_best = best_source_by_candidate.get(cand_id)
                if prev_best is None or weighted_sim > prev_best[0]:
                    best_source_by_candidate[cand_id] = (weighted_sim, liked_name)

        if not scores_by_candidate:
            return {}

        max_score = max(scores_by_candidate.values()) or 1.0
        sorted_items = sorted(scores_by_candidate.items(), key=lambda x: x[1], reverse=True)[:top_k]

        return {
            cid: ContentMatch(
                title_id=cid,
                score=round(raw_score / max_score, 4),
                source_title=best_source_by_candidate[cid][1],
            )
            for cid, raw_score in sorted_items
        }
