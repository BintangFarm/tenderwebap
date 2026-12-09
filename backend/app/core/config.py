"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import List

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]  # backend/
PROJECT_ROOT = BASE_DIR.parent  # opentender/

load_dotenv(PROJECT_ROOT / ".env", override=False)
load_dotenv(BASE_DIR / ".env", override=False)

APP_ENV_VALUE = os.getenv("APP_ENV", "development").strip().lower()
DATABASE_URL_VALUE = os.getenv("DATABASE_URL", "").strip()
if APP_ENV_VALUE == "production" and not DATABASE_URL_VALUE.startswith(
    ("postgresql://", "postgresql+psycopg://")
):
    raise RuntimeError(
        "APP_ENV=production requires a PostgreSQL DATABASE_URL. Configure the Supabase PostgreSQL connection string in the backend service environment; production SQLite is disabled."
    )
if not DATABASE_URL_VALUE:
    DATABASE_URL_VALUE = f"sqlite:///{(PROJECT_ROOT / 'data' / 'opentender.db').as_posix()}"


@dataclass(frozen=True)
class Settings:
    app_name: str = os.getenv("APP_NAME", "OpenTender Analytics Platform")
    app_env: str = APP_ENV_VALUE
    api_v1_prefix: str = os.getenv("API_V1_PREFIX", "/api/v1")

    database_url: str = DATABASE_URL_VALUE
    postgres_host: str = os.getenv("POSTGRES_HOST", "127.0.0.1")
    postgres_port: int = int(os.getenv("POSTGRES_PORT", "5432"))
    postgres_db: str = os.getenv("POSTGRES_DB", "opentender")
    postgres_user: str = os.getenv("POSTGRES_USER", "opentender")
    postgres_password: str = os.getenv("POSTGRES_PASSWORD", "")

    cors_origins: List[str] = field(
        default_factory=lambda: [
            origin.strip()
            for origin in os.getenv(
                "CORS_ORIGINS",
                "http://localhost:5173,http://127.0.0.1:5173",
            ).split(",")
            if origin.strip()
        ]
    )

    data_dir: Path = Path(
        os.getenv("DATA_DIR", str(PROJECT_ROOT / "data"))
    ).resolve()
    max_upload_size_bytes: int = int(os.getenv("MAX_UPLOAD_SIZE_MB", "2048")) * 1024 * 1024
    etl_chunk_size: int = int(os.getenv("ETL_CHUNK_SIZE", "50000"))

    admin_api_key: str = os.getenv("ADMIN_API_KEY", "")
    admin_username: str = os.getenv("ADMIN_USERNAME", "admin")
    admin_password_hash: str = os.getenv("ADMIN_PASSWORD_HASH", "")

    @property
    def raw_dir(self) -> Path:
        return self.data_dir / "raw"

    @property
    def processed_dir(self) -> Path:
        return self.data_dir / "processed"

    @property
    def exports_dir(self) -> Path:
        return self.data_dir / "exports"

    def ensure_directories(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.raw_dir.mkdir(parents=True, exist_ok=True)
        self.processed_dir.mkdir(parents=True, exist_ok=True)
        self.exports_dir.mkdir(parents=True, exist_ok=True)


settings = Settings()
settings.ensure_directories()
