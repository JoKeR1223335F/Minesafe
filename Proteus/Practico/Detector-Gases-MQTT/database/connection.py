from datetime import datetime, timezone
from uuid import uuid4

from config import settings
from models.telemetry import UNITS


def connect():
    import psycopg
    if not settings.DATABASE_URL:
        raise ValueError("Configura DATABASE_URL en .env para usar TimescaleDB")
    return psycopg.connect(settings.DATABASE_URL, connect_timeout=5)


def store(connection, payload, received_at):
    """El mismo timestamp/message_id hace idempotentes los reintentos QoS 1."""
    from psycopg.types.json import Jsonb
    timestamp = (
        datetime.fromtimestamp(payload["timestamp"], timezone.utc)
        if "timestamp" in payload else datetime.fromisoformat(received_at)
    )
    values = [payload["measurements"][key]["value"] for key in UNITS]
    with connection.transaction():
        connection.execute(
            """INSERT INTO gas_measurements (
                time, message_id, worker_uuid, device_id, source,
                o2, co, h2s, lel, co2, no2, gas_temperature,
                ambient_temperature, heart_rate, alarm_level, payload
            ) VALUES (
                %s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s
            ) ON CONFLICT (time, message_id) DO NOTHING""",
            (timestamp, payload.get("message_id", str(uuid4())),
             payload["worker_uuid"], payload["device_id"], payload.get("source", "UNKNOWN"),
             *values, payload["alarm"]["level"], Jsonb(payload)),
        )
