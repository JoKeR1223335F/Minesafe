#!/usr/bin/env python3
"""Prueba de integracion COM TX -> servicio serial -> broker:1883 -> Paho.

El emisor de esta prueba es Python, no Proteus. Requiere un par com0com libre.
"""
import argparse
import json
import os
import queue
import subprocess
import sys
import threading
from pathlib import Path

import paho.mqtt.client as mqtt
import serial

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from models.telemetry import validate


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tx", default="COM3")
    parser.add_argument("--rx", default="COM4")
    parser.add_argument("--report", type=Path, default=ROOT / "logs/serial_validation.json")
    args = parser.parse_args()
    worker = "550e8400-e29b-41d4-a716-446655440099"
    payloads = []
    subscribed = threading.Event()
    received = threading.Event()
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="SERIAL-TEST-RECEIVER")

    def on_message(client, userdata, msg):
        payload = json.loads(msg.payload)
        if isinstance(payload, dict) and payload.get("worker_uuid") == worker:
            payloads.append({"topic": msg.topic, "qos": msg.qos, "payload": payload})
            if len(payloads) >= 3:
                received.set()

    client.on_connect = lambda c, u, f, r, p: c.subscribe("industrial/workers/telemetry", 1)
    client.on_subscribe = lambda *_: subscribed.set()
    client.on_message = on_message
    client.connect("127.0.0.1", 1883, 30)
    client.loop_start()
    process = None
    lines = []
    try:
        if not subscribed.wait(10):
            raise TimeoutError("Sin SUBACK")
        env = {
            **os.environ, "WORKER_UUID": worker, "DEVICE_ID": "GAS-DETECTOR-SERIAL-TEST",
            "MQTT_TOPIC": "industrial/workers/telemetry", "MQTT_HOST": "127.0.0.1",
            "MQTT_PORT": "1883", "BAUDRATE": "9600",
        }
        process = subprocess.Popen(
            [sys.executable, "-u", "main.py", "serial", "--port", args.rx, "--count", "3"],
            cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            text=True,
        )
        ready = queue.Queue()

        def read_output():
            for line in process.stdout:
                lines.append(line.rstrip())
                if "SERIAL listo" in line:
                    ready.put(True)
            ready.put(False)

        threading.Thread(target=read_output, daemon=True).start()
        if not ready.get(timeout=20):
            raise RuntimeError("El servicio serial termino antes de abrir el puerto")
        spec = ROOT.parent / "Construccion de Detectopr de Gases/Construccion Logica/Formato de Mensaje.md"
        example = json.loads(spec.read_text(encoding="utf-8").strip().strip("`").strip())
        base = {key: item["value"] for key, item in example["measurements"].items()}
        fixtures = [base, {**base, "co": 30}, {**base, "co": 60}]
        with serial.Serial(args.tx, 9600, timeout=1, write_timeout=3) as tx:
            tx.write(b"esto-no-es-json\n")
            for fixture in fixtures:
                wire = (json.dumps(fixture) + "\n").encode()
                tx.write(wire[:25])
                # Fuerza readline parcial por timeout y verifica reensamblado.
                threading.Event().wait(1.1)
                tx.write(wire[25:])
                tx.flush()
        process.wait(timeout=30)
        if process.returncode:
            raise RuntimeError(f"Servicio serial termino con {process.returncode}: {lines}")
        if not received.wait(10):
            raise TimeoutError(f"Se recibieron {len(payloads)} de las 3 lecturas")
        for item in payloads:
            validate(item["payload"], item["topic"])
            assert item["qos"] == 1
        assert [p["payload"]["alarm"]["level"] for p in payloads] == ["SAFE", "WARNING", "DANGER"]
        assert len({p["payload"]["message_id"] for p in payloads}) == 3
        assert any("rechazada" in line for line in lines)
        result = {
            "passed": True,
            "path": f"Python fixture -> {args.tx} -> {args.rx} -> servicio serial -> MQTT:1883",
            "proteus_in_this_test": False,
            "malformed_line_rejected": True,
            "partial_lines_reassembled": True,
            "messages": payloads,
            "service_log": lines,
        }
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(result, indent=2), encoding="utf-8")
        print(json.dumps({key: value for key, value in result.items() if key != "messages"}, indent=2))
    finally:
        if process and process.poll() is None:
            process.terminate()
            process.wait(timeout=5)
        client.disconnect()
        client.loop_stop()


if __name__ == "__main__":
    main()
