"""Casos de frontera tomados de Componentes.md y contrato JSON original."""
import copy
import json
from pathlib import Path

import pytest

from models.telemetry import alarm_level, from_serial, validate

SPEC = (
    Path(__file__).resolve().parents[2] / "Construccion de Detectopr de Gases"
    / "Construccion Logica" / "Formato de Mensaje.md"
)
EXAMPLE = json.loads(SPEC.read_text(encoding="utf-8").strip().strip("`").strip())
BASE = {key: item["value"] for key, item in EXAMPLE["measurements"].items()}


def test_original_specification_is_accepted():
    assert validate(copy.deepcopy(EXAMPLE)) == EXAMPLE


@pytest.mark.parametrize("sensor,value,expected", [
    ("o2", 18.0, "WARNING"), ("o2", 17.99, "DANGER"),
    ("o2", 19.5, "SAFE"), ("o2", 19.49, "WARNING"),
    ("o2", 23.5, "SAFE"), ("o2", 23.51, "WARNING"),
    ("co", 25, "SAFE"), ("co", 25.01, "WARNING"), ("co", 50, "DANGER"),
    ("h2s", 5, "SAFE"), ("h2s", 5.01, "WARNING"), ("h2s", 10, "DANGER"),
    ("lel", 10, "SAFE"), ("lel", 10.01, "WARNING"), ("lel", 20, "DANGER"),
    ("co2", 5000, "SAFE"), ("co2", 5001, "WARNING"), ("co2", 30000, "DANGER"),
])
def test_documented_alarm_boundaries(sensor, value, expected):
    assert alarm_level({**BASE, sensor: value}) == expected


def test_no_undocumented_no2_limit():
    assert alarm_level({**BASE, "no2": 10}) == "SAFE"


def test_missing_reading_cannot_be_safe():
    payload = from_serial(
        {key: value for key, value in BASE.items() if key != "heart_rate"},
        EXAMPLE["worker_uuid"], EXAMPLE["device_id"],
    )
    assert payload["alarm"]["level"] == "SENSOR_FAULT"
    assert payload["status"] == "SENSOR_FAULT"
    assert payload["measurements"]["heart_rate"]["value"] is None


@pytest.mark.parametrize("bad", [True, "20.8", float("nan"), float("inf"), -1])
def test_bad_numbers_rejected(bad):
    payload = copy.deepcopy(EXAMPLE)
    payload["measurements"]["o2"]["value"] = bad
    with pytest.raises(ValueError):
        validate(payload)


def test_double_encoded_json_rejected():
    with pytest.raises(ValueError, match="objeto JSON"):
        validate(json.dumps(EXAMPLE))


def test_units_uuid_and_alarm_must_match():
    with pytest.raises(ValueError, match="UUID"):
        validate(EXAMPLE, "industrial/workers/00000000-0000-0000-0000-000000000000/telemetry")
    payload = copy.deepcopy(EXAMPLE)
    payload["measurements"]["co"]["unit"] = "%"
    with pytest.raises(ValueError, match="unidad"):
        validate(payload)
    payload = copy.deepcopy(EXAMPLE)
    payload["measurements"]["co"]["value"] = 50
    with pytest.raises(ValueError, match="incoherente"):
        validate(payload)
