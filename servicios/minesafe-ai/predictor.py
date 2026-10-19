#!/usr/bin/env python3
"""
MineSafe Cloud - Predictor de alerta temprana

Usa los modelos entrenados con train.py para avisar ANTES de que las reglas del edge
(umbrales de CO, H2S y O2) se crucen. No reemplaza a las reglas: las complementa.

Modos:
  replay : reproduce el histórico minuto a minuto (demostración reproducible).
  live   : lee los últimos minutos de sensor_telemetry en TimescaleDB cada minuto,
           guarda las predicciones en ai_predictions y los avisos en ai_warnings,
           y opcionalmente publica los avisos por MQTT en shp/mina/forecast.

Uso:
  python predictor.py replay --csv data/history.csv --minutes 150
  python predictor.py live --mqtt-host localhost
"""
import argparse
import json
import logging
import signal
import threading
import time
from pathlib import Path

import joblib
import pandas as pd

from config import (CONFIRM_MIN, DEFAULT_DSN, FORECAST_TOPIC, GASES, HORIZON_MIN,
                    LOOKBACK_MIN)
from features import build_features, crossed, load_csv, prepare, regularize

log = logging.getLogger("minesafe-ai")

MIN_HISTORY = 31      # minutos continuos por sensor que necesitan las variables (d30 + 1)


def trailing_minutes(s):
    """Minutos consecutivos con dato al final de la serie (un hueco >5 min la reinicia)."""
    n = 0
    for x in s.to_numpy()[::-1]:
        if pd.isna(x):
            break
        n += 1
    return n


# ------------------------------------------------------------------------- modelos
def load_models(models_dir="models"):
    bundles = {}
    for gas in GASES:
        p = Path(models_dir) / f"model_{gas}.joblib"
        if p.exists():
            bundles[gas] = joblib.load(p)
    if not bundles:
        raise SystemExit("No hay modelos en 'models/'. Ejecuta primero: python train.py")
    return bundles


def score_window(win, bundles):
    """Predice para el ÚLTIMO minuto de la ventana, un registro por sensor y gas."""
    win = prepare(win)
    T = win["time"].max()
    last = (win["time"] == T).to_numpy()
    sub_all = win.loc[last].reset_index(drop=True)
    rows = []
    for gas, b in bundles.items():
        f = build_features(win, gas)
        X = f.loc[last, b["features"]].reset_index(drop=True)
        ok = X[["d30", "std15", "acc"]].notna().all(axis=1).to_numpy()   # falta historia -> se omite
        if not ok.any():
            continue
        sub, Xo = sub_all[ok], X[ok]
        prob = b["clf"].predict_proba(Xo)[:, 1]
        delta = b["reg"].predict(Xo)
        for (_, r), p, d in zip(sub.iterrows(), prob, delta):
            v = float(r[gas])
            rows.append({"time": T, "sensor_id": r["sensor_id"], "zone": r["zone"], "gas": gas,
                         "value": v, "forecast": v + float(d), "prob": float(p), "thr": b["thr"],
                         "rule_crossed": bool(crossed(pd.Series([v]), gas).iloc[0])})
    return rows


class WarningTracker:
    """Convierte probabilidades en avisos: confirma N minutos seguidos y evita repeticiones."""

    def __init__(self, confirm=CONFIRM_MIN, clear_ratio=0.6):
        self.confirm = confirm
        self.clear_ratio = clear_ratio
        self.state = {}      # (sensor, gas) -> {"consec", "active", "start"}

    def update(self, r):
        key = (r["sensor_id"], r["gas"])
        st = self.state.setdefault(key, {"consec": 0, "active": False, "start": None})
        if r["rule_crossed"]:
            if st["active"]:
                lead = int((r["time"] - st["start"]).total_seconds() // 60)
                st.update(active=False, consec=0, start=None)
                return "rule_crossed", lead
            st["consec"] = 0
            return None, None
        if r["prob"] >= r["thr"]:
            st["consec"] += 1
            if st["consec"] >= self.confirm and not st["active"]:
                st.update(active=True, start=r["time"])
                return "early_warning", None
        else:
            st["consec"] = 0
            if st["active"] and r["prob"] < r["thr"] * self.clear_ratio:
                st.update(active=False, start=None)
                return "cleared", None
        return None, None


def make_event(r, kind, lead):
    gas = GASES[r["gas"]]
    return {"event": kind, "time": r["time"].isoformat(), "sensor_id": r["sensor_id"],
            "zone": r["zone"], "gas": r["gas"], "gas_name": gas["name"], "unit": gas["unit"],
            "value": round(r["value"], 2), "forecast": round(r["forecast"], 2),
            "probability": round(r["prob"], 3), "horizon_min": HORIZON_MIN,
            "rule_threshold": gas["threshold"], "lead_minutes": lead}


def describe(ev):
    if ev["event"] == "early_warning":
        return (f"AVISO TEMPRANO  {ev['gas_name']:<8} sensor={ev['sensor_id']} zona={ev['zone']} "
                f"valor={ev['value']} {ev['unit']} pronóstico +{ev['horizon_min']} min={ev['forecast']} "
                f"(umbral regla {ev['rule_threshold']}) prob={ev['probability']:.0%}")
    if ev["event"] == "rule_crossed":
        return (f"REGLA CRUZADA   {ev['gas_name']:<8} sensor={ev['sensor_id']} valor={ev['value']} {ev['unit']} "
                f"-> la IA había avisado {ev['lead_minutes']} min antes")
    return f"Aviso despejado  {ev['gas_name']:<8} sensor={ev['sensor_id']}"


# ----------------------------------------------------------------------- replay
def run_replay(args, bundles, publish):
    df = load_csv(args.csv)
    tmin, tmax = df["time"].min(), df["time"].max()
    if args.start:
        start = pd.Timestamp(args.start, tz="UTC")
    else:                                   # 45 min antes de la primera fuga gradual del tramo de prueba
        test_from = tmin + 0.8 * (tmax - tmin)
        cand = df[(df["time"] >= test_from) & (df["ev_type"] == "gradual")] if "ev_type" in df else df.iloc[0:0]
        start = (cand["time"].min() if len(cand) else test_from) - pd.Timedelta(minutes=45)
    ticks = pd.date_range(start, periods=args.minutes, freq="1min")
    log.info("Replay desde %s durante %d min (horizonte %d min)", start, args.minutes, HORIZON_MIN)

    by_time = df.sort_values("time").set_index("time")
    tracker, leads = WarningTracker(), []
    for T in ticks:
        win = by_time.loc[T - pd.Timedelta(minutes=LOOKBACK_MIN - 1):T].reset_index()
        if win.empty:
            continue
        for r in score_window(win, bundles):
            kind, lead = tracker.update(r)
            if kind:
                ev = make_event(r, kind, lead)
                log.info("%s  %s", T.strftime("%H:%M"), describe(ev))
                publish(ev)
                if kind == "rule_crossed":
                    leads.append(lead)
        if args.speed > 0:
            time.sleep(args.speed)
    if leads:
        log.info("Resumen: %d cruces de regla anticipados por la IA | anticipación media %.1f min",
                 len(leads), sum(leads) / len(leads))
    else:
        log.info("Resumen: no hubo cruces anticipados en este tramo (prueba con --minutes mayor)")


# ------------------------------------------------------------------------- live
SQL_TABLES = [
    """CREATE TABLE IF NOT EXISTS ai_predictions (
        time TIMESTAMPTZ NOT NULL, sensor_id TEXT NOT NULL, zone TEXT, gas TEXT NOT NULL,
        value REAL, forecast REAL, prob REAL, warning BOOLEAN)""",
    """CREATE TABLE IF NOT EXISTS ai_warnings (
        time TIMESTAMPTZ NOT NULL, sensor_id TEXT NOT NULL, zone TEXT, gas TEXT NOT NULL,
        event TEXT NOT NULL, prob REAL, value REAL, forecast REAL, lead_minutes INT)""",
]
SQL_WINDOW = """
SELECT time_bucket('1 minute', time) AS time, sensor_id::text AS sensor_id, zone,
       avg(gas_co) AS co, avg(gas_h2s) AS h2s, avg(o2_level) AS o2,
       avg(temperature) AS temp, avg(humidity) AS hum
FROM sensor_telemetry
WHERE time >= date_trunc('minute', now()) - make_interval(mins => %s)
  AND time <  date_trunc('minute', now())
GROUP BY 1, 2, 3 ORDER BY 1"""


def run_live(args, bundles, publish):
    import psycopg
    stop = threading.Event()
    signal.signal(signal.SIGINT, lambda *_: stop.set())
    signal.signal(signal.SIGTERM, lambda *_: stop.set())
    tracker, last_T, conn = WarningTracker(), None, None
    log.info("Modo en vivo: leyendo sensor_telemetry cada minuto (Ctrl+C para detener)")
    while not stop.is_set():
        try:
            if conn is None or conn.closed:
                conn = psycopg.connect(args.dsn, connect_timeout=3)
                for sql in SQL_TABLES:
                    conn.execute(sql)
                try:
                    for t in ("ai_predictions", "ai_warnings"):
                        conn.execute(f"SELECT create_hypertable('{t}', 'time', if_not_exists => TRUE)")
                except Exception:
                    conn.rollback()
                conn.commit()
                log.info("BD conectada")
            with conn.cursor() as cur:
                cur.execute(SQL_WINDOW, (LOOKBACK_MIN + 5,))
                data = cur.fetchall()
            if data:
                df = pd.DataFrame(data, columns=["time", "sensor_id", "zone", "co", "h2s", "o2", "temp", "hum"])
                df["time"] = pd.to_datetime(df["time"], utc=True)
                df = regularize(df)
                T = df["time"].max()
                if T != last_T:
                    last_T = T
                    preds = score_window(df, bundles)
                    events = []
                    for r in preds:
                        kind, lead = tracker.update(r)
                        r["warning"] = tracker.state[(r["sensor_id"], r["gas"])]["active"]
                        if kind:
                            events.append(make_event(r, kind, lead))
                    with conn.cursor() as cur:
                        cur.executemany(
                            "INSERT INTO ai_predictions VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
                            [(r["time"], r["sensor_id"], r["zone"], r["gas"], r["value"],
                              r["forecast"], r["prob"], r["warning"]) for r in preds])
                        cur.executemany(
                            "INSERT INTO ai_warnings VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                            [(pd.Timestamp(e["time"]), e["sensor_id"], e["zone"], e["gas"], e["event"],
                              e["probability"], e["value"], e["forecast"], e["lead_minutes"]) for e in events])
                    conn.commit()
                    active = sum(1 for s in tracker.state.values() if s["active"])
                    hist = df.groupby("sensor_id")["co"].apply(trailing_minutes)
                    log.info("%s  sensores=%d  predicciones=%d  avisos activos=%d  historia continua=%d-%d min",
                             T.strftime("%H:%M"), df["sensor_id"].nunique(), len(preds), active,
                             hist.min(), hist.max())
                    if not preds:
                        log.info("Aún faltan datos: se necesitan %d min continuos por sensor "
                                 "(faltan ~%d min). Es normal al arrancar o tras un corte.",
                                 MIN_HISTORY, max(0, MIN_HISTORY - int(hist.max())))
                    for e in events:
                        log.warning(describe(e))
                        publish(e)
            else:
                log.info("Sin datos recientes en sensor_telemetry")
        except Exception as exc:
            log.error("Error: %s", str(exc).splitlines()[0] if str(exc) else type(exc).__name__)
            try:
                if conn is not None:
                    conn.close()
            except Exception:
                pass
            conn = None
        stop.wait(max(5.0, 60.0 - (time.time() % 60.0) + 3.0))     # siguiente minuto + 3 s
    log.info("Detenido")


# -------------------------------------------------------------------------- main
def add_common(p, sub=False):
    """Opciones comunes. En los subcomandos usan SUPPRESS para no pisar lo dado antes del modo."""
    d = (lambda v: argparse.SUPPRESS) if sub else (lambda v: v)
    p.add_argument("--models", default=d("models"))
    p.add_argument("--mqtt-host", default=d(None), help="Si se indica, publica los avisos en MQTT")
    p.add_argument("--mqtt-port", type=int, default=d(1883))


def main():
    ap = argparse.ArgumentParser(description="Predictor de alerta temprana de gases")
    add_common(ap)
    sub = ap.add_subparsers(dest="mode", required=True)
    rp = sub.add_parser("replay", help="Reproduce el histórico minuto a minuto")
    add_common(rp, sub=True)
    rp.add_argument("--csv", default="data/history.csv")
    rp.add_argument("--start", default=None, help="Inicio UTC, p. ej. 2026-09-06T08:00")
    rp.add_argument("--minutes", type=int, default=150)
    rp.add_argument("--speed", type=float, default=0.0, help="Segundos de espera por minuto simulado")
    lv = sub.add_parser("live", help="Lee TimescaleDB en vivo")
    add_common(lv, sub=True)
    lv.add_argument("--dsn", default=DEFAULT_DSN)
    args = ap.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)-7s %(message)s", datefmt="%H:%M:%S")
    bundles = load_models(args.models)
    log.info("Modelos cargados: %s", ", ".join(bundles))

    publish = lambda ev: None
    if args.mqtt_host:
        import paho.mqtt.client as mqtt
        client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="minesafe-ai-predictor")
        client.connect(args.mqtt_host, args.mqtt_port, keepalive=60)
        client.loop_start()
        publish = lambda ev: client.publish(FORECAST_TOPIC, json.dumps(ev), qos=1)
        log.info("Publicando avisos en %s", FORECAST_TOPIC)

    if args.mode == "replay":
        run_replay(args, bundles, publish)
    else:
        run_live(args, bundles, publish)


if __name__ == "__main__":
    main()
