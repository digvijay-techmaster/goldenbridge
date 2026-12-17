from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Settings are read from environment variables (or from a .env file)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # These defaults are only for learning on your own computer.
    database_url: str = "postgresql+asyncpg://postgres:gb_dev_pass@localhost:5433/goldenbridge"
    secret_key: str = "dev-only-change-me"  # used to make tracking and response tokens
    search_radius_m: int = 20000            # hospitals: look within 20 km

    # Phase 4: donor matching
    donor_radius_m: int = 15000             # donors must live within 15 km of the hospital
    min_donation_gap_days: int = 120        # SAMPLE value: ask a blood bank to confirm the real rule
    donor_timeout_minutes: int = 3          # how long one donor has to answer
    # Score weights. They add up to 1.0. Tune them later with the simulator.
    weight_distance: float = 0.4
    weight_response: float = 0.3
    weight_readiness: float = 0.2
    weight_exact_group: float = 0.1


settings = Settings()
