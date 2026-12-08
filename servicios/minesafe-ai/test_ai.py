#!/usr/bin/env python3
"""Pruebas del módulo de IA (no requieren broker, base de datos ni modelos entrenados).

Ejecutar:  python test_ai.py
"""
import numpy as np
import pandas as pd

from config import GASES, HORIZON_MIN, LOOKBACK_MIN
from features import build_features, build_targets, prepare
from generate_history import generate
from predictor import WarningTracker


def test_live_window_gives_same_features_as_training():
    """Las variables calculadas con solo 60 min de ventana deben ser idénticas a las del
    entrenamiento (si no, el modelo recibiría en vivo datos distintos a los que aprendió)."""
    df, _ = generate(days=3, n_sensors=6, rate=2.0, seed=3)
    df = prepare(df)
    t0 = df["time"].min()
    for gas in GASES:
        full = build_features(df, gas)
        for minutes in (1500, 2100, 2700, 3300, 3900):
            T = t0 + pd.Timedelta(minutes=minutes)
            win = prepare(df[(df["time"] > T - pd.Timedelta(minutes=LOOKBACK_MIN)) & (df["time"] <= T)])
            fw = build_features(win, gas)
            a = full[(df["time"] == T).to_numpy()].assign(sid=df.loc[df["time"] == T, "sensor_id"]).sort_values("sid")
            b = fw[(win["time"] == T).to_numpy()].assign(sid=win.loc[win["time"] == T, "sensor_id"]).sort_values("sid")
            np.testing.assert_allclose(a.drop(columns="sid").to_numpy(dtype=float),
                                       b.drop(columns="sid").to_numpy(dtype=float),
                                       rtol=1e-4, atol=1e-3, equal_nan=True)


def test_targets_mark_the_minutes_before_crossing():
    n, cross = 60, 40
    co = np.full(n, 5.0)
    co[cross:] = 30.0                                    # la regla (25 ppm) se cruza en el minuto 40
    df = pd.DataFrame({"sensor_id": "S01", "zone": "Mina", "co": co, "h2s": 0.5, "o2": 20.9,
                       "temp": 26.0, "hum": 60.0,
                       "time": pd.date_range("2026-09-01", periods=n, freq="1min", tz="UTC")})
    y = build_targets(df, "co", HORIZON_MIN)["y"].to_numpy()
    assert np.isnan(y[:HORIZON_MIN - 1]).all()                        # sin ventana completa al inicio
    assert (y[HORIZON_MIN - 1:cross - HORIZON_MIN] == 0).all()        # aún lejos del cruce
    assert (y[cross - HORIZON_MIN:n - HORIZON_MIN] == 1).all()        # cruza dentro de 15 min
    assert np.isnan(y[n - HORIZON_MIN:]).all()                        # futuro desconocido


def _row(t, prob, crossed=False, thr=0.3):
    return {"time": pd.Timestamp("2026-09-01", tz="UTC") + pd.Timedelta(minutes=t),
            "sensor_id": "S01", "gas": "co", "prob": prob, "thr": thr, "rule_crossed": crossed}


def test_tracker_needs_confirmation_and_reports_lead_time():
    tr = WarningTracker(confirm=2)
    assert tr.update(_row(0, 0.9))[0] is None                         # un solo minuto no basta
    assert tr.update(_row(1, 0.9))[0] == "early_warning"              # segundo minuto: aviso
    assert tr.update(_row(2, 0.9))[0] is None                         # no repite el aviso
    kind, lead = tr.update(_row(5, 0.9, crossed=True))
    assert kind == "rule_crossed" and lead == 4                       # avisó 4 min antes (min 1 -> 5)


def test_tracker_ignores_isolated_blips_and_clears():
    tr = WarningTracker(confirm=2)
    assert tr.update(_row(0, 0.9))[0] is None
    assert tr.update(_row(1, 0.0))[0] is None                         # pico aislado: sin aviso
    tr.update(_row(2, 0.9))
    assert tr.update(_row(3, 0.9))[0] == "early_warning"
    assert tr.update(_row(4, 0.0))[0] == "cleared"


if __name__ == "__main__":
    tests = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for fn in tests:
        fn()
        print(f"OK  {fn.__name__}")
    print(f"\n{len(tests)} pruebas pasaron")
