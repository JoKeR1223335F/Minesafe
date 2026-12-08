"""Contrato de Formato de Mensaje.md y umbrales de Componentes.md."""
from __future__ import annotations

import math
from datetime import datetime, timezone
from uuid import UUID

UNITS = {
    "o2": "%", "co": "ppm", "h2s": "ppm", "lel": "%", "co2": "ppm",
    "no2": "ppm", "gas_temperature": "C", "ambient_temperature": "C",
    "heart_rate": "BPM",
}
LEVELS = {"SAFE", "WARNING", "DANGER", "SENSOR_FAULT"}


def alarm_level(values: dict) -> str:
    """No inventar limites para NO2, temperaturas o BPM (pendientes en la guia)."""
    if any(values.get(key) is None for key in UNITS):
        return "SENSOR_FAULT"
    if (values["o2"] < 18 or values["co"] >= 50 or values["h2s"] >= 10
            or values["lel"] >= 20 or values["co2"] >= 30000):
        return "DANGER"
    if (not 19.5 <= values["o2"] <= 23.5 or values["co"] > 25
            or values["h2s"] > 5 or values["lel"] > 10 or values["co2"] > 5000):
        return "WARNING"
    return "SAFE"


def validate(payload: object, topic: str | None = None) -> dict:
    """Devuelve el objeto validado; rechaza JSON doblemente codificado y NaN."""
    if not isinstance(payload, dict):
        raise ValueError("La telemetria debe ser un objeto JSON, no un string.")
    required = {"worker_uuid", "device_id", "device_type", "status", "measurements", "alarm"}
    if not required <= payload.keys():
        raise ValueError(f"Faltan campos: {sorted(required - payload.keys())}")
    try:
        worker = str(UUID(payload["worker_uuid"]))
    except (ValueError, TypeError, AttributeError) as exc:
        raise ValueError("worker_uuid no es un UUID valido") from exc
    if worker != payload["worker_uuid"]:
        raise ValueError("worker_uuid debe usar representacion canonica")
    if not isinstance(payload["device_id"], str) or not payload["device_id"].strip():
        raise ValueError("device_id vacio o invalido")
    if payload["device_type"] != "MULTIGAS":
        raise ValueError("device_type debe ser MULTIGAS")
    if payload["status"] not in ("ACTIVE", "SENSOR_FAULT"):
        raise ValueError("status debe ser ACTIVE o SENSOR_FAULT")
    measurements = payload["measurements"]
    if not isinstance(measurements, dict) or set(measurements) != set(UNITS):
        raise ValueError("Se requieren las nueve mediciones de la especificacion")
    values = {}
    for key, unit in UNITS.items():
        measurement = measurements[key]
        if not isinstance(measurement, dict) or set(measurement) != {"value", "unit"}:
            raise ValueError(f"{key}: se espera {{value, unit}}")
        if measurement["unit"] != unit:
            raise ValueError(f"{key}: unidad incorrecta (esperada {unit})")
        value = measurement["value"]
        if value is not None:
            if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value):
                raise ValueError(f"{key}: valor numerico finito o null requerido")
            if key not in ("gas_temperature", "ambient_temperature") and value < 0:
                raise ValueError(f"{key}: valor negativo")
            if key in ("o2", "lel") and value > 100:
                raise ValueError(f"{key}: porcentaje superior a 100")
        values[key] = value
    alarm = payload["alarm"]
    if not isinstance(alarm, dict) or alarm.get("level") not in LEVELS:
        raise ValueError("alarm.level invalido")
    expected = alarm_level(values)
    if alarm["level"] != expected:
        raise ValueError(f"Alarma incoherente: {alarm['level']} (esperada {expected})")
    if expected == "SENSOR_FAULT" and payload["status"] != "SENSOR_FAULT":
        raise ValueError("Una lectura incompleta requiere status SENSOR_FAULT")
    if expected != "SENSOR_FAULT" and payload["status"] != "ACTIVE":
        raise ValueError("Estado incoherente con las mediciones")
    if topic is not None and topic not in (
        "industrial/workers/telemetry", f"industrial/workers/{worker}/telemetry"
    ):
        raise ValueError("El UUID del topic no coincide con el mensaje")
    if "timestamp" in payload:
        stamp = payload["timestamp"]
        if isinstance(stamp, bool) or not isinstance(stamp, (int, float)) or not math.isfinite(stamp):
            raise ValueError("timestamp debe ser Unix UTC numerico")
        try:
            datetime.fromtimestamp(stamp, timezone.utc)
        except (ValueError, OverflowError, OSError) as exc:
            raise ValueError("timestamp fuera de rango") from exc
    return payload


def from_serial(values: dict, worker_uuid: str, device_id: str) -> dict:
    """Entrada serial plana -> contrato canonico; ausencias son SENSOR_FAULT."""
    if not isinstance(values, dict):
        raise ValueError("La linea serial debe contener un objeto JSON")
    readings = {key: values.get(key) for key in UNITS}
    # Validar tipos antes de comparar los umbrales.
    for key, value in readings.items():
        if value is not None and (
            isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value)
        ):
            raise ValueError(f"Valor serial no numerico: {key}")
    level = alarm_level(readings)
    payload = {
        "worker_uuid": worker_uuid,
        "device_id": device_id,
        "device_type": "MULTIGAS",
        "status": "SENSOR_FAULT" if level == "SENSOR_FAULT" else "ACTIVE",
        "source": "PROTEUS",
        "timestamp": datetime.now(timezone.utc).timestamp(),
        "measurements": {
            key: {"value": value, "unit": UNITS[key]} for key, value in readings.items()
        },
        "alarm": {"level": level},
    }
    return validate(payload)
