import pytest

VALID = {"origin": "Exampletown", "destination": "Sampleville"}


def test_search_returns_route_and_places(client):
    response = client.post("/api/search", json=VALID)
    assert response.status_code == 200
    body = response.json()
    assert body["route"] == {
        "encoded_polyline": "_p~iF~ps|U_ulLnnqC_mqNvxq`@",
        "distance_meters": 142_000,
        "duration_seconds": 9_000,
    }
    assert [p["id"] for p in body["places"]] == ["place-001", "place-002"]
    assert body["places"][0]["name"] == "Example Highway Kitchen"
    assert body["places"][0]["google_maps_uri"].startswith("https://")


def test_search_passes_route_polyline_to_places(client, routes_client, places_client):
    client.post("/api/search", json=VALID)
    assert routes_client.calls == [("Exampletown", "Sampleville")]
    assert len(places_client.calls) == 1
    call = places_client.calls[0]
    assert call.encoded_polyline == "_p~iF~ps|U_ulLnnqC_mqNvxq`@"


def test_default_filters(client, places_client):
    client.post("/api/search", json=VALID)
    filters = places_client.calls[0].filters
    assert filters.min_rating == 4.0
    assert filters.open_now is False
    assert filters.max_results == 10
    assert filters.query == "restaurant"
    assert filters.price_levels == []


def test_custom_filters_forwarded(client, places_client):
    payload = {
        **VALID,
        "filters": {
            "min_rating": 4.5,
            "open_now": True,
            "max_results": 5,
            "query": "vegetarian restaurant",
            "price_levels": ["PRICE_LEVEL_INEXPENSIVE"],
        },
    }
    assert client.post("/api/search", json=payload).status_code == 200
    filters = places_client.calls[0].filters
    assert filters.min_rating == 4.5
    assert filters.open_now is True
    assert filters.max_results == 5
    assert filters.query == "vegetarian restaurant"
    assert filters.price_levels == ["PRICE_LEVEL_INEXPENSIVE"]


def test_results_below_min_rating_are_dropped(client):
    payload = {**VALID, "filters": {"min_rating": 4.5}}
    body = client.post("/api/search", json=payload).json()
    assert [p["id"] for p in body["places"]] == ["place-001"]


def test_results_sorted_by_rating_then_review_count(client, places_client):
    places_client.places.reverse()
    body = client.post("/api/search", json=VALID).json()
    assert [p["id"] for p in body["places"]] == ["place-001", "place-002"]


def test_response_carries_google_attribution(client):
    body = client.post("/api/search", json=VALID).json()
    assert body["attribution"] == "Google Maps"


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"origin": "Exampletown"},
        {"origin": "", "destination": "Sampleville"},
        {"origin": "   ", "destination": "Sampleville"},
        {"origin": "x" * 201, "destination": "Sampleville"},
        {**VALID, "filters": {"min_rating": 5.5}},
        {**VALID, "filters": {"min_rating": -1}},
        {**VALID, "filters": {"max_results": 0}},
        {**VALID, "filters": {"max_results": 21}},
        {**VALID, "filters": {"price_levels": ["PRICE_LEVEL_FREE_LUNCH"]}},
        {**VALID, "filters": {"query": ""}},
        {**VALID, "unexpected": "field"},
    ],
)
def test_invalid_requests_rejected_without_google_calls(
    client, routes_client, places_client, payload
):
    response = client.post("/api/search", json=payload)
    assert response.status_code == 422
    assert routes_client.calls == []
    assert places_client.calls == []


def test_same_origin_and_destination_rejected(client, routes_client):
    response = client.post("/api/search", json={"origin": "A Town", "destination": " a town "})
    assert response.status_code == 422
    assert routes_client.calls == []


def test_no_route_found_returns_404(client, routes_client, places_client):
    routes_client.route = None
    response = client.post("/api/search", json=VALID)
    assert response.status_code == 404
    assert response.json()["detail"] == "No driving route found between those places."
    assert places_client.calls == []


def test_upstream_failure_returns_502_without_leaking_details(client, routes_client):
    routes_client.error = RuntimeError("boom: key=test-server-key")
    response = client.post("/api/search", json=VALID)
    assert response.status_code == 502
    assert "test-server-key" not in response.text
    assert response.json()["detail"] == "The maps service is unavailable. Please try again."


def test_missing_server_key_returns_503(settings, routes_client, places_client, store, clock):
    from fastapi.testclient import TestClient

    from app.main import create_app

    settings.google_maps_api_key = ""
    app = create_app(
        settings=settings,
        routes_client=routes_client,
        places_client=places_client,
        store=store,
        clock=clock,
    )
    with TestClient(app) as c:
        response = c.post("/api/search", json=VALID)
    assert response.status_code == 503
    assert routes_client.calls == []


def test_places_carry_position_score_and_reason(client, places_client):
    from app.clients.models import Place

    # Sample route runs (38.5,-120.2) -> (40.7,-120.95) -> (43.252,-126.453).
    places_client.places = [
        Place(
            id="end",
            name="Near the end",
            rating=4.5,
            user_rating_count=500,
            latitude=43.25,
            longitude=-126.45,
        ),
        Place(
            id="start",
            name="Near the start",
            rating=4.5,
            user_rating_count=500,
            latitude=38.5,
            longitude=-120.2,
        ),
    ]
    body = client.post("/api/search", json=VALID).json()
    by_id = {p["id"]: p for p in body["places"]}
    assert by_id["start"]["along_route_km"] < 1
    assert by_id["end"]["along_route_km"] > 500
    assert by_id["start"]["score"] == pytest.approx(by_id["end"]["score"])
    assert by_id["start"]["reason"].startswith("4.5 from 500 reviews")


def test_route_results_ranked_by_review_weighted_score(client, places_client):
    from app.clients.models import Place

    places_client.places = [
        Place(
            id="thin", name="Thin", rating=5.0, user_rating_count=3, latitude=38.5, longitude=-120.2
        ),
        Place(
            id="solid",
            name="Solid",
            rating=4.6,
            user_rating_count=2000,
            latitude=40.7,
            longitude=-120.95,
        ),
    ]
    body = client.post("/api/search", json=VALID).json()
    assert [p["id"] for p in body["places"]] == ["solid", "thin"]
