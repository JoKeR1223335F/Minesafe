"""Instala el esquema común y las tablas de la API en la base configurada."""
import psycopg

from .settings import ROOT, Settings
from .timescale import TimescaleRepository


def main():
    settings = Settings()
    with psycopg.connect(settings.dsn, connect_timeout=5) as db:
        db.execute((ROOT / "servicios/minesafe-engine/db/init.sql").read_text(encoding="utf-8"))
    repo = TimescaleRepository(settings.dsn, seed_proteus=settings.seed_proteus)
    repo.close()


if __name__ == "__main__":
    main()
