"""Lee NDJSON 9600/8N1 de COMPIM por el otro extremo de com0com."""
import json
import time
from uuid import uuid4

import serial

from config import settings
from models.telemetry import from_serial
from services.mqtt_publisher import Publisher


def run(port=None, count=0):
    publisher = Publisher()
    publisher.start()
    sent = 0
    try:
        while not count or sent < count:
            try:
                with serial.serial_for_url(
                    port or settings.SERIAL_PORT, baudrate=settings.BAUDRATE,
                    bytesize=8, parity="N", stopbits=1, timeout=1,
                ) as connection:
                    print(f"SERIAL listo: {connection.port} {settings.BAUDRATE}/8N1", flush=True)
                    line = bytearray()
                    discard = False
                    last_reading = time.monotonic()
                    fault_sent = False
                    while not count or sent < count:
                        part = connection.read_until(b"\n", 2049)
                        if part:
                            if not discard:
                                line.extend(part)
                                if len(line) > 2048:
                                    print("Linea serial demasiado larga; descartada", flush=True)
                                    line.clear()
                                    discard = True
                            if part.endswith(b"\n"):
                                if not discard:
                                    try:
                                        payload = from_serial(
                                            json.loads(line.decode("utf-8")),
                                            settings.WORKER_UUID, settings.DEVICE_ID,
                                        )
                                    except (ValueError, UnicodeError) as exc:
                                        print(f"Linea serial rechazada: {exc}", flush=True)
                                    else:
                                        payload["message_id"] = str(uuid4())
                                        publisher.publish(payload)
                                        sent += 1
                                        last_reading = time.monotonic()
                                        fault_sent = False
                                        print(f"MQTT confirmado: {payload['alarm']['level']}", flush=True)
                                line.clear()
                                discard = False
                        if time.monotonic() - last_reading > 10 and not fault_sent:
                            payload = from_serial({}, settings.WORKER_UUID, settings.DEVICE_ID)
                            payload["message_id"] = str(uuid4())
                            publisher.publish(payload)
                            fault_sent = True
                            print("SENSOR_FAULT: sin lectura valida durante 10 s", flush=True)
            except serial.SerialException as exc:
                print(f"Serial no disponible: {exc}; reintento en 2 s", flush=True)
                payload = from_serial({}, settings.WORKER_UUID, settings.DEVICE_ID)
                payload["message_id"] = str(uuid4())
                publisher.publish(payload)
                time.sleep(2)
    finally:
        publisher.close()
