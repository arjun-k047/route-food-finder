"""In-memory fakes for tests and offline development. They never touch the network."""

from dataclasses import dataclass, field

from app.clients.models import Place, Route, SearchFilters


@dataclass
class PlacesCall:
    encoded_polyline: str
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

    async def search_along_route(
        self, encoded_polyline: str, filters: SearchFilters
    ) -> list[Place]:
        self.calls.append(PlacesCall(encoded_polyline, filters))
        if self.error:
            raise self.error
        return list(self.places)
