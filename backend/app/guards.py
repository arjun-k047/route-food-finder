"""Per-client rate limiting and a global daily cap on Google API calls."""

import math
import time
from datetime import UTC, datetime

from app.store import Clock, Store

WINDOW_SECONDS = 60


class RateLimiter:
    """Fixed one-minute window per client."""

    def __init__(self, store: Store, limit: int, clock: Clock = time.time) -> None:
        self._store = store
        self._limit = limit
        self._clock = clock

    async def hit(self, client_id: str) -> tuple[bool, int]:
        """Record a request. Returns (allowed, seconds until the window resets)."""
        now = self._clock()
        window = int(now // WINDOW_SECONDS)
        count = await self._store.incr(f"rl:{client_id}:{window}", WINDOW_SECONDS)
        retry_after = max(1, math.ceil((window + 1) * WINDOW_SECONDS - now))
        return count <= self._limit, retry_after


class CostGuard:
    """Caps billable Google calls per UTC day across all users."""

    def __init__(self, store: Store, budget: int, clock: Clock = time.time) -> None:
        self._store = store
        self._budget = budget
        self._clock = clock

    def _key(self) -> str:
        day = datetime.fromtimestamp(self._clock(), tz=UTC).strftime("%Y-%m-%d")
        return f"cost:{day}"

    async def reserve(self, calls: int = 1) -> bool:
        """Reserve calls before making them. False means the day's budget is spent."""
        used = await self._store.incr(self._key(), ttl_seconds=2 * 24 * 60 * 60, amount=calls)
        return used <= self._budget

    async def used(self) -> int:
        return await self._store.get(self._key())
