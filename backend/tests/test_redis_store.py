"""Runs only when REDIS_TEST_URL points at a disposable Redis (for example a local container)."""

import os
import uuid

import pytest

from app.store import RedisStore

URL = os.environ.get("REDIS_TEST_URL")
pytestmark = pytest.mark.skipif(not URL, reason="REDIS_TEST_URL not set")


async def test_redis_incr_sets_ttl_once():
    store = RedisStore(URL)
    key = f"test:{uuid.uuid4()}"
    try:
        assert await store.incr(key, ttl_seconds=30) == 1
        assert await store.incr(key, ttl_seconds=30, amount=2) == 3
        assert await store.get(key) == 3
        ttl = await store._redis.ttl(key)
        assert 0 < ttl <= 30
    finally:
        await store._redis.delete(key)
        await store.close()
