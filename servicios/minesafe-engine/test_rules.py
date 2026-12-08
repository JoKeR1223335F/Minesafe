#!/usr/bin/env python3
"""Pruebas de la lógica de reglas (no requieren broker ni base de datos).

Ejecutar:  python test_rules.py
"""
import json
import uuid
from datetime import datetime, timezone

from rules_engine import ALERT_TOPIC, RULES, RulesEngine, classify

WORKER = str(uuid.uuid4())
DEVICE = str(uuid.uuid4())
SENSOR = str(uuid.uuid4())


def rule(name):
    return next(r for r in RULES if r["type"] == name)


def wearable(co=3.0, h2s=0.5, o2=20.9, battery=80):
    return json.dumps({
        "time": datetime.now(timezone.utc).isoformat(), "worker_id": WORKER,
        "device_id": DEVICE, "latitude": -15.35, "longitude": -75.15, "zone": "Mina",
        "battery": battery, "gas_co": co, "gas_h2s": h2s, "gas_o2": o2,
        "temperature": 27.0, "heart_rate": 80, "status": "ok"})


def sensor(ch4=0.2):
    return json.dumps({
        "time": datetime.now(timezone.utc).isoformat(), "sensor_id": SENSOR, "zone": "Mina",
        "gas_co": 2.0, "gas_h2s": 0.3, "gas_ch4": ch4, "o2_level": 20.9,
        "temperature": 26.0, "humidity": 50.0, "pm25": 20.0, "noise": 75.0})


def make_engine(resolve_after=2):
    published, queued = [], []
    eng = RulesEngine(lambda t, p: published.append((t, p)),
                      lambda op, row: queued.append((op, row)), resolve_after)
    return eng, published, queued


def test_classify():
    co, o2 = rule("gas_co"), rule("low_o2")
    assert classify(co, 3.0) == (None, None)
    assert classify(co, 25.0) == ("warning", 25.0)
    assert classify(co, 80.0) == ("critical", 50.0)
    assert classify(o2, 20.9) == (None, None)
    assert classify(o2, 19.0) == ("warning", 19.5)
    assert classify(o2, 17.0) == ("critical", 18.0)


def test_normal_does_not_alert():
    eng, pub, q = make_engine()
    for _ in range(5):
        eng.handle(f"shp/mina/wearable/{DEVICE}", wearable())
    assert pub == [] and eng.stats["opened"] == 0
    assert [op for op, _ in q] == ["wearable"] * 5      # la telemetría sí se guarda


def test_no_duplicate_alerts_while_event_persists():
    eng, pub, q = make_engine()
    for _ in range(4):
        eng.handle(f"shp/mina/wearable/{DEVICE}", wearable(co=80.0))
    assert eng.stats["opened"] == 1 and len(pub) == 1
    assert pub[0][0] == ALERT_TOPIC and pub[0][1]["severity"] == "critical"
    assert [op for op, _ in q].count("alert_open") == 1


def test_escalation_and_resolution():
    eng, pub, q = make_engine(resolve_after=2)
    t = f"shp/mina/wearable/{DEVICE}"
    eng.handle(t, wearable(co=30.0))                    # warning
    eng.handle(t, wearable(co=90.0))                    # sube a critical
    eng.handle(t, wearable(co=3.0))                     # normal 1 (aún activa)
    assert eng.stats["resolved"] == 0 and len(eng.active) == 1
    eng.handle(t, wearable(co=3.0))                     # normal 2 -> resuelve
    assert eng.stats["resolved"] == 1 and len(eng.active) == 0
    assert [p["event"] for _, p in pub] == ["opened", "escalated", "resolved"]
    ops = [op for op, _ in q if op.startswith("alert")]
    assert ops == ["alert_open", "alert_update", "alert_resolve"]


def test_independent_alerts_per_gas():
    eng, pub, _ = make_engine()
    eng.handle(f"shp/mina/wearable/{DEVICE}", wearable(co=80.0, h2s=15.0, o2=17.0))
    assert {p["type"] for _, p in pub} == {"gas_co", "gas_h2s", "low_o2"}


def test_sensor_rules_and_ids():
    eng, pub, q = make_engine()
    eng.handle(f"shp/mina/sensor/{SENSOR}", sensor(ch4=3.0))
    assert len(pub) == 1 and pub[0][1]["type"] == "gas_ch4"
    assert pub[0][1]["sensor_id"] == SENSOR and pub[0][1]["worker_id"] is None


def test_low_battery():
    eng, pub, _ = make_engine()
    eng.handle(f"shp/mina/wearable/{DEVICE}", wearable(battery=10))
    assert pub[0][1]["type"] == "low_battery" and pub[0][1]["severity"] == "warning"


def test_invalid_messages_are_ignored():
    eng, pub, q = make_engine()
    eng.handle("shp/mina/wearable/x", b"esto no es json")
    eng.handle("shp/mina/wearable/x", json.dumps({"time": "ayer"}))
    eng.handle("shp/mina/otro/x", wearable())
    assert eng.stats["invalid"] == 3 and pub == [] and q == []


def test_alert_includes_latency():
    eng, pub, _ = make_engine()
    eng.handle(f"shp/mina/wearable/{DEVICE}", wearable(co=80.0))
    assert 0 <= pub[0][1]["detection_latency_ms"] < 1000


if __name__ == "__main__":
    tests = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for fn in tests:
        fn()
        print(f"OK  {fn.__name__}")
    print(f"\n{len(tests)} pruebas pasaron")
