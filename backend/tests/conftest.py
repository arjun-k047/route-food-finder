"""Shared fixtures: the app is always built with fakes, so tests never call Google."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.clients.fakes import FakePlacesClient, FakeRoutesClient
from app.clients.models import Place, Route
from app.config import Settings
from app.main import create_app
from app.store import InMemoryStore

SAMPLE_ROUTE = Route(
    encoded_polyline="_p~iF~ps|U_ulLnnqC_mqNvxq`@",
    distance_meters=142_000,
    duration_seconds=9_000,
)

SAMPLE_PLACES = [
    Place(
        id="place-001",
        name="Example Highway Kitchen",
        rating=4.6,
        user_rating_count=1200,
        address="12 Sample Road, Exampletown",
        latitude=12.90,
        longitude=77.60,
        google_maps_uri="https://maps.google.com/?cid=1",
        open_now=True,
        price_level="PRICE_LEVEL_MODERATE",
    ),
    Place(
        id="place-002",
        name="Sample Roadside Cafe",
        rating=4.2,
        user_rating_count=310,
        address="48 Demo Street, Sampleville",
        latitude=13.10,
        longitude=77.90,
        google_maps_uri="https://maps.google.com/?cid=2",
        open_now=False,
        price_level=None,
    ),
]


class FakeClock:
    def __init__(self, now: float = 1_767_225_600.0) -> None:  # 2026-01-01T00:00:00Z
        self.now = now

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock()


@pytest.fixture
def settings() -> Settings:
    return Settings(
        google_maps_api_key="test-server-key",
        google_maps_browser_key="test-browser-key",
        google_maps_map_id="test-map-id",
        rate_limit_per_minute=5,
        daily_google_call_budget=20,
    )


@pytest.fixture
def routes_client() -> FakeRoutesClient:
    return FakeRoutesClient(route=SAMPLE_ROUTE)


@pytest.fixture
def places_client() -> FakePlacesClient:
    return FakePlacesClient(places=list(SAMPLE_PLACES))


@pytest.fixture
def store(clock: FakeClock) -> InMemoryStore:
    return InMemoryStore(clock=clock)


@pytest.fixture
def client(settings, routes_client, places_client, store, clock) -> Iterator[TestClient]:
    app = create_app(
        settings=settings,
        routes_client=routes_client,
        places_client=places_client,
        store=store,
        clock=clock,
    )
    with TestClient(app) as test_client:
        yield test_client
