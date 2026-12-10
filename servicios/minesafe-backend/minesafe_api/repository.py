"""Operaciones del repositorio; SQLite para pruebas y TimescaleDB para el servicio.

Un message_id se confirma después del commit. Las lecturas tardías quedan
archivadas, pero no cambian la lectura actual ni normalizan alertas recientes.
"""
import hashlib
import json
import sqlite3
from contextlib import contextmanager
from threading import RLock
from uuid import uuid4

from . import catalog
from .rules import RULE_SET, cleared, conditions
from .telemetry import Telemetry, coordinates, normalize, utcnow

UNKNOWN_DEVICE = object()


def encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


class Repository:
    storage = "sqlite"
    telemetry_read = "telemetry"
    sync_enabled = False
    local_notifications = False
    sensor_stale_seconds = 150

    def __init__(self, path, stale_seconds=45):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(path, check_same_thread=False, timeout=10)
        self.db.row_factory = sqlite3.Row
        self.lock = RLock()
        self.stale_seconds = stale_seconds
        self.db.executescript("""
            PRAGMA journal_mode=WAL;
            PRAGMA synchronous=FULL;
            CREATE TABLE IF NOT EXISTS entities (
                kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL,
                PRIMARY KEY(kind,id)
            );
            CREATE TABLE IF NOT EXISTS telemetry (
                message_id TEXT PRIMARY KEY, device_id TEXT NOT NULL,
                event_time REAL NOT NULL, received_at REAL NOT NULL,
                fingerprint TEXT NOT NULL, body TEXT NOT NULL, is_current INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS telemetry_device_time ON telemetry(device_id,event_time);
            CREATE INDEX IF NOT EXISTS telemetry_time ON telemetry(event_time DESC);
            CREATE INDEX IF NOT EXISTS telemetry_received ON telemetry(received_at);
            CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, body TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS rejected (
                id INTEGER PRIMARY KEY AUTOINCREMENT, received_at REAL NOT NULL,
                topic TEXT NOT NULL, reason TEXT NOT NULL, payload TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS predictions (
                device_id TEXT NOT NULL, origin REAL NOT NULL, model_version TEXT NOT NULL, body TEXT NOT NULL,
                horizon INTEGER NOT NULL DEFAULT 15,
                PRIMARY KEY(device_id,origin,model_version,horizon)
            );
            CREATE TABLE IF NOT EXISTS ml_reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT, device_id TEXT NOT NULL, report_key TEXT NOT NULL,
                opened_at BIGINT NOT NULL, closed_at BIGINT, body TEXT NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS ml_reports_active ON ml_reports(device_id,report_key) WHERE closed_at IS NULL;
            CREATE TABLE IF NOT EXISTS sync_outbox (
                id INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT UNIQUE NOT NULL,
                kind TEXT NOT NULL, queued_at DOUBLE PRECISION NOT NULL, body TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sync_received (event_id TEXT PRIMARY KEY);
        """)
        with self.lock, self.db:
            if "horizon" not in {row["name"] for row in self.db.execute("PRAGMA table_info(predictions)")}:
                self.db.execute("ALTER TABLE predictions RENAME TO predictions_v0")
                self.db.execute("""CREATE TABLE predictions (
                    device_id TEXT NOT NULL, origin REAL NOT NULL, model_version TEXT NOT NULL, body TEXT NOT NULL,
                    horizon INTEGER NOT NULL DEFAULT 15, PRIMARY KEY(device_id,origin,model_version,horizon))""")
                self.db.execute("""INSERT INTO predictions SELECT device_id,origin,model_version,body,
                    COALESCE(json_extract(body,'$.predictions[0].horizonMin'),15) FROM predictions_v0""")
                self.db.execute("DROP TABLE predictions_v0")
            self.seed()

    def seed(self, *, demo=True):
        if self.get("config", "main") is None:
            self.put("config", "main", catalog.config())
            if demo and self.get("workers", catalog.PROTEUS_WORKER) is None:
                person = catalog.worker(catalog.PROTEUS_WORKER, "Operador Proteus", "450-C")
                person["deviceId"] = "GAS-DETECTOR-001"
                self.put("workers", person["id"], person)
                monitor = catalog.device("GAS-DETECTOR-001", "wearable", "450-C", person["id"])
                monitor["model"] = "Banco Proteus · multigás"
                self.put("devices", monitor["id"], monitor)
            for level, depth in enumerate((350, 450, 550), 1):
                self.put("routes", f"RT-{depth}", {"id": f"RT-{depth}", "level": level, "name": "Salida principal",
                         "enabled": True, "points": [{"x": 760, "y": 211}, {"x": 48, "y": 211}]})
                self.put("refuges", f"RF-{depth}", {"id": f"RF-{depth}", "level": level, "name": f"Refugio {depth}",
                         "point": {"x": 735, "y": 352}, "capacity": 12})

    @contextmanager
    def transaction(self):
        with self.lock:
            if self.db.in_transaction:
                yield
            else:
                with self.db:
                    yield

    def execute(self, query, params=()):
        return self.db.execute(query, params)

    def json_field(self, path):
        return f"json_extract(body,'$.{path}')"

    def time_filter(self, operator):
        return f"event_time{operator}?"

    def stale_limit(self, device):
        return self.sensor_stale_seconds if device["kind"] == "fixed" else self.stale_seconds

    def close(self):
        with self.lock:
            self.db.close()

    def get(self, kind, identifier):
        with self.lock:
            row = self.execute("SELECT body FROM entities WHERE kind=? AND id=?", (kind, identifier)).fetchone()
            return json.loads(row["body"]) if row else None

    def all(self, kind):
        with self.lock:
            return [json.loads(row["body"]) for row in self.execute("SELECT body FROM entities WHERE kind=?", (kind,))]

    def open_alerts(self, field, identifier):
        subject = self.json_field(field)
        status = self.json_field("status")
        with self.lock:
            return [json.loads(row["body"]) for row in self.execute(
                f"SELECT body FROM entities WHERE kind='alerts' AND {subject}=? AND {status} <> 'Resuelta'", (identifier,),
            )]

    def put(self, kind, identifier, value):
        previous = self.get(kind, identifier) if kind == "alerts" and (self.sync_enabled or self.local_notifications) else None
        self.execute("INSERT INTO entities(kind,id,body) VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body",
                        (kind, identifier, encode(value)))
        if kind == "incidents" or (kind == "alerts" and (
                previous is None or any(previous.get(key) != value.get(key) for key in ("status", "priority", "actions")))):
            self.queue_sync(kind, value)
        if kind == "alerts" and self.local_notifications:
            if previous is None or previous["priority"] < value["priority"]:
                self.enqueue_outbox("notify", {**value, "event": "escalated" if previous else "opened"})
            elif previous["status"] != value["status"] and value["status"] == "Resuelta":
                self.enqueue_outbox("notify", {**value, "event": "resolved"})

    def queue_sync(self, kind, value):
        if self.sync_enabled:
            self.enqueue_outbox(kind, value)

    def enqueue_outbox(self, kind, value):
        self.execute("INSERT INTO sync_outbox(event_id,kind,queued_at,body) VALUES (?,?,?,?)",
                     (str(uuid4()), kind, utcnow(), encode(value)))

    def sync_batch(self, limit=100, *, local=False):
        with self.lock:
            operator = "=" if local else "<>"
            rows = self.execute(
                f"SELECT event_id,kind,body FROM sync_outbox WHERE kind{operator}'notify' "
                "ORDER BY CASE WHEN kind='telemetry' THEN 1 ELSE 0 END,id LIMIT ?",
                (limit,),
            )
            return [{"event_id": row["event_id"], "kind": row["kind"], "body": json.loads(row["body"])} for row in rows]

    def stats_sync(self):
        with self.lock:
            return dict(self.execute(
                "SELECT SUM(CASE WHEN kind='notify' THEN 1 ELSE 0 END) AS notifications, "
                "COUNT(CASE WHEN kind<>'notify' THEN 1 END) AS pending, "
                "MIN(CASE WHEN kind<>'notify' THEN queued_at END) AS oldest FROM sync_outbox"
            ).fetchone())

    def confirm_sync(self, batch):
        identifiers = [item["event_id"] for item in batch]
        if not identifiers:
            return
        with self.transaction():
            slots = ",".join("?" for _ in identifiers)
            self.execute(f"DELETE FROM sync_outbox WHERE event_id IN ({slots})", identifiers)

    def receive_sync(self, batch):
        with self.transaction():
            for item in batch:
                added = self.execute("INSERT INTO sync_received VALUES (?) ON CONFLICT DO NOTHING RETURNING event_id",
                                     (item.event_id,)).fetchone()
                if added is None:
                    continue
                if item.kind == "telemetry":
                    self.ingest(Telemetry(**item.body), evaluate=False)
                else:
                    self.put(item.kind, item.body["id"], item.body)

    def event(self, text, *, type="estado", device_id=None, worker_id=None, zone=None, priority=None, alert_id=None, user="Sistema"):
        body = {"ts": int(utcnow() * 1000), "type": type, "text": text, "deviceId": device_id,
                "workerId": worker_id, "zoneId": zone, "priority": priority, "alertId": alert_id, "user": user}
        self.execute("INSERT INTO events(body) VALUES (?)", (encode(body),))

    def reject(self, topic, payload, reason):
        with self.transaction():
            self.execute("INSERT INTO rejected(received_at,topic,reason,payload) VALUES (?,?,?,?)",
                            (utcnow(), topic, reason, str(payload)[:65536]))
            self.execute("DELETE FROM rejected WHERE id <= (SELECT MAX(id)-1000 FROM rejected)")

    def insert_telemetry(self, item, fingerprint, current):
        self.execute("INSERT INTO telemetry VALUES (?,?,?,?,?,?,?)", (
            item.message_id, item.device_id, item.event_time, item.received_at,
            fingerprint, encode(item.to_dict()), int(current),
        ))

    def update_worker_telemetry(self, worker, previous_assignment):
        self.put("workers", worker["id"], worker)

    def ingest_payload(self, topic, payload):
        if not isinstance(payload, dict):
            raise ValueError("Se requiere un objeto JSON.")
        identifier = payload.get("device_id") or payload.get("sensor_id")
        if identifier is not None and not isinstance(identifier, str):
            raise ValueError("Identificador de dispositivo inválido.")
        with self.lock:
            registry = self.get("devices", identifier) if identifier else None
            item = normalize(topic, payload, registry)
            return self.ingest(item, registry=registry)

    def ingest(self, item: Telemetry, *, evaluate=True, registry=UNKNOWN_DEVICE):
        with self.transaction():
            fingerprint = hashlib.sha256(json.dumps(item.raw, sort_keys=True, allow_nan=False).encode()).hexdigest()
            existing = self.execute("SELECT fingerprint,body FROM telemetry WHERE message_id=?", (item.message_id,)).fetchone()
            if existing:
                if existing["fingerprint"] != fingerprint and json.loads(existing["body"])["raw"] != item.raw:
                    raise ValueError("message_id reutilizado con otro contenido.")
                return {"accepted": False, "duplicate": True, "message_id": item.message_id}
            device = self.get("devices", item.device_id) if registry is UNKNOWN_DEVICE else registry
            if device is None:
                device = catalog.device(item.device_id, item.kind, item.zone, item.worker_id)
                device["locationSource"] = "reported_zone" if item.zone else "unknown"
            current = item.event_time > device.get("eventTime", 0)
            self.insert_telemetry(item, fingerprint, current)
            self.queue_sync("telemetry", item.to_dict())
            if current:
                was_online = device["online"]
                values = item.values()
                device.update({
                    "source": item.source, "kind": item.kind, "zoneId": item.zone,
                    "workerId": item.worker_id, "eventTime": item.event_time,
                    "lastSeen": int(item.received_at * 1000),
                    "lastAcquired": int(item.acquired_at * 1000) if item.acquired_at is not None else None,
                    "online": item.device_status != "offline", "timeQuality": item.time_quality,
                    "measurements": item.measurements, "deviceAlarm": item.device_alarm,
                    "reportedStatus": item.device_status,
                    "battery": values.get("battery"), "signal": None,
                    "sensors": [key for key in catalog.GAS_KEYS if key in values],
                    "faults": {key: value is None for key, value in values.items() if key in catalog.GAS_KEYS},
                    "reading": {**{key: values.get(key) for key in catalog.GAS_KEYS},
                                "temp": values.get("ambient_temperature"), "hum": values.get("humidity")},
                })
                if item.position is not None:
                    device["position"] = {**item.position, "ts": int(item.event_time * 1000),
                                          "source": item.source, "deviceId": item.device_id}
                self.put("devices", item.device_id, device)
                if item.worker_id:
                    registered = self.get("workers", item.worker_id)
                    person = registered or catalog.worker(item.worker_id, f"Operador {item.worker_id[:8]}", item.zone)
                    previous_assignment = person.get("deviceId") if registered else None
                    # Identidad estable y ubicación de registro; no inventa GPS.
                    location = catalog.worker(item.worker_id, person["name"], item.zone)
                    person.update({key: location[key] for key in ("zoneId", "level", "x", "y", "locationSource")})
                    person["deviceId"] = item.device_id
                    if item.position is not None:
                        person["position"] = device["position"]
                    self.update_worker_telemetry(person, previous_assignment)
                recent = item.received_at - item.event_time <= self.stale_limit(device)
                if evaluate and recent and device["active"]:
                    self._evaluate(device, item)
                if evaluate and recent and device["online"] and not was_online:
                    self.event(f"{item.device_id}: comunicación recibida · {item.source}", type="conexion",
                               device_id=item.device_id, worker_id=item.worker_id, zone=item.zone)
                if evaluate and item.device_status == "offline" and device["active"]:
                    self._offline_alert(device)
            if evaluate and item.sos:
                worker = self.get("workers", item.worker_id)
                if worker is not None:
                    self._sos(worker, device["id"], item.zone, item.source, item.event_time, worker.get("position"))
            return {"accepted": True, "duplicate": False, "current": current, "message_id": item.message_id}

    def _sos(self, worker, device_id, zone, source, sample_time, position=None):
        if any(alert["type"] == "sos" for alert in self.open_alerts("workerId", worker["id"])):
            return
        now = int(utcnow() * 1000)
        identifier = str(uuid4())
        alert = {"id": identifier, "ts": now, "type": "sos", "key": "sos", "gas": None, "priority": 2,
                 "deviceId": device_id, "workerId": worker["id"], "zoneId": zone, "source": source,
                 "description": "Señal de emergencia SOS.", "status": "Nueva", "owner": "", "ackAt": None,
                 "resolvedAt": None, "riskCleared": False, "reading": None, "ruleSet": RULE_SET,
                 "position": position, "sampleAt": int(sample_time * 1000),
                 "actions": [{"ts": now, "by": "Sistema", "text": "Señal SOS registrada"}]}
        worker["sos"] = True
        self.update_worker_telemetry(worker, worker["deviceId"])
        self.put("alerts", identifier, alert)
        self.event(alert["description"], type="sos", device_id=device_id, worker_id=worker["id"],
                   zone=zone, priority=2, alert_id=identifier)

    def _evaluate(self, device, item):
        thresholds = self.get("config", "main")["thresholds"]
        values = item.values()
        active = {alert["key"]: alert for alert in self.open_alerts("deviceId", device["id"])}
        live = conditions(values, thresholds)
        for key, condition in live.items():
            alert = active.get(key)
            changed = not alert or condition["priority"] > alert["priority"]
            if not alert:
                identifier = str(uuid4())
                alert = {
                    "id": identifier, "ts": int(item.received_at * 1000), "key": key,
                    "deviceId": device["id"], "workerId": item.worker_id, "zoneId": item.zone,
                    "status": "Nueva", "owner": "", "actions": [], "ackAt": None,
                    "resolvedAt": None, "riskCleared": False, "ruleSet": RULE_SET,
                    "position": device.get("position"), "deviceKind": device["kind"],
                    "detectionLatencyMs": max(0, round((utcnow() - item.event_time) * 1000)),
                }
            condition["priority"] = max(condition["priority"], alert.get("priority", 0))
            alert.update({**condition, "normalCount": 0, "lastRuleTime": item.event_time, "riskCleared": False,
                          "reading": device["reading"]})
            if condition["type"] == "sensor":
                alert["description"] = f"Fallo de sensor {condition['gas']}"
            else:
                label = condition["gas"].upper() if condition["gas"] else "Batería"
                unit = item.measurements[key]["unit"]
                alert["description"] = f"{label}: {condition['value']} {unit} · umbral {condition['threshold']}"
            if changed:
                text = "Alerta detectada" if not alert["actions"] else "Alerta escalada"
                alert["actions"].append({"ts": int(item.received_at * 1000), "by": "Sistema", "text": text})
                self.event(alert["description"], type="alerta", device_id=device["id"], worker_id=item.worker_id,
                           zone=item.zone, priority=condition["priority"], alert_id=alert["id"])
            self.put("alerts", alert["id"], alert)
        for key, alert in active.items():
            if key in live or key == "sos" or (key == "offline" and not device["online"]):
                continue
            normal = key == "offline" or cleared(key, values, thresholds)
            consecutive = item.event_time - alert.get("lastRuleTime", item.event_time) <= self.stale_limit(device)
            alert["normalCount"] = (alert.get("normalCount", 0) if consecutive else 0) + 1 if normal else 0
            alert["lastRuleTime"] = item.event_time
            if alert["normalCount"] >= 2 and not alert["riskCleared"]:
                alert["riskCleared"] = True
                alert["actions"].append({"ts": int(item.received_at * 1000), "by": "Sistema", "text": "Condición normalizada; pendiente de cierre."})
                self.event(f"{alert['id']}: condición normalizada", type="estado", device_id=device["id"], alert_id=alert["id"])
            self.put("alerts", alert["id"], alert)

    def mark_stale(self):
        changed = False
        with self.transaction():
            now = utcnow()
            for device in self.all("devices"):
                if not device["online"] or not device.get("eventTime") or now - device["eventTime"] <= self.stale_limit(device):
                    continue
                device["online"] = False
                self.put("devices", device["id"], device)
                self.event(f"{device['id']}: sin comunicación", type="conexion", device_id=device["id"], worker_id=device["workerId"])
                if device["active"]:
                    self._offline_alert(device)
                changed = True
        return changed

    def _offline_alert(self, device):
        if any(alert["key"] == "offline" for alert in self.open_alerts("deviceId", device["id"])):
            return
        now = int(utcnow() * 1000)
        identifier = str(uuid4())
        alert = {"id": identifier, "ts": now, "type": "offline", "key": "offline", "gas": None, "priority": 1,
                 "deviceId": device["id"], "workerId": device["workerId"], "zoneId": device["zoneId"],
                 "description": "Dispositivo sin telemetría actual.", "status": "Nueva", "owner": "",
                 "ackAt": None, "resolvedAt": None, "riskCleared": False, "reading": None,
                 "actions": [{"ts": now, "by": "Sistema", "text": "Pérdida de comunicación detectada"}],
                 "normalCount": 0, "lastRuleTime": device.get("eventTime", 0), "ruleSet": RULE_SET,
                 "deviceKind": device["kind"]}
        self.put("alerts", identifier, alert)

    def status(self, topic, raw):
        with self.transaction():
            if not isinstance(raw, dict):
                raise ValueError("Estado MQTT inválido.")
            device_id = topic.split("/")[-2]
            if raw.get("device_id", device_id) != device_id:
                raise ValueError("Estado e identidad no coinciden.")
            if raw.get("status") not in ("ONLINE", "OFFLINE") and raw.get("level") not in ("SAFE", "WARNING", "DANGER", "SENSOR_FAULT", "INVALID"):
                raise ValueError("Estado MQTT desconocido.")
            self.put("mqtt_status", device_id, {**raw, "device_id": device_id, "received_at": utcnow()})
            device = self.get("devices", device_id)
            if device and raw.get("status") == "OFFLINE":
                device["online"] = False
                self.put("devices", device_id, device)
                self.event(f"{device_id}: MQTT OFFLINE", type="conexion", device_id=device_id)
                if device["active"] and device.get("eventTime"):
                    self._offline_alert(device)

    def stats(self):
        with self.lock:
            row = self.execute("SELECT COUNT(*) AS messages, MAX(received_at) AS last_received_at FROM telemetry").fetchone()
            return {
                **dict(row), "rejected": self.execute("SELECT COUNT(*) AS total FROM rejected").fetchone()["total"],
            }

    def history(self, device_id=None, since=0, until=None, limit=1000):
        with self.lock:
            device_clause = "AND device_id=?" if device_id is not None else ""
            params = (since, until if until is not None else utcnow())
            rows = self.execute(
                f"SELECT body FROM {self.telemetry_read} WHERE {self.time_filter('>=')} AND {self.time_filter('<=')} {device_clause} "
                "ORDER BY event_time DESC, message_id DESC LIMIT ?",
                (*params, *((device_id,) if device_id is not None else ()), limit),
            )
            return [json.loads(row["body"]) for row in rows]

    def save_prediction(self, device_id, origin, version, body):
        with self.transaction():
            horizon = body["predictions"][0]["horizonMin"]
            self.execute("INSERT INTO predictions VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING",
                            (device_id, origin, version, encode(body), horizon))

    def record_reports(self, device_id, reports, close_reason):
        now = int(utcnow() * 1000)
        with self.transaction():
            active = self.execute("SELECT id,report_key,body FROM ml_reports WHERE device_id=? AND closed_at IS NULL",
                                  (device_id,)).fetchall()
            for row in active:
                previous = json.loads(row["body"])
                incoming = reports.get(row["report_key"])
                same_context = incoming and all(incoming[key] == previous[key] for key in ("modelVersion", "zoneId"))
                if same_context:
                    reports.pop(row["report_key"])
                    if incoming["sampleAt"] > previous["sampleAt"]:
                        self.execute("UPDATE ml_reports SET body=? WHERE id=?", (encode(incoming), row["id"]))
                else:
                    previous["closeReason"] = "context_changed" if incoming else close_reason
                    self.execute("UPDATE ml_reports SET closed_at=?,body=? WHERE id=?",
                                 (now, encode(previous), row["id"]))
            for key, report in reports.items():
                self.execute("INSERT INTO ml_reports(device_id,report_key,opened_at,body) VALUES (?,?,?,?)",
                              (device_id, key, now, encode(report)))

    def profile_history(self, device_id, zone, version, until, limit):
        with self.lock:
            rows = self.execute(
                f"""SELECT origin, body FROM predictions
                    WHERE device_id=? AND model_version=? AND horizon=15 AND origin<=?
                    AND {self.json_field('zoneId')}=?
                    ORDER BY origin DESC LIMIT ?""",
                (device_id, version, until, zone, limit),
            ).fetchall()
        items = []
        for row in reversed(rows):
            result = json.loads(row["body"])
            profile = result.get("profile")
            if profile:
                items.append({
                    "at": int(row["origin"]), "cluster": profile["cluster"],
                    "distance": profile["distance"], "distanceLimit": profile["distanceLimit"],
                    "outOfProfile": profile["outOfProfile"],
                    "values": {p["gas"]: p["value"] for p in result["predictions"]},
                })
        return items

    @staticmethod
    def report_body(row):
        return {**json.loads(row["body"]), "id": row["id"], "openedAt": row["opened_at"], "closedAt": row["closed_at"]}

    def reports(self, active_only=False, before=None, limit=25, *, zone=None):
        clause = "WHERE 1=1"
        params = []
        if active_only:
            clause += " AND closed_at IS NULL"
        if before is not None:
            clause += " AND id<?"
            params.append(before)
        if zone is not None:
            clause += f" AND {self.json_field('zoneId')}=?"
            params.append(zone)
        with self.lock:
            rows = self.execute(f"SELECT * FROM ml_reports {clause} ORDER BY id DESC LIMIT ?", (*params, limit + 1)).fetchall()
            return {"items": [self.report_body(row) for row in rows[:limit]],
                    "nextBefore": rows[limit - 1]["id"] if len(rows) > limit else None}

    def report_summary(self):
        with self.lock:
            kind = self.json_field("kind")
            rows = self.execute(
                f"""SELECT *, COUNT(*) OVER () AS total FROM ml_reports WHERE closed_at IS NULL
                    ORDER BY CASE {kind} WHEN 'threshold_exceeded' THEN 0 WHEN 'forecast_crossing' THEN 1 ELSE 2 END,
                    id DESC LIMIT 6""").fetchall()
            return {"activeReports": [self.report_body(row) for row in rows], "activeReportCount": rows[0]["total"] if rows else 0}

    @staticmethod
    def reading_row(item):
        values = {key: measurement["value"] if measurement["quality"] == "valid" else None
                  for key, measurement in item["measurements"].items()}
        position = item.get("position")
        if "position" not in item and item["kind"] == "wearable":
            try:
                position = coordinates(item["raw"])
            except ValueError:
                pass
        return {"ts": int((item["acquired_at"] or item.get("gateway_received_at") or item["received_at"]) * 1000),
                 "zoneId": item["zone"] or "", "deviceId": item["device_id"], "source": item["source"],
                 "workerId": item.get("worker_id"), "position": position,
                 **{key: values.get(key) for key in catalog.GAS_KEYS},
                 "temp": values.get("ambient_temperature"), "hum": values.get("humidity"),
                 "pm25": values.get("pm25"), "noise": values.get("noise")}

    def history_view(self, since, until, zone=None, worker=None, limit=5000, offset=0):
        with self.lock:
            clause = f"{self.time_filter('>=')} AND {self.time_filter('<=')}"
            parameters = [since, until]
            for value, field in ((zone, "zone"), (worker, "worker_id")):
                if value is not None:
                    clause += f" AND {self.json_field(field)}=?"
                    parameters.append(value)
            total = self.execute(f"SELECT COUNT(*) AS total FROM {self.telemetry_read} WHERE {clause}", parameters).fetchone()["total"]
            records = self.execute(
                f"SELECT body FROM {self.telemetry_read} WHERE {clause} ORDER BY event_time DESC, message_id DESC LIMIT ? OFFSET ?",
                (*parameters, limit, offset),
            )
            readings = [self.reading_row(json.loads(row["body"])) for row in records]
            event_time = f"CAST({self.json_field('ts')} AS DOUBLE PRECISION)"
            event_clause = f"{event_time}>=? AND {event_time}<=?"
            event_parameters = [since * 1000, until * 1000]
            if worker is not None:
                event_clause += f" AND {self.json_field('workerId')}=?"
                event_parameters.append(worker)
            event_total = self.execute(f"SELECT COUNT(*) AS total FROM events WHERE {event_clause}", event_parameters).fetchone()["total"]
            events = [{**json.loads(row["body"]), "id": row["id"]} for row in self.execute(
                f"SELECT * FROM events WHERE {event_clause} ORDER BY id DESC LIMIT ? OFFSET ?",
                (*event_parameters, limit, offset))]
            return {"readings": readings, "events": events, "totalReadings": total, "totalEvents": event_total,
                    "limit": limit, "offset": offset}

    def environment_stats(self, days):
        with self.lock:
            columns = []
            for gas in ("o2", "co", "h2s"):
                quality = self.json_field(f"measurements.{gas}.quality")
                measurement = self.json_field(f"measurements.{gas}.value")
                value = f"CASE WHEN {quality}='valid' THEN CAST({measurement} AS DOUBLE PRECISION) END"
                columns.extend([f"AVG({value}) AS {gas}", f'MAX({value}) AS "{gas}Max"'])
            zone = self.json_field("zone")
            rows = self.execute(
                f'SELECT {zone} AS "zoneId", COUNT(*) AS samples, ' + ",".join(columns) +
                f" FROM {self.telemetry_read} WHERE {self.time_filter('>=')} GROUP BY {zone}",
                (utcnow() - days * 86400,),
            )
            return [dict(row) for row in rows]

    def snapshot(self):
        with self.lock:
            devices = self.all("devices")
            zone_list = catalog.zones()
            now = utcnow()
            for device in devices:
                device["online"] = bool(device["active"] and device["online"]
                                        and now - device.get("eventTime", 0) <= self.stale_limit(device))
                zone = next((z for z in zone_list if z["id"] == device["zoneId"]), None)
                if zone and device["online"] and device["reading"] and device["lastSeen"] >= (zone["lastSeen"] or 0):
                    zone.update(monitored=True, reading=device["reading"], source=device["source"], lastSeen=device["lastSeen"],
                                readingKind=device["kind"], sensorId=device["id"])
            history = self.history(limit=600)
            readings = [self.reading_row(item) for item in reversed(history)]
            events = [{**json.loads(row["body"]), "id": row["id"]} for row in
                      self.execute("SELECT * FROM events ORDER BY id DESC LIMIT 300")]
            alerts = sorted(self.all("alerts"), key=lambda alert: alert["ts"], reverse=True)
            return {
                "zones": zone_list, "workers": self.all("workers"), "devices": devices,
                "alerts": alerts, "events": events, "readings": readings,
                "routes": self.all("routes"), "refuges": self.all("refuges"),
                "config": self.get("config", "main"), "stats": self.stats(),
                "mqttStatus": self.all("mqtt_status"), "serverTime": int(now * 1000),
            }

    def command(self, name, data, user, user_id=None):
        with self.transaction():
            if name == "worker.create":
                workers = self.all("workers")
                if any(w["dni"] == data["dni"] for w in workers):
                    raise ValueError("Ya existe un trabajador con ese DNI.")
                identifier = str(uuid4())
                code = data.get("code") or "TR-" + identifier[:12].replace("-", "").upper()
                if any(w.get("code") == code for w in workers):
                    raise ValueError("Ya existe un trabajador con ese código.")
                self._check_zone(data["zoneId"], data["certs"])
                person = {**catalog.worker(identifier, data["name"], data["zoneId"]), **data, "code": code}
                person["restrictedAuth"] = "E" in person["certs"]
                self.put("workers", identifier, person)
            elif name == "worker.update":
                person = self._require("workers", data["id"])
                patch = data["patch"]
                if "zoneId" in patch:
                    self._check_zone(patch["zoneId"], patch.get("certs", person["certs"]))
                    location = catalog.worker(person["id"], person["name"], patch["zoneId"])
                    person.update({key: location[key] for key in ("zoneId", "level", "x", "y", "locationSource")})
                person.update(patch)
                person["restrictedAuth"] = "E" in person["certs"]
                self.put("workers", person["id"], person)
                if person.get("deviceId") and "zoneId" in patch:
                    monitor = self._require("devices", person["deviceId"])
                    monitor["zoneId"] = person["zoneId"]
                    self.put("devices", monitor["id"], monitor)
            elif name == "device.create":
                if any(d["serial"] == data["serial"] for d in self.all("devices")):
                    raise ValueError("El número de serie ya existe.")
                identifier = data.get("id") or "IoT-" + uuid4().hex[:8]
                if self.get("devices", identifier):
                    raise ValueError("El dispositivo ya existe.")
                if data.get("zoneId"):
                    self._check_zone(data["zoneId"])
                monitor = {**catalog.device(identifier, data.get("kind", "wearable"), data.get("zoneId")), **data, "id": identifier}
                self.put("devices", identifier, monitor)
            elif name in ("device.assign", "device.unassign"):
                person = self._require("workers", data["workerId"])
                if name == "device.assign":
                    monitor = self._require("devices", data["deviceId"])
                    if monitor["workerId"] or not monitor["active"] or monitor["kind"] != "wearable":
                        raise ValueError("El dispositivo no está disponible para asignación.")
                old = self.get("devices", person["deviceId"]) if person["deviceId"] else None
                if old:
                    old["workerId"] = None
                    self.put("devices", old["id"], old)
                person["deviceId"] = data["deviceId"] if name == "device.assign" else None
                if name == "device.assign":
                    monitor.update(workerId=person["id"], zoneId=person["zoneId"])
                    self.put("devices", monitor["id"], monitor)
                self.put("workers", person["id"], person)
            elif name == "device.install":
                monitor = self._require("devices", data["id"])
                if monitor.get("source") == "PROTEUS" and monitor["kind"] == "wearable" and data["kind"] == "fixed":
                    raise ValueError("El detector portátil Proteus no es un sensor fijo.")
                if data["zoneId"]:
                    self._check_zone(data["zoneId"])
                old_worker = self.get("workers", monitor["workerId"]) if monitor["workerId"] else None
                if old_worker and data["kind"] == "fixed":
                    old_worker["deviceId"] = None
                    self.put("workers", old_worker["id"], old_worker)
                    monitor["workerId"] = None
                monitor.update(kind=data["kind"], zoneId=data["zoneId"], locationSource="configured_zone")
                self.put("devices", monitor["id"], monitor)
                if old_worker and data["kind"] == "wearable":
                    location = catalog.worker(old_worker["id"], old_worker["name"], data["zoneId"])
                    old_worker.update({key: location[key] for key in ("zoneId", "level", "x", "y", "locationSource")})
                    self.put("workers", old_worker["id"], old_worker)
            elif name in ("device.toggle", "device.maintenance"):
                monitor = self._require("devices", data["id"])
                if name == "device.toggle":
                    monitor["active"] = not monitor["active"]
                else:
                    monitor["maintenance"].append({"ts": int(utcnow() * 1000), "text": data["text"]})
                self.put("devices", monitor["id"], monitor)
            elif name == "emergency.sos":
                person = self._require("workers", data["workerId"])
                if person["status"] != "Activo":
                    raise ValueError("El trabajador no está activo.")
                self._sos(person, person["deviceId"], person["zoneId"], "MANUAL", utcnow(), person.get("position"))
            elif name == "alert.action":
                alert = self._require("alerts", data["id"])
                if alert["status"] == "Resuelta":
                    raise ValueError("La alerta ya está cerrada.")
                action = data["action"]
                now = int(utcnow() * 1000)
                if action == "resolve" and not data["note"].strip():
                    raise ValueError("Registre una observación de cierre.")
                if action == "note" and not data["note"].strip():
                    raise ValueError("La observación está vacía.")
                if action == "ack" and alert["status"] != "Nueva":
                    raise ValueError("La alerta ya fue reconocida.")
                if action in ("ack", "attend", "resolve"):
                    alert["status"] = {"ack": "Reconocida", "attend": "En atención", "resolve": "Resuelta"}[action]
                    alert["ackAt"] = alert["ackAt"] or now
                    alert["owner"] = data["owner"].strip() or alert["owner"] or user
                if action == "resolve":
                    alert["resolvedAt"] = now
                    alert["resolvedById"] = user_id
                if action == "owner":
                    alert["owner"] = data["owner"].strip()
                label = {"ack": "Alerta reconocida", "attend": "En atención", "resolve": "Resuelta",
                         "note": "Observación", "owner": "Responsable asignado"}[action]
                alert["actions"].append({"ts": now, "by": user, "text": label + (": " + data["note"] if data["note"] else "")})
                self.put("alerts", alert["id"], alert)
                if action == "resolve":
                    if alert["type"] == "sos" and alert["workerId"]:
                        person = self.get("workers", alert["workerId"])
                        if person:
                            person["sos"] = False
                            self.update_worker_telemetry(person, person["deviceId"])
                    if alert["priority"] == 2:
                        self.put("incidents", alert["id"], {
                            "id": alert["id"], "detectedAt": alert["ts"], "closedAt": now,
                            "affectedWorkers": [alert["workerId"]] if alert["workerId"] else [],
                            "zoneId": alert["zoneId"], "position": alert.get("position"),
                            "deviceId": alert["deviceId"], "type": alert["type"], "description": alert["description"],
                            "resolvedBy": user, "note": data["note"], "actions": alert["actions"],
                        })
                self.event(f"{alert['id']} · {label}", type="supervisor", device_id=alert["deviceId"],
                           worker_id=alert["workerId"], zone=alert["zoneId"], alert_id=alert["id"], user=user)
            elif name == "config.threshold":
                config = self.get("config", "main")
                warning, critical = data["warning"], data["critical"]
                if data["gas"] == "o2":
                    valid = 0 < critical < warning <= 21
                else:
                    valid = 0 <= warning < critical
                if not valid:
                    raise ValueError("Umbrales incoherentes.")
                config["thresholds"][data["gas"]] = {"warning": warning, "critical": critical}
                self.put("config", "main", config)
            elif name == "map.create":
                kind = "routes" if data["kind"] == "route" else "refuges"
                identifier = ("RT-" if kind == "routes" else "RF-") + uuid4().hex[:8]
                item = {**data["item"], "id": identifier}
                self.put(kind, identifier, item)
            elif name in ("map.toggle", "map.delete"):
                kind = "routes" if data["kind"] == "route" else "refuges"
                item = self._require(kind, data["id"])
                if name == "map.delete":
                    self.execute("DELETE FROM entities WHERE kind=? AND id=?", (kind, item["id"]))
                else:
                    item["enabled"] = not item["enabled"]
                    self.put(kind, item["id"], item)
            else:
                raise ValueError("Acción no soportada.")
            self.event(f"{name} · {data.get('id', data.get('name', data.get('serial', '')))}",
                       type="supervisor", user=user)
        return self.snapshot()

    def _require(self, kind, identifier):
        item = self.get(kind, identifier)
        if item is None:
            raise ValueError(f"No existe {kind}/{identifier}.")
        return item

    def _check_zone(self, identifier, certs=None):
        zone = next((z for z in catalog.zones() if z["id"] == identifier), None)
        if zone is None:
            raise ValueError("Zona desconocida; configure una zona del catálogo.")
        if certs is not None and (f"N{zone['level']}" not in certs or (zone["restricted"] and "E" not in certs)):
            raise ValueError("Falta la certificación del nivel o la autorización E.")
