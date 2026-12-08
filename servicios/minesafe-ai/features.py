"""
Variables (features) y objetivos (targets) del modelo.

El MISMO código se usa en el entrenamiento y en la inferencia en vivo, para que el
modelo vea exactamente el mismo tipo de entrada. Todas las variables usan solo
información del pasado (como máximo 35 min), por eso una ventana de 60 minutos
alcanza para calcularlas en vivo.

Los datos deben estar en una grilla de 1 minuto por sensor, con columnas:
  time (UTC), sensor_id, zone, co, h2s, o2, temp, hum
"""
import numpy as np
import pandas as pd

from config import BASE_COLS, GASES, HORIZON_MIN, TZ, ZONES


# ----------------------------------------------------------------- carga y orden
def prepare(df):
    df = df.sort_values(["sensor_id", "time"]).reset_index(drop=True)
    for c in BASE_COLS:
        if c in df.columns:
            df[c] = df[c].astype("float32")
    return df


def load_csv(path):
    df = pd.read_csv(path)
    df["time"] = pd.to_datetime(df["time"], utc=True)
    for c in ("ev_gas", "ev_type"):
        if c in df.columns:
            df[c] = df[c].fillna("")
    return prepare(df)


def regularize(df):
    """Fuerza grilla de 1 minuto por sensor e interpola huecos cortos (<= 5 min)."""
    out = []
    for sid, g in df.groupby("sensor_id", sort=False):
        g = g.drop_duplicates("time").set_index("time").sort_index()
        full = g.reindex(pd.date_range(g.index.min(), g.index.max(), freq="1min"))
        full["sensor_id"] = sid
        full["zone"] = full["zone"].ffill().bfill()
        cols = [c for c in BASE_COLS if c in full.columns]
        full[cols] = full[cols].interpolate(limit=5, limit_area="inside")
        full.index.name = "time"
        out.append(full.reset_index())
    return pd.concat(out, ignore_index=True)


# ------------------------------------------------------------- reglas de umbral
def crossed(v, gas):
    """True donde el valor ya violó el umbral de la regla (NaN -> False)."""
    cfg = GASES[gas]
    c = (v >= cfg["threshold"]) if cfg["op"] == "gt" else (v < cfg["threshold"])
    return c & v.notna()


def is_safe(v, gas):
    return ~crossed(v, gas) & v.notna()


# --------------------------------------------------------------------- variables
def _roll(g, col, w, fn):
    r = getattr(g[col].rolling(w, min_periods=w), fn)()
    return r.reset_index(level=0, drop=True)


def _neighbors(df, col):
    """Máximo y promedio de los OTROS sensores de la misma zona en cada minuto."""
    parts = []
    for _, dz in df.groupby("zone", sort=False):
        pv = dz.pivot(index="time", columns="sensor_id", values=col)
        for sid in pv.columns:
            others = pv.drop(columns=sid)
            if others.shape[1] == 0:
                continue
            parts.append(pd.DataFrame({"time": pv.index, "sensor_id": sid,
                                       "nb_max": others.max(axis=1).to_numpy(),
                                       "nb_mean": others.mean(axis=1).to_numpy()}))
    if not parts:
        return pd.DataFrame({"time": [], "sensor_id": [], "nb_max": [], "nb_mean": []})
    return pd.concat(parts, ignore_index=True)


def build_features(df, gas):
    """Variables para predecir el 'gas' indicado. Conserva el índice de df."""
    g = df.groupby("sensor_id", sort=False)
    v = df[gas]
    f = pd.DataFrame(index=df.index)

    # Nivel y tendencia del propio gas
    f["v"] = v
    for k in (1, 5, 10, 15, 30):
        f[f"d{k}"] = v - g[gas].shift(k)
    for w in (5, 15, 30):
        f[f"mean{w}"] = _roll(g, gas, w, "mean")
    f["std15"] = _roll(g, gas, 15, "std")
    f["max30"] = _roll(g, gas, 30, "max")
    f["min30"] = _roll(g, gas, 30, "min")
    f["acc"] = f["d5"] - (g[gas].shift(5) - g[gas].shift(10))      # aceleración

    # Sensores vecinos de la misma zona (el gas suele aparecer primero aguas arriba)
    nb = df[["time", "sensor_id"]].merge(_neighbors(df, gas), on=["time", "sensor_id"], how="left")
    f["nb_max"] = nb["nb_max"].to_numpy()
    f["nb_mean"] = nb["nb_mean"].to_numpy()
    f["nb_max_d5"] = f["nb_max"] - f["nb_max"].groupby(df["sensor_id"]).shift(5)
    f["nb_mean_d5"] = f["nb_mean"] - f["nb_mean"].groupby(df["sensor_id"]).shift(5)

    # Otras variables del mismo sensor (el CO desplaza O2, las fugas elevan temp/humedad)
    for c in BASE_COLS:
        if c != gas and c in df.columns:
            f[c] = df[c]
            f[f"{c}_d5"] = df[c] - g[c].shift(5)

    # Hora local (ciclo diario / turno) y zona
    local = df["time"].dt.tz_convert(TZ)
    mins = (local.dt.hour * 60 + local.dt.minute).to_numpy()
    f["hsin"] = np.sin(2 * np.pi * mins / 1440.0)
    f["hcos"] = np.cos(2 * np.pi * mins / 1440.0)
    f["zone"] = df["zone"].map(ZONES).fillna(-1).astype("float32")
    return f


# ---------------------------------------------------------------------- objetivos
def build_targets(df, gas, horizon=HORIZON_MIN):
    """
    y     : 1 si el valor cruza el umbral en alguno de los próximos 'horizon' minutos
    delta : valor(t+horizon) - valor(t)   (para el pronóstico)
    Las últimas 'horizon' filas de cada sensor quedan en NaN (futuro desconocido).
    """
    cfg = GASES[gas]
    g = df.groupby("sensor_id", sort=False)[gas]
    fut_val = g.shift(-horizon)
    agg = "max" if cfg["op"] == "gt" else "min"
    window = g.transform(lambda s: getattr(s.shift(-horizon).rolling(horizon, min_periods=horizon), agg)())
    hit = (window >= cfg["threshold"]) if cfg["op"] == "gt" else (window < cfg["threshold"])
    y = hit.astype("float32")
    y[window.isna()] = np.nan
    return pd.DataFrame({"y": y, "delta": fut_val - df[gas]})
