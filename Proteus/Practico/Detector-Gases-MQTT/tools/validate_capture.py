#!/usr/bin/env python3
"""Verificacion reproducible de una captura producida por mqtt_probe.py."""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from models.telemetry import validate


def inspect(messages: list[dict], require_cycle: bool = True, require_monitor: bool = False) -> dict:
    levels = Counter()
    alerts = set()
    monitor = set()
    errors = []
    online = False
    total = 0
    for item in messages:
        topic = item["topic"]
        if not topic.startswith("industrial/"):
            continue
        total += 1
        try:
            data = json.loads(item["payload"])
            if topic.endswith("/telemetry"):
                validate(data, topic)
                if data.get("source") != "PROTEUS":
                    raise ValueError("Falta source PROTEUS en el banco simulado")
                levels[data["alarm"]["level"]] += 1
            elif topic.endswith("/alerts"):
                if not isinstance(data, dict) or data.get("alarm", {}).get("level") not in (
                    "SAFE", "WARNING", "DANGER", "SENSOR_FAULT"
                ):
                    raise ValueError("Alerta invalida")
                worker = data.get("worker_uuid")
                if topic != f"industrial/workers/{worker}/alerts":
                    raise ValueError("UUID de alerta incoherente")
                alerts.add(data["alarm"]["level"])
            elif topic == "industrial/devices/GAS-DETECTOR-001/status":
                online |= isinstance(data, dict) and data.get("status") == "ONLINE"
            elif topic == "industrial/devices/GAS-MONITOR-001/status":
                if not isinstance(data, dict) or data.get("level") not in (
                    "SAFE", "WARNING", "DANGER", "SENSOR_FAULT"
                ):
                    raise ValueError("Monitor no pudo interpretar la alerta")
                monitor.add(data["level"])
        except (ValueError, TypeError, KeyError) as exc:
            errors.append(f"{topic}: {exc}")
    if not levels:
        errors.append("No se recibio telemetria valida")
    if require_cycle:
        for level in ("SAFE", "WARNING", "DANGER"):
            if not levels[level]:
                errors.append(f"Falta telemetria {level}")
            if level not in alerts:
                errors.append(f"Falta alerta {level}")
        if not online:
            errors.append("Falta estado ONLINE del detector")
    if require_monitor:
        for level in ("SAFE", "WARNING", "DANGER"):
            if level not in monitor:
                errors.append(f"Falta confirmacion del monitor para {level}")
    return {
        "passed": not errors,
        "messages": total,
        "telemetry_by_level": dict(levels),
        "alerts": sorted(alerts),
        "online": online,
        "monitor_levels": sorted(monitor),
        "errors": errors,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("capture", type=Path)
    parser.add_argument("--report", type=Path)
    parser.add_argument("--require-monitor", action="store_true")
    args = parser.parse_args()
    result = inspect(
        json.loads(args.capture.read_text(encoding="utf-8")),
        require_monitor=args.require_monitor,
    )
    text = json.dumps(result, indent=2, ensure_ascii=False)
    print(text)
    if args.report:
        args.report.write_text(text + "\n", encoding="utf-8")
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
