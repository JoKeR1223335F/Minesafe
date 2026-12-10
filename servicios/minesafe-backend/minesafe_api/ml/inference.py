"""Inferencia sobre minutos cerrados, identidad estable y ventanas causales."""
from datetime import datetime, timezone
from threading import RLock

import joblib
import numpy as np
import pandas as pd
from threadpoolctl import threadpool_limits

from .features import GASES, VERSION, WarningTracker, features, prepare, profiles, safe


class Predictor:
    def __init__(self, path):
        self.lock = RLock()
        self.bundle = None
        self.error = None
        try:
            if path is not None and path.exists():
                self.bundle = joblib.load(path)
                if self.bundle["metadata"]["feature_version"] != VERSION:
                    raise ValueError("Versión de features incompatible.")
        except Exception as exc:
            self.bundle = None
            self.error = str(exc)

    def health(self):
        return {"available": self.bundle is not None, "error": self.error,
                "metadata": self.bundle["metadata"] if self.bundle else None}

    def predict(self, device, rows, horizon=15, now=None):
        now = pd.Timestamp.now(tz="UTC") if now is None else pd.Timestamp(now)
        result = {"deviceId": device["id"], "zoneId": device.get("zoneId"), "predictions": [],
                  "profile": None, "status": "unavailable", "reason": "", "minutes": 0}
        if not self.bundle:
            return {**result, "reason": "Modelo no cargado; ejecute el entrenamiento."}
        if device.get("kind") != "fixed":
            return {**result, "reason": "El modelo requiere un sensor fijo; este dispositivo es portátil."}
        if device.get("active") is False:
            return {**result, "reason": "Sensor desactivado en el registro."}
        if not device.get("zoneId"):
            return {**result, "reason": "Falta asignar la zona del sensor fijo."}
        if horizon not in self.bundle["metadata"]["horizons"]:
            return {**result, "reason": "Horizonte no entrenado."}
        if not rows:
            return {**result, "reason": "Sin historial del dispositivo."}
        frame = pd.DataFrame(rows)
        if set(frame.sensor_id) != {device["id"]}:
            raise ValueError("La ventana mezcla dispositivos.")
        if any(pd.Timestamp(value).tzinfo is None for value in frame.time):
            raise ValueError("Las horas de la ventana deben incluir zona horaria.")
        frame["time"] = pd.to_datetime(frame.time, utc=True)
        if (frame.time > now).any():
            raise ValueError("La ventana contiene datos futuros.")
        # Cierra la grilla sin interpolar. La última observación válida representa
        # cada minuto; un minuto con fallo o cambio de zona rompe la continuidad.
        frame = frame.sort_values("time")
        if frame.duplicated("time").any():
            raise ValueError("Hay tiempos de adquisición duplicados.")
        if "_domain" in frame:
            change = frame._domain.ne(frame._domain.shift()).cumsum()
            frame = frame[change == change.iloc[-1]].copy()
        frame["_minute"] = frame.time.dt.floor("min")
        frame = frame[frame._minute < now.floor("min")]
        if frame.empty:
            return {**result, "reason": "Esperando el primer minuto cerrado."}
        invalid_minutes = frame.groupby("_minute").apply(
            lambda group: group.zone.nunique(dropna=False) != 1 or group[list(GASES)].isna().any().any(),
            include_groups=False,
        )
        frame = frame.groupby("_minute", sort=True).tail(1).copy()
        frame["time"] = frame.pop("_minute")
        frame.loc[frame.time.isin(invalid_minutes[invalid_minutes].index), list(GASES)] = np.nan
        df = prepare(frame)
        df = df[df._segment == df._segment.iloc[-1]].reset_index(drop=True)
        result["minutes"] = len(df)
        if df.zone.iloc[-1] != device["zoneId"]:
            return {**result, "reason": "La zona del historial difiere de la instalación actual."}
        if now - df.time.iloc[-1] > pd.Timedelta(seconds=180):
            return {**result, "reason": "Historial desactualizado."}
        if len(df) < 31 or not np.isfinite(df[list(GASES)]).all().all():
            return {**result, "reason": f"Se requieren 31 minutos consecutivos válidos; disponibles: {len(df)}."}
        with self.lock, threadpool_limits(limits=2):
            predictions = []
            for gas in GASES:
                model = self.bundle["models"][f"{gas}:{horizon}"]
                x = features(df, gas)[model["features"]].dropna()
                probability = model["classifier"].predict_proba(x)[:, 1]
                if model["calibrator"] is not None:
                    logits = np.log(np.clip(probability, 1e-6, 1 - 1e-6) / np.clip(1 - probability, 1e-6, 1))
                    probability = model["calibrator"].predict_proba(logits.reshape(-1, 1))[:, 1]
                tracker = WarningTracker(model["decision_threshold"], model["confirm"])
                confirmed = False
                for index, p in zip(x.index, probability):
                    confirmed = tracker.step(df.time.iloc[index], float(p), bool(safe(df[gas], gas).iloc[index]))
                latest = x.iloc[[-1]]
                current = float(df[gas].iloc[-1])
                forecast = current + float(model["regressor"].predict(latest)[0])
                delta, sigma = model["gpr"].predict(model["scaler"].transform(latest), return_std=True)
                gpr = current + float(delta[0])
                radius = float(sigma[0]) * model["interval_factor"]
                predictions.append({
                    "deviceId": device["id"], "workerId": None, "zoneId": device["zoneId"],
                    "gas": gas, "value": current, "forecast": round(forecast, 4),
                    "gprForecast": round(gpr, 4), "lower95": round(gpr - radius, 4), "upper95": round(gpr + radius, 4),
                    "probability": float(probability[-1]), "threshold": model["threshold"],
                    "decisionThreshold": model["decision_threshold"], "confirmed": bool(confirmed),
                    "currentlySafe": bool(safe(df[gas], gas).iloc[-1]),
                    "horizonMin": horizon, "source": "backend", "syntheticTraining": True,
                    "modelVersion": self.bundle["metadata"]["version"],
                    "classifier": model.get("classifier_name", "boosting"),
                    "updatedAt": int(df.time.iloc[-1].timestamp() * 1000),
                })
            profile = self.bundle["profiles"]
            px = profile["scaler"].transform(profiles(df).iloc[[-1]][profile["features"]])
            cluster = int(profile["kmeans"].predict(px)[0])
            distance = float(profile["kmeans"].transform(px)[0, cluster])
            score = float(-profile["isolation"].score_samples(px)[0])
            return {**result, "status": "ready", "reason": "", "predictions": predictions,
                    "profile": {"cluster": cluster, "distance": distance,
                                "distanceLimit": float(profile["distance_limits"][cluster]),
                                "outOfProfile": distance > profile["distance_limits"][cluster],
                                "anomalyScore": score, "anomalyLimit": float(profile["anomaly_limit"]),
                                "anomaly": score > profile["anomaly_limit"],
                                "materialIdentification": None},
                    "modelVersion": self.bundle["metadata"]["version"]}


def history_rows(history):
    rows = []
    for item in history:
        values = {key: value["value"] if value["quality"] == "valid" else None
                  for key, value in item["measurements"].items()}
        if item["time_quality"] == "unsynced":
            values = {}
        rows.append({"time": datetime.fromtimestamp(item["acquired_at"] or item.get("gateway_received_at") or item["received_at"], timezone.utc),
                     "sensor_id": item["device_id"], "zone": item["zone"],
                     "_domain": f"{item['kind']}:{item['source']}:{item['time_quality']}",
                     **{gas: values.get(gas) for gas in GASES}})
    return rows
