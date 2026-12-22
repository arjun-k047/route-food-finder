"""The browser key is public by design (referrer-restricted) and served at runtime,
so it never has to be baked into the frontend build or committed."""

from fastapi.testclient import TestClient

from app.main import create_app


def test_config_returns_browser_key(client):
    response = client.get("/api/config")
    assert response.status_code == 200
    assert response.json() == {
        "maps_browser_key": "test-browser-key",
        "maps_map_id": "test-map-id",
    }


def test_config_never_exposes_server_key(client):
    assert "test-server-key" not in client.get("/api/config").text


def test_config_is_not_cached(client):
    assert client.get("/api/config").headers["cache-control"] == "no-store"


def test_config_without_browser_key(settings, routes_client, places_client, store, clock):
    settings.google_maps_browser_key = ""
    settings.google_maps_map_id = ""
    app = create_app(
        settings=settings,
        routes_client=routes_client,
        places_client=places_client,
        store=store,
        clock=clock,
    )
    with TestClient(app) as c:
        assert c.get("/api/config").json() == {"maps_browser_key": "", "maps_map_id": ""}


def test_config_makes_no_google_calls(client, routes_client, places_client):
    client.get("/api/config")
    assert routes_client.calls == [] and places_client.calls == []
