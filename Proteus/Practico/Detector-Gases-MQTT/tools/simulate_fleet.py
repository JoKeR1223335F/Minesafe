"""Publica réplicas virtuales del contrato Proteus, sin ejecutar instancias del circuito."""
import argparse
import json
from pathlib import Path
import time
from uuid import NAMESPACE_URL, uuid5

from models.telemetry import from_serial


FLEET_FILE = Path(__file__).resolve().parents[4] / "vistas/MineSafe/src/app/core/marcona-data.json"


def samples(fleet, cycle):
    for index, device in enumerate(fleet):
        identifier = device["id"]
        worker = str(uuid5(NAMESPACE_URL, f"minesafe:proteus-lab:{identifier}"))
        values = {
            "o2": 20.8 - (index % 5) * 0.02, "co": 3 + (index + cycle) % 7,
            "h2s": 0.2 + index % 4 * 0.1, "lel": 0.5, "co2": 650 + index * 20,
            "no2": 0.1, "gas_temperature": 27, "ambient_temperature": 23 + index % 5,
            "heart_rate": 70 + index % 20,
        }
        payload = from_serial(values, worker, identifier)
        payload.update(source="SIMULATOR", latitude=device["latitude"], longitude=device["longitude"])
        yield f"industrial/workers/{worker}/telemetry", json.dumps(payload)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1", help="Broker MQTT del entorno de pruebas")
    parser.add_argument("--port", type=int, required=True, help="Puerto explícito del broker de laboratorio")
    parser.add_argument("--cycles", type=int, default=6, help="Rondas de 24 lecturas (predeterminado: 6)")
    parser.add_argument("--interval", type=float, default=5, help="Segundos entre rondas")
    parser.add_argument("--dry-run", action="store_true", help="Imprime sin conectarse")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535 or args.cycles < 1 or not 0 < args.interval < float("inf"):
        parser.error("Puerto 1–65535, ciclos positivos e intervalo positivo y finito.")
    fleet = json.loads(FLEET_FILE.read_text(encoding="utf-8"))["fleet"]
    client = None
    if not args.dry_run:
        from paho.mqtt.client import CallbackAPIVersion, Client

        client = Client(CallbackAPIVersion.VERSION2)
        client.connect(args.host, args.port)
        client.loop_start()
    try:
        for cycle in range(args.cycles):
            for topic, body in samples(fleet, cycle):
                if client is None:
                    print(topic, body)
                else:
                    publication = client.publish(topic, body, qos=1)
                    publication.wait_for_publish(timeout=5)
                    if not publication.is_published():
                        raise RuntimeError(f"El broker no confirmó {topic}")
            if cycle + 1 < args.cycles:
                time.sleep(args.interval)
    finally:
        if client is not None:
            client.disconnect()
            client.loop_stop()
    if client is not None:
        print(f"Broker confirmó {len(fleet) * args.cycles} mensajes de {len(fleet)} dispositivos virtuales.")


if __name__ == "__main__":
    main()
