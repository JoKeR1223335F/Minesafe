"""Cuentas locales para el prototipo Edge y sesiones revocables."""
import hashlib
from secrets import compare_digest, token_hex, token_urlsafe
from uuid import uuid4

from .telemetry import utcnow

COOKIE = "minesafe_session"
SESSION_SECONDS = 28_800


def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1).hex()


def create_account(repo, username, password, role, worker_id=None):
    if (role == "Trabajador") != bool(worker_id):
        raise ValueError("Solo una cuenta Trabajador requiere un trabajador del registro.")
    with repo.transaction():
        if worker_id and repo.get("workers", worker_id) is None:
            raise ValueError("El trabajador asociado no existe.")
        current = repo.get("accounts", username)
        salt = token_hex(16)
        account = {"id": current["id"] if current else str(uuid4()), "username": username, "role": role,
                   "workerId": worker_id, "generation": str(uuid4()), "salt": salt, "hash": password_hash(password, salt)}
        repo.put("accounts", username, account)
        return public_account(account)


def authenticate(repo, username, password):
    account = repo.get("accounts", username)
    computed = password_hash(password, account["salt"] if account else "00" * 16)
    if not account or not compare_digest(computed, account["hash"]):
        return None
    return account


def session_key(token):
    return hashlib.sha256(token.encode()).hexdigest()


def open_session(repo, account):
    token = token_urlsafe(32)
    with repo.transaction():
        expiration = repo.json_field("expires")
        repo.execute(f"DELETE FROM entities WHERE kind='sessions' AND CAST({expiration} AS DOUBLE PRECISION) <= ?", (utcnow(),))
        repo.put("sessions", session_key(token), {"username": account["username"], "generation": account["generation"],
                                                 "expires": utcnow() + SESSION_SECONDS})
    return token


def close_session(repo, token):
    with repo.transaction():
        repo.execute("DELETE FROM entities WHERE kind='sessions' AND id=?", (session_key(token),))


def account_from_session(repo, token):
    if not token:
        return None
    session = repo.get("sessions", session_key(token))
    if session is None or session["expires"] <= utcnow():
        return None
    account = repo.get("accounts", session["username"])
    return account if account and account["generation"] == session["generation"] else None


def public_account(account):
    return {key: account[key] for key in ("id", "username", "role", "workerId")} if account else None


def for_account(snapshot, account):
    if not account or account["role"] != "Trabajador":
        return snapshot
    worker_id = account["workerId"]
    workers = [worker for worker in snapshot["workers"] if worker["id"] == worker_id]
    devices = [device for device in snapshot["devices"] if device["workerId"] == worker_id]
    own_zones = {worker["zoneId"] for worker in workers}
    return {**snapshot, "workers": workers, "devices": devices,
            "alerts": [alert for alert in snapshot["alerts"] if alert["workerId"] == worker_id],
            "zones": [zone for zone in snapshot["zones"] if zone["id"] in own_zones],
            "events": [], "readings": [], "routes": [], "refuges": [], "mqttStatus": [],
            "stats": {"messages": 0, "rejected": 0, "last_received_at": None},
            "ml": {"available": False, "metadata": None, "devices": []}}
