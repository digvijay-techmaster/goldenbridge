from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Settings are read from environment variables (or from a .env file)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # These defaults are only for learning on your own computer.
    database_url: str = "postgresql+asyncpg://postgres:gb_dev_pass@localhost:5433/goldenbridge"
    secret_key: str = "dev-only-change-me"  # used to make tracking tokens
    search_radius_m: int = 20000            # look for hospitals within 20 km


settings = Settings()