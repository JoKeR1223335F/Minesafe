"""Suscriptor persistente del broker de Proteus y contratos legacy/v1."""
import json
import logging
import sqlite3

import paho.mqtt.client as mqtt
import psycopg
from jsonschema import ValidationError

from .repository import encode

LOG = logging.getLogger("minesafe.mqtt")
TOPICS = [("industrial/workers/+/telemetry", 1), ("industrial/workers/telemetry", 1),
          ("industrial/devices/+/status", 1), ("shp/mina/wearable/+", 1),
          ("shp/mina/sensor/+", 1), ("minesafe/v1/+/+/+/telemetry", 1)]


class Receiver:
    def __init__(self, settings, repository, changed):
        self.settings, self.repo, self.changed = settings, repository, changed
        self.state = {"enabled": settings.mqtt_enabled, "connected": False,
                      "host": settings.mqtt_host, "port": settings.mqtt_port,
                      "topics": [topic for topic, _ in TOPICS], "lastError": None}
        self.client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=settings.mqtt_client_id,
                                  clean_session=False, manual_ack=True)
        if settings.mqtt_username:
            self.client.username_pw_set(settings.mqtt_username, settings.mqtt_password)
        if settings.mqtt_ca_file:
            self.client.tls_set(ca_certs=settings.mqtt_ca_file)
        self.client.reconnect_delay_set(1, 30)
        self.client.on_connect = self.on_connect
        self.client.on_disconnect = self.on_disconnect
        self.client.on_connect_fail = self.on_connect_fail
        self.client.on_message = self.on_message
        self.last_packets = {}

    def start(self):
        if self.settings.mqtt_enabled:
            self.client.connect_async(self.settings.mqtt_host, self.settings.mqtt_port, keepalive=30)
            self.client.loop_start()

    def stop(self):
        if self.settings.mqtt_enabled:
            self.client.disconnect()
            self.client.loop_stop()

    def on_connect(self, client, userdata, flags, code, properties):
        self.state.update(connected=not code.is_failure, lastError=str(code) if code.is_failure else None)
        if not code.is_failure:
            client.subscribe(TOPICS)
        self.changed()

    def on_disconnect(self, client, userdata, flags, code, properties):
        self.state.update(connected=False, lastError=str(code) if code.is_failure else None)
        self.changed()

    def on_connect_fail(self, client, userdata):
        self.state.update(connected=False, lastError="Broker MQTT no disponible; reconexión automática.")
        self.changed()

    def on_message(self, client, userdata, message):
        try:
            self.process_message(client, message)
        except (sqlite3.Error, psycopg.Error):
            # No confirmar QoS1 si la persistencia falla.
            self.state["lastError"] = "No se pudo confirmar la recepción en la base de datos."
            LOG.exception("No se pudo confirmar la recepción")
            self.changed()

    def process_message(self, client, message):
        try:
            if message.qos and message.dup and self.last_packets.get(message.mid) == message.payload:
                client.ack(message.mid, message.qos)
                return
            if len(message.payload) > 65536:
                raise ValueError("Mensaje mayor que 64 KiB.")
            payload = json.loads(message.payload)
            if message.topic.startswith("industrial/devices/"):
                self.repo.status(message.topic, payload)
            else:
                if message.retain:
                    raise ValueError("Telemetría retained: no se considera una muestra nueva.")
                self.repo.ingest_payload(message.topic, payload)
            self.state["lastError"] = None
        except (ValueError, TypeError, KeyError, UnicodeError, ValidationError) as exc:
            self.repo.reject(message.topic, message.payload.decode("utf-8", errors="replace"), str(exc))
            self.state["lastError"] = str(exc)[:400]
            LOG.warning("Mensaje rechazado %s: %s", message.topic, exc)
        if message.qos:
            self.last_packets[message.mid] = message.payload
            if len(self.last_packets) > 1024:
                self.last_packets.pop(next(iter(self.last_packets)))
            client.ack(message.mid, message.qos)
        self.changed()

    def warning(self, device, user):
        if not self.state["connected"]:
            raise ValueError("Broker MQTT desconectado.")
        if not device.get("workerId") or not device["active"]:
            raise ValueError("Se requiere un monitor activo asignado a un trabajador.")
        # Compatible con el LCD de 192 bytes. Publicación QoS1; no implica
        # confirmación humana ni recepción por un instrumento físico.
        level = device.get("deviceAlarm") if device.get("deviceAlarm") in ("DANGER", "SENSOR_FAULT") else "WARNING"
        topic = f"industrial/workers/{device['workerId']}/alerts"
        info = self.client.publish(topic, encode({"device_id": device["id"], "source": "BACKEND", "alarm": {"level": level}}), qos=1)
        info.wait_for_publish(timeout=3)
        if not info.is_published():
            raise ValueError("El broker no confirmó la publicación.")
        with self.repo.transaction():
            self.repo.event(f"Advertencia publicada en MQTT para {device['id']}", type="supervisor",
                            device_id=device["id"], worker_id=device["workerId"], user=user)
        self.changed()
        return {"published": True, "topic": topic, "deviceAcknowledged": False}

    def publish_alert(self, record):
        if not self.state["connected"]:
            return False
        alert = record["body"]
        message = {
            "message_id": record["event_id"], "alert_id": alert["id"], "event": alert["event"],
            "time": alert["ts"], "worker_id": alert["workerId"], "device_id": alert["deviceId"],
            "zone": alert["zoneId"], "type": alert["type"], "rule": alert["key"],
            "severity": "critical" if alert["priority"] == 2 else "warning", "value": alert.get("value"),
            "threshold": alert.get("threshold"), "origin": "EDGE",
            "detection_latency_ms": alert.get("detectionLatencyMs"),
        }
        try:
            info = self.client.publish("shp/mina/alerts", encode(message), qos=1)
            info.wait_for_publish(timeout=2)
            return info.is_published()
        except RuntimeError:
            return False
