from copy import deepcopy
from datetime import datetime, timezone
import json
import os
import sqlite3
from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient
import numpy as np
import pandas as pd
import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo
import pytest

from minesafe_api.app import Service, create_app
from minesafe_api.accounts import create_account
from minesafe_api.catalog import PROTEUS_WORKER, device
from minesafe_api.legacy import proteus
from minesafe_api.migrate_sqlite import import_state
from minesafe_api.ml.features import WarningTracker, features, prepare, targets
from minesafe_api.ml.inference import Predictor
from minesafe_api.mqtt import Receiver
from minesafe_api.repository import Repository
from minesafe_api.settings import BASE, ROOT, Settings
from minesafe_api.telemetry import normalize, utcnow
from minesafe_api.timescale import legacy_id

TOPIC = f"industrial/workers/{PROTEUS_WORKER}/telemetry"


def payload(co=4, stamp=None):
    values = dict(o2=20.9, co=co, h2s=0.4, lel=2, co2=700, no2=.1,
                  gas_temperature=25, ambient_temperature=24, heart_rate=78)
    result = proteus.from_serial(values, PROTEUS_WORKER, "GAS-DETECTOR-001")
    if stamp is None:
        result.pop("timestamp")
    else:
        result["timestamp"] = stamp
    return result


@pytest.fixture
def repo(tmp_path):
    result = Repository(tmp_path / "test.sqlite3")
    yield result
    result.close()


def ingest(repo, value, now):
    return repo.ingest(normalize(TOPIC, value, repo.get("devices", "GAS-DETECTOR-001"), now))


def test_profile_history_keeps_one_sensor_zone_version_and_horizon(tmp_path):
    settings = Settings(database=tmp_path / "profiles.sqlite3", mqtt_enabled=False)
    app = create_app(settings)
    with TestClient(app) as client:
        repo = app.state.service.repo
        for device_id, zone, version, stamp, cluster, horizon in (
            ("fixed-a", "450-A", "v1", 60_000, 1, 15),
            ("fixed-a", "450-A", "v1", 120_000, 2, 15),
            ("fixed-a", "450-B", "v1", 130_000, 4, 15),
            ("fixed-a", "450-A", "v2", 130_000, 3, 15),
            ("fixed-b", "450-A", "v1", 130_000, 4, 15),
            ("fixed-a", "450-A", "v1", 130_000, 4, 5),
            ("fixed-a", "450-A", "v1", 180_000, 5, 15),
        ):
            repo.save_prediction(device_id, stamp, version, {
                "zoneId": zone, "profile": {"cluster": cluster, "distance": 0.4,
                                             "distanceLimit": 0.7, "outOfProfile": False},
                "predictions": [{"gas": "co", "value": 4, "horizonMin": horizon}],
            })
        response = client.get("/api/ai/profile-history", params={
            "device": "fixed-a", "zone": "450-A", "version": "v1", "until": 140_000, "limit": 2,
        })
        assert response.status_code == 200
        points = response.json()["items"]
        assert [(p["at"], p["cluster"]) for p in points] == [(60_000, 1), (120_000, 2)]
        assert points[1]["values"] == {"co": 4}


def test_proteus_contract_preserves_nine_units_and_missing_fields():
    item = normalize(TOPIC, payload(), {"zoneId": "450-C"})
    assert len(item.measurements) == 9
    assert item.measurements["lel"]["unit"] == "%LEL"
    assert item.measurements["o2"]["unit"] == "%vol"
    assert "ch4" not in item.measurements
    assert "humidity" not in item.measurements
    assert item.acquired_at is None and item.time_quality == "gateway_received"
    gateway = normalize(TOPIC, payload(stamp=utcnow()))
    assert gateway.acquired_at is None and gateway.gateway_received_at is not None
    assert gateway.time_quality == "gateway_received"
    with pytest.raises(ValueError):
        normalize(TOPIC.replace(PROTEUS_WORKER, str(uuid4())), payload())
    invalid = payload()
    invalid["measurements"]["co"]["value"] = float("nan")
    with pytest.raises(ValueError):
        normalize(TOPIC, invalid)
    with pytest.raises(ValueError, match="portátil"):
        normalize(TOPIC, payload(), {"kind": "fixed"})


def test_duplicates_late_data_and_hysteresis_survive_restart(repo, tmp_path):
    now = utcnow() - 10
    high = payload(60, now)
    assert ingest(repo, high, now)["accepted"]
    assert ingest(repo, high, now + 1)["duplicate"]
    assert ingest(repo, dict(reversed(list(high.items()))), now + 1)["duplicate"]
    assert repo.stats()["messages"] == 1
    changed = deepcopy(high)
    changed["measurements"]["co"]["value"] = 70
    with pytest.raises(ValueError, match="message_id"):
        ingest(repo, changed, now + 1)
    alert = repo.all("alerts")[0]
    assert alert["priority"] == 2
    # Un mensaje tardío normal no cambia ni la lectura actual ni la alerta.
    assert not ingest(repo, payload(4, now - 20), now + 2)["current"]
    assert repo.get("devices", "GAS-DETECTOR-001")["reading"]["co"] == 60
    assert not repo.get("alerts", alert["id"])["riskCleared"]
    ingest(repo, payload(4, now + 3), now + 3)
    assert not repo.get("alerts", alert["id"])["riskCleared"]
    ingest(repo, payload(4, now + 4), now + 4)
    assert repo.get("alerts", alert["id"])["riskCleared"]
    repo.command("alert.action", {"id": alert["id"], "action": "ack", "owner": "Ana", "note": ""}, "Ana")
    other = Repository(tmp_path / "test.sqlite3")
    try:
        assert other.get("alerts", alert["id"])["status"] == "Reconocida"
        assert other.stats()["messages"] == 4
    finally:
        other.close()


def test_no_clock_does_not_deduplicate_constant_samples(repo):
    now = utcnow()
    ingest(repo, payload(), now)
    ingest(repo, payload(), now + 1)
    assert repo.stats()["messages"] == 2
    monitor = repo.get("devices", "GAS-DETECTOR-001")
    assert monitor["battery"] is None and monitor["signal"] is None and monitor["reading"]["hum"] is None


def test_offline_and_faults_never_look_safe(repo, monkeypatch):
    now = utcnow()
    ingest(repo, payload(60), now)
    monkeypatch.setattr("minesafe_api.repository.utcnow", lambda: now + 60)
    assert repo.mark_stale()
    assert not repo.snapshot()["devices"][0]["online"]
    assert not any(z["monitored"] for z in repo.snapshot()["zones"])
    assert any(a["type"] == "offline" for a in repo.all("alerts"))
    broken = payload()
    broken["measurements"]["co"]["value"] = None
    broken["status"], broken["alarm"]["level"] = "SENSOR_FAULT", "SENSOR_FAULT"
    ingest(repo, broken, now + 61)
    gas_alert = next(a for a in repo.all("alerts") if a["key"] == "co")
    assert not gas_alert["riskCleared"]


def test_mqtt_qos_confirmation_after_commit_and_rejection(repo):
    receiver = Receiver(Settings(mqtt_enabled=False), repo, lambda: None)
    acknowledged = []
    client = SimpleNamespace(ack=lambda mid, qos: acknowledged.append((mid, qos, repo.stats()["messages"])))
    message = SimpleNamespace(topic=TOPIC, payload=json.dumps(payload()).encode(), mid=10, qos=1, dup=False, retain=False)
    receiver.on_message(client, None, message)
    assert acknowledged == [(10, 1, 1)]
    message.dup = True
    receiver.on_message(client, None, message)
    assert repo.stats()["messages"] == 1
    message.mid, message.payload, message.dup = 11, b'{"invalid":true}', False
    receiver.on_message(client, None, message)
    assert repo.stats()["rejected"] == 1 and len(acknowledged) == 3


def test_http_commands_validation_websocket_and_persistence(tmp_path):
    settings = Settings(database=tmp_path / "api.sqlite3", models=tmp_path / "none.joblib", mqtt_enabled=False)
    app = create_app(settings)
    with TestClient(app) as client:
        assert client.get("/api/health").json()["mqtt"]["enabled"] is False
        assert client.get("/api/ai/health").json()["available"] is False
        invalid = client.post("/api/commands", json={"name": "worker.update", "data": {"id": PROTEUS_WORKER, "patch": {"id": "changed"}}})
        assert invalid.status_code == 422
        invalid = client.post("/api/commands", json={"name": "config.threshold", "data": {"gas": "co", "warning": 50, "critical": 25}})
        assert invalid.status_code == 409
        route = {"name": "map.create", "user": "Prueba", "data": {"kind": "route", "item": {
            "level": 2, "name": "Ruta persistente", "points": [{"x": 500, "y": 211}, {"x": 60, "y": 211}], "enabled": True}}}
        assert client.post("/api/commands", json=route).status_code == 200
        with client.websocket_connect("/api/telemetry/ws", headers={"origin": "http://localhost:4200"}) as ws:
            snapshot = ws.receive_json()
            assert any(r["name"] == "Ruta persistente" for r in snapshot["routes"])
            ingest(app.state.service.repo, payload(60), utcnow())
            app.state.service.changed()
            updated = ws.receive_json()
            assert updated["stats"]["messages"] == 1
            assert updated["devices"][0]["source"] == "PROTEUS"
        prediction = client.post("/api/ai/predict", json={"sensor_id": "GAS-DETECTOR-001"})
        assert prediction.status_code == 200 and prediction.json()["predictions"] == []
    with TestClient(create_app(settings)) as client:
        snapshot = client.get("/api/state").json()
        assert snapshot["stats"]["messages"] == 1
        assert any(r["name"] == "Ruta persistente" for r in snapshot["routes"])
        history = client.get("/api/history", params={"zone": "450-C", "limit": 1}).json()
        assert history["totalReadings"] == 1 and history["readings"][0]["source"] == "PROTEUS"
        assert client.get("/api/history", params={"zone": "350-A"}).json()["totalReadings"] == 0
        stats = client.get("/api/stats", params={"days": 7}).json()["environment"]
        assert stats[0]["co"] == 60 and stats[0]["samples"] == 1


def history(minutes=75):
    times = pd.date_range(end=pd.Timestamp.now(tz="UTC").floor("min") - pd.Timedelta(minutes=1), periods=minutes, freq="min")
    return pd.DataFrame({"time": times, "sensor_id": "FIX-TEST", "zone": "450-C",
                         "co": 4 + np.linspace(0, 2, minutes), "h2s": .4, "o2": 20.9})


def test_features_and_targets_are_causal_and_break_at_gaps():
    frame = history()
    baseline = features(prepare(frame), "co")
    modified = frame.copy()
    modified.loc[60:, "co"] = 500
    assert np.allclose(baseline.iloc[:60], features(prepare(modified), "co").iloc[:60], equal_nan=True)
    broken = prepare(frame.drop(index=40))
    assert features(broken, "co").iloc[40:70].isna().any(axis=1).all()
    assert targets(broken, "co", 15).iloc[26:40]["hit"].isna().all()
    changed_zone = frame.copy()
    changed_zone.loc[60:, "zone"] = "350-A"
    assert features(prepare(changed_zone), "co").iloc[-1].isna().any()


def test_tracker_does_not_confirm_across_gaps():
    tracker = WarningTracker(.6)
    assert not tracker.step("2026-12-08T10:00:00Z", .9, True)
    assert not tracker.step("2026-12-08T10:02:00Z", .9, True)
    assert tracker.step("2026-12-08T10:03:00Z", .9, True)
    assert not tracker.step("2026-12-08T10:04:00Z", .9, False)


def test_trained_models_inference_and_domain_checks():
    path = BASE / "artifacts/models.joblib"
    if not path.exists():
        pytest.skip("Entrene el bundle para verificar inferencia real.")
    predictor = Predictor(path)
    monitor = device("FIX-TEST", "fixed", "450-C")
    rows = history().to_dict("records")
    result = predictor.predict(monitor, rows)
    assert result["status"] == "ready"
    assert len(result["predictions"]) == 3
    for p in result["predictions"]:
        assert 0 <= p["probability"] <= 1
        assert p["lower95"] <= p["gprForecast"] <= p["upper95"]
        assert p["source"] == "backend"
    assert result["profile"]["materialIdentification"] is None
    assert predictor.predict({**monitor, "kind": "wearable"}, rows)["status"] == "unavailable"
    assert predictor.predict(monitor, rows[-10:])["status"] == "unavailable"
    shifted = [{**row, "time": row["time"] - pd.Timedelta(hours=1)} for row in rows]
    assert predictor.predict(monitor, shifted)["reason"] == "Historial desactualizado."
    with pytest.raises(ValueError, match="mezcla"):
        predictor.predict(monitor, [{**rows[0], "sensor_id": "other"}, *rows[1:]])
    with pytest.raises(ValueError, match="zona horaria"):
        predictor.predict(monitor, [{**row, "time": row["time"].tz_localize(None)} for row in rows])


def test_model_results_reach_http_and_streamed_frontend_contract(tmp_path):
    path = BASE / "artifacts/models.joblib"
    if not path.exists():
        pytest.skip("Requiere bundle entrenado.")
    settings = Settings(database=tmp_path / "ml.sqlite3", models=path, mqtt_enabled=False)
    app = create_app(settings)
    with TestClient(app) as client:
        rows = history(45).to_dict("records")
        for row in rows:
            body = {"sensor_id": row["sensor_id"], "zone": row["zone"], "time": row["time"].isoformat(),
                    "gas_co": row["co"], "gas_h2s": row["h2s"], "o2_level": row["o2"], "source": "SIMULATOR"}
            item = normalize("shp/mina/sensor/FIX-TEST", body)
            app.state.service.repo.ingest(item)
        response = client.post("/api/ai/predict", json={"sensor_id": "FIX-TEST", "zone": "450-C", "horizon_min": 10})
        assert response.status_code == 200, response.text
        result = response.json()
        assert result["status"] == "ready" and len(result["predictions"]) == 3
        assert all(p["horizonMin"] == 10 and p["source"] == "backend" for p in result["predictions"])
        assert result["profile"]["cluster"] >= 0
        app.state.service.refresh_models()
        with client.websocket_connect("/api/telemetry/ws", headers={"origin": "http://localhost:4200"}) as ws:
            snapshot = ws.receive_json()
            fixed = next(item for item in snapshot["ml"]["devices"] if item["deviceId"] == "FIX-TEST")
            assert fixed["status"] == "ready"
            assert {p["gas"] for p in fixed["predictions"]} == {"co", "h2s", "o2"}
        assert app.state.service.repo.db.execute("SELECT COUNT(*) FROM predictions WHERE device_id='FIX-TEST'").fetchone()[0] == 2


@pytest.fixture
def timescale_dsn():
    dsn = os.getenv("MINESAFE_TEST_DSN")
    if not dsn:
        pytest.skip("MINESAFE_TEST_DSN habilita la prueba con TimescaleDB real.")
    database = "minesafe_test_" + uuid4().hex
    name = sql.Identifier(database)
    test_dsn = make_conninfo(dsn, dbname=database)
    with psycopg.connect(dsn, autocommit=True) as admin:
        admin.execute(sql.SQL("CREATE DATABASE {}").format(name))
        try:
            with psycopg.connect(test_dsn, autocommit=True) as conn:
                conn.execute((ROOT / "servicios/minesafe-engine/db/init.sql").read_text(encoding="utf-8"))
            yield test_dsn
        finally:
            admin.execute(sql.SQL("DROP DATABASE {}").format(name))


def test_timescale_shared_schema_and_sqlite_import(timescale_dsn, tmp_path):
    old_path = tmp_path / "old.sqlite3"
    old = Repository(old_path)
    ingest(old, payload(60), utcnow() - 10)
    old.close()
    with psycopg.connect(timescale_dsn) as conn:
        conn.execute("INSERT INTO workers(worker_id,code,full_name,position,shift) VALUES (%s,'LEG-01','Persona de registro','Operador','Tarde')",
                     (PROTEUS_WORKER,))
        conn.execute("INSERT INTO sensor_telemetry(time,sensor_id,zone,gas_co,gas_h2s,o2_level) VALUES "
                     "(now() - interval '90 seconds',%s,'450-C',6,.3,20.9)", (legacy_id("FIX-PG"),))
    settings = Settings(dsn=timescale_dsn, models=tmp_path / "none.joblib", mqtt_enabled=False)
    with TestClient(create_app(settings)) as client:
        repo = client.app.state.service.repo
        with sqlite3.connect(old_path) as source:
            source.row_factory = sqlite3.Row
            assert import_state(source, repo)["telemetry"] == 1
            assert not any(import_state(source, repo).values())
        assert client.get("/api/health").json()["storage"]["engine"] == "timescaledb"
        snapshot = client.get("/api/state").json()
        worker = snapshot["workers"][0]
        assert worker["name"] == "Persona de registro" and worker["shift"] == "Tarde"
        assert worker["code"] == "LEG-01"
        response = client.post("/api/commands", json={"name": "worker.update", "data": {
            "id": PROTEUS_WORKER, "patch": {"name": "Nombre actualizado"}}})
        assert response.status_code == 200, response.text
        body = {"sensor_id": "FIX-PG", "zone": "450-C", "time": datetime.now(timezone.utc).isoformat(),
                "gas_co": 9, "gas_h2s": .4, "o2_level": 20.9, "pm25": 19.5, "noise": 70}
        assert repo.ingest(normalize("shp/mina/sensor/FIX-PG", body))["accepted"]
        rows = client.get("/api/telemetry", params={"device_id": "FIX-PG"}).json()["items"]
        assert [row["source"] for row in rows] == ["SIMULATOR", "LEGACY"]
        assert rows[1]["received_at"] is None
        assert client.get("/api/history", params={"zone": "450-C"}).json()["totalReadings"] == 3
        assert client.get("/api/stats").json()["environment"][0]["coMax"] == 60
    with psycopg.connect(timescale_dsn) as conn:
        assert conn.execute("SELECT full_name FROM workers WHERE code='LEG-01'").fetchone()[0] == "Nombre actualizado"
        assert conn.execute("SELECT COUNT(*) FROM wearable_telemetry").fetchone()[0] == 1
        assert conn.execute("SELECT COUNT(*) FROM sensor_telemetry").fetchone()[0] == 2
        assert conn.execute("SELECT pm25,noise FROM sensor_telemetry WHERE gas_co=9").fetchone() == (19.5, 70)
        assert conn.execute("SELECT type,severity FROM alerts").fetchone() == ("gas_co", "critical")


def test_device_sos_battery_and_incident_keep_evidence(tmp_path):
    settings = Settings(database=tmp_path / "incident.sqlite3", mqtt_enabled=False)
    with TestClient(create_app(settings)) as client:
        repo = client.app.state.service.repo
        device_id = str(uuid4())
        worker_id = str(uuid4())
        topic = f"shp/mina/wearable/{device_id}"
        body = {"device_id": device_id, "worker_id": worker_id, "time": datetime.now(timezone.utc).isoformat(),
                "zone": "450-C", "sos": True, "latitude": -15.35, "longitude": -75.15, "gas_co": 4, "battery": 4}
        item = normalize(topic, body)
        assert repo.ingest(item)["accepted"]
        assert repo.ingest(item)["duplicate"]
        state = client.get("/api/state").json()
        worker = next(worker for worker in state["workers"] if worker["id"] == worker_id)
        assert worker["sos"] and worker["position"]["longitude"] == -75.15
        sos = next(alert for alert in state["alerts"] if alert["type"] == "sos")
        assert any(alert["type"] == "battery" and alert["priority"] == 2 for alert in state["alerts"])
        assert client.post("/api/commands", json={"name": "alert.action", "user": "Brigada",
            "data": {"id": sos["id"], "action": "resolve", "note": "Personal atendido"}}).status_code == 200
        incident = client.get(f"/api/incidents/{sos['id']}").json()
        assert incident["affectedWorkers"] == [worker_id]
        assert incident["position"]["latitude"] == -15.35 and incident["resolvedBy"] == "Brigada"
        assert not repo.get("workers", worker_id)["sos"]


def test_permissions_authenticate_only_own_sos_and_revoke_sessions(tmp_path):
    app = create_app(Settings(database=tmp_path / "users.sqlite3", auth_required=True, mqtt_enabled=False))
    password = "un ejemplo de clave"
    with TestClient(app) as client:
        repo = app.state.service.repo
        create_account(repo, "admin", password, "Administrador")
        assert client.get("/api/state").status_code == 401
        assert client.post("/api/session/login", json={"username": "admin", "password": password}).status_code == 200
        for username, role in (("supervisor", "Supervisor"), ("operador", "Trabajador")):
            response = client.post("/api/accounts", json={"username": username, "role": role, "password": password,
                                   "workerId": PROTEUS_WORKER if role == "Trabajador" else None})
            assert response.status_code == 200, response.text
        assert client.post("/api/session/logout").status_code == 200
        assert client.post("/api/session/login", json={"username": "supervisor", "password": password}).status_code == 200
        assert client.post("/api/commands", json={"name": "config.threshold",
                           "data": {"gas": "co", "warning": 25, "critical": 50}}).status_code == 403
        assert client.post("/api/session/login", json={"username": "operador", "password": password}).status_code == 200
        assert client.get("/api/history").status_code == 403
        assert client.post("/api/commands", json={"name": "emergency.sos", "data": {"workerId": str(uuid4())}}).status_code == 403
        response = client.post("/api/commands", json={"name": "emergency.sos", "data": {"workerId": PROTEUS_WORKER}})
        assert response.status_code == 200 and response.json()["alerts"][0]["type"] == "sos"
        assert client.post("/api/session/logout", headers={"origin": "https://otro.example"}).status_code == 403
        create_account(repo, "operador", "una clave diferente", "Trabajador", PROTEUS_WORKER)
        assert client.get("/api/state").status_code == 401


def test_cloud_retry_after_restart_only_confirms_after_remote_commit(tmp_path):
    key = "clave de prueba local de al menos 32 caracteres"
    edge = Repository(tmp_path / "edge.sqlite3")
    edge.sync_enabled = True
    ingest(edge, payload(60), utcnow())
    batch = edge.sync_batch()
    assert [entry["kind"] for entry in batch] == ["alerts", "telemetry"]
    edge.close()
    edge = Repository(tmp_path / "edge.sqlite3")
    assert edge.sync_batch() == batch
    with TestClient(create_app(Settings(database=tmp_path / "cloud.sqlite3", sync_receiver=True, sync_key=key,
                                        mqtt_enabled=False))) as client:
        assert client.post("/api/sync", json=batch).status_code == 401
        headers = {"Authorization": f"Bearer {key}"}
        invalid = {**batch[1], "event_id": "INVALID", "body": {}}
        assert client.post("/api/sync", json=[batch[0], invalid], headers=headers).status_code == 422
        assert client.get("/api/state").json()["alerts"] == []
        for _ in range(2):
            assert client.post("/api/sync", json=batch, headers=headers).json()["confirmed"] == 2
        result = client.get("/api/state").json()
        assert result["stats"]["messages"] == 1 and len(result["alerts"]) == 1
        edge.confirm_sync(batch)
        assert edge.stats_sync()["pending"] == 0
    edge.close()


def test_reports_open_once_with_evidence_and_close_without_claiming_recovery(tmp_path, monkeypatch):
    settings = Settings(database=tmp_path / "reports.sqlite3", models=tmp_path / "none.joblib", mqtt_enabled=False)
    slot = int(utcnow() * 1000)
    sensor = "FIX-REPORTS"
    forecast = {"gas": "co", "currentlySafe": True, "confirmed": True, "classifier": "random_forest",
                "updatedAt": slot, "syntheticTraining": True, "horizonMin": 15}
    crossed = {**forecast, "gas": "o2", "currentlySafe": False, "confirmed": False}
    profile = {"cluster": 1, "anomaly": True, "outOfProfile": True}
    result = {"deviceId": sensor, "zoneId": "450-C", "status": "ready",
              "modelVersion": "test", "predictions": [forecast, crossed], "profile": profile}
    monkeypatch.setattr(Service, "predict", lambda self, request: result if request.sensor_id == sensor else {"status": "unavailable"})
    app = create_app(settings)
    with TestClient(app) as client:
        service = app.state.service
        service.repo.command("device.create", {"id": sensor, "serial": sensor, "kind": "fixed", "zoneId": "450-C"}, "Prueba")
        service.refresh_models()
        service.refresh_models()
        reports = client.get("/api/ai/reports", params={"active": True, "limit": 3}).json()
        assert len(reports["items"]) == 3
        next_page = client.get("/api/ai/reports", params={"before": reports["nextBefore"]}).json()["items"]
        assert len(next_page) == 1
        assert {report["kind"] for report in reports["items"] + next_page} == {
            "forecast_crossing", "threshold_exceeded", "anomaly", "out_of_profile",
        }
        with client.websocket_connect("/api/telemetry/ws", headers={"origin": "http://localhost:4200"}) as ws:
            summary = ws.receive_json()["ml"]
            assert summary["activeReportCount"] == 4
            assert summary["activeReports"][0]["kind"] == "threshold_exceeded"
        result["status"] = "unavailable"
        service.refresh_models()
    with TestClient(create_app(settings)) as client:
        reports = client.get("/api/ai/reports").json()["items"]
        assert len(reports) == 4
        assert all(report["closedAt"] and report["closeReason"] == "data_unavailable" for report in reports)


def test_cloud_roles_share_schema_and_model_state(timescale_dsn):
    bundle = BASE / "artifacts/models.joblib"
    if not bundle.exists():
        pytest.skip("Requiere bundle entrenado.")
    key = "minesafe-cluster-test-with-a-long-shared-key"
    app = create_app(Settings(dsn=timescale_dsn, mqtt_enabled=False, sync_receiver=True,
                              deployment_role="sync", sync_key=key, seed_proteus=False))
    with TestClient(app) as receiver:
        rows = history(42).to_dict("records")
        samples = []
        for row in rows:
            body = {"sensor_id": row["sensor_id"], "zone": row["zone"], "time": row["time"].isoformat(),
                    "gas_co": row["co"], "gas_h2s": row["h2s"], "o2_level": row["o2"], "source": "SIMULATOR"}
            item = normalize("shp/mina/sensor/FIX-TEST", body)
            samples.append({"event_id": item.message_id, "kind": "telemetry", "body": item.to_dict()})
        response = receiver.post("/api/sync", json=samples, headers={"Authorization": f"Bearer {key}"})
        assert response.json() == {"confirmed": 42}
        assert receiver.get("/api/state").json()["workers"] == []

        analytics = create_app(Settings(dsn=timescale_dsn, mqtt_enabled=False, deployment_role="analytics", models=bundle))
        with TestClient(analytics):
            analytics.state.service.refresh_models()
        dashboard = Settings(dsn=timescale_dsn, mqtt_enabled=False, deployment_role="dashboard")
        with TestClient(create_app(dashboard)) as first, TestClient(create_app(dashboard)) as second:
            for replica in (first, second):
                state = replica.get("/api/state").json()
                assert not state["operational"]
                assert state["stats"]["messages"] == 42
                assert state["ml"]["available"] and state["ml"]["devices"][0]["status"] == "ready"
                assert replica.get("/api/ai/report").status_code == 200
                assert replica.post("/api/ai/predict", json={"sensor_id": "FIX-TEST"}).status_code == 403
                assert replica.post("/api/sync", json=samples).status_code == 404


def test_v1_semantics_and_legacy_ch4():
    # Legacy conserva CH4 en %vol, sin fabricar LEL.
    stamp = datetime.now(timezone.utc).isoformat()
    item = normalize("shp/mina/sensor/FIX-TEST", {
        "sensor_id": "FIX-TEST", "time": stamp, "zone": "450-C",
        "gas_co": 4, "gas_h2s": .3, "gas_ch4": 1.5, "o2_level": 20.9,
    })
    assert item.kind == "fixed" and item.worker_id is None
    assert item.measurements["ch4"]["unit"] == "%vol" and "lel" not in item.measurements
    message = {
        "schema_version": "1.0.0-draft", "message_id": str(uuid4()), "time": stamp.replace("+00:00", "Z"),
        "received_at": stamp.replace("+00:00", "Z"), "time_quality": "device_synced", "source": "HARDWARE",
        "site_id": "test", "device_id": "FIX-TEST", "device_kind": "fixed", "worker_id": None,
        "zone": "450-C", "device_status": "active",
        "measurements": {"co": {"value": 4, "unit": "ppm", "quality": "valid"}},
        "alarm": {"gas_level": "normal", "sensor_fault": False, "triggered": [], "rule_set_id": "test"},
    }
    assert normalize("minesafe/v1/test/fixed/FIX-TEST/telemetry", message).measurements["co"]["value"] == 4
    message["measurements"]["co"]["quality"] = "missing"
    with pytest.raises(Exception):
        normalize("minesafe/v1/test/fixed/FIX-TEST/telemetry", message)
