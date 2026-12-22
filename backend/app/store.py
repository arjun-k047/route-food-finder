"""Counter store used for rate limiting and the cost guard.

Only counters live here. No Google content (names, ratings, addresses) is ever
stored, in line with the Google Maps Platform caching terms.
"""

import time
from collections.abc import Callable
from typing import Protocol

Clock = Callable[[], float]


class Store(Protocol):
    async def incr(self, key: str, ttl_seconds: int, amount: int = 1) -> int:
        """Add `amount` to a counter, setting its expiry when it is created."""
        ...

    async def get(self, key: str) -> int:
        """Return the counter's value, or 0 if it does not exist."""
        ...

    async def close(self) -> None: ...


class InMemoryStore:
    """Single-process store for tests and local development."""

    def __init__(self, clock: Clock = time.time) -> None:
        self._clock = clock
        self._data: dict[str, tuple[int, float]] = {}

    def _live(self, key: str) -> tuple[int, float] | None:
        entry = self._data.get(key)
        if entry and entry[1] <= self._clock():
            del self._data[key]
            return None
        return entry

    async def incr(self, key: str, ttl_seconds: int, amount: int = 1) -> int:
        if amount < 1:
            raise ValueError("amount must be positive")
        entry = self._live(key)
        if entry is None:
            entry = (0, self._clock() + ttl_seconds)
        value = entry[0] + amount
        self._data[key] = (value, entry[1])
        return value

    async def get(self, key: str) -> int:
        entry = self._live(key)
        return entry[0] if entry else 0

    async def close(self) -> None:
        self._data.clear()


# INCRBY and EXPIRE in one atomic step, so a counter can never be left without a TTL.
_INCR_WITH_TTL = """
local value = redis.call('INCRBY', KEYS[1], ARGV[1])
if value == tonumber(ARGV[1]) then
  redis.call('EXPIRE', KEYS[1], ARGV[2])
end
return value
"""


class RedisStore:
    """Redis-backed store (for example Upstash over rediss://)."""

    def __init__(self, url: str) -> None:
        from redis.asyncio import Redis

        self._redis = Redis.from_url(url, decode_responses=True, socket_timeout=5)
        self._script = self._redis.register_script(_INCR_WITH_TTL)

    async def incr(self, key: str, ttl_seconds: int, amount: int = 1) -> int:
        if amount < 1:
            raise ValueError("amount must be positive")
        return int(await self._script(keys=[key], args=[amount, ttl_seconds]))

    async def get(self, key: str) -> int:
        value = await self._redis.get(key)
        return int(value) if value is not None else 0

    async def close(self) -> None:
        await self._redis.aclose()
