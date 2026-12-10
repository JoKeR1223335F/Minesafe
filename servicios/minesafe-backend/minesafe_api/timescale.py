"""Acceso al esquema existente de MineSafe y sus extensiones para la API."""
from contextlib import contextmanager
from datetime import datetime, timezone
import json
from pathlib import Path
from threading import RLock
from uuid import UUID, NAMESPACE_URL, uuid5

import psycopg
from psycopg.pq import TransactionStatus
from psycopg.rows import dict_row

from . import catalog
from .repository import Repository, encode
from .telemetry import coordinates, utcnow

ALERT_TYPES = {"co": "gas_co", "h2s": "gas_h2s", "ch4": "gas_ch4", "o2": "low_o2", "battery": "low_battery"}
ALERT_STATUS = {"Nueva": "active", "Reconocida": "acknowledged", "En atención": "in_progress", "Resuelta": "resolved"}


def legacy_id(identifier):
    try:
        return UUID(identifier)
    except ValueError:
        return uuid5(NAMESPACE_URL, f"minesafe:device:{identifier}")


class TimescaleRepository(Repository):
    storage = "timescaledb"
    telemetry_read = "telemetry_history"

    def __init__(self, dsn, stale_seconds=45, *, seed=True, initialize=True, seed_proteus=True):
        self.dsn = dsn
        self.lock = RLock()
        self.stale_seconds = stale_seconds
        self.db = self.connect()
        try:
            if initialize:
                with self.transaction():
                    self.db.execute("SELECT pg_advisory_xact_lock(562413982)")
                    if not self.db.execute("SELECT 1 FROM pg_extension WHERE extname='timescaledb'").fetchone():
                        raise RuntimeError("Falta la extensión TimescaleDB en la base de MineSafe.")
                    self.db.execute(Path(__file__).with_name("timescale.sql").read_text(encoding="utf-8"))
            self.db.execute("SET search_path TO minesafe_api, public")
            self.db.execute("SELECT 1 FROM minesafe_api.entities LIMIT 0")
            if initialize and seed:
                with self.transaction():
                    self.seed(demo=seed_proteus)
                    for alert in super().all("alerts"):
                        if not self.execute("SELECT 1 FROM alert_ids WHERE external_id=?", (alert["id"],)).fetchone():
                            self.project_alert(alert)
        except BaseException:
            self.close()
            raise

    def connect(self):
        return psycopg.connect(self.dsn, connect_timeout=5, autocommit=True, row_factory=dict_row)

    def reconnect(self):
        if self.db.closed or self.db.broken:
            self.db = self.connect()
            self.db.execute("SET search_path TO minesafe_api, public")

    @contextmanager
    def transaction(self):
        with self.lock:
            self.reconnect()
            if self.db.info.transaction_status == TransactionStatus.INTRANS:
                yield
            else:
                with self.db.transaction():
                    yield

    def execute(self, query, params=()):
        self.reconnect()
        return self.db.execute(query.replace("?", "%s"), params)

    def json_field(self, path):
        return "body::jsonb #>> '{" + ",".join(path.split(".")) + "}'"

    def time_filter(self, operator):
        return f"sample_time{operator}to_timestamp(?)"

    def receive_sync(self, batch):
        # La sustitución de un pod puede solaparse durante una partición del
        # nodo. Serializar por base protege la proyección y la deduplicación.
        with self.transaction():
            self.db.execute("SELECT pg_advisory_xact_lock(562413983)")
            return super().receive_sync(batch)

    def register_device_id(self, identifier):
        mapped = legacy_id(identifier)
        if str(mapped) != identifier:
            self.execute("INSERT INTO device_ids VALUES (?,?) ON CONFLICT (external_id) DO NOTHING", (identifier, mapped))
        return mapped

    def worker_rows(self, identifier=None):
        clause = "WHERE w.worker_id=?" if identifier is not None else ""
        params = (identifier,) if identifier is not None else ()
        return self.execute(
            "SELECT w.*, e.body, COALESCE(d.external_id,w.device_id::text) AS external_device "
            "FROM public.workers w LEFT JOIN entities e ON e.kind='workers' AND e.id=w.worker_id::text "
            f"LEFT JOIN device_ids d ON d.legacy_id=w.device_id {clause} ORDER BY w.code", params,
        ).fetchall()

    @staticmethod
    def worker_body(row):
        person = catalog.worker(str(row["worker_id"]), row["full_name"])
        person.update({"contractor": "", "dni": "", "status": "Activo" if row["active"] else "Inactivo"})
        if row["body"]:
            person.update(json.loads(row["body"]))
        person.update(name=row["full_name"], cargo=row["position"] or "", shift=row["shift"] or "",
                      code=row["code"], area=row["area"], deviceId=row["external_device"])
        if not row["active"] and person["status"] == "Activo":
            person["status"] = "Inactivo"
        elif row["active"]:
            person["status"] = "Activo"
        return person

    def get(self, kind, identifier):
        if kind == "workers":
            try:
                identifier = UUID(identifier)
            except ValueError:
                return None
            with self.lock:
                rows = self.worker_rows(identifier)
                return self.worker_body(rows[0]) if rows else None
        value = super().get(kind, identifier)
        if value is None and kind == "devices":
            with self.lock:
                return next(iter(self.legacy_devices(identifier)), None)
        return value

    def all(self, kind):
        with self.lock:
            if kind == "workers":
                return [self.worker_body(row) for row in self.worker_rows()]
            items = super().all(kind)
            if kind == "devices":
                known = {item["id"] for item in items}
                items.extend(item for item in self.legacy_devices() if item["id"] not in known)
            return items

    def put(self, kind, identifier, value):
        if kind == "workers":
            assignment = self.register_device_id(value["deviceId"]) if value.get("deviceId") else None
            self.execute(
                """INSERT INTO public.workers (worker_id,code,full_name,area,position,shift,device_id,active)
                   VALUES (?,?,?,?,?,?,?,?) ON CONFLICT (worker_id) DO UPDATE SET
                   full_name=excluded.full_name, area=excluded.area, position=excluded.position, shift=excluded.shift,
                   device_id=excluded.device_id, active=excluded.active""",
                (UUID(identifier), value.get("code") or identifier, value["name"], value.get("area"),
                 value["cargo"] or None, value["shift"] or None, assignment, value["status"] == "Activo"),
            )
        elif kind == "alerts":
            self.project_alert(value)
        super().put(kind, identifier, value)

    def update_worker_telemetry(self, worker, previous_assignment):
        if previous_assignment == worker["deviceId"]:
            super().put("workers", worker["id"], worker)
        else:
            self.put("workers", worker["id"], worker)

    def project_alert(self, alert):
        try:
            identifier = UUID(alert["id"])
        except ValueError:
            identifier = uuid5(NAMESPACE_URL, f"minesafe:alert:{alert['id']}")
        self.execute("INSERT INTO alert_ids VALUES (?,?) ON CONFLICT (external_id) DO NOTHING", (alert["id"], identifier))
        worker = UUID(alert["workerId"]) if alert["workerId"] else None
        fixed = alert.get("deviceKind") == "fixed" or (alert.get("deviceKind") is None and not worker)
        sensor = self.register_device_id(alert["deviceId"]) if fixed and alert["deviceId"] else None
        severity = {0: "info", 1: "warning", 2: "critical"}[alert["priority"]]
        category = ALERT_TYPES.get(alert["key"], alert["key"])
        if alert["key"] == "o2" and alert.get("threshold", 0) > 21:
            category = "high_o2"
        try:
            actor = UUID(alert["resolvedById"]) if alert.get("resolvedById") else None
        except ValueError:
            actor = None
        self.execute(
            """INSERT INTO public.alerts
               (alert_id,time,worker_id,sensor_id,type,severity,zone,value,threshold,status,resolved_at,resolved_by)
               VALUES (?,to_timestamp(?),?,?,?,?,?,?,?,?,to_timestamp(?),?)
               ON CONFLICT (alert_id) DO UPDATE SET severity=excluded.severity,value=excluded.value,
                   threshold=excluded.threshold,status=excluded.status,resolved_at=excluded.resolved_at,
                   resolved_by=excluded.resolved_by
               WHERE (alerts.severity,alerts.value,alerts.threshold,alerts.status,alerts.resolved_at,alerts.resolved_by)
               IS DISTINCT FROM (excluded.severity,excluded.value,excluded.threshold,excluded.status,
                                 excluded.resolved_at,excluded.resolved_by)""",
            (identifier, alert["ts"] / 1000, worker, sensor, category, severity, alert["zoneId"],
             alert.get("value"), alert.get("threshold"), ALERT_STATUS[alert["status"]],
             alert["resolvedAt"] / 1000 if alert.get("resolvedAt") is not None else None, actor),
        )

    def legacy_devices(self, identifier=None):
        clause = "AND s.legacy_id=?" if identifier else ""
        params = (legacy_id(identifier),) if identifier else ()
        # Incluir sensores preexistentes con ventana reciente y dispositivos
        # asignados, aun cuando todavía no hayan enviado datos a la API.
        rows = self.execute(
            f"""SELECT DISTINCT ON (s.legacy_id) COALESCE(d.external_id,s.legacy_id::text) AS id,
                       s.kind,s.zone,s.worker_id,s.time,s.measurements
                FROM legacy_samples s LEFT JOIN device_ids d USING (legacy_id)
                WHERE s.time >= to_timestamp(?) {clause} ORDER BY s.legacy_id,s.time DESC""",
            (utcnow() - 7200, *params),
        )
        devices = {}
        for row in rows:
            values = {key: val["value"] for key, val in row["measurements"].items() if val["quality"] == "valid"}
            timestamp = row["time"].timestamp()
            monitor = catalog.device(row["id"], row["kind"], row["zone"], row["worker_id"])
            monitor.update(source="LEGACY", eventTime=timestamp, lastAcquired=int(timestamp * 1000),
                           locationSource="reported_zone" if row["zone"] else "unknown",
                           lastSeen=0, online=utcnow() - timestamp <= self.stale_limit(monitor),
                           timeQuality="device_synced", measurements=row["measurements"], battery=values.get("battery"),
                           reading={**{gas: values.get(gas) for gas in catalog.GAS_KEYS},
                                    "temp": values.get("ambient_temperature"), "hum": values.get("humidity")})
            devices[row["id"]] = monitor
        if identifier:
            if identifier not in devices:
                owner = self.execute("SELECT worker_id FROM public.workers WHERE device_id=?",
                                     params).fetchone()
                if owner:
                    devices[identifier] = catalog.device(identifier, worker_id=str(owner["worker_id"]))
            return devices.values()
        for row in self.worker_rows():
            device_id = row["external_device"]
            if device_id and (not identifier or identifier == device_id):
                devices.setdefault(device_id, catalog.device(device_id, worker_id=str(row["worker_id"])))
        return devices.values()

    def insert_telemetry(self, item, fingerprint, current):
        self.store_sample(item.to_dict(), item.event_time, fingerprint, current)

    def store_sample(self, item, event_time, fingerprint, current):
        mapped = self.register_device_id(item["device_id"])
        stamp = datetime.fromtimestamp(event_time, timezone.utc)
        kind = item["kind"]
        projected = kind == "fixed" or bool(item["worker_id"])
        self.execute("INSERT INTO telemetry VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                     (item["message_id"], item["device_id"], event_time, item["received_at"], fingerprint,
                      encode(item), int(current), mapped, stamp, kind, projected))
        if not projected:
            return
        values = {key: val["value"] for key, val in item["measurements"].items() if val["quality"] == "valid"}
        raw = item["raw"]
        if kind == "fixed":
            exists = self.execute("SELECT 1 FROM public.sensor_telemetry WHERE sensor_id=? AND time=? LIMIT 1",
                                  (mapped, stamp)).fetchone()
            if not exists:
                self.execute(
                    """INSERT INTO public.sensor_telemetry
                       (time,sensor_id,zone,gas_co,gas_h2s,gas_ch4,o2_level,temperature,humidity,pm25,noise)
                       VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                    (stamp, mapped, item["zone"], values.get("co"), values.get("h2s"), values.get("ch4"),
                     values.get("o2"), values.get("ambient_temperature"), values.get("humidity"),
                     values.get("pm25"), values.get("noise")),
                )
        else:
            exists = self.execute("SELECT 1 FROM public.wearable_telemetry WHERE device_id=? AND time=? LIMIT 1",
                                  (mapped, stamp)).fetchone()
            if not exists:
                try:
                    position = item.get("position") or coordinates(raw) or {}
                except ValueError:
                    position = {}  # Las importaciones antiguas no validaban coordenadas.
                self.execute(
                    """INSERT INTO public.wearable_telemetry
                       (time,worker_id,device_id,latitude,longitude,zone,battery,gas_co,gas_h2s,gas_o2,temperature,heart_rate,status)
                       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                    (stamp, UUID(item["worker_id"]), mapped, position.get("latitude"), position.get("longitude"),
                     item["zone"], values.get("battery"),
                     values.get("co"), values.get("h2s"), values.get("o2"), values.get("ambient_temperature"),
                     values.get("heart_rate"), item.get("device_status") or item.get("device_alarm")),
                )
