import pytest

from app.store import InMemoryStore


async def test_incr_counts_up(clock):
    store = InMemoryStore(clock=clock)
    assert await store.incr("k", ttl_seconds=60) == 1
    assert await store.incr("k", ttl_seconds=60) == 2
    assert await store.get("k") == 2


async def test_incr_by_amount(clock):
    store = InMemoryStore(clock=clock)
    assert await store.incr("k", ttl_seconds=60, amount=2) == 2


async def test_keys_expire(clock):
    store = InMemoryStore(clock=clock)
    await store.incr("k", ttl_seconds=60)
    clock.advance(61)
    assert await store.get("k") == 0
    assert await store.incr("k", ttl_seconds=60) == 1


async def test_ttl_set_on_first_increment_only(clock):
    store = InMemoryStore(clock=clock)
    await store.incr("k", ttl_seconds=60)
    clock.advance(50)
    await store.incr("k", ttl_seconds=60)
    clock.advance(11)
    assert await store.get("k") == 0


@pytest.mark.parametrize("amount", [0, -1])
async def test_incr_rejects_non_positive_amount(clock, amount):
    store = InMemoryStore(clock=clock)
    with pytest.raises(ValueError):
        await store.incr("k", ttl_seconds=60, amount=amount)
