"""The real Google clients, exercised against httpx.MockTransport (no network)."""

import json

import httpx
import pytest

from app.clients.google import GooglePlacesClient, GoogleRoutesClient, UpstreamError
from app.clients.models import SearchFilters

KEY = "test-server-key"


def transport(handler):
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


async def test_routes_request_shape_and_parsing():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["headers"] = request.headers
        seen["body"] = json.loads(request.content)
        return httpx.Response(
            200,
            json={
                "routes": [
                    {
                        "distanceMeters": 1500,
                        "duration": "420s",
                        "polyline": {"encodedPolyline": "abc"},
                    }
                ]
            },
        )

    async with transport(handler) as http:
        route = await GoogleRoutesClient(KEY, http).compute_route("Exampletown", "Sampleville")

    assert seen["url"] == "https://routes.googleapis.com/directions/v2:computeRoutes"
    assert seen["headers"]["x-goog-api-key"] == KEY
    assert seen["headers"]["x-goog-fieldmask"] == (
        "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline"
    )
    assert seen["body"]["origin"] == {"address": "Exampletown"}
    assert seen["body"]["destination"] == {"address": "Sampleville"}
    assert seen["body"]["travelMode"] == "DRIVE"
    assert seen["body"]["polylineEncoding"] == "ENCODED_POLYLINE"
    assert route.encoded_polyline == "abc"
    assert route.distance_meters == 1500
    assert route.duration_seconds == 420


async def test_routes_accepts_lat_lng_waypoints():
    seen = {}

    def handler(request):
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"routes": []})

    async with transport(handler) as http:
        await GoogleRoutesClient(KEY, http).compute_route("12.97,77.59", "Sampleville")

    assert seen["body"]["origin"] == {
        "location": {"latLng": {"latitude": 12.97, "longitude": 77.59}}
    }


async def test_routes_empty_response_means_no_route():
    async with transport(lambda r: httpx.Response(200, json={})) as http:
        assert await GoogleRoutesClient(KEY, http).compute_route("A", "B") is None


async def test_routes_http_error_raises_upstream_error_without_key():
    async with transport(lambda r: httpx.Response(403, json={"error": "denied"})) as http:
        with pytest.raises(UpstreamError) as exc:
            await GoogleRoutesClient(KEY, http).compute_route("A", "B")
    assert KEY not in str(exc.value)


async def test_places_request_shape_and_parsing():
    seen = {}

    def handler(request):
        seen["url"] = str(request.url)
        seen["headers"] = request.headers
        seen["body"] = json.loads(request.content)
        return httpx.Response(
            200,
            json={
                "places": [
                    {
                        "id": "place-001",
                        "displayName": {"text": "Example Highway Kitchen", "languageCode": "en"},
                        "rating": 4.6,
                        "userRatingCount": 1200,
                        "formattedAddress": "12 Sample Road",
                        "location": {"latitude": 12.9, "longitude": 77.6},
                        "googleMapsUri": "https://maps.google.com/?cid=1",
                        "currentOpeningHours": {"openNow": True},
                        "priceLevel": "PRICE_LEVEL_MODERATE",
                    },
                    {"id": "place-002", "displayName": {"text": "No Rating Yet"}},
                ]
            },
        )

    filters = SearchFilters(
        min_rating=4.0,
        open_now=True,
        max_results=5,
        query="restaurant",
        price_levels=["PRICE_LEVEL_MODERATE"],
    )
    async with transport(handler) as http:
        places = await GooglePlacesClient(KEY, http).search_along_route("abc", filters)

    assert seen["url"] == "https://places.googleapis.com/v1/places:searchText"
    assert seen["headers"]["x-goog-api-key"] == KEY
    mask = seen["headers"]["x-goog-fieldmask"].split(",")
    assert "places.id" in mask and "places.rating" in mask
    assert all(field.startswith("places.") for field in mask)
    assert seen["body"] == {
        "textQuery": "restaurant",
        "includedType": "restaurant",
        "searchAlongRouteParameters": {"polyline": {"encodedPolyline": "abc"}},
        "minRating": 4.0,
        "openNow": True,
        "pageSize": 5,
        "priceLevels": ["PRICE_LEVEL_MODERATE"],
    }
    assert places[0].id == "place-001"
    assert places[0].name == "Example Highway Kitchen"
    assert places[0].open_now is True
    assert places[1].rating is None
    assert places[1].latitude is None


async def test_places_omits_empty_price_levels():
    seen = {}

    def handler(request):
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={})

    async with transport(handler) as http:
        places = await GooglePlacesClient(KEY, http).search_along_route("abc", SearchFilters())
    assert "priceLevels" not in seen["body"]
    assert places == []


async def test_places_network_error_raises_upstream_error():
    def handler(request):
        raise httpx.ConnectError("unreachable")

    async with transport(handler) as http:
        with pytest.raises(UpstreamError):
            await GooglePlacesClient(KEY, http).search_along_route("abc", SearchFilters())


async def test_locate_asks_for_one_location_only():
    seen = {}

    def handler(request):
        seen["headers"] = request.headers
        seen["body"] = json.loads(request.content)
        return httpx.Response(
            200, json={"places": [{"location": {"latitude": 12.97, "longitude": 77.59}}]}
        )

    async with transport(handler) as http:
        point = await GooglePlacesClient(KEY, http).locate("Example Market")
    assert point == (12.97, 77.59)
    assert seen["headers"]["x-goog-fieldmask"] == "places.location"
    assert seen["body"] == {"textQuery": "Example Market", "pageSize": 1}


async def test_locate_returns_none_when_nothing_matches():
    async with transport(lambda request: httpx.Response(200, json={})) as http:
        assert await GooglePlacesClient(KEY, http).locate("Nowhere") is None


async def test_search_nearby_biases_to_a_circle():
    seen = {}

    def handler(request):
        seen["url"] = str(request.url)
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"places": [{"id": "p1", "displayName": {"text": "A"}}]})

    filters = SearchFilters(min_rating=4.5, open_now=True, max_results=7)
    async with transport(handler) as http:
        places = await GooglePlacesClient(KEY, http).search_nearby(12.97, 77.59, 5000, filters)
    assert seen["url"] == "https://places.googleapis.com/v1/places:searchText"
    assert seen["body"] == {
        "textQuery": "restaurant",
        "includedType": "restaurant",
        "locationBias": {
            "circle": {"center": {"latitude": 12.97, "longitude": 77.59}, "radius": 5000.0}
        },
        "minRating": 4.5,
        "openNow": True,
        "pageSize": 7,
    }
    assert [p.id for p in places] == ["p1"]
