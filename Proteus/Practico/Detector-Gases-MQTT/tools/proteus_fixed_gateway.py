"""Fecha los lotes y las muestras de los sensores fijos del banco VSM."""
import argparse
from datetime import datetime, timedelta, timezone
import json
import math
import re

from paho.mqtt.client import CallbackAPIVersion, Client


TOPIC = "minesafe/lab/proteus/fixed"
ZONES = ("450-A", "450-B", "450-C")
HISTORY_MINUTES = 32


def valid_row(row):
    return (
        isinstance(row, list)
        and len(row) == 3
        and all(type(item) in (int, float) and math.isfinite(item) and item >= 0 for item in row)
        and row[2] <= 100
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, required=True, help="Puerto del broker de laboratorio")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("Puerto fuera de rango")
    pending_history = {}
    client = Client(CallbackAPIVersion.VERSION2, client_id="minesafe-vsm-fixed-gateway")

    def connected(mqtt, _userdata, _flags, reason, _properties):
        if reason.is_failure:
            print(f"MQTT rechazó la conexión: {reason}", flush=True)
            return
        mqtt.subscribe(f"{TOPIC}/+/+", qos=1)
        print(f"Gateway VSM conectado a MQTT:{args.port}", flush=True)

    def publish_rows(mqtt, sensor, zone, rows, now, history):
        count = len(rows)
        for row_number, (co, h2s, o2) in enumerate(rows):
            acquired = now - timedelta(minutes=count - row_number) if history else now
            info = mqtt.publish(f"shp/mina/sensor/{sensor}", json.dumps({
                "sensor_id": sensor,
                "source": "PROTEUS",
                "zone": zone,
                "time": acquired.isoformat(),
                "gas_co": co,
                "gas_h2s": h2s,
                "o2_level": o2,
                "scenario": "proteus_replay" if history else "proteus_live",
            }), qos=1)
            if info.rc:
                print(f"{sensor}: MQTT no pudo encolar el lote", flush=True)
                return False
        return True

    def received(mqtt, _userdata, message):
        match = re.fullmatch(f"{TOPIC}/([1-{len(ZONES)}])/(history|live)", message.topic)
        if not match or message.retain or len(message.payload) > 4096:
            return
        index, mode = match.groups()
        sensor = f"PROTEUS-FIJO-{int(index):03d}"
        zone = ZONES[int(index) - 1]
        try:
            rows = json.loads(message.payload)
            count = HISTORY_MINUTES if mode == "history" else 1
            if not isinstance(rows, list) or len(rows) != count or not all(valid_row(row) for row in rows):
                raise ValueError("lote inválido")
        except (ValueError, OverflowError) as error:
            print(f"{sensor}: {error}", flush=True)
            return

        if mode == "history":
            pending_history[sensor] = rows
            return
        now = datetime.now(timezone.utc)
        # Anclar al primer dato en vivo evita un hueco si el VSM cruza un minuto al arrancar.
        if sensor in pending_history:
            if not publish_rows(mqtt, sensor, zone, pending_history[sensor], now, history=True):
                return
            del pending_history[sensor]
            print(f"{sensor}: {HISTORY_MINUTES} minutos sintéticos del circuito y primera muestra en vivo", flush=True)
        publish_rows(mqtt, sensor, zone, rows, now, history=False)

    client.on_connect = connected
    client.on_message = received
    client.connect(args.host, args.port)
    client.loop_forever()


if __name__ == "__main__":
    main()
