"""Caching headers for the built frontend, which the installed web app relies on."""

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def static_client(settings, routes_client, places_client, store, clock, tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "index-abc123.js").write_text("console.log(1)")
    (tmp_path / "index.html").write_text("<!doctype html><title>t</title>")
    (tmp_path / "sw.js").write_text("self.addEventListener('fetch', () => {})")
    (tmp_path / "manifest.webmanifest").write_text('{"name": "Route Food Finder"}')
    app = create_app(
        settings=settings,
        routes_client=routes_client,
        places_client=places_client,
        store=store,
        clock=clock,
        static_dir=tmp_path,
    )
    with TestClient(app) as client:
        yield client


@pytest.mark.parametrize("path", ["/", "/index.html", "/sw.js", "/manifest.webmanifest"])
def test_shell_files_are_revalidated_on_every_load(static_client, path):
    response = static_client.get(path)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-cache"


def test_fingerprinted_assets_are_cached_for_a_year(static_client):
    response = static_client.get("/assets/index-abc123.js")
    assert response.headers["cache-control"] == "public, max-age=31536000, immutable"


def test_service_worker_is_served_as_javascript(static_client):
    assert "javascript" in static_client.get("/sw.js").headers["content-type"]


def test_manifest_has_the_manifest_content_type(static_client):
    response = static_client.get("/manifest.webmanifest")
    assert response.headers["content-type"].startswith("application/manifest+json")


def test_api_responses_are_never_stored(static_client):
    assert static_client.get("/api/health").headers["cache-control"] == "no-store"
