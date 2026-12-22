"""Request and response bodies for the HTTP API."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.clients.models import Place, Route, SearchFilters


class SearchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    origin: str = Field(min_length=1, max_length=200)
    destination: str = Field(min_length=1, max_length=200)
    filters: SearchFilters = Field(default_factory=SearchFilters)

    @model_validator(mode="after")
    def _distinct_endpoints(self) -> "SearchRequest":
        if self.origin.casefold() == self.destination.casefold():
            raise ValueError("origin and destination must differ")
        return self


class SearchResponse(BaseModel):
    route: Route
    places: list[Place]
    attribution: str = "Google Maps"


class NearbyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    location: str = Field(min_length=1, max_length=200)
    radius_km: Literal[2, 5, 10] = 5
    filters: SearchFilters = Field(default_factory=SearchFilters)


class Center(BaseModel):
    latitude: float
    longitude: float


class NearbyResponse(BaseModel):
    center: Center
    radius_km: int
    places: list[Place]
    attribution: str = "Google Maps"


class HealthResponse(BaseModel):
    status: str


class PublicConfig(BaseModel):
    """Settings the browser needs at runtime. Never add the server key here."""

    maps_browser_key: str
    maps_map_id: str
