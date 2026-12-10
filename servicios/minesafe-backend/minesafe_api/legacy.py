"""Carga aislada de la lógica pura existente; no arranca los procesos legacy."""
import importlib.util
from pathlib import Path

from .settings import ROOT


def load(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"No se encuentra el servicio: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


proteus = load("minesafe_proteus_contract", ROOT / "Proteus/Practico/Detector-Gases-MQTT/models/telemetry.py")
engine = load("minesafe_edge_rules", ROOT / "servicios/minesafe-engine/rules_engine.py")
