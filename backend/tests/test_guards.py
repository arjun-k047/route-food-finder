import asyncio

VALID = {"origin": "Exampletown", "destination": "Sampleville"}


def test_rate_limit_per_client_ip(client, routes_client):
    for _ in range(5):
        assert client.post("/api/search", json=VALID).status_code == 200
    response = client.post("/api/search", json=VALID)
    assert response.status_code == 429
    assert "retry-after" in response.headers
    assert len(routes_client.calls) == 5


def test_rate_limit_resets_next_window(client, clock):
    for _ in range(5):
        client.post("/api/search", json=VALID)
    assert client.post("/api/search", json=VALID).status_code == 429
    clock.advance(60)
    assert client.post("/api/search", json=VALID).status_code == 200


def test_rate_limit_is_per_ip(client):
    for _ in range(5):
        client.post("/api/search", json=VALID, headers={"x-forwarded-for": "198.51.100.1"})
    blocked = client.post("/api/search", json=VALID, headers={"x-forwarded-for": "198.51.100.1"})
    other = client.post("/api/search", json=VALID, headers={"x-forwarded-for": "198.51.100.2"})
    assert blocked.status_code == 429
    assert other.status_code == 200


def test_rightmost_forwarded_ip_is_used(client):
    """A client cannot dodge the limit by prepending a fake address."""
    for i in range(5):
        client.post(
            "/api/search",
            json=VALID,
            headers={"x-forwarded-for": f"203.0.113.{i}, 198.51.100.9"},
        )
    response = client.post(
        "/api/search", json=VALID, headers={"x-forwarded-for": "203.0.113.99, 198.51.100.9"}
    )
    assert response.status_code == 429


def test_invalid_requests_do_not_spend_budget(client, store, clock):
    from app.guards import CostGuard

    client.post("/api/search", json={"origin": ""})
    assert asyncio.run(CostGuard(store, budget=20, clock=clock).used()) == 0


def test_daily_cost_guard_blocks_when_budget_spent(settings, client, routes_client):
    # Budget is 20 Google calls per day and each search uses two.
    for i in range(10):
        headers = {"x-forwarded-for": f"198.51.100.{i}"}
        assert client.post("/api/search", json=VALID, headers=headers).status_code == 200
    response = client.post("/api/search", json=VALID, headers={"x-forwarded-for": "192.0.2.1"})
    assert response.status_code == 503
    assert response.json()["detail"] == "Daily search capacity reached. Please try again tomorrow."
    assert len(routes_client.calls) == 10


def test_cost_guard_resets_at_utc_midnight(client, clock):
    for i in range(10):
        client.post("/api/search", json=VALID, headers={"x-forwarded-for": f"198.51.100.{i}"})
    clock.advance(24 * 60 * 60)
    response = client.post("/api/search", json=VALID, headers={"x-forwarded-for": "192.0.2.1"})
    assert response.status_code == 200


def test_route_not_found_still_counts_one_call(client, routes_client, store, clock):
    from app.guards import CostGuard

    routes_client.route = None
    client.post("/api/search", json=VALID)
    assert asyncio.run(CostGuard(store, budget=20, clock=clock).used()) == 1
