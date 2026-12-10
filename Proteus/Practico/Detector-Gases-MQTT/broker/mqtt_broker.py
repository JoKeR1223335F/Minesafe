#!/usr/bin/env python3
"""
Broker MQTT de prueba del Detector de Gases (MineSafe Cloud).

Implementado con aMQTT (el broker Python definido en las especificaciones).
Escucha en el puerto MQTT por defecto: 1883/TCP.

Uso:
    python broker/mqtt_broker.py
    python broker/mqtt_broker.py --host 127.0.0.1 --port 1883

Variables de entorno (opcionales):
    MQTT_BIND, MQTT_PORT, MQTT_LOG_LEVEL, MQTT_SYS_INTERVAL
"""
from __future__ import annotations

import argparse
import asyncio
import logging
import os
import signal
import sys
from pathlib import Path
from typing import Any

from amqtt.broker import Broker
from amqtt.plugins.base import BasePlugin

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

LOG_FORMAT = "%(asctime)s %(levelname)-8s %(name)s: %(message)s"


class EventLogger(BasePlugin):
    """Log mínimo de conexiones y mensajes publicados (para la demo)."""

    async def on_broker_message_received(self, client_id: str, message: Any) -> None:
        if message is None:
            return
        topic = getattr(message, "topic", "?")
        payload = getattr(message, "data", b"")
        if isinstance(payload, (bytes, bytearray)):
            try:
                text = payload.decode("utf-8")
            except UnicodeDecodeError:
                text = f"<{len(payload)} bytes>"
        else:
            text = str(payload)
        if len(text) > 2048:
            text = text[:2048] + "..."
        logging.getLogger("mqtt.traffic").info("%s -> %s %s", client_id, topic, text)


def build_config(host: str, port: int, sys_interval: int) -> dict[str, Any]:
    """Configuración aMQTT 0.12.x: TCP, anónimo, sin ACL (solo pruebas)."""
    return {
        "listeners": {
            "default": {
                "type": "tcp",
                "bind": f"{host}:{port}",
                "max_connections": 200,
            }
        },
        "plugins": {
            "amqtt.plugins.authentication.AnonymousAuthPlugin": {
                "allow_anonymous": True
            },
            "amqtt.plugins.sys.broker.BrokerSysPlugin": {
                "sys_interval": sys_interval
            },
            "broker.mqtt_broker.EventLogger": {},
        },
    }


async def serve(host: str, port: int, sys_interval: int) -> None:
    broker = Broker(build_config(host, port, sys_interval))
    await broker.start()
    logging.getLogger("mqtt.broker").info(
        "Broker MQTT escuchando en %s:%d (anónimo, QoS 0/1/2)", host, port
    )
    logging.getLogger("mqtt.broker").info(
        "Topics de telemetría: industrial/workers/+/telemetry | industrial/workers/telemetry"
    )

    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    if sys.platform != "win32":
        for sig in (signal.SIGINT, signal.SIGTERM):
            loop.add_signal_handler(sig, stop.set)
    try:
        await stop.wait()
    finally:
        logging.getLogger("mqtt.broker").info("Deteniendo broker...")
        await broker.shutdown()


def main() -> int:
    parser = argparse.ArgumentParser(description="Broker MQTT de prueba (aMQTT)")
    parser.add_argument("--host", default=os.getenv("MQTT_BIND", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.getenv("MQTT_PORT", "1883")))
    parser.add_argument(
        "--sys-interval",
        type=int,
        default=int(os.getenv("MQTT_SYS_INTERVAL", "10")),
        help="Intervalo de topics $SYS en segundos (0 = desactivado)",
    )
    parser.add_argument(
        "--log-level",
        default=os.getenv("MQTT_LOG_LEVEL", "INFO"),
        choices=["DEBUG", "INFO", "WARNING", "ERROR"],
    )
    args = parser.parse_args()

    logging.basicConfig(
        level=getattr(logging, args.log_level),
        format=LOG_FORMAT,
        datefmt="%H:%M:%S",
    )
    logging.getLogger("transitions").setLevel(logging.WARNING)
    # En DEBUG se muestran los paquetes MQTT (CONNECT/PUBLISH/SUBSCRIBE);
    # en INFO/WARNING solo se registra el trafico resumido de mqtt.traffic.
    logging.getLogger("amqtt").setLevel(getattr(logging, args.log_level))
    logging.getLogger("mqtt.traffic").setLevel(logging.INFO)

    try:
        asyncio.run(serve(args.host, args.port, args.sys_interval))
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
