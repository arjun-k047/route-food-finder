"""Domain models shared by the API and the map clients."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

PriceLevel = Literal[
    "PRICE_LEVEL_INEXPENSIVE",
    "PRICE_LEVEL_MODERATE",
    "PRICE_LEVEL_EXPENSIVE",
    "PRICE_LEVEL_VERY_EXPENSIVE",
]


class SearchFilters(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    min_rating: float = Field(default=4.0, ge=0, le=5)
    open_now: bool = False
    max_results: int = Field(default=10, ge=1, le=20)
    query: str = Field(default="restaurant", min_length=1, max_length=100)
    price_levels: list[PriceLevel] = Field(default_factory=list, max_length=4)


class Route(BaseModel):
    encoded_polyline: str
    distance_meters: int
    duration_seconds: int


class Place(BaseModel):
    """A place as returned to the browser. Only `id` may ever be cached."""

    id: str
    name: str
    rating: float | None = None
    user_rating_count: int | None = None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    google_maps_uri: str | None = None
    open_now: bool | None = None
    price_level: str | None = None
    # Computed by this app, never cached:
    score: float | None = None
    along_route_km: float | None = None
    distance_km: float | None = None
    reason: str | None = None
