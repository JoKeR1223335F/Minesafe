"""Importa el estado del prototipo SQLite local a la base TimescaleDB."""
import argparse
from contextlib import closing
from hashlib import sha256
import json
from pathlib import Path
import sqlite3

from .repository import Repository
from .settings import BASE, Settings
from .timescale import TimescaleRepository


def import_state(source, target):
    counts = dict.fromkeys(("entities", "telemetry", "events", "rejected", "predictions"), 0)
    with target.transaction():
        for row in source.execute("SELECT * FROM entities ORDER BY kind,id"):
            kind, identifier, body = row
            if Repository.get(target, kind, identifier) is not None:
                continue
            data = json.loads(body)
            if kind == "workers" and target.get(kind, identifier) is not None:
                # Los datos centrales existentes y la asignación de `workers`
                # prevalecen. Guardar únicamente los metadatos del tablero.
                Repository.put(target, kind, identifier, data)
            else:
                target.put(kind, identifier, data)
            counts["entities"] += 1
        for row in source.execute("SELECT * FROM telemetry ORDER BY event_time"):
            if target.execute("SELECT 1 FROM telemetry WHERE message_id=?", (row["message_id"],)).fetchone():
                continue
            target.store_sample(json.loads(row["body"]), row["event_time"], row["fingerprint"], row["is_current"])
            counts["telemetry"] += 1
        for table, fields in (("events", ("body",)), ("rejected", ("received_at", "topic", "reason", "payload"))):
            for row in source.execute(f"SELECT * FROM {table} ORDER BY id"):
                source_key = sha256(repr(tuple(row)).encode()).hexdigest()
                claim = target.execute("INSERT INTO sqlite_import VALUES (?,?) ON CONFLICT DO NOTHING RETURNING source_key",
                                       (table, source_key)).fetchone()
                if claim:
                    slots = ",".join("?" for _ in fields)
                    target.execute(f"INSERT INTO {table}({','.join(fields)}) VALUES ({slots})", tuple(row[field] for field in fields))
                    counts[table] += 1
        for row in source.execute("SELECT * FROM predictions"):
            horizon = row["horizon"] if "horizon" in row.keys() else json.loads(row["body"])["predictions"][0]["horizonMin"]
            counts["predictions"] += target.execute("INSERT INTO predictions VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING",
                                                    (row["device_id"], row["origin"], row["model_version"], row["body"], horizon)).rowcount
        target.seed()
    return counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=BASE / "data/minesafe.sqlite3")
    args = parser.parse_args()
    if not args.source.is_file():
        parser.error(f"No existe la base SQLite: {args.source}")
    settings = Settings()
    with closing(sqlite3.connect(args.source.resolve().as_uri() + "?mode=ro", uri=True)) as source:
        source.row_factory = sqlite3.Row
        source.execute("BEGIN")
        with closing(TimescaleRepository(settings.dsn, settings.stale_seconds, seed=False)) as target:
            print(json.dumps(import_state(source, target), ensure_ascii=False))


if __name__ == "__main__":
    main()
