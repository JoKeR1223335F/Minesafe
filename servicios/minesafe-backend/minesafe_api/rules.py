"""Reglas extendidas del servicio edge; se conserva classify() como núcleo."""
from .legacy import engine

RULE_SET = "minesafe-unified-v1"
DEFAULT_THRESHOLDS = {
    "co": {"warning": 25.0, "critical": 50.0},
    "h2s": {"warning": 10.0, "critical": 20.0},
    "o2": {"warning": 19.5, "critical": 18.0},
    "lel": {"warning": 10.0, "critical": 20.0},
    "co2": {"warning": 5000.0, "critical": 30000.0},
    "no2": {"warning": 3.0, "critical": 10.0},
}


def conditions(values: dict, thresholds: dict):
    result = {}
    for gas, limits in thresholds.items():
        value = values.get(gas)
        if value is None:
            continue
        severity, threshold = engine.classify({**limits, "op": "lt" if gas == "o2" else "gt"}, value)
        if severity:
            result[gas] = {"gas": gas, "type": "o2" if gas == "o2" else "gas",
                           "priority": 2 if severity == "critical" else 1, "value": value, "threshold": threshold}
    if values.get("o2") is not None and values["o2"] > 23.5:
        result["o2"] = {"gas": "o2", "type": "o2", "priority": 2 if values["o2"] > 25 else 1,
                        "value": values["o2"], "threshold": 25 if values["o2"] > 25 else 23.5}
    if values.get("ch4") is not None:
        severity, threshold = engine.classify({"warning": 1, "critical": 2.5, "op": "gt"}, values["ch4"])
        if severity:
            result["ch4"] = {"gas": "ch4", "type": "gas", "priority": 2 if severity == "critical" else 1,
                             "value": values["ch4"], "threshold": threshold}
    if values.get("battery") is not None:
        severity, threshold = engine.classify({"warning": 15, "critical": 5, "op": "lt"}, values["battery"])
        if severity:
            result["battery"] = {"gas": None, "type": "battery", "priority": 2 if severity == "critical" else 1,
                                 "value": values["battery"], "threshold": threshold}
    for gas in ("co", "h2s", "o2"):
        if gas in values and values[gas] is None:
            result[f"fault:{gas}"] = {"gas": gas, "type": "sensor", "priority": 1, "value": None, "threshold": None}
    return result


def cleared(key: str, values: dict, thresholds: dict) -> bool:
    """Banda de retorno y dos muestras válidas, además del umbral de apertura."""
    if key.startswith("fault:"):
        return values.get(key.split(":")[1]) is not None
    value = values.get(key)
    if value is None:
        return False
    if key == "o2":
        return thresholds["o2"]["warning"] + .2 <= value <= 23.3
    if key == "battery":
        return value >= 17
    return value < (thresholds.get(key, {"warning": 1})["warning"] * .95)
