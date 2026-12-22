"""In-memory fakes for tests and offline development. They never touch the network."""

from dataclasses import dataclass, field

from app.clients.models import Place, Route, SearchFilters


@dataclass
class PlacesCall:
    encoded_polyline: str
    filters: SearchFilters


@dataclass
class NearbyCall:
    latitude: float
    longitude: float
    radius_meters: int
    filters: SearchFilters


@dataclass
class FakeRoutesClient:
    route: Route | None = None
    error: Exception | None = None
    calls: list[tuple[str, str]] = field(default_factory=list)

    async def compute_route(self, origin: str, destination: str) -> Route | None:
        self.calls.append((origin, destination))
        if self.error:
            raise self.error
        return self.route


@dataclass
class FakePlacesClient:
    places: list[Place] = field(default_factory=list)
    error: Exception | None = None
    calls: list[PlacesCall] = field(default_factory=list)
    located: tuple[float, float] | None = None
    nearby: list[Place] = field(default_factory=list)
    locate_calls: list[str] = field(default_factory=list)
    nearby_calls: list[NearbyCall] = field(default_factory=list)

    async def search_along_route(
        self, encoded_polyline: str, filters: SearchFilters
    ) -> list[Place]:
        self.calls.append(PlacesCall(encoded_polyline, filters))
        if self.error:
            raise self.error
        return list(self.places)

    async def locate(self, text: str) -> tuple[float, float] | None:
        self.locate_calls.append(text)
        if self.error:
            raise self.error
        return self.located

    async def search_nearby(
        self, latitude: float, longitude: float, radius_meters: int, filters: SearchFilters
    ) -> list[Place]:
        self.nearby_calls.append(NearbyCall(latitude, longitude, radius_meters, filters))
        if self.error:
            raise self.error
        return list(self.nearby)
