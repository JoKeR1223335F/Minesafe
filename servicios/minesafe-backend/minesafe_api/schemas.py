"""Validación HTTP: no se aplican parches arbitrarios sobre el estado."""
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Id = Annotated[str, Field(min_length=1, max_length=128, pattern=r"^[A-Za-z0-9][A-Za-z0-9_.-]*$")]
Text = Annotated[str, Field(min_length=1, max_length=250)]
Gas = Literal["co", "h2s", "o2", "lel", "co2", "no2"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, allow_inf_nan=False)


class WorkerCreate(Strict):
    name: Text
    dni: Annotated[str, Field(pattern=r"^\d{8}$")]
    code: Annotated[str, Field(pattern=r"^[A-Z0-9][A-Z0-9_-]{0,31}$")] | None = None
    cargo: str = ""
    area: Annotated[str, Field(max_length=120)] = ""
    contractor: str = ""
    shift: Literal["Mañana", "Tarde", "Noche"] = "Mañana"
    zoneId: Id
    certs: list[Literal["N1", "N2", "N3", "E"]]
    emergencyName: str = ""
    emergencyPhone: str = ""
    blood: str = ""
    allergies: str = ""


class WorkerPatch(Strict):
    name: Text | None = None
    cargo: str | None = None
    area: Annotated[str, Field(max_length=120)] | None = None
    contractor: str | None = None
    shift: Literal["Mañana", "Tarde", "Noche"] | None = None
    status: Literal["Activo", "Inactivo", "Suspendido", "Vacaciones"] | None = None
    zoneId: Id | None = None
    certs: list[Literal["N1", "N2", "N3", "E"]] | None = None
    emergencyName: str | None = None
    emergencyPhone: str | None = None
    blood: str | None = None
    allergies: str | None = None
    restrictedAuth: bool | None = None


class WorkerUpdate(Strict):
    id: Id
    patch: WorkerPatch


class DeviceCreate(Strict):
    id: Id | None = None
    model: Text
    serial: Text
    sensors: list[Gas]
    kind: Literal["wearable", "fixed"] = "wearable"
    zoneId: Id | None = None


class Identifier(Strict):
    id: Id


class WorkerIdentifier(Strict):
    workerId: Id


class Assignment(WorkerIdentifier):
    deviceId: Id


class Installation(Identifier):
    kind: Literal["wearable", "fixed"]
    zoneId: Id | None


class Maintenance(Identifier):
    text: Text


class AlertAction(Identifier):
    action: Literal["ack", "attend", "resolve", "note", "owner"]
    note: Annotated[str, Field(max_length=4000)] = ""
    owner: Annotated[str, Field(max_length=120)] = ""


class Threshold(Strict):
    gas: Gas
    warning: Annotated[float, Field(ge=0)]
    critical: Annotated[float, Field(ge=0)]


class Point(Strict):
    x: Annotated[float, Field(ge=0, le=810)]
    y: Annotated[float, Field(ge=0, le=430)]


class Route(Strict):
    level: Literal[1, 2, 3]
    name: Text
    points: Annotated[list[Point], Field(min_length=2, max_length=100)]
    enabled: bool = True

    @model_validator(mode="after")
    def distinct(self):
        if not any((p.x - self.points[0].x)**2 + (p.y - self.points[0].y)**2 >= 25 for p in self.points):
            raise ValueError("La ruta necesita puntos distintos.")
        return self


class Refuge(Strict):
    level: Literal[1, 2, 3]
    name: Text
    point: Point
    capacity: Annotated[int, Field(ge=1, le=1200)]


class MapCreate(Strict):
    kind: Literal["route", "refuge"]
    item: dict

    @model_validator(mode="after")
    def check_item(self):
        self.item = (Route if self.kind == "route" else Refuge).model_validate(self.item).model_dump()
        return self


class MapAction(Identifier):
    kind: Literal["route", "refuge"]


COMMANDS = {
    "worker.create": WorkerCreate, "worker.update": WorkerUpdate,
    "device.create": DeviceCreate, "device.assign": Assignment, "device.unassign": WorkerIdentifier,
    "device.install": Installation, "device.toggle": Identifier, "device.maintenance": Maintenance,
    "alert.action": AlertAction, "emergency.sos": WorkerIdentifier, "config.threshold": Threshold,
    "map.create": MapCreate, "map.toggle": MapAction, "map.delete": MapAction,
}


class Command(Strict):
    name: str
    data: dict
    user: Text = "Supervisor"

    @model_validator(mode="after")
    def check_data(self):
        if self.name not in COMMANDS:
            raise ValueError("Comando desconocido.")
        self.data = COMMANDS[self.name].model_validate(self.data).model_dump(exclude_none=True)
        if self.name == "device.install":
            self.data.setdefault("zoneId", None)
        if self.name == "map.toggle" and self.data["kind"] != "route":
            raise ValueError("Solo se pueden habilitar rutas.")
        return self


class WindowRow(Strict):
    time: str
    sensor_id: Id
    zone: Id
    co: Annotated[float, Field(ge=0)] | None
    h2s: Annotated[float, Field(ge=0)] | None
    o2: Annotated[float, Field(ge=0, le=100)] | None
    temp: float | None = None
    hum: float | None = None


class PredictRequest(Strict):
    sensor_id: Id
    zone: Id | None = None
    horizon_min: Literal[5, 10, 15] = 15
    window: Annotated[list[WindowRow], Field(max_length=120)] | None = None


class SyncEvent(Strict):
    event_id: Id
    kind: Literal["telemetry", "alerts", "incidents"]
    body: dict


class Login(Strict):
    username: Id
    password: Annotated[str, StringConstraints(min_length=1, max_length=128, strip_whitespace=False)]


class AccountCreate(Login):
    password: Annotated[str, StringConstraints(min_length=12, max_length=128, strip_whitespace=False)]
    role: Literal["Administrador", "Supervisor", "Trabajador"]
    workerId: Id | None = None
