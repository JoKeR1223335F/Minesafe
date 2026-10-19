#!/usr/bin/env python3
"""
MineSafe Cloud - Consumidor + motor de reglas de gases (nodo EDGE)

Flujo:
  MQTT (shp/mina/wearable/+ , shp/mina/sensor/+)
    -> 1) evalúa umbrales y publica la alerta de inmediato (shp/mina/alerts)
    -> 2) encola la telemetría y las alertas para guardarlas en TimescaleDB

La alerta se publica ANTES de escribir en la base de datos y la escritura se
hace en un hilo aparte con buffer en memoria: si la BD cae, la detección y la
alerta local siguen funcionando (principio del Cap. IV: el edge detecta y
responde; la nube/BD almacena y analiza).

Uso:
  python rules_engine.py                  # con BD (TimescaleDB)
  python rules_engine.py --no-db          # solo reglas + alertas por MQTT
  python rules_engine.py --persistent     # sesión MQTT persistente (QoS 1)
"""
import argparse
import json
import logging
import os
import queue
import signal
import sys
import threading
import time
import uuid
from datetime import datetime, timezone

log = logging.getLogger("rules-engine")

TOPICS = [("shp/mina/wearable/+", 1), ("shp/mina/sensor/+", 1)]
ALERT_TOPIC = "shp/mina/alerts"
RANK = {"warning": 1, "critical": 2}

# Umbrales REFERENCIALES. Validar con la normativa aplicable (p. ej. DS 024-2016-EM)
# y con la política de seguridad de SHP antes de usarlos en el documento final.
#   op "gt": alerta si valor >= umbral   |   op "lt": alerta si valor < umbral
RULES = [
    {"type": "gas_co",      "wearable": "gas_co",  "sensor": "gas_co",   "op": "gt",
     "warning": 25.0, "critical": 50.0, "unit": "ppm"},
    {"type": "gas_h2s",     "wearable": "gas_h2s", "sensor": "gas_h2s",  "op": "gt",
     "warning": 10.0, "critical": 20.0, "unit": "ppm"},
    {"type": "gas_ch4",     "wearable": None,      "sensor": "gas_ch4",  "op": "gt",
     "warning": 1.0,  "critical": 2.5,  "unit": "%vol"},
    {"type": "low_o2",      "wearable": "gas_o2",  "sensor": "o2_level", "op": "lt",
     "warning": 19.5, "critical": 18.0, "unit": "%"},
    {"type": "low_battery", "wearable": "battery", "sensor": None,       "op": "lt",
     "warning": 15.0, "critical": 5.0,  "unit": "%"},
]

SQL_W = ("INSERT INTO wearable_telemetry (time, worker_id, device_id, latitude, longitude, "
         "zone, battery, gas_co, gas_h2s, gas_o2, temperature, heart_rate, status) "
         "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)")
SQL_S = ("INSERT INTO sensor_telemetry (time, sensor_id, zone, gas_co, gas_h2s, gas_ch4, "
         "o2_level, temperature, humidity, pm25, noise) "
         "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)")
SQL_A_OPEN = ("INSERT INTO alerts (alert_id, time, worker_id, sensor_id, type, severity, "
              "zone, value, threshold, status) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,'active') "
              "ON CONFLICT (alert_id) DO NOTHING")
SQL_A_UPDATE = "UPDATE alerts SET severity=%s, value=%s, threshold=%s WHERE alert_id=%s"
SQL_A_RESOLVE = "UPDATE alerts SET status='resolved', resolved_at=%s WHERE alert_id=%s"

TELEMETRY_OPS = ("wearable", "sensor")


def classify(rule, value):
    """Devuelve (severidad, umbral_cruzado) o (None, None) si el valor es normal."""
    if rule["op"] == "gt":
        if value >= rule["critical"]:
            return "critical", rule["critical"]
        if value >= rule["warning"]:
            return "warning", rule["warning"]
    else:
        if value < rule["critical"]:
            return "critical", rule["critical"]
        if value < rule["warning"]:
            return "warning", rule["warning"]
    return None, None


class RulesEngine:
    """Lógica pura de reglas: no depende de MQTT ni de la BD (fácil de probar)."""

    def __init__(self, publish, enqueue, resolve_after=2):
        self.publish = publish          # fn(topic, dict)
        self.enqueue = enqueue          # fn(op, row)
        self.resolve_after = resolve_after
        self.active = {}                # (source_id, rule_type) -> estado de alerta
        self.stats = {"received": 0, "invalid": 0, "opened": 0, "escalated": 0,
                      "resolved": 0, "lat_sum": 0.0, "lat_n": 0, "lat_max": 0.0}

    # ---------- entrada ----------
    def handle(self, topic, raw):
        st = self.stats
        st["received"] += 1
        try:
            data = json.loads(raw)
            kind = topic.split("/")[2]
            ts = datetime.fromisoformat(data["time"])
            if ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            if kind == "wearable":
                worker_id = uuid.UUID(data["worker_id"])
                device_id = uuid.UUID(data["device_id"])
                src = {"kind": kind, "id": str(device_id),
                       "worker_id": worker_id, "sensor_id": None}
                row = (ts, worker_id, device_id, data.get("latitude"), data.get("longitude"),
                       data.get("zone"), data.get("battery"), data.get("gas_co"),
                       data.get("gas_h2s"), data.get("gas_o2"), data.get("temperature"),
                       data.get("heart_rate"), data.get("status"))
            elif kind == "sensor":
                sensor_id = uuid.UUID(data["sensor_id"])
                src = {"kind": kind, "id": str(sensor_id),
                       "worker_id": None, "sensor_id": sensor_id}
                row = (ts, sensor_id, data.get("zone"), data.get("gas_co"), data.get("gas_h2s"),
                       data.get("gas_ch4"), data.get("o2_level"), data.get("temperature"),
                       data.get("humidity"), data.get("pm25"), data.get("noise"))
            else:
                raise ValueError("topic desconocido")
        except (ValueError, KeyError, IndexError, TypeError, AttributeError):
            st["invalid"] += 1
            return

        self._evaluate(src, data, ts)      # 1) detectar y alertar (camino crítico)
        self.enqueue(kind, row)            # 2) persistir (asíncrono)

    # ---------- reglas ----------
    def _evaluate(self, src, data, ts):
        for rule in RULES:
            field = rule.get(src["kind"])
            if not field:
                continue
            try:
                value = float(data[field])
            except (KeyError, TypeError, ValueError):
                continue

            severity, threshold = classify(rule, value)
            key = (src["id"], rule["type"])
            active = self.active.get(key)

            if severity:
                if active is None:
                    alert_id = uuid.uuid4()
                    self.active[key] = {"alert_id": alert_id, "severity": severity, "ok": 0}
                    self._emit("opened", alert_id, ts, src, data, rule, severity, threshold, value)
                    self.enqueue("alert_open", (alert_id, ts, src["worker_id"], src["sensor_id"],
                                                rule["type"], severity, data.get("zone"),
                                                value, threshold))
                    self.stats["opened"] += 1
                else:
                    active["ok"] = 0
                    if RANK[severity] > RANK[active["severity"]]:
                        active["severity"] = severity
                        self._emit("escalated", active["alert_id"], ts, src, data, rule,
                                   severity, threshold, value)
                        self.enqueue("alert_update", (severity, value, threshold,
                                                      active["alert_id"]))
                        self.stats["escalated"] += 1
            elif active is not None:
                active["ok"] += 1
                if active["ok"] >= self.resolve_after:
                    self._emit("resolved", active["alert_id"], ts, src, data, rule,
                               active["severity"], None, value)
                    self.enqueue("alert_resolve", (ts, active["alert_id"]))
                    del self.active[key]
                    self.stats["resolved"] += 1

    def _emit(self, event, alert_id, ts, src, data, rule, severity, threshold, value):
        now = datetime.now(timezone.utc)
        latency_ms = (now - ts).total_seconds() * 1000.0
        payload = {
            "event": event,
            "alert_id": str(alert_id),
            "time": ts.isoformat(),
            "detected_at": now.isoformat(),
            "detection_latency_ms": round(latency_ms, 1),
            "type": rule["type"],
            "severity": severity,
            "value": value,
            "threshold": threshold,
            "unit": rule["unit"],
            "zone": data.get("zone"),
            "worker_id": str(src["worker_id"]) if src["worker_id"] else None,
            "device_id": data.get("device_id"),
            "sensor_id": data.get("sensor_id"),
            "latitude": data.get("latitude"),
            "longitude": data.get("longitude"),
        }
        self.publish(ALERT_TOPIC, payload)

        if event in ("opened", "escalated"):
            st = self.stats
            st["lat_sum"] += latency_ms
            st["lat_n"] += 1
            st["lat_max"] = max(st["lat_max"], latency_ms)
            log.warning("ALERTA %-9s %-8s %-11s valor=%.2f %s (umbral %s) zona=%s id=%s lat=%.0f ms",
                        event.upper(), severity.upper(), rule["type"], value, rule["unit"],
                        threshold, data.get("zone"), src["id"][:8], latency_ms)
        else:
            log.info("Alerta resuelta   %-11s id=%s", rule["type"], src["id"][:8])


class Writer(threading.Thread):
    """Hilo que guarda en TimescaleDB por lotes. Si la BD cae, acumula en memoria."""

    def __init__(self, dsn, batch_size, max_buffer, stop):
        super().__init__(name="db-writer", daemon=True)
        self.dsn = dsn
        self.batch_size = batch_size
        self.max_buffer = max_buffer
        self.stop = stop
        self.q = queue.Queue()
        self.rows_written = 0
        self.dropped = 0
        self.db_up = False

    def put(self, op, row):
        # La telemetría se descarta si el buffer se llena; las alertas nunca.
        if op in TELEMETRY_OPS and self.q.qsize() >= self.max_buffer:
            self.dropped += 1
            return
        self.q.put((op, row))

    def _collect(self):
        items = []
        try:
            items.append(self.q.get(timeout=1.0))
        except queue.Empty:
            return None if self.stop.is_set() else []
        while len(items) < self.batch_size:
            try:
                items.append(self.q.get_nowait())
            except queue.Empty:
                break
        return items

    def _flush(self, conn, items):
        w = [r for op, r in items if op == "wearable"]
        s = [r for op, r in items if op == "sensor"]
        with conn.cursor() as cur:
            if w:
                cur.executemany(SQL_W, w)
            if s:
                cur.executemany(SQL_S, s)
            for op, row in items:          # las alertas se aplican en orden
                if op == "alert_open":
                    cur.execute(SQL_A_OPEN, row)
                elif op == "alert_update":
                    cur.execute(SQL_A_UPDATE, row)
                elif op == "alert_resolve":
                    cur.execute(SQL_A_RESOLVE, row)
        conn.commit()

    def run(self):
        import psycopg
        conn, pending, fails_at_exit = None, [], 0
        while True:
            if not pending:
                pending = self._collect()
                if pending is None:
                    break
                if not pending:
                    continue
            try:
                if conn is None or conn.closed:
                    conn = psycopg.connect(self.dsn, connect_timeout=3)
                    self.db_up = True
                    log.info("BD conectada")
                self._flush(conn, pending)
                self.rows_written += len(pending)
                pending = []
            except Exception as exc:
                self.db_up = False
                log.error("BD no disponible (%s). Buffer en memoria: %d. Reintento en 2 s",
                          str(exc).splitlines()[0] if str(exc) else type(exc).__name__,
                          self.q.qsize() + len(pending))
                try:
                    if conn is not None:
                        conn.close()
                except Exception:
                    pass
                conn = None
                if self.stop.is_set():
                    fails_at_exit += 1
                    if fails_at_exit >= 3:
                        log.error("Cierre sin BD: se pierden %d filas del buffer",
                                  self.q.qsize() + len(pending))
                        break
                time.sleep(2)
        if conn is not None:
            conn.close()


def parse_args():
    p = argparse.ArgumentParser(description="Consumidor + motor de reglas de gases (edge)")
    p.add_argument("--host", default="localhost", help="Broker MQTT")
    p.add_argument("--port", type=int, default=1883)
    p.add_argument("--db", default=os.environ.get(
        "MINESAFE_DB", "postgresql://minesafe:minesafe@localhost:5432/minesafe"))
    p.add_argument("--no-db", action="store_true", help="No guarda en BD (solo reglas y alertas)")
    p.add_argument("--persistent", action="store_true",
                   help="Sesión MQTT persistente: el broker retiene mensajes QoS 1 si el motor está caído")
    p.add_argument("--client-id", default="minesafe-rules-engine")
    p.add_argument("--resolve-after", type=int, default=2,
                   help="Lecturas normales consecutivas para resolver una alerta")
    p.add_argument("--batch-size", type=int, default=500)
    p.add_argument("--max-buffer", type=int, default=200000,
                   help="Máx. filas de telemetría en memoria si la BD está caída")
    return p.parse_args()


def main():
    import paho.mqtt.client as mqtt

    args = parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)-7s %(message)s",
                        datefmt="%H:%M:%S")
    stop = threading.Event()
    signal.signal(signal.SIGINT, lambda *_: stop.set())
    signal.signal(signal.SIGTERM, lambda *_: stop.set())

    writer = None
    if args.no_db:
        enqueue = lambda op, row: None
    else:
        writer = Writer(args.db, args.batch_size, args.max_buffer, stop)
        writer.start()
        enqueue = writer.put

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=args.client_id,
                         clean_session=not args.persistent)
    client.reconnect_delay_set(1, 30)

    def publish(topic, payload):
        client.publish(topic, json.dumps(payload), qos=1)

    engine = RulesEngine(publish, enqueue, args.resolve_after)

    def on_connect(c, userdata, flags, reason_code, properties):
        if reason_code.is_failure:
            log.error("Conexión MQTT rechazada: %s", reason_code)
            return
        log.info("Conectado a MQTT %s:%s. Suscrito a wearables y sensores", args.host, args.port)
        c.subscribe(TOPICS)

    def on_message(c, userdata, msg):
        engine.handle(msg.topic, msg.payload)

    client.on_connect = on_connect
    client.on_message = on_message

    try:
        client.connect(args.host, args.port, keepalive=60)
    except OSError as exc:
        log.error("No se pudo conectar al broker %s:%s (%s). ¿Está corriendo 'docker compose up -d'?",
                  args.host, args.port, exc)
        stop.set()
        return 1
    client.loop_start()

    last, last_n = time.monotonic(), 0
    while not stop.wait(5.0):
        st = engine.stats
        now = time.monotonic()
        rate = (st["received"] - last_n) / (now - last)
        last, last_n = now, st["received"]
        avg = st["lat_sum"] / st["lat_n"] if st["lat_n"] else 0.0
        line = (f"msgs={st['received']} ({rate:.0f}/s) inválidos={st['invalid']} | "
                f"alertas: abiertas={st['opened']} escaladas={st['escalated']} "
                f"resueltas={st['resolved']} activas={len(engine.active)} | "
                f"latencia detección media={avg:.0f} ms máx={st['lat_max']:.0f} ms")
        if writer:
            line += (f" | BD {'OK' if writer.db_up else 'CAÍDA'} filas={writer.rows_written} "
                     f"cola={writer.q.qsize()} descartadas={writer.dropped}")
        log.info(line)

    log.info("Deteniendo...")
    client.loop_stop()
    client.disconnect()
    if writer:
        writer.join(timeout=20)
    return 0


if __name__ == "__main__":
    sys.exit(main())
