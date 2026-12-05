"""Offline recommendation evaluation metrics: Precision@K, Recall@K, and MAP@K.

Limitations:
- Small datasets: With few rated items per user, holdout splits have high variance.
- Cold-start users: New users without rating history cannot be evaluated with
  collaborative holdouts and rely on genre/popularity fallbacks instead.
"""

from typing import Sequence


def precision_at_k(recommended: Sequence[int], relevant: set[int], k: int) -> float:
    """Fraction of top-K recommended items that are relevant."""
    if k <= 0:
        return 0.0
    top_k = list(recommended[:k])
    if not top_k:
        return 0.0
    hits = sum(1 for item_id in top_k if item_id in relevant)
    return round(hits / len(top_k), 4)


def recall_at_k(recommended: Sequence[int], relevant: set[int], k: int) -> float:
    """Fraction of all relevant items that appear in the top-K recommendations."""
    if k <= 0 or not relevant:
        return 0.0
    top_k = list(recommended[:k])
    hits = sum(1 for item_id in top_k if item_id in relevant)
    return round(hits / len(relevant), 4)


def average_precision_at_k(recommended: Sequence[int], relevant: set[int], k: int) -> float:
    """Average Precision@K for a single user."""
    if k <= 0 or not relevant:
        return 0.0
    score = 0.0
    hits = 0
    for idx, item_id in enumerate(recommended[:k], start=1):
        if item_id in relevant:
            hits += 1
            score += hits / idx
    return round(score / min(len(relevant), k), 4)


def mean_average_precision(
    user_recommendations: dict[int, Sequence[int]],
    user_relevant: dict[int, set[int]],
    k: int = 10,
) -> float:
    """Mean Average Precision@K across all evaluated users."""
    ap_scores = [
        average_precision_at_k(user_recommendations.get(uid, []), rel, k)
        for uid, rel in user_relevant.items()
        if rel
    ]
    if not ap_scores:
        return 0.0
    return round(sum(ap_scores) / len(ap_scores), 4)
