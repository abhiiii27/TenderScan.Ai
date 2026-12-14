from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    app_name: str = "TenderScan AI API"
    api_v1_prefix: str = "/api/v1"
    debug: bool = False

    # AI
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash"
    gemini_fallback_models: str = "gemini-3.5-flash-lite,gemini-3.6-flash"

    # Database (PostgreSQL in prod; SQLite fallback if omitted)
    database_url: str = "sqlite:///./tenderscan.db"

    # Firebase Auth
    firebase_project_id: str = ""
    firebase_credentials_path: str = ""
    allow_dev_guest: bool = True

    # Security & Uploads
    cors_origins: str = "http://localhost:3000"
    max_upload_mb: int = 25

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def gemini_model_candidates(self) -> list[str]:
        models = [self.gemini_model.strip()]
        for m in self.gemini_fallback_models.split(","):
            cleaned = m.strip()
            if cleaned and cleaned not in models:
                models.append(cleaned)
        return models


@lru_cache
def get_settings() -> Settings:
    return Settings()
