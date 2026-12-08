import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")

WORKER_UUID = os.getenv("WORKER_UUID", "550e8400-e29b-41d4-a716-446655440000")
DEVICE_ID = os.getenv("DEVICE_ID", "GAS-DETECTOR-001")
SERIAL_PORT = os.getenv("SERIAL_PORT", "COM6")
BAUDRATE = int(os.getenv("BAUDRATE", "9600"))
MQTT_HOST = os.getenv("MQTT_HOST", "127.0.0.1")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))
MQTT_TOPIC = os.getenv("MQTT_TOPIC", "industrial/workers/telemetry")
DATABASE_URL = os.getenv("DATABASE_URL", "")
