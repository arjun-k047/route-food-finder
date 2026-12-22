"""FastAPI application: JSON API under /api and the built frontend at /."""

import logging
import time
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.clients.base import PlacesClient, RoutesClient
from app.clients.google import GooglePlacesClient, GoogleRoutesClient
from app.clients.models import Place
from app.config import Settings
from app.guards import CostGuard, RateLimiter
from app.ranking import along_route_km, decode_polyline, reason, review_weighted
from app.schemas import HealthResponse, PublicConfig, SearchRequest, SearchResponse
from app.store import Clock, InMemoryStore, RedisStore, Store

log = logging.getLogger(__name__)

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

SECURITY_HEADERS = {
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
}


def client_ip(request: Request) -> str:
    """The proxy in front of Cloud Run appends the real client address last."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"


def rank_along_route(places: list[Place], encoded_polyline: str, min_rating: float, limit: int):
    """Keep places at or above the rating, best review-weighted score first.

    Each place also gets its distance from the origin along the route, so the
    browser can list them in driving order.
    """
    path = decode_polyline(encoded_polyline)
    kept: list[Place] = []
    for p in places:
        if p.rating is None or p.rating < min_rating:
            continue
        along = (
            along_route_km(path, p.latitude, p.longitude)
            if p.latitude is not None and p.longitude is not None
            else None
        )
        kept.append(
            p.model_copy(
                update={
                    "score": round(review_weighted(p.rating, p.user_rating_count), 4),
                    "along_route_km": None if along is None else round(along, 2),
                    "reason": reason(p, along_km=along),
                }
            )
        )
    kept.sort(key=lambda p: (p.score or 0, p.user_rating_count or 0), reverse=True)
    return kept[:limit]


def create_app(
    settings: Settings | None = None,
    routes_client: RoutesClient | None = None,
    places_client: PlacesClient | None = None,
    store: Store | None = None,
    clock: Clock = time.time,
    static_dir: Path = STATIC_DIR,
) -> FastAPI:
    settings = settings or Settings()
    http: httpx.AsyncClient | None = None
    if routes_client is None or places_client is None:
        http = httpx.AsyncClient()
        routes_client = routes_client or GoogleRoutesClient(settings.google_maps_api_key, http)
        places_client = places_client or GooglePlacesClient(settings.google_maps_api_key, http)
    if store is None:
        store = RedisStore(settings.redis_url) if settings.redis_url else InMemoryStore(clock)

    limiter = RateLimiter(store, settings.rate_limit_per_minute, clock)
    cost_guard = CostGuard(store, settings.daily_google_call_budget, clock)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        yield
        if http is not None:
            await http.aclose()
        await store.close()

    app = FastAPI(title="Route Food Finder", version="0.1.0", lifespan=lifespan)

    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_methods=["GET", "POST"],
            allow_headers=["Content-Type"],
        )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        for name, value in SECURITY_HEADERS.items():
            response.headers.setdefault(name, value)
        return response

    @app.get("/api/health", response_model=HealthResponse)
    async def health() -> HealthResponse:
        return HealthResponse(status="ok")

    @app.get("/api/config", response_model=PublicConfig)
    async def public_config(response: Response) -> PublicConfig:
        # The browser key is public by design and restricted by HTTP referrer.
        response.headers["Cache-Control"] = "no-store"
        return PublicConfig(
            maps_browser_key=settings.google_maps_browser_key,
            maps_map_id=settings.google_maps_map_id,
        )

    @app.post("/api/search", response_model=SearchResponse)
    async def search(body: SearchRequest, request: Request) -> SearchResponse:
        if not settings.google_maps_api_key:
            raise HTTPException(503, "Search is not configured on this server.")

        allowed, retry_after = await limiter.hit(client_ip(request))
        if not allowed:
            raise HTTPException(
                429,
                "Too many searches. Please wait a moment.",
                headers={"Retry-After": str(retry_after)},
            )

        capacity_reached = HTTPException(
            503, "Daily search capacity reached. Please try again tomorrow."
        )
        unavailable = HTTPException(502, "The maps service is unavailable. Please try again.")

        if not await cost_guard.reserve():
            raise capacity_reached
        try:
            route = await routes_client.compute_route(body.origin, body.destination)
        except Exception as exc:
            log.warning("routes lookup failed: %s", type(exc).__name__)
            raise unavailable from None
        if route is None:
            raise HTTPException(404, "No driving route found between those places.")

        if not await cost_guard.reserve():
            raise capacity_reached
        try:
            places = await places_client.search_along_route(route.encoded_polyline, body.filters)
        except Exception as exc:
            log.warning("places lookup failed: %s", type(exc).__name__)
            raise unavailable from None

        ranked = rank_along_route(
            places, route.encoded_polyline, body.filters.min_rating, body.filters.max_results
        )
        return SearchResponse(route=route, places=ranked)

    if static_dir.is_dir():
        app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")

    return app
