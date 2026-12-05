"""Lightweight in-memory sliding-window rate limiter for sensitive endpoints."""

import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status


class RateLimiter:
    """Callable FastAPI dependency enforcing per-IP request limits."""

    def __init__(self, max_requests: int = 10, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def __call__(self, request: Request) -> None:
        client_ip = request.client.host if request.client else "unknown"
        key = f"{client_ip}:{request.url.path}"
        now = time.monotonic()
        cutoff = now - self.window_seconds

        bucket = self._hits[key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()

        if len(bucket) >= self.max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please try again shortly.",
            )

        bucket.append(now)

    def reset(self) -> None:
        """Clear stored rate-limit buckets (useful for tests)."""
        self._hits.clear()


auth_rate_limiter = RateLimiter(max_requests=20, window_seconds=60)
