"""Exporta un periodo UTC de TimescaleDB como JSONL gzip y manifiesto SHA-256."""
import argparse
from datetime import date, datetime, time, timezone
import gzip
import hashlib
import json
from pathlib import Path
import sys

import psycopg

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from minesafe_api.settings import Settings


def archive(dsn, start, end, destination):
    manifest = destination.with_name(destination.name + ".manifest.json")
    if destination.exists() or manifest.exists():
        raise FileExistsError("Usa un nombre nuevo para el archivo y su manifiesto.")
    temporary = destination.with_name(destination.name + ".part")
    count = 0
    with temporary.open("xb") as stream:
        try:
            with gzip.GzipFile(fileobj=stream, mode="wb", mtime=0) as compressed:
                with psycopg.connect(dsn, connect_timeout=5) as connection:
                    with connection.cursor(name="minesafe_archive") as cursor:
                        cursor.execute(
                            """SELECT body FROM minesafe_api.telemetry_history
                               WHERE sample_time >= %s AND sample_time < %s ORDER BY sample_time,message_id""",
                            (start, end),
                        )
                        for (body,) in cursor:
                            compressed.write(body.encode("utf-8") + b"\n")
                            count += 1
        except BaseException:
            stream.close()
            temporary.unlink(missing_ok=True)
            raise
    with temporary.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    temporary.rename(destination)
    metadata = {"file": destination.name, "since": start.isoformat(), "untilExclusive": end.isoformat(),
                "rows": count, "sha256": digest}
    with manifest.open("x", encoding="utf-8") as stream:
        json.dump(metadata, stream, indent=2)
    return metadata


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("since", type=date.fromisoformat)
    parser.add_argument("until_exclusive", type=date.fromisoformat)
    parser.add_argument("file", type=Path)
    args = parser.parse_args()
    if args.since >= args.until_exclusive:
        parser.error("El rango debe ser ascendente.")
    start = datetime.combine(args.since, time.min, timezone.utc)
    end = datetime.combine(args.until_exclusive, time.min, timezone.utc)
    print(json.dumps(archive(Settings().dsn, start, end, args.file)))


if __name__ == "__main__":
    main()
