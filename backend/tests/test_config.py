from app.config import Settings


def test_settings_read_from_env(monkeypatch):
    monkeypatch.setenv("GOOGLE_MAPS_API_KEY", "env-key")
    monkeypatch.setenv("RATE_LIMIT_PER_MINUTE", "7")
    monkeypatch.setenv("DAILY_GOOGLE_CALL_BUDGET", "99")
    monkeypatch.setenv("REDIS_URL", "rediss://example.invalid:6379")
    settings = Settings(_env_file=None)
    assert settings.google_maps_api_key == "env-key"
    assert settings.rate_limit_per_minute == 7
    assert settings.daily_google_call_budget == 99
    assert settings.redis_url == "rediss://example.invalid:6379"


def test_defaults_are_safe(monkeypatch):
    for name in (
        "GOOGLE_MAPS_API_KEY",
        "REDIS_URL",
        "RATE_LIMIT_PER_MINUTE",
        "DAILY_GOOGLE_CALL_BUDGET",
        "CORS_ORIGINS",
    ):
        monkeypatch.delenv(name, raising=False)
    settings = Settings(_env_file=None)
    assert settings.google_maps_api_key == ""
    assert settings.redis_url == ""
    assert settings.rate_limit_per_minute == 10
    assert settings.daily_google_call_budget == 200
    assert settings.cors_origins == []


def test_cors_origins_parsed_from_comma_list(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:5173, https://app.example.com")
    settings = Settings(_env_file=None)
    assert settings.cors_origins == ["http://localhost:5173", "https://app.example.com"]


def test_key_not_in_repr(monkeypatch):
    monkeypatch.setenv("GOOGLE_MAPS_API_KEY", "super-secret-value")
    settings = Settings(_env_file=None)
    assert "super-secret-value" not in repr(settings)
    assert "super-secret-value" not in str(settings)


def test_map_id_read_from_env(monkeypatch):
    monkeypatch.setenv("GOOGLE_MAPS_MAP_ID", "abc123")
    assert Settings(_env_file=None).google_maps_map_id == "abc123"
