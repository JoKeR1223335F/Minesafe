#!/usr/bin/env python3
"""
MineSafe Cloud - Generador de histórico sintético para entrenar la IA

El simulador MQTT original produce picos instantáneos, que ningún modelo puede
anticipar. Este generador crea series por minuto con comportamientos que SÍ dejan
señal previa, para poder validar el pipeline de predicción:

  * Ciclo diario: más gas durante el turno (6-20 h), temperatura y humedad diurnas.
  * Fugas graduales (gradual): el gas sube durante 10-40 min hasta cruzar el umbral.
  * Casi-eventos (near_miss): subidas parecidas que NO llegan al umbral (obligan al
    modelo a no dar falsas alarmas por cualquier subida).
  * Picos abruptos (abrupt): saltan en 1-2 min. No se pueden anticipar; sirven para
    medir honestamente el límite de la IA.
  * Propagación (propagated): una fuga gradual llega 3-10 min después, atenuada, a los
    sensores vecinos de la misma zona (el modelo puede aprender a usar a los vecinos).
  * Correlaciones: el CO desplaza algo de O2; las fugas elevan temperatura y humedad.

Los datos son SINTÉTICOS: sirven para validar el pipeline, no para afirmar
resultados de producción.

Uso:
  python generate_history.py                       # 45 días, 12 sensores
  python generate_history.py --days 20 --sensors 9
"""
import argparse
from pathlib import Path

import numpy as np
import pandas as pd

from config import TZ

ZONE_LIST = ["Mina", "San Nicolas", "San Juan"]
GAS_ORDER = ["co", "h2s", "o2"]
GAS_PROB = [0.5, 0.3, 0.2]
SIGN = {"co": 1.0, "h2s": 1.0, "o2": -1.0}
# Magnitud del cambio: (cruza el umbral) y (casi-evento que no cruza)
AMP = {"co": {"cross": (30, 110), "near": (10, 20)},
       "h2s": {"cross": (12, 35), "near": (4, 8)},
       "o2": {"cross": (1.8, 5.0), "near": (0.5, 1.1)}}
TYPES = ["gradual", "near_miss", "abrupt"]
TYPE_PROB = [0.45, 0.35, 0.20]
ZONE_CO_OFFSET = {"Mina": 1.0, "San Nicolas": 0.0, "San Juan": 0.5}


def ar1(rng, n, phi, sd):
    """Ruido autocorrelacionado (las lecturas reales no son ruido blanco)."""
    e = rng.normal(0.0, sd, n)
    x = np.empty(n)
    x[0] = e[0]
    for i in range(1, n):
        x[i] = phi * x[i - 1] + e[i]
    return x


def event_shape(rng, kind):
    """Perfil normalizado (0 a 1): subida, meseta y decaimiento por ventilación."""
    if kind == "abrupt":
        n_up, plateau, n_down = int(rng.integers(1, 3)), int(rng.integers(5, 11)), int(rng.integers(5, 16))
        power = 1.0
    else:
        n_up, plateau, n_down = int(rng.integers(10, 41)), int(rng.integers(3, 13)), int(rng.integers(10, 26))
        power = float(rng.uniform(1.0, 2.0))     # 1 = lineal, 2 = acelera al final
    up = (np.arange(1, n_up + 1) / n_up) ** power
    flat = np.ones(plateau)
    down = np.exp(-np.arange(1, n_down + 1) / (n_down / 3.0))
    return np.concatenate([up, flat, down])


def add(arr, start, delta):
    """Suma 'delta' a arr desde 'start' (recortando al final). Devuelve el índice final."""
    if start >= len(arr):
        return len(arr)
    end = min(len(arr), start + len(delta))
    arr[start:end] += delta[: end - start]
    return end


def generate(days=45, n_sensors=12, rate=1.0, start="2026-08-01", seed=7):
    rng = np.random.default_rng(seed)
    n = days * 1440
    times = pd.date_range(start, periods=n, freq="1min", tz="UTC")
    local = times.tz_convert(TZ)
    hours = (local.hour + local.minute / 60.0).to_numpy()
    day = np.clip(np.sin(np.pi * (hours - 6) / 14.0), 0, 1)       # turno 6-20 h
    diurnal = np.sin(2 * np.pi * (hours - 9) / 24.0)

    sensors = [{"id": f"S{i + 1:02d}", "zone": ZONE_LIST[i % 3]} for i in range(n_sensors)]
    by_zone = {z: [s["id"] for s in sensors if s["zone"] == z] for z in ZONE_LIST}

    S = {}
    for s in sensors:
        off = rng.normal(0, 0.3)
        S[s["id"]] = {
            "co": 2.5 + 3.0 * day + ZONE_CO_OFFSET[s["zone"]] + off + ar1(rng, n, 0.97, 0.12)
                  + rng.normal(0, 0.25, n),
            "h2s": 0.4 + 0.3 * day + ar1(rng, n, 0.95, 0.03),
            "o2": 20.9 - 0.15 * day + ar1(rng, n, 0.95, 0.02),
            "temp": 26 + 4 * diurnal + ar1(rng, n, 0.98, 0.10),
            "hum": 62 - 10 * diurnal + ar1(rng, n, 0.98, 0.30),
            "ev_gas": np.full(n, "", dtype=object),
            "ev_type": np.full(n, "", dtype=object),
        }

    events = []
    for s in sensors:
        d = S[s["id"]]
        k = rng.poisson(rate * days)
        for start_i in rng.integers(60, n - 150, size=k):
            gas = str(rng.choice(GAS_ORDER, p=GAS_PROB))
            kind = str(rng.choice(TYPES, p=TYPE_PROB))
            lo, hi = AMP[gas]["near" if kind == "near_miss" else "cross"]
            amp = float(rng.uniform(lo, hi))
            shape = event_shape(rng, kind)
            delta = SIGN[gas] * amp * shape
            a = int(start_i)

            b = add(d[gas], a, delta)
            d["ev_gas"][a:b] = gas
            d["ev_type"][a:b] = kind
            if gas == "co" and kind != "near_miss":
                add(d["o2"], a, -min(0.02 * amp, 0.9) * shape)       # el CO desplaza O2
            if kind in ("gradual", "near_miss"):
                add(d["temp"], a, 2.5 * shape)                        # señal previa común
                add(d["hum"], a, 6.0 * shape)

            if kind == "gradual":                                    # llega a los vecinos
                for j in by_zone[s["zone"]]:
                    if j != s["id"] and rng.random() < 0.7:
                        delay = int(rng.integers(3, 11))
                        factor = float(rng.uniform(0.35, 0.8))
                        b2 = add(S[j][gas], a + delay, delta * factor)
                        S[j]["ev_gas"][a + delay:b2] = gas
                        S[j]["ev_type"][a + delay:b2] = "propagated"

            events.append({"sensor_id": s["id"], "zone": s["zone"], "gas": gas, "type": kind,
                           "start": times[a], "amplitude": round(amp, 2), "minutes_to_peak": int(
                               np.argmax(shape >= 1.0) + 1)})

    frames = []
    for s in sensors:
        d = S[s["id"]]
        frames.append(pd.DataFrame({
            "time": times, "sensor_id": s["id"], "zone": s["zone"],
            "co": np.clip(d["co"], 0.2, None), "h2s": np.clip(d["h2s"], 0.0, None),
            "o2": np.clip(d["o2"], None, 21.5), "temp": d["temp"], "hum": np.clip(d["hum"], 0, 100),
            "ev_gas": d["ev_gas"], "ev_type": d["ev_type"]}))
    return pd.concat(frames, ignore_index=True), pd.DataFrame(events)


def main():
    p = argparse.ArgumentParser(description="Genera histórico sintético por minuto")
    p.add_argument("--days", type=int, default=45)
    p.add_argument("--sensors", type=int, default=12)
    p.add_argument("--rate", type=float, default=1.0, help="Eventos por sensor y día")
    p.add_argument("--start", default="2026-08-01")
    p.add_argument("--seed", type=int, default=7)
    p.add_argument("--out", default="data")
    a = p.parse_args()

    df, ev = generate(a.days, a.sensors, a.rate, a.start, a.seed)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    df.to_csv(out / "history.csv", index=False, float_format="%.3f")
    ev.to_csv(out / "events.csv", index=False)
    print(f"{len(df):,} filas ({a.sensors} sensores x {a.days} días) -> {out / 'history.csv'}")
    print(f"{len(ev)} eventos -> {out / 'events.csv'}")
    print(ev.groupby(["gas", "type"]).size().unstack(fill_value=0).to_string())


if __name__ == "__main__":
    main()
