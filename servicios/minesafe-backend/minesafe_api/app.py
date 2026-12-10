import asyncio
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timezone
import logging
from secrets import compare_digest
from ssl import create_default_context
from time import process_time
from urllib.parse import urlsplit

import httpx
from fastapi import FastAPI, Header, HTTPException, Query, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from . import accounts
from .ml.inference import Predictor, history_rows
from .ml.reports import detected_situations
from .mqtt import Receiver
from .repository import Repository, encode
from .schemas import AccountCreate, Command, Login, PredictRequest, SyncEvent
from .settings import Settings
from .telemetry import utcnow
from .timescale import TimescaleRepository

LOG = logging.getLogger("minesafe.api")


class Service:
    def __init__(self, settings, loop):
        self.settings = settings
        role = settings.deployment_role
        if role not in ("standalone", "sync", "analytics", "dashboard"):
            raise ValueError("Rol de despliegue inválido.")
        if role != "standalone" and (settings.mqtt_enabled or settings.cloud_url or settings.sync_receiver != (role == "sync")):
            raise ValueError("Los roles cloud no usan MQTT ni reenvían. Solo sync habilita MINESAFE_SYNC_RECEIVER.")
        self.operational = role == "standalone" and not settings.sync_receiver
        self.run_models = role in ("standalone", "analytics")
        if (settings.cloud_url or settings.sync_receiver) and len(settings.sync_key) < 32:
            raise ValueError("MINESAFE_SYNC_KEY requiere al menos 32 caracteres.")
        if settings.sync_receiver and (settings.cloud_url or settings.mqtt_enabled):
            raise ValueError("La réplica receptora no publica ni se suscribe a MQTT; desactive MQTT_ENABLED.")
        if settings.cloud_url:
            url = urlsplit(settings.cloud_url)
            if url.scheme != "https" and not (url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1")):
                raise ValueError("MINESAFE_CLOUD_URL debe usar HTTPS fuera del banco local.")
            self.cloud_ssl = create_default_context(cafile=settings.cloud_ca_file or None)
        self.repo = (Repository(settings.database, settings.stale_seconds) if settings.database is not None else
                     TimescaleRepository(settings.dsn, settings.stale_seconds, initialize=role in ("standalone", "sync"),
                                         seed_proteus=settings.seed_proteus))
        self.repo.sync_enabled = bool(settings.cloud_url)
        self.repo.local_notifications = settings.mqtt_enabled
        self.repo.sensor_stale_seconds = settings.sensor_stale_seconds
        self.predictor = Predictor(settings.models if self.run_models else None)
        self.revision = 0
        self.subscribers = set()
        self.snapshot_pending = asyncio.Event()
        self.loop = loop
        self.ml_results = {}
        self.receiver = Receiver(settings, self.repo, self.changed)
        self.last_ml_minute = None
        self.stopping = asyncio.Event()
        self.last_sync = None
        self.sync_error = False

    def changed(self):
        self.loop.call_soon_threadsafe(self._notify)

    def _notify(self):
        self.revision += 1
        self.snapshot_pending.set()

    async def broadcast(self):
        while not self.stopping.is_set():
            await self.snapshot_pending.wait()
            self.snapshot_pending.clear()
            if self.stopping.is_set():
                return
            await asyncio.sleep(.5)
            self.snapshot_pending.clear()
            if not self.subscribers:
                continue
            try:
                snapshot = await asyncio.to_thread(self.snapshot)
            except Exception:
                LOG.exception("No se pudo actualizar el tablero")
                continue
            for queue in tuple(self.subscribers):
                if queue.full():
                    queue.get_nowait()
                queue.put_nowait(snapshot)

    def snapshot(self):
        return {**self.repo.snapshot(), "revision": self.revision, "storage": self.repo.storage,
                 "operational": self.operational,
                 "connection": dict(self.receiver.state), "ml": {
                    **self.ml_state(),
                    **self.repo.report_summary(),
                 }}

    def ml_state(self):
        if self.settings.deployment_role == "dashboard":
            shared = self.repo.get("runtime", "ml_state")
            if shared and utcnow() - shared["updatedAt"] < 180:
                return shared["state"]
            return {"available": False, "metadata": None, "devices": []}
        return {**self.predictor.health(), "devices": list(self.ml_results.values())}

    def predict(self, request):
        device = self.repo.get("devices", request.sensor_id)
        if device is None:
            raise ValueError("Dispositivo no registrado.")
        if request.zone and request.zone != device["zoneId"]:
            raise ValueError("La zona no coincide con el registro del dispositivo.")
        rows = [row.model_dump() for row in request.window] if request.window is not None else []
        if request.window is None and device["kind"] == "fixed":
            rows = history_rows(self.repo.history(device["id"], since=utcnow() - 7200, limit=12000))
        result = self.predictor.predict(device, rows, request.horizon_min)
        if result["status"] == "ready" and request.window is None:
            self.repo.save_prediction(device["id"], result["predictions"][0]["updatedAt"],
                                      result["modelVersion"], result)
        return result

    def refresh_models(self):
        results = {}
        for device in self.repo.all("devices"):
            try:
                if device["kind"] == "fixed":
                    result = self.predict(PredictRequest(sensor_id=device["id"]))
                else:
                    result = self.predictor.predict(device, [])
            except ValueError as exc:
                result = {"deviceId": device["id"], "zoneId": device["zoneId"], "status": "unavailable",
                          "reason": str(exc), "predictions": [], "minutes": 0, "profile": None}
            self.repo.record_reports(device["id"], detected_situations(result, device),
                                     "ended" if result["status"] == "ready" else "data_unavailable")
            results[device["id"]] = result
        self.ml_results = results
        if self.settings.deployment_role == "analytics":
            with self.repo.transaction():
                self.repo.put("runtime", "ml_state", {"updatedAt": utcnow(), "state": self.ml_state()})
                if self.predictor.bundle:
                    previous = self.repo.get("runtime", "ml_report")
                    report = self.predictor.bundle["report"]
                    if not previous or previous["metadata"]["version"] != report["metadata"]["version"]:
                        self.repo.put("runtime", "ml_report", report)

    async def maintain(self):
        while not self.stopping.is_set():
            try:
                if self.operational:
                    await asyncio.to_thread(self.repo.mark_stale)
                minute = int(utcnow() // 60)
                if self.run_models and minute != self.last_ml_minute:
                    await asyncio.to_thread(self.refresh_models)
                    self.last_ml_minute = minute
                self._notify()
            except Exception:
                LOG.exception("Error de mantenimiento")
            with suppress(asyncio.TimeoutError):
                await asyncio.wait_for(self.stopping.wait(), timeout=5)

    async def sync_cloud(self):
        async with httpx.AsyncClient(timeout=5, verify=self.cloud_ssl) as client:
            while not self.stopping.is_set():
                try:
                    batch = await asyncio.to_thread(self.repo.sync_batch)
                    if batch:
                        response = await client.post(self.settings.cloud_url.rstrip("/") + "/api/sync",
                                                     json=batch, headers={"Authorization": f"Bearer {self.settings.sync_key}"})
                        response.raise_for_status()
                        if response.json().get("confirmed") != len(batch):
                            raise ValueError("Confirmación de sincronización incompleta.")
                        await asyncio.to_thread(self.repo.confirm_sync, batch)
                        self.last_sync = utcnow()
                        self.sync_error = False
                        continue
                except Exception:
                    if not self.sync_error:
                        LOG.warning("Réplica cloud no disponible. Los registros quedan en la cola local.")
                    self.sync_error = True
                with suppress(asyncio.TimeoutError):
                    await asyncio.wait_for(self.stopping.wait(), timeout=2)

    async def notify_local(self):
        while not self.stopping.is_set():
            if self.receiver.state["connected"]:
                try:
                    for record in await asyncio.to_thread(self.repo.sync_batch, 25, local=True):
                        if not await asyncio.to_thread(self.receiver.publish_alert, record):
                            break
                        await asyncio.to_thread(self.repo.confirm_sync, [record])
                except Exception:
                    LOG.exception("No se pudo confirmar la alerta en el broker local")
            with suppress(asyncio.TimeoutError):
                await asyncio.wait_for(self.stopping.wait(), timeout=1)

    async def updates(self):
        queue = asyncio.Queue(maxsize=1)
        self.subscribers.add(queue)
        try:
            yield await asyncio.to_thread(self.snapshot)
            while True:
                yield await queue.get()
        finally:
            self.subscribers.discard(queue)


def create_app(settings=None):
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app):
        service = Service(settings, asyncio.get_running_loop())
        app.state.service = service
        service.receiver.start()
        maintenance = asyncio.create_task(service.maintain())
        broadcast = asyncio.create_task(service.broadcast())
        sync_task = asyncio.create_task(service.sync_cloud()) if settings.cloud_url else None
        notifications = asyncio.create_task(service.notify_local()) if settings.mqtt_enabled else None
        try:
            yield
        finally:
            service.stopping.set()
            service.snapshot_pending.set()
            await maintenance
            await broadcast
            if sync_task:
                await sync_task
            if notifications:
                await notifications
            await asyncio.to_thread(service.receiver.stop)
            service.repo.close()

    app = FastAPI(title="MineSafe API", version="1.0.0", lifespan=lifespan)

    def service():
        return app.state.service

    @app.middleware("http")
    async def authorize(request: Request, call_next):
        path = request.url.path
        request.state.account = None
        if request.method == "POST" and request.headers.get("origin") not in (None, *settings.cors_origins):
            return JSONResponse({"detail": "Origen no permitido."}, status_code=403)
        if settings.auth_required and path.startswith("/api/") and path not in {
            "/api/health", "/api/session", "/api/session/login", "/api/session/logout", "/api/sync",
        }:
            account = await asyncio.to_thread(accounts.account_from_session, service().repo, request.cookies.get(accounts.COOKIE))
            if not account:
                return JSONResponse({"detail": "Inicia sesión para continuar."}, status_code=401)
            if account["role"] == "Trabajador" and path not in {"/api/state", "/api/telemetry/stream", "/api/commands"}:
                return JSONResponse({"detail": "Esta consulta requiere un rol de supervisión."}, status_code=403)
            request.state.account = account
        return await call_next(request)

    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
                       allow_methods=["GET", "POST"], allow_headers=["Content-Type", "Authorization"])

    @app.get("/api/session")
    def session(request: Request):
        account = accounts.account_from_session(service().repo, request.cookies.get(accounts.COOKIE))
        return {"required": settings.auth_required, "user": accounts.public_account(account)}

    @app.post("/api/session/login")
    def login(body: Login, response: Response):
        if not settings.auth_required:
            raise HTTPException(404)
        account = accounts.authenticate(service().repo, body.username, body.password)
        if account is None:
            raise HTTPException(401, "Usuario o contraseña incorrectos.")
        token = accounts.open_session(service().repo, account)
        response.set_cookie(accounts.COOKIE, token, max_age=accounts.SESSION_SECONDS,
                            httponly=True, samesite="lax", secure=settings.secure_cookie)
        return {"required": True, "user": accounts.public_account(account)}

    @app.post("/api/session/logout")
    def logout(request: Request, response: Response):
        token = request.cookies.get(accounts.COOKIE)
        if token:
            accounts.close_session(service().repo, token)
        response.delete_cookie(accounts.COOKIE)
        return {"required": settings.auth_required, "user": None}

    @app.post("/api/accounts")
    def register_account(body: AccountCreate, request: Request):
        if not request.state.account or request.state.account["role"] != "Administrador":
            raise HTTPException(403, "Solo el administrador puede gestionar cuentas.")
        try:
            return accounts.create_account(service().repo, body.username, body.password, body.role, body.workerId)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.get("/health")
    @app.get("/api/health")
    def health():
        s = service()
        return {"status": "ok", "service": "minesafe-backend", "mqtt": dict(s.receiver.state),
                "storage": {"engine": s.repo.storage, **s.repo.stats()}, "ml": s.predictor.health(),
                "sync": {"enabled": bool(settings.cloud_url), "receiver": settings.sync_receiver, "lastConfirmed": s.last_sync,
                         "retrying": s.sync_error, **s.repo.stats_sync()}}

    @app.get("/livez")
    def liveness():
        return {"status": "ok"}

    @app.get("/readyz")
    def readiness():
        try:
            repo = service().repo
            with repo.lock:
                repo.execute("SELECT 1").fetchone()
        except Exception as exc:
            raise HTTPException(503, "Almacenamiento no disponible.") from exc
        return {"storage": service().repo.storage}

    @app.get("/metrics")
    def metrics():
        s = service()
        stats = s.repo.stats()
        queue = s.repo.stats_sync()
        counters = {
            "minesafe_process_cpu_seconds_total": process_time(),
            "minesafe_mqtt_enabled": int(s.settings.mqtt_enabled),
            "minesafe_mqtt_connected": int(s.receiver.state["connected"]),
            "minesafe_last_received_timestamp_seconds": stats["last_received_at"] or 0,
            "minesafe_messages_persisted": stats["messages"],
            "minesafe_messages_rejected": stats["rejected"],
            "minesafe_cloud_pending": queue["pending"],
            "minesafe_edge_notifications_pending": queue["notifications"] or 0,
            "minesafe_cloud_oldest_pending_seconds": max(0, utcnow() - queue["oldest"]) if queue["oldest"] else 0,
            "minesafe_stream_connections": len(s.subscribers),
        }
        return Response("".join(f"{key} {value}\n" for key, value in counters.items()),
                        media_type="text/plain; version=0.0.4")

    @app.post("/api/sync")
    def synchronize(batch: list[SyncEvent], authorization: str = Header(default="")):
        if not settings.sync_receiver:
            raise HTTPException(404)
        if not compare_digest(authorization.encode(), f"Bearer {settings.sync_key}".encode()):
            raise HTTPException(401)
        if not 1 <= len(batch) <= 100:
            raise HTTPException(422, "Se esperan entre 1 y 100 registros.")
        try:
            service().repo.receive_sync(batch)
        except (ValueError, KeyError, TypeError) as exc:
            raise HTTPException(422, "Lote de sincronización inválido.") from exc
        service().changed()
        return {"confirmed": len(batch)}

    @app.get("/api/state")
    def state(request: Request):
        return accounts.for_account(service().snapshot(), request.state.account)

    @app.get("/api/telemetry/stream")
    async def stream(request: Request):
        async def events():
            yield "retry: 2000\n\n"
            async for snapshot in service().updates():
                account = None
                if settings.auth_required:
                    account = await asyncio.to_thread(accounts.account_from_session, service().repo, request.cookies.get(accounts.COOKIE))
                    if account is None:
                        break
                yield f"id: {snapshot['revision']}\nevent: snapshot\ndata: {encode(accounts.for_account(snapshot, account))}\n\n"
        return StreamingResponse(events(), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    @app.websocket("/api/telemetry/ws")
    async def websocket(ws: WebSocket):
        if ws.headers.get("origin") not in settings.cors_origins:
            await ws.close(code=1008)
            return
        token = ws.cookies.get(accounts.COOKIE)
        if settings.auth_required and not await asyncio.to_thread(accounts.account_from_session, service().repo, token):
            await ws.close(code=1008)
            return
        await ws.accept()
        try:
            async for snapshot in service().updates():
                account = await asyncio.to_thread(accounts.account_from_session, service().repo, token) if settings.auth_required else None
                if settings.auth_required and account is None:
                    await ws.close(code=1008)
                    return
                await ws.send_json(accounts.for_account(snapshot, account))
        except (WebSocketDisconnect, RuntimeError):
            pass

    @app.get("/api/telemetry")
    def telemetry(device_id: str | None = None, since: float = 0, until: float | None = None,
                  limit: int = Query(1000, ge=1, le=20000)):
        return {"items": service().repo.history(device_id, since, until, limit)}

    @app.post("/api/commands")
    def command(body: Command, request: Request):
        if not service().operational:
            raise HTTPException(403, "La réplica es de consulta; realice acciones operativas en el Edge.")
        account = request.state.account
        if account:
            if account["role"] == "Trabajador" and (body.name != "emergency.sos" or body.data["workerId"] != account["workerId"]):
                raise HTTPException(403, "El trabajador solo puede registrar su propio SOS.")
            if account["role"] == "Supervisor" and body.name in {"config.threshold", "map.create", "map.toggle", "map.delete"}:
                raise HTTPException(403, "Esta acción requiere el rol Administrador.")
        try:
            service().repo.command(body.name, body.data, account["username"] if account else body.user,
                                   account["id"] if account else None)
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from exc
        service().changed()
        return accounts.for_account(service().snapshot(), account)

    @app.get("/api/history")
    def history(since: float = 0, until: float | None = None, zone: str | None = None, worker: str | None = None,
                limit: int = Query(5000, ge=1, le=20000), offset: int = Query(0, ge=0)):
        return service().repo.history_view(since, until or utcnow(), zone, worker, limit, offset)

    @app.get("/api/incidents/{incident_id}")
    def incident(incident_id: str):
        result = service().repo.get("incidents", incident_id)
        if result is None:
            raise HTTPException(404, "No existe un informe de incidente para esa alerta.")
        return result

    @app.get("/api/stats")
    def statistics(days: int = Query(30, ge=1, le=365)):
        return {"days": days, "environment": service().repo.environment_stats(days)}

    @app.post("/api/devices/{device_id}/warning")
    def warning(device_id: str, request: Request, user: str = "Supervisor"):
        if not service().operational:
            raise HTTPException(403, "Envíe advertencias desde el Edge.")
        device = service().repo.get("devices", device_id)
        if not device:
            raise HTTPException(404, "Dispositivo desconocido.")
        try:
            return service().receiver.warning(device, request.state.account["username"] if request.state.account else user[:120])
        except (ValueError, RuntimeError) as exc:
            raise HTTPException(503, str(exc)) from exc

    @app.get("/api/ai/health")
    def ai_health():
        state = service().ml_state()
        return {"status": "ok", **{key: val for key, val in state.items() if key != "devices"}}

    @app.get("/api/ai/report")
    def report():
        if settings.deployment_role == "dashboard":
            shared = service().repo.get("runtime", "ml_report")
            if shared and service().ml_state()["available"]:
                return shared
            raise HTTPException(503, "Evaluación de modelos no disponible.")
        bundle = service().predictor.bundle
        if not bundle:
            raise HTTPException(503, "Modelo no disponible.")
        return bundle["report"]

    @app.get("/api/ai/predictions")
    def predictions():
        return {"devices": service().ml_state()["devices"]}

    @app.get("/api/ai/profile-history")
    def profile_history(device: str = Query(min_length=1, max_length=128),
                        zone: str = Query(min_length=1, max_length=128),
                        version: str = Query(min_length=1, max_length=128),
                        until: int | None = Query(None, ge=0), limit: int = Query(12, ge=2, le=60)):
        end = int(utcnow() * 1000) if until is None else until
        return {"items": service().repo.profile_history(device, zone, version, end, limit)}

    @app.get("/api/ai/reports")
    def reports(active: bool = False, before: int | None = Query(None, ge=1),
                limit: int = Query(25, ge=1, le=100), zone: str | None = Query(None, min_length=1, max_length=128)):
        return service().repo.reports(active, before, limit, zone=zone)

    @app.post("/api/ai/predict")
    def predict(body: PredictRequest):
        if not service().run_models:
            raise HTTPException(403, "Este servicio solo muestra inferencias programadas.")
        try:
            result = service().predict(body)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        return {**result, "generated_at": datetime.now(timezone.utc).isoformat(),
                "horizon_min": body.horizon_min, "warnings": [
                    p for p in result["predictions"] if p["confirmed"]
                ]}

    return app


app = create_app()
