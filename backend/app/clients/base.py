"""Interfaces for the routing and places services."""

from typing import Protocol

from app.clients.models import Place, Route, SearchFilters


class RoutesClient(Protocol):
    async def compute_route(self, origin: str, destination: str) -> Route | None:
        """Return the driving route, or None when no route exists."""
        ...


class PlacesClient(Protocol):
    async def search_along_route(
        self, encoded_polyline: str, filters: SearchFilters
    ) -> list[Place]:
        """Return places matching the filters along the given route."""
        ...

    async def locate(self, text: str) -> tuple[float, float] | None:
        """Return the coordinates of the best match for a place name, or None."""
        ...

    async def search_nearby(
        self, latitude: float, longitude: float, radius_meters: int, filters: SearchFilters
    ) -> list[Place]:
        """Return places matching the filters around a point."""
        ...
