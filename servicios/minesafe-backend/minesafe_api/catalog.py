"""Catálogo del banco. La zona es una asignación configurada, no una posición medida."""
from copy import deepcopy

from .rules import DEFAULT_THRESHOLDS

PROTEUS_WORKER = "550e8400-e29b-41d4-a716-446655440000"
GAS_KEYS = ("o2", "co", "h2s", "lel", "co2", "no2")
LAYOUT = [
    ("A", "Rampa Principal", 40, 40, 220, 130),
    ("B", "Galería Norte", 295, 40, 220, 130),
    ("C", "Galería Este", 550, 40, 220, 130),
    ("D", "Cámara de Chancado", 40, 250, 220, 140),
    ("E", "Cámara de Voladura", 295, 250, 220, 140),
    ("F", "Taller y Punto de Control", 550, 250, 220, 140),
]


def empty_reading():
    return dict.fromkeys([*GAS_KEYS, "temp", "hum"])


def zones():
    return [
        {"id": f"{depth}-{letter}", "level": level, "depth": depth, "name": name,
         "x": x, "y": y, "w": w, "h": h, "restricted": letter == "E",
         "monitored": False, "reading": empty_reading(), "unknownSubstance": False,
         "vent": None, "source": None, "lastSeen": None}
        for level, depth in enumerate((350, 450, 550), 1)
        for letter, name, x, y, w, h in LAYOUT
    ]


def worker(identifier, name, zone_id=None):
    zone = next((zone for zone in zones() if zone["id"] == zone_id), None)
    return {
        "id": identifier, "name": name, "code": identifier, "dni": "", "cargo": "Operador del banco",
        "contractor": "Banco Proteus", "shift": "Mañana", "status": "Activo",
        "zoneId": zone_id or "", "level": zone["level"] if zone else 1,
        "x": zone["x"] + zone["w"] / 2 if zone else 0,
        "y": zone["y"] + zone["h"] / 2 if zone else 0,
        "deviceId": None, "certs": [], "blood": "", "allergies": "", "emergencyName": "",
        "emergencyPhone": "", "entry": "", "still": 0, "sos": False, "evacuated": False,
        "evac": False, "restrictedAuth": False, "locationSource": "configured_zone" if zone else "unknown",
    }


def device(identifier, kind="wearable", zone_id=None, worker_id=None):
    return {
        "id": identifier, "kind": kind, "zoneId": zone_id, "workerId": worker_id,
        "model": "Detector multigás", "serial": identifier, "source": None,
        "battery": None, "signal": None, "online": False, "lastSeen": 0,
        "lastTick": 0, "sensors": list(GAS_KEYS), "faults": {}, "active": True,
        "reading": None, "maintenance": [], "measurements": {}, "timeQuality": None,
        "locationSource": "configured_zone" if zone_id else "unknown",
    }


def config():
    return {"thresholds": deepcopy(DEFAULT_THRESHOLDS), "ruleSet": "minesafe-unified-v1"}
