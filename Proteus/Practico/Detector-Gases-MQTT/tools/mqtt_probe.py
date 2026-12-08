#!/usr/bin/env python3
"""Sonda MQTT: se suscribe a un topic, imprime y guarda lo recibido."""
from __future__ import annotations

import argparse
import json
import time

import paho.mqtt.client as mqtt


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=1883)
    parser.add_argument("--topic", default="#")
    parser.add_argument("--duration", type=float, default=20.0)
    parser.add_argument("--output", default="")
    args = parser.parse_args()

    received: list[dict] = []

    def on_connect(client, userdata, flags, reason_code, properties=None):
        print(f"PROBE CONNECT rc={reason_code} topic={args.topic}", flush=True)
        client.subscribe(args.topic, qos=1)

    def on_message(client, userdata, msg):
        item = {
            "ts": time.time(),
            "topic": msg.topic,
            "qos": msg.qos,
            "payload": msg.payload.decode("utf-8", "replace"),
        }
        received.append(item)
        print(f"PROBE MSG {msg.topic}: {item['payload'][:500]}", flush=True)

    client = mqtt.Client(
        mqtt.CallbackAPIVersion.VERSION2, client_id="minesafe-probe"
    )
    client.on_connect = on_connect
    client.on_message = on_message
    client.connect(args.host, args.port, 30)
    client.loop_start()
    deadline = time.time() + args.duration
    try:
        while time.time() < deadline:
            time.sleep(0.2)
    finally:
        client.loop_stop()
        client.disconnect()
    if args.output:
        with open(args.output, "w", encoding="utf-8") as fh:
            json.dump(received, fh, ensure_ascii=False, indent=2)
    print(f"PROBE TOTAL {len(received)}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
