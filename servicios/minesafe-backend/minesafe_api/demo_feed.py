"""Alimenta el perfil portátil de demostración por MQTT, sin Proteus."""
import argparse
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import time
from uuid import NAMESPACE_URL, uuid5

from paho.mqtt.client import CallbackAPIVersion, Client


FIXED = (
    ("DEMO-FIJO-001", "450-A", 4, 0.35, 20.8),
    ("DEMO-FIJO-002", "450-B", 40, 0.55, 20.5),
    ("DEMO-FIJO-003", "450-C", 5, 5.5, 18.8),
)


def fixed_reading(sensor, time_at):
    identifier, zone, co, h2s, o2 = sensor
    return f"shp/mina/sensor/{identifier}", {
        "sensor_id": identifier, "zone": zone, "time": time_at.isoformat(),
        "gas_co": co, "gas_h2s": h2s, "o2_level": o2, "source": "SIMULATOR",
        "scenario": "demo_portatil",
    }


def wearable_reading(point, index, now):
    identifier = f"DEMO-PORTATIL-{index + 1:03d}"
    _, zone, co, h2s, o2 = FIXED[index % len(FIXED)]
    return f"shp/mina/wearable/{identifier}", {
        "device_id": identifier, "worker_id": str(uuid5(NAMESPACE_URL, identifier)),
        "latitude": point["latitude"], "longitude": point["longitude"], "zone": zone,
        "time": now.isoformat(), "gas_co": co, "gas_h2s": h2s, "gas_o2": o2,
        "source": "SIMULATOR", "status": "active", "battery": 89,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", required=True)
    parser.add_argument("--points", type=Path, required=True)
    args = parser.parse_args()
    fleet = json.loads(args.points.read_text(encoding="utf-8"))["fleet"]
    client = Client(CallbackAPIVersion.VERSION2, client_id="minesafe-demo-portatil")
    client.connect(args.host)
    client.loop_start()

    def publish(topic, payload):
        message = client.publish(topic, json.dumps(payload), qos=1)
        message.wait_for_publish(timeout=10)
        if not message.is_published():
            raise RuntimeError(f"MQTT no confirmó {topic}")

    try:
        now = datetime.now(timezone.utc)
        for minutes in range(32, 0, -1):
            for sensor in FIXED:
                publish(*fixed_reading(sensor, now - timedelta(minutes=minutes)))
        for sensor in FIXED:
            publish(*fixed_reading(sensor, now))
        print("Ventanas de demostración publicadas: 3 sensores fijos, 32 minutos cada uno.", flush=True)
        started = time.monotonic()
        while True:
            now = datetime.now(timezone.utc)
            elevated = int((time.monotonic() - started) // 120) % 2 == 1
            baseline = FIXED[0]
            changing = (baseline[0], baseline[1], 40, 0.55, 20.5) if elevated else baseline
            for sensor in (changing, *FIXED[1:]):
                publish(*fixed_reading(sensor, now))
            for index, point in enumerate(fleet):
                publish(*wearable_reading(point, index, now))
            time.sleep(15)
    finally:
        client.disconnect()
        client.loop_stop()


if __name__ == "__main__":
    main()
