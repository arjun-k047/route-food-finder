"""Single-location mode: rank places around one point."""

import pytest
from fastapi.testclient import TestClient

from app.clients.models import Place
from app.main import create_app
from app.ranking import DISTANCE_PENALTY_PER_KM, review_weighted

# 0.009 degrees of latitude is about 1 km.
CENTER = (12.9716, 77.5946)


def at_km(km: float, **kwargs) -> Place:
    defaults = dict(
        id=f"km-{km}",
        name=f"Place {km} km out",
        rating=4.5,
        user_rating_count=500,
        latitude=CENTER[0] + km * 0.008993,
        longitude=CENTER[1],
        google_maps_uri="https://maps.google.com/?cid=9",
    )
    defaults.update(kwargs)
    return Place(**defaults)


@pytest.fixture
def nearby_places(places_client):
    places_client.located = CENTER
    places_client.nearby = [at_km(0.5), at_km(3.0)]
    return places_client


def test_named_place_is_located_then_searched(client, nearby_places):
    response = client.post("/api/nearby", json={"location": "Example Market, Exampletown"})
    assert response.status_code == 200
    assert nearby_places.locate_calls == ["Example Market, Exampletown"]
    assert len(nearby_places.nearby_calls) == 1
    call = nearby_places.nearby_calls[0]
    assert (call.latitude, call.longitude) == CENTER
    assert call.radius_meters == 5000
    assert call.filters.min_rating == 4.0
    body = response.json()
    assert body["center"] == {"latitude": CENTER[0], "longitude": CENTER[1]}
    assert body["radius_km"] == 5
    assert body["attribution"] == "Google Maps"


def test_lat_lng_skips_the_locate_call(client, nearby_places):
    response = client.post("/api/nearby", json={"location": "12.9716, 77.5946", "radius_km": 2})
    assert response.status_code == 200
    assert nearby_places.locate_calls == []
    call = nearby_places.nearby_calls[0]
    assert (call.latitude, call.longitude) == CENTER
    assert call.radius_meters == 2000


def test_places_carry_distance_score_and_reason(client, nearby_places):
    body = client.post("/api/nearby", json={"location": "12.9716,77.5946"}).json()
    first = body["places"][0]
    assert first["id"] == "km-0.5"
    assert first["distance_km"] == pytest.approx(0.5, abs=0.02)
    assert first["along_route_km"] is None
    expected = review_weighted(4.5, 500) - DISTANCE_PENALTY_PER_KM * first["distance_km"]
    assert first["score"] == pytest.approx(expected, abs=1e-3)
    assert first["reason"] == "4.5 from 500 reviews, 0.5 km away"


def test_closer_place_wins_a_near_tie_but_not_a_clear_gap(client, nearby_places):
    nearby_places.nearby = [
        at_km(4.0, id="far-slightly-better", rating=4.6),
        at_km(0.5, id="near", rating=4.5),
        at_km(3.0, id="far-much-better", rating=4.9, user_rating_count=3000),
    ]
    body = client.post("/api/nearby", json={"location": "12.9716,77.5946"}).json()
    assert [p["id"] for p in body["places"]] == ["far-much-better", "near", "far-slightly-better"]


def test_places_outside_the_radius_or_rating_are_dropped(client, nearby_places):
    nearby_places.nearby = [
        at_km(1.0, id="inside"),
        at_km(2.5, id="outside"),
        at_km(1.5, id="low", rating=3.9),
        at_km(1.0, id="no-location", latitude=None, longitude=None),
    ]
    body = client.post("/api/nearby", json={"location": "12.9716,77.5946", "radius_km": 2}).json()
    assert [p["id"] for p in body["places"]] == ["inside"]


def test_max_results_caps_the_list(client, nearby_places):
    nearby_places.nearby = [at_km(0.1 * i, id=f"p{i}") for i in range(1, 9)]
    payload = {"location": "12.9716,77.5946", "filters": {"max_results": 3}}
    body = client.post("/api/nearby", json=payload).json()
    assert len(body["places"]) == 3


def test_unknown_place_returns_404_without_searching(client, nearby_places):
    nearby_places.located = None
    response = client.post("/api/nearby", json={"location": "Nowhere Special"})
    assert response.status_code == 404
    assert response.json()["detail"] == "Could not find that place."
    assert nearby_places.nearby_calls == []


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"location": ""},
        {"location": "x" * 201},
        {"location": "Exampletown", "radius_km": 3},
        {"location": "Exampletown", "extra": True},
    ],
)
def test_invalid_requests_rejected_without_google_calls(client, nearby_places, payload):
    assert client.post("/api/nearby", json=payload).status_code == 422
    assert nearby_places.locate_calls == [] and nearby_places.nearby_calls == []


def test_upstream_failure_returns_502(client, nearby_places):
    nearby_places.error = RuntimeError("upstream said test-server-key")
    response = client.post("/api/nearby", json={"location": "Exampletown"})
    assert response.status_code == 502
    assert "test-server-key" not in response.text


def test_named_search_counts_two_calls_against_the_budget(
    settings, routes_client, nearby_places, store, clock
):
    settings.daily_google_call_budget = 1
    app = create_app(
        settings=settings,
        routes_client=routes_client,
        places_client=nearby_places,
        store=store,
        clock=clock,
    )
    with TestClient(app) as c:
        response = c.post("/api/nearby", json={"location": "Exampletown"})
    assert response.status_code == 503
    assert nearby_places.locate_calls == ["Exampletown"]
    assert nearby_places.nearby_calls == []


def test_shares_the_rate_limit_with_route_search(client, nearby_places):
    for _ in range(5):
        assert client.post("/api/nearby", json={"location": "12.9716,77.5946"}).status_code == 200
    response = client.post("/api/search", json={"origin": "A town", "destination": "B town"})
    assert response.status_code == 429


def test_missing_server_key_returns_503(settings, routes_client, nearby_places, store, clock):
    settings.google_maps_api_key = ""
    app = create_app(
        settings=settings,
        routes_client=routes_client,
        places_client=nearby_places,
        store=store,
        clock=clock,
    )
    with TestClient(app) as c:
        assert c.post("/api/nearby", json={"location": "Exampletown"}).status_code == 503
    assert nearby_places.locate_calls == []
