"""Valida las nueve mediciones; registra JSONL y opcionalmente TimescaleDB."""
import json
import queue
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

import paho.mqtt.client as mqtt

from config import settings
from models.telemetry import validate


def run(output: Path, duration=0, database=False):
    pending = queue.Queue(maxsize=1000)
    ready = threading.Event()
    overflow = threading.Event()
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="DETECTOR-RECEIVER")

    def on_connect(client, userdata, flags, reason_code, properties):
        if reason_code.is_failure:
            return
        client.subscribe([
            ("industrial/workers/telemetry", 1),
            ("industrial/workers/+/telemetry", 1),
        ])

    def on_subscribe(client, userdata, mid, reason_codes, properties):
        if all(not code.is_failure for code in reason_codes):
            ready.set()

    def on_message(client, userdata, message):
        try:
            pending.put_nowait((message.topic, bytes(message.payload)))
        except queue.Full:
            overflow.set()

    client.on_connect = on_connect
    client.on_subscribe = on_subscribe
    client.on_message = on_message
    client.reconnect_delay_set(1, 10)
    connection = None
    if database:
        from database.connection import connect
        connection = connect()
    output.parent.mkdir(parents=True, exist_ok=True)
    client.connect_async(settings.MQTT_HOST, settings.MQTT_PORT, 30)
    client.loop_start()
    received = 0
    rejected = 0
    try:
        if not ready.wait(15):
            raise ConnectionError("No se recibio SUBACK del broker")
        print("RECEPTOR listo: suscripcion confirmada", flush=True)
        deadline = time.monotonic() + duration if duration else float("inf")
        with output.open("a", encoding="utf-8") as log:
            while time.monotonic() < deadline or not pending.empty():
                if overflow.is_set():
                    raise RuntimeError("Cola llena: la captura no es completa")
                try:
                    topic, raw = pending.get(timeout=0.2)
                except queue.Empty:
                    continue
                try:
                    payload = validate(json.loads(raw.decode("utf-8")), topic)
                except (ValueError, UnicodeError) as exc:
                    rejected += 1
                    print(f"RECHAZADO {topic}: {exc}", flush=True)
                    continue
                received_at = datetime.now(timezone.utc).isoformat()
                if connection:
                    from database.connection import store
                    store(connection, payload, received_at)
                log.write(json.dumps({
                    "received_at": received_at, "topic": topic, "payload": payload
                }, ensure_ascii=False, allow_nan=False) + "\n")
                log.flush()
                received += 1
                print(f"{received_at} {payload['device_id']} {payload['alarm']['level']}", flush=True)
    finally:
        client.disconnect()
        client.loop_stop()
        if connection:
            connection.close()
    if rejected or not received:
        raise ValueError(f"Captura incompleta: {received} validos, {rejected} rechazados")
    return received
