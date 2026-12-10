import json
import threading

import paho.mqtt.client as mqtt

from config import settings
from models.telemetry import validate


class Publisher:
    def __init__(self):
        self.connected = threading.Event()
        self.client = mqtt.Client(
            mqtt.CallbackAPIVersion.VERSION2, client_id=f"{settings.DEVICE_ID}-SERIAL"
        )
        self.client.on_connect = self._on_connect
        self.client.on_disconnect = lambda *_: self.connected.clear()
        self.client.reconnect_delay_set(1, 10)
        self.status_topic = f"industrial/devices/{settings.DEVICE_ID}/status"
        self.client.will_set(
            self.status_topic,
            json.dumps({"device_id": settings.DEVICE_ID, "status": "OFFLINE"}),
            qos=1, retain=True,
        )
        self.last_level = None

    def _on_connect(self, client, userdata, flags, reason_code, properties):
        if reason_code.is_failure:
            print(f"MQTT rechazado: {reason_code}", flush=True)
            return
        client.publish(
            self.status_topic,
            json.dumps({"device_id": settings.DEVICE_ID, "status": "ONLINE"}),
            qos=1, retain=True,
        )
        self.last_level = None
        self.connected.set()

    def start(self):
        self.client.connect_async(settings.MQTT_HOST, settings.MQTT_PORT, 30)
        self.client.loop_start()
        if not self.connected.wait(15):
            self.close()
            raise ConnectionError("No se recibio CONNACK del broker en 15 s")

    def publish(self, payload):
        validate(payload, settings.MQTT_TOPIC)
        if not self.connected.wait(30):
            raise ConnectionError("Broker MQTT desconectado")
        self._send(settings.MQTT_TOPIC, payload)
        level = payload["alarm"]["level"]
        if level != self.last_level:
            self._send(
                f"industrial/workers/{payload['worker_uuid']}/alerts",
                {key: payload[key] for key in ("worker_uuid", "device_id", "source", "alarm")},
            )
            self.last_level = level

    def _send(self, topic, payload):
        info = self.client.publish(
            topic, json.dumps(payload, separators=(",", ":"), allow_nan=False), qos=1
        )
        if info.rc != mqtt.MQTT_ERR_SUCCESS:
            raise ConnectionError(f"Fallo al publicar: {mqtt.error_string(info.rc)}")
        info.wait_for_publish(timeout=15)
        if not info.is_published():
            raise TimeoutError("No se recibio PUBACK; detener para no fingir entrega")

    def close(self):
        if self.connected.is_set():
            info = self.client.publish(
                self.status_topic,
                json.dumps({"device_id": settings.DEVICE_ID, "status": "OFFLINE"}),
                qos=1, retain=True,
            )
            try:
                info.wait_for_publish(timeout=3)
            except RuntimeError:
                pass
        self.client.disconnect()
        self.client.loop_stop()
