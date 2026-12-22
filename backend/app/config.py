"""Settings, read only from environment variables."""

from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=None, extra="ignore")

    google_maps_api_key: str = Field(default="", repr=False)
    google_maps_browser_key: str = Field(default="", repr=False)
    google_maps_map_id: str = ""
    redis_url: str = Field(default="", repr=False)
    rate_limit_per_minute: int = Field(default=10, ge=1)
    daily_google_call_budget: int = Field(default=200, ge=0)
    cors_origins: Annotated[list[str], NoDecode] = Field(default_factory=list)

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value
