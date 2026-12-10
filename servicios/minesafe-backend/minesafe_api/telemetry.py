"""Adaptadores de los tres contratos descritos en comun/04_comunicacion.md."""
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
import json
import math
import re
from uuid import UUID, NAMESPACE_URL, uuid4, uuid5

from jsonschema import Draft202012Validator, FormatChecker

from .legacy import proteus
from .settings import ROOT

UNITS = {"co": "ppm", "h2s": "ppm", "o2": "%vol", "lel": "%LEL", "ch4": "%vol",
         "co2": "ppm", "no2": "ppm", "ambient_temperature": "Cel",
         "gas_temperature": "Cel", "humidity": "%RH", "heart_rate": "bpm", "battery": "%",
         "pm25": "µg/m³", "noise": "dB"}
SCHEMA = Draft202012Validator(
    json.loads((ROOT / "comun/contratos/telemetria_v1_propuesta.schema.json").read_text(encoding="utf-8")),
    format_checker=FormatChecker(),
)
SEGMENT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$")


def utcnow() -> float:
    return datetime.now(timezone.utc).timestamp()


def timestamp(value) -> float:
    if isinstance(value, bool):
        raise ValueError("Timestamp booleano.")
    if isinstance(value, (float, int)):
        result = float(value)
    elif isinstance(value, str):
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            raise ValueError("La hora debe incluir zona UTC.")
        result = parsed.timestamp()
    else:
        raise ValueError("Timestamp inválido.")
    if not math.isfinite(result) or result < 0:
        raise ValueError("Timestamp fuera de rango.")
    return result


def reading(key: str, value, quality=None):
    if value is not None and (isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value)):
        raise ValueError(f"{key}: se requiere un número finito o null.")
    if value is not None:
        if key not in ("ambient_temperature", "gas_temperature") and value < 0:
            raise ValueError(f"{key}: valor negativo.")
        if key in ("o2", "lel", "ch4", "humidity", "battery") and value > 100:
            raise ValueError(f"{key}: porcentaje mayor a 100.")
    return {"value": value, "unit": UNITS[key], "quality": quality or ("valid" if value is not None else "missing")}


@dataclass
class Telemetry:
    message_id: str
    device_id: str
    worker_id: str | None
    kind: str
    zone: str | None
    source: str
    acquired_at: float | None
    received_at: float
    time_quality: str
    measurements: dict
    raw: dict
    topic: str
    device_alarm: str | None = None
    gateway_received_at: float | None = None
    position: dict | None = None
    sos: bool = False
    device_status: str | None = None

    @property
    def event_time(self):
        return self.acquired_at if self.acquired_at is not None else (
            self.gateway_received_at if self.gateway_received_at is not None else self.received_at)

    def values(self):
        return {key: item["value"] if item["quality"] == "valid" else None for key, item in self.measurements.items()}

    def to_dict(self):
        return asdict(self)


def normalize(topic: str, raw: bytes | dict, registry: dict | None = None, now=None) -> Telemetry:
    now = utcnow() if now is None else now
    if isinstance(raw, bytes):
        if len(raw) > 65536:
            raise ValueError("Payload demasiado grande.")
        payload = json.loads(raw.decode("utf-8"), parse_constant=lambda _: (_ for _ in ()).throw(ValueError("Número no finito.")))
    else:
        payload = raw
    if not isinstance(payload, dict):
        raise ValueError("Se requiere un objeto JSON.")
    registry = registry or {}
    alarm = None
    status = None
    gateway = None
    if topic.startswith("industrial/workers/"):
        proteus.validate(payload, topic)
        device, worker, kind = payload["device_id"], payload["worker_uuid"], "wearable"
        source, zone = payload.get("source", "PROTEUS"), registry.get("zoneId")
        measurements = {key: reading(key, item["value"]) for key, item in payload["measurements"].items()}
        # from_serial() crea timestamp en el gateway Python, no en el Arduino.
        gateway = timestamp(payload["timestamp"]) if "timestamp" in payload else None
        acquired = None
        alarm = payload["alarm"]["level"]
        status = payload.get("status")
        time_quality = "gateway_received"
    elif topic.startswith("shp/mina/"):
        parts = topic.split("/")
        if len(parts) != 4 or parts[2] not in ("sensor", "wearable"):
            raise ValueError("Topic legacy desconocido.")
        kind = "fixed" if parts[2] == "sensor" else "wearable"
        device = payload.get("sensor_id" if kind == "fixed" else "device_id")
        if device != parts[3]:
            raise ValueError("Identidad no coincide con el topic.")
        worker = payload.get("worker_id") if kind == "wearable" else None
        if worker is not None:
            UUID(worker)
        source, zone = payload.get("source", "SIMULATOR"), payload.get("zone")
        fields = {"gas_co": "co", "gas_h2s": "h2s", "gas_o2": "o2", "o2_level": "o2",
                  "gas_ch4": "ch4", "gas_lel": "lel", "gas_co2": "co2", "gas_no2": "no2",
                  "temperature": "ambient_temperature", "humidity": "humidity",
                  "heart_rate": "heart_rate", "battery": "battery", "pm25": "pm25", "noise": "noise"}
        measurements = {dest: reading(dest, payload[key]) for key, dest in fields.items() if key in payload}
        acquired, time_quality = timestamp(payload.get("time")), "device_synced"
        status = payload.get("status")
    elif topic.startswith("minesafe/v1/"):
        SCHEMA.validate(payload)
        parts = topic.split("/")
        if len(parts) != 6 or parts[-1] != "telemetry" or parts[2:5] != [payload["site_id"], payload["device_kind"], payload["device_id"]]:
            raise ValueError("Topic v1 e identidad no coinciden.")
        device, worker, kind = payload["device_id"], payload["worker_id"], payload["device_kind"]
        source, zone = payload["source"], payload["zone"]
        time_quality = payload["time_quality"]
        acquired = timestamp(payload["time"]) if time_quality == "device_synced" else None
        measurements = {key: reading(key, item["value"], item["quality"]) for key, item in payload["measurements"].items()}
        alarm = payload["alarm"]["gas_level"]
        status = payload["device_status"]
    else:
        raise ValueError("Topic de telemetría no soportado.")
    if not isinstance(device, str) or not SEGMENT.fullmatch(device):
        raise ValueError("Identificador de dispositivo inválido.")
    if zone is not None and (not isinstance(zone, str) or not zone.strip() or len(zone) > 128):
        raise ValueError("Zona inválida.")
    if not measurements:
        raise ValueError("No hay mediciones.")
    if source not in ("PROTEUS", "SIMULATOR", "VELXIO", "HARDWARE"):
        raise ValueError("Origen desconocido.")
    if acquired is not None and acquired > now + 60:
        raise ValueError("La adquisición está en el futuro.")
    if gateway is not None and gateway > now + 60:
        raise ValueError("La hora del gateway está en el futuro.")
    if registry.get("kind", kind) != kind:
        raise ValueError("El tipo del emisor difiere del registro; no se puede convertir un portátil en fijo.")
    if registry.get("locationSource") == "configured_zone":
        zone = registry.get("zoneId")
    sos = payload.get("sos", False)
    if not isinstance(sos, bool) or (sos and (kind != "wearable" or worker is None)):
        raise ValueError("El SOS requiere un wearable y un trabajador identificado.")
    position = coordinates(payload) if kind == "wearable" else None
    if worker and registry.get("workerId") and worker != registry["workerId"]:
        raise ValueError("El trabajador del mensaje no coincide con la asignación del dispositivo.")
    worker = registry.get("workerId", worker) if kind == "wearable" else None
    if sos and worker is None:
        raise ValueError("El wearable está sin asignar.")
    # Legacy con tiempo: identidad reproducible incluso después de reiniciar.
    # El banco nativo no tiene reloj/secuencia: iguales valores en otro instante
    # son muestras legítimas, no se descartan por hash de contenido.
    origin = acquired if acquired is not None else gateway
    mid = (str(UUID(payload["message_id"])) if "message_id" in payload else
           str(uuid5(NAMESPACE_URL, f"minesafe:{device}:{origin}")) if origin is not None else str(uuid4()))
    return Telemetry(mid, device, worker, kind, zone, source, acquired, now, time_quality,
                     measurements, payload, topic, alarm, gateway, position, sos,
                     status[:64] if isinstance(status, str) else None)


def coordinates(payload):
    lat, lon = payload.get("latitude"), payload.get("longitude")
    if lat is None and lon is None:
        return None
    for value, limit in ((lat, 90), (lon, 180)):
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not -limit <= value <= limit:
            raise ValueError("La ubicación requiere latitud y longitud válidas.")
    return {"latitude": lat, "longitude": lon}
