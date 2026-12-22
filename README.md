# Route Food Finder

A web app that finds well-rated restaurants along the road ahead, or around a single place. Enter a starting point and a destination, or one place and a radius, set a minimum rating, and get a ranked list with a short reason for each result.

> **Status:** early development, deployed on Google Cloud Run.

## How it works

1. The backend asks the [Google Routes API](https://developers.google.com/maps/documentation/routes) for the driving route and its encoded polyline.
2. It passes that polyline to [Places API (New) Text Search](https://developers.google.com/maps/documentation/places/web-service/text-search) with `searchAlongRouteParameters`, so results are restaurants along the route rather than near a single point.
3. Results below the chosen rating are dropped. Each remaining place gets a review-weighted score (a Bayesian average that pulls ratings with few reviews toward 3.8, so a 5.0 from three reviews does not beat a 4.6 from two thousand) and its distance from the origin along the route.
4. The frontend lists results in driving order from the origin by default, with a **Best rated** option, beside a Google map that shows the route, start and destination markers, and a numbered pin for each result.

**Around a place** works the same way without a route: a place name (or a `lat,lng` pair, or the browser's location) and a radius of 2, 5 or 10 km. A named place is located with one Text Search call, then a second Text Search is biased to that circle. Places outside the radius are dropped, and the score is the review-weighted rating less 0.04 per km, enough to break near ties in favour of the closer place without burying a clearly better one.

Redis is used only for per-client rate limiting and a daily cap on Google API calls. No place content is stored.

## Architecture

| Part | Technology |
| --- | --- |
| Backend | Python 3.12+, FastAPI, httpx |
| Frontend | React, TypeScript, Vite |
| Rate limiting and cost guard | Redis (any provider that supports `rediss://`) |
| Packaging | One Docker image serving the API under `/api` and the built frontend at `/` |
| Hosting target | Google Cloud Run |

Both Google services sit behind small client interfaces (`RoutesClient`, `PlacesClient`), and the counter store sits behind a `Store` interface. Tests use in-memory fakes for all three, so the test suites never make network calls.

```
backend/
  app/
    clients/      Google clients, interfaces and test fakes
    config.py     Settings, read from environment variables only
    guards.py     Rate limiter and daily cost guard
    main.py       FastAPI app factory
    ranking.py    Review-weighted scores, distances and reasons
    store.py      In-memory and Redis counter stores
  tests/
frontend/
  src/
    components/   Search forms, results list, Google map
    api.ts        API client
    mapsLoader.ts Loads the Maps JavaScript API with the runtime browser key
    polyline.ts   Encoded polyline decoder
```

## API

### `GET /api/health`

Returns `{"status": "ok"}`. Makes no external calls.

### `GET /api/config`

Returns `{"maps_browser_key": "...", "maps_map_id": "..."}`, the referrer-restricted browser key for the Maps JavaScript API. The key is read from the environment at runtime, so it is never part of the frontend build or the repository. The server key is never returned.

### `POST /api/search`

```json
{
  "origin": "Exampletown",
  "destination": "Sampleville",
  "filters": {
    "min_rating": 4.0,
    "open_now": false,
    "max_results": 10,
    "query": "restaurant",
    "price_levels": ["PRICE_LEVEL_MODERATE"]
  }
}
```

`origin` and `destination` accept an address or a `lat,lng` pair. All filters are optional.

| Status | Meaning |
| --- | --- |
| 200 | Route and ranked places. Each place carries `score`, `along_route_km` and `reason` |
| 404 | No driving route between the two places |
| 422 | Invalid request |
| 429 | Per-client rate limit reached (see `Retry-After`) |
| 502 | A Google service failed |
| 503 | Server key not configured, or the daily call budget is spent |

### `POST /api/nearby`

```json
{
  "location": "Example Market, Exampletown",
  "radius_km": 5,
  "filters": { "min_rating": 4.0, "open_now": false }
}
```

`location` accepts a place name or a `lat,lng` pair; a `lat,lng` pair skips the locate call. `radius_km` is 2, 5 or 10 (default 5). Filters are the same as for `/api/search`. The response has `center`, `radius_km`, `places` (each with `score`, `distance_km` and `reason`, best first) and `attribution`. Status codes match `/api/search`; 404 means the place could not be found.

## Configuration

All settings come from environment variables. Copy `.env.example` to `.env` for local use; `.env` is ignored by Git.

| Variable | Purpose | Default |
| --- | --- | --- |
| `GOOGLE_MAPS_API_KEY` | Server key for the Routes API and Places API (New). Never sent to the browser. | empty (search disabled) |
| `GOOGLE_MAPS_BROWSER_KEY` | Browser key for the Maps JavaScript API, restricted by HTTP referrer. | empty |
| `GOOGLE_MAPS_MAP_ID` | Map ID for the Maps JavaScript API, required by Advanced Markers. Create one in the Cloud console under Google Maps Platform > Map management (type JavaScript). | empty (uses Google's `DEMO_MAP_ID`, for development only) |
| `REDIS_URL` | Redis connection URL. Use `rediss://` for TLS. Empty uses an in-memory store. | empty |
| `RATE_LIMIT_PER_MINUTE` | Searches allowed per client IP per minute. | `10` |
| `DAILY_GOOGLE_CALL_BUDGET` | Google calls allowed per UTC day across all users. Each search uses up to two (a route search, or a search around a named place). | `200` |
| `CORS_ORIGINS` | Comma-separated origins allowed in development. | empty |

## Local development

Requirements: [uv](https://docs.astral.sh/uv/), Node.js 22 (or Docker), and Docker for the image build.

```sh
# Backend
cd backend
uv sync
uv run pytest
uv run --env-file ../.env uvicorn app.main:create_app --factory --reload

# Frontend (in another terminal; proxies /api to the backend on port 8000)
cd frontend
npm ci
npm test
npm run dev
```

The optional Redis integration test runs against a disposable local instance:

```sh
docker run -d --rm --name redis-test -p 127.0.0.1:6390:6379 redis:7-alpine
REDIS_TEST_URL=redis://127.0.0.1:6390/0 uv run pytest tests/test_redis_store.py
docker stop redis-test
```

## Docker

```sh
docker build -t route-food-finder .
docker run --rm -p 127.0.0.1:8080:8080 --env-file .env route-food-finder
```

Open the app at `http://localhost:8080`. The browser key's referrer restriction must include that origin.

To run with Redis locally instead of a hosted instance:

```sh
docker network create rff-net
docker run -d --rm --name rff-redis --network rff-net redis:7-alpine
docker run --rm --network rff-net -p 127.0.0.1:8080:8080 --env-file .env \
  -e REDIS_URL=redis://rff-redis:6379/0 route-food-finder
```

Plain `redis://` is only for a local container on a private Docker network. Use `rediss://` for any hosted Redis.

The build runs both test suites and fails if either fails. The image runs as a non-root user and listens on `$PORT` (default `8080`), as Cloud Run expects.

## Installing on a phone

The site is an installable web app: a web manifest, icons in the dark theme, and a small service worker (`frontend/public/sw.js`). In Chrome on Android, open the site, then use the menu and choose **Add to home screen**, then **Install**. It opens full screen like an app.

The service worker caches only the site's own shell: the page, its fingerprinted scripts and styles, the manifest and icons. It never caches `/api` responses or anything from Google (map scripts, tiles or place data), which always come from the network. The page is fetched fresh whenever the phone is online, so a new deploy shows at once; offline, the app still opens and explains that it cannot search.

**Use my location** reads the device location only when tapped, and fills the field with a `lat,lng` pair.

## Google Maps Platform terms

- **Caching:** only place IDs may be stored. This app stores none of the place content (names, ratings, addresses, coordinates); Redis holds counters only.
- **Map display:** Places results are shown on a Google map (Maps JavaScript API), which draws Google's logo and data attributions. Without a browser key the map area shows a notice instead.
- **Attribution:** results are labelled as coming from Google Maps.

See the [Google Maps Platform Terms of Service](https://cloud.google.com/maps-platform/terms) and the [Places API policies](https://developers.google.com/maps/documentation/places/web-service/policies).

## Security

- API keys are read from environment variables only and sent in request headers, never in URLs.
- The server key never reaches the browser, and error responses never include upstream details.
- Responses carry HSTS, `nosniff`, referrer and frame headers.
- A pre-commit check (`scripts/scan-secrets.sh`) runs [gitleaks](https://github.com/gitleaks/gitleaks) plus a pattern scan on staged changes. Enable it with `ln -s ../../scripts/scan-secrets.sh .git/hooks/pre-commit`.

## License

[MIT](LICENSE) © 2026 Arjun K
