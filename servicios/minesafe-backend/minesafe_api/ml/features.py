"""Evolución de minesafe-ai/features.py: tiempo real, sin interpolación futura.

Las ventanas se cortan ante huecos, cambio de sensor o zona. La versión core
usa gases realmente medidos; no necesita inventar humedad en el detector.
"""
import numpy as np
import pandas as pd

GASES = {"co": (25.0, "max"), "h2s": (10.0, "max"), "o2": (19.5, "min")}
VERSION = "causal-core-gases-v1"
LOOKBACK = 30
PROFILE_FEATURES = ["co", "h2s", "o2", "co_d5", "h2s_d5", "o2_d5"]


def prepare(frame: pd.DataFrame) -> pd.DataFrame:
    df = frame.copy()
    df["time"] = pd.to_datetime(df["time"], utc=True)
    if df["time"].isna().any() or df.duplicated(["sensor_id", "time"]).any():
        raise ValueError("Timestamps inválidos o duplicados por dispositivo.")
    df = df.sort_values(["sensor_id", "time"]).reset_index(drop=True)
    for gas in GASES:
        df[gas] = pd.to_numeric(df[gas], errors="coerce").replace([np.inf, -np.inf], np.nan)
    previous = df.shift()
    new = (df.sensor_id.ne(previous.sensor_id) | df.zone.ne(previous.zone) |
           df.time.diff().ne(pd.Timedelta(minutes=1)))
    # Una muestra incompleta rompe la ventana de los tres gases.
    valid = np.isfinite(df[list(GASES)]).all(axis=1)
    new |= ~valid | ~valid.shift(fill_value=False)
    df["_segment"] = new.cumsum()
    return df


def features(df: pd.DataFrame, gas: str) -> pd.DataFrame:
    group = df.groupby("_segment", sort=False)
    f = pd.DataFrame(index=df.index)
    f["v"] = df[gas]
    for lag in (1, 5, 10, 15, 30):
        f[f"d{lag}"] = df[gas] - group[gas].shift(lag)
    for window in (5, 15, 30):
        f[f"mean{window}"] = group[gas].transform(lambda s: s.rolling(window, min_periods=window).mean())
    for name in ("std", "min", "max"):
        f[f"{name}15"] = group[gas].transform(lambda s: getattr(s.rolling(15, min_periods=15), name)())
    f["acc"] = f.d5 - (group[gas].shift(5) - group[gas].shift(10))
    for other in GASES:
        if other != gas:
            f[other] = df[other]
            f[f"{other}_d5"] = df[other] - group[other].shift(5)
    minutes = df.time.dt.tz_convert("America/Lima")
    angle = (minutes.dt.hour * 60 + minutes.dt.minute) * 2 * np.pi / 1440
    f["hsin"], f["hcos"] = np.sin(angle), np.cos(angle)
    return f.astype("float32")


def profiles(df: pd.DataFrame) -> pd.DataFrame:
    f = df[list(GASES)].copy()
    for gas in GASES:
        f[f"{gas}_d5"] = df[gas] - df.groupby("_segment", sort=False)[gas].shift(5)
    return f[PROFILE_FEATURES]


def targets(df: pd.DataFrame, gas: str, horizon: int) -> pd.DataFrame:
    group = df.groupby("_segment", sort=False)[gas]
    future = pd.concat([group.shift(-lag) for lag in range(1, horizon + 1)], axis=1)
    threshold, direction = GASES[gas]
    valid = future.notna().all(axis=1)
    hit = future.lt(threshold).any(axis=1) if direction == "min" else future.ge(threshold).any(axis=1)
    return pd.DataFrame({
        "hit": hit.astype(float).where(valid),
        "delta": (group.shift(-horizon) - df[gas]).where(valid),
    })


def safe(values, gas: str):
    threshold, direction = GASES[gas]
    return values.ge(threshold) if direction == "min" else values.lt(threshold)


class WarningTracker:
    """Confirmación temporal compartida con la evaluación por evento."""
    def __init__(self, threshold: float, confirm: int = 2):
        self.threshold, self.confirm = threshold, confirm
        self.last = None
        self.count = 0
        self.active = False

    def step(self, stamp, probability: float, currently_safe: bool) -> bool:
        stamp = pd.Timestamp(stamp)
        if self.last is None or stamp - self.last != pd.Timedelta(minutes=1):
            self.count, self.active = 0, False
        self.last = stamp
        if not currently_safe or not np.isfinite(probability):
            self.count, self.active = 0, False
        elif probability >= self.threshold:
            self.count += 1
            self.active = self.count >= self.confirm
        elif probability < self.threshold * 0.7:
            self.count, self.active = 0, False
        elif not self.active:
            self.count = 0
        return self.active
