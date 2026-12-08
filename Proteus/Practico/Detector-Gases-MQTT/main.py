#!/usr/bin/env python3
"""Entrada de los servicios locales de la guia."""
import argparse
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    serial = commands.add_parser("serial", help="COMPIM/com0com -> Python -> MQTT")
    serial.add_argument("--port", help="COM6 segun guia; COM4 en el par disponible")
    serial.add_argument("--count", type=int, default=0, help="0 = continuo")
    subscriber = commands.add_parser("subscribe", help="MQTT -> validacion -> registro")
    subscriber.add_argument("--output", type=Path, default=Path("logs/telemetry.jsonl"))
    subscriber.add_argument("--duration", type=float, default=0, help="0 = continuo")
    subscriber.add_argument("--database", action="store_true", help="Persistir en TimescaleDB")
    args = parser.parse_args()
    try:
        if args.command == "serial":
            from services.serial_service import run
            run(args.port, args.count)
        else:
            from services.mqtt_subscriber import run
            run(args.output, args.duration, args.database)
    except KeyboardInterrupt:
        return 0
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
