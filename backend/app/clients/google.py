"""Google Routes API and Places API (New) clients.

Keys are sent in the X-Goog-Api-Key header, never in URLs, and every request
carries a field mask so only the fields we need are billed and returned.
"""

import logging
import re
from typing import Any

import httpx

from app.clients.models import Place, Route, SearchFilters

log = logging.getLogger(__name__)

ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"
PLACES_URL = "https://places.googleapis.com/v1/places:searchText"

ROUTES_FIELD_MASK = "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline"
PLACES_FIELD_MASK = ",".join(
    f"places.{name}"
    for name in (
        "id",
        "displayName",
        "rating",
        "userRatingCount",
        "formattedAddress",
        "location",
        "googleMapsUri",
        "currentOpeningHours.openNow",
        "priceLevel",
    )
)

_LAT_LNG = re.compile(r"^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$")


class UpstreamError(Exception):
    """A Google service failed. The message never contains the API key."""


def waypoint(text: str) -> dict[str, Any]:
    """Build a Routes API waypoint from an address or a "lat,lng" pair."""
    match = _LAT_LNG.match(text)
    if match:
        lat, lng = float(match.group(1)), float(match.group(2))
        if -90 <= lat <= 90 and -180 <= lng <= 180:
            return {"location": {"latLng": {"latitude": lat, "longitude": lng}}}
    return {"address": text}


async def _post(http: httpx.AsyncClient, url: str, key: str, mask: str, body: dict) -> dict:
    headers = {"X-Goog-Api-Key": key, "X-Goog-FieldMask": mask}
    try:
        response = await http.post(url, json=body, headers=headers, timeout=10.0)
    except httpx.HTTPError as exc:
        log.warning("request to %s failed: %s", url, type(exc).__name__)
        raise UpstreamError(f"request to {url} failed") from None
    if response.status_code != 200:
        log.warning("request to %s returned HTTP %s", url, response.status_code)
        raise UpstreamError(f"{url} returned HTTP {response.status_code}")
    return response.json()


class GoogleRoutesClient:
    def __init__(self, api_key: str, http: httpx.AsyncClient) -> None:
        self._key = api_key
        self._http = http

    async def compute_route(self, origin: str, destination: str) -> Route | None:
        body = {
            "origin": waypoint(origin),
            "destination": waypoint(destination),
            "travelMode": "DRIVE",
            "polylineEncoding": "ENCODED_POLYLINE",
        }
        data = await _post(self._http, ROUTES_URL, self._key, ROUTES_FIELD_MASK, body)
        routes = data.get("routes") or []
        if not routes:
            return None
        first = routes[0]
        return Route(
            encoded_polyline=first["polyline"]["encodedPolyline"],
            distance_meters=int(first.get("distanceMeters", 0)),
            duration_seconds=int(float(str(first.get("duration", "0s")).rstrip("s"))),
        )


class GooglePlacesClient:
    def __init__(self, api_key: str, http: httpx.AsyncClient) -> None:
        self._key = api_key
        self._http = http

    async def search_along_route(
        self, encoded_polyline: str, filters: SearchFilters
    ) -> list[Place]:
        body: dict[str, Any] = {
            "textQuery": filters.query,
            "includedType": "restaurant",
            "searchAlongRouteParameters": {"polyline": {"encodedPolyline": encoded_polyline}},
            "minRating": filters.min_rating,
            "openNow": filters.open_now,
            "pageSize": filters.max_results,
        }
        if filters.price_levels:
            body["priceLevels"] = list(filters.price_levels)
        data = await _post(self._http, PLACES_URL, self._key, PLACES_FIELD_MASK, body)
        return [_parse_place(item) for item in data.get("places") or []]


def _parse_place(item: dict[str, Any]) -> Place:
    location = item.get("location") or {}
    return Place(
        id=item["id"],
        name=(item.get("displayName") or {}).get("text", ""),
        rating=item.get("rating"),
        user_rating_count=item.get("userRatingCount"),
        address=item.get("formattedAddress"),
        latitude=location.get("latitude"),
        longitude=location.get("longitude"),
        google_maps_uri=item.get("googleMapsUri"),
        open_now=(item.get("currentOpeningHours") or {}).get("openNow"),
        price_level=item.get("priceLevel"),
    )
