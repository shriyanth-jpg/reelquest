"""User-based Collaborative Filtering using Pandas, NumPy, and Cosine Similarity."""

from typing import Sequence

import numpy as np
import pandas as pd
from sklearn.metrics.pairwise import cosine_similarity

from app.models import UserRating


class CollaborativeRecommender:
    """Finds users with similar rating patterns and recommends unseen titles."""

    def __init__(self, ratings: Sequence[UserRating], min_interactions: int = 2):
        self.min_interactions = min_interactions
        self.matrix: pd.DataFrame = pd.DataFrame()
        self.user_similarity: pd.DataFrame = pd.DataFrame()

        if not ratings:
            return

        df = pd.DataFrame(
            [{"user_id": r.user_id, "title_id": r.title_id, "rating": float(r.rating)} for r in ratings]
        )
        # Pivot into user-item interaction matrix
        matrix = df.pivot_table(index="user_id", columns="title_id", values="rating", fill_value=0.0)

        # Keep users meeting the minimum interaction threshold to reduce noise in sparse data
        interaction_counts = (matrix > 0).sum(axis=1)
        active_users = interaction_counts[interaction_counts >= self.min_interactions].index
        matrix = matrix.loc[active_users]

        if matrix.shape[0] < 2 or matrix.shape[1] < 1:
            return

        self.matrix = matrix
        sim_values = cosine_similarity(matrix.values)
        self.user_similarity = pd.DataFrame(sim_values, index=matrix.index, columns=matrix.index)

    def has_sufficient_data(self, user_id: int) -> bool:
        """Check whether the target user has enough overlap with other users."""
        if self.user_similarity.empty or user_id not in self.user_similarity.index:
            return False
        neighbors = self.user_similarity.loc[user_id].drop(labels=[user_id], errors="ignore")
        return bool((neighbors > 0).any())

    def recommend_for_user(
        self,
        user_id: int,
        exclude_ids: set[int],
        top_k: int = 20,
    ) -> dict[int, float]:
        """Return normalized collaborative affinity scores in [0, 1] for candidate titles."""
        if not self.has_sufficient_data(user_id):
            return {}

        sims = self.user_similarity.loc[user_id].drop(labels=[user_id], errors="ignore")
        positive_sims = sims[sims > 0]
        if positive_sims.empty:
            return {}

        neighbor_ratings = self.matrix.loc[positive_sims.index]
        # Weighted sum of neighbor ratings for each item
        weighted_scores = np.dot(positive_sims.values, neighbor_ratings.values)
        sim_sums = np.dot(positive_sims.values, (neighbor_ratings.values > 0).astype(float))

        predicted: dict[int, float] = {}
        for col_idx, title_id in enumerate(self.matrix.columns):
            tid = int(title_id)
            if tid in exclude_ids or sim_sums[col_idx] == 0:
                continue
            avg_pred = float(weighted_scores[col_idx] / sim_sums[col_idx])
            if avg_pred >= 6.0:  # Only recommend titles similar users actually enjoyed
                predicted[tid] = avg_pred / 10.0

        if not predicted:
            return {}

        sorted_items = sorted(predicted.items(), key=lambda x: x[1], reverse=True)[:top_k]
        return {tid: round(score, 4) for tid, score in sorted_items}
