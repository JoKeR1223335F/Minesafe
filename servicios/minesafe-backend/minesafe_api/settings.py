from dataclasses import dataclass, field
import os
from pathlib import Path

from dotenv import load_dotenv

BASE = Path(__file__).resolve().parents[1]
ROOT = BASE.parents[1]
load_dotenv(BASE / ".env")


@dataclass
class Settings:
    database: Path | None = None  # SQLite solo en pruebas locales explícitas.
    dsn: str = field(default_factory=lambda: os.getenv(
        "MINESAFE_DATABASE_URL", "postgresql://minesafe:minesafe@127.0.0.1:5432/minesafe"))
    models: Path = field(default_factory=lambda: BASE / os.getenv("MINESAFE_MODELS", "artifacts/models.joblib"))
    mqtt_enabled: bool = field(default_factory=lambda: os.getenv("MQTT_ENABLED", "true").lower() == "true")
    mqtt_host: str = field(default_factory=lambda: os.getenv("MQTT_HOST", "127.0.0.1"))
    mqtt_port: int = field(default_factory=lambda: int(os.getenv("MQTT_PORT", "1883")))
    mqtt_client_id: str = field(default_factory=lambda: os.getenv("MQTT_CLIENT_ID", "minesafe-api"))
    mqtt_username: str = field(default_factory=lambda: os.getenv("MQTT_USERNAME", ""))
    mqtt_password: str = field(default_factory=lambda: os.getenv("MQTT_PASSWORD", ""))
    mqtt_ca_file: str = field(default_factory=lambda: os.getenv("MQTT_CA_FILE", ""))
    stale_seconds: int = field(default_factory=lambda: int(os.getenv("MINESAFE_STALE_SECONDS", "45")))
    sensor_stale_seconds: int = field(default_factory=lambda: int(os.getenv("MINESAFE_SENSOR_STALE_SECONDS", "150")))
    cloud_url: str = field(default_factory=lambda: os.getenv("MINESAFE_CLOUD_URL", ""))
    cloud_ca_file: str = field(default_factory=lambda: os.getenv("MINESAFE_CLOUD_CA_FILE", ""))
    sync_key: str = field(default_factory=lambda: os.getenv("MINESAFE_SYNC_KEY", ""))
    sync_receiver: bool = field(default_factory=lambda: os.getenv("MINESAFE_SYNC_RECEIVER", "false").lower() == "true")
    deployment_role: str = field(default_factory=lambda: os.getenv("MINESAFE_DEPLOYMENT_ROLE", "standalone"))
    seed_proteus: bool = field(default_factory=lambda: os.getenv("MINESAFE_SEED_PROTEUS", "true").lower() == "true")
    auth_required: bool = field(default_factory=lambda: os.getenv("MINESAFE_REQUIRE_AUTH", "false").lower() == "true")
    secure_cookie: bool = field(default_factory=lambda: os.getenv("MINESAFE_SECURE_COOKIE", "false").lower() == "true")
    cors_origins: list[str] = field(default_factory=lambda: os.getenv(
        "CORS_ORIGINS", "http://localhost:4200,http://127.0.0.1:4200,http://localhost:4000,http://127.0.0.1:4000"
    ).split(","))
