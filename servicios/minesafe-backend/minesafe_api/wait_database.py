"""Espera la base antes de iniciar la API.

Los roles que inicializan el esquema (standalone y sync) solo necesitan una
conexión válida; dashboard y analytics requieren además las tablas compartidas.
"""
import time

import psycopg

from .settings import Settings


def main():
    settings = Settings()
    initializes = settings.deployment_role in ("standalone", "sync")
    relation = "minesafe_api.entities"
    deadline = time.monotonic() + 240
    while time.monotonic() < deadline:
        try:
            with psycopg.connect(settings.dsn, connect_timeout=4) as db:
                if initializes:
                    db.execute("SELECT 1")
                else:
                    db.execute(f"SELECT 1 FROM {relation} LIMIT 0")
                return
        except psycopg.Error:
            time.sleep(2)
    if initializes:
        raise SystemExit("No se pudo conectar con TimescaleDB; revisar DSN, TLS y red.")
    raise SystemExit(f"No se pudo consultar {relation}; revisar que sync o el bootstrap haya creado el esquema.")


if __name__ == "__main__":
    main()
