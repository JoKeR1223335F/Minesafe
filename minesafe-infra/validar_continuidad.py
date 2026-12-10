"""Comprueba continuidad MQTT, inferencia y cambios K-means mediante la API."""
import argparse
import json
import math
import time
from urllib.parse import urlencode
from urllib.request import urlopen


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:14211")
    parser.add_argument("--fixed-prefix", default="DEMO-FIJO-")
    parser.add_argument("--minutes", type=float, default=3.5)
    parser.add_argument("--require-change", metavar="SENSOR")
    args = parser.parse_args()
    if args.minutes < 2:
        parser.error("--minutes debe ser al menos 2 para observar minutos cerrados")
    base = args.url.rstrip("/") + "/api"

    def read(path, **params):
        suffix = "?" + urlencode(params) if params else ""
        with urlopen(base + path + suffix, timeout=8) as response:
            return json.load(response)

    def ready(state):
        return {
            item["deviceId"]: item for item in state["ml"]["devices"]
            if item["deviceId"].startswith(args.fixed_prefix) and item["status"] == "ready"
        }

    initial = read("/state")
    sensors = {
        item["id"] for item in initial["devices"]
        if item["id"].startswith(args.fixed_prefix) and item["kind"] == "fixed" and item.get("active", True)
    }
    if not sensors:
        raise SystemExit("No hay sensores fijos activos con el prefijo indicado.")
    pending = sensors - ready(initial).keys()
    if pending:
        raise SystemExit(f"Espera la primera evaluación de IA de: {', '.join(sorted(pending))}.")
    if args.require_change and args.require_change not in sensors:
        raise SystemExit("El sensor solicitado para observar el cambio no está listo.")
    times = {sensor: set() for sensor in sensors}
    seen = {sensor: set() for sensor in sensors}
    last_count = initial["stats"]["messages"]
    started = time.monotonic()
    while True:
        state = read("/state")
        assert state["connection"]["connected"], "El Edge perdió MQTT"
        current = state["stats"]
        assert current["rejected"] == initial["stats"]["rejected"], "El Edge registró rechazos nuevos"
        assert current["messages"] >= last_count, "Retrocedió el contador de lecturas"
        assert time.time() - current["last_received_at"] <= 40, "No llegaron lecturas nuevas en 40 s"
        results = ready(state)
        assert sensors <= results.keys(), "Un sensor perdió su ventana de inferencia"
        for identifier in sensors:
            result = results[identifier]
            predictions = result["predictions"]
            stamp = predictions[0]["updatedAt"]
            assert len(predictions) == 3 and {row["gas"] for row in predictions} == {"co", "h2s", "o2"}
            assert all(row["updatedAt"] == stamp for row in predictions)
            assert all(math.isfinite(row[field]) for row in predictions
                       for field in ("probability", "forecast", "gprForecast", "lower95", "upper95"))
            profile = result["profile"]
            assert isinstance(profile["cluster"], int)
            assert all(math.isfinite(profile[field]) for field in ("distance", "distanceLimit", "anomalyScore", "anomalyLimit"))
            times[identifier].add(stamp)
        for device in state["devices"]:
            if device["id"] in seen:
                assert time.time() - device["lastSeen"] / 1000 <= 40, f"{device['id']}: sin lecturas nuevas en 40 s"
                seen[device["id"]].add(device["lastSeen"])
        last_count = current["messages"]
        elapsed = time.monotonic() - started
        if elapsed >= args.minutes * 60:
            break
        time.sleep(min(8, args.minutes * 60 - elapsed))

    for identifier, stamps in times.items():
        ordered = sorted(stamps)
        assert len(ordered) >= int(args.minutes), f"{identifier}: la IA no avanzó al ritmo esperado"
        assert all(end - start == 60_000 for start, end in zip(ordered, ordered[1:])), \
            f"{identifier}: hubo un salto entre minutos evaluados"
    assert all(len(stamps) >= 2 for stamps in seen.values()), "No avanzaron las lecturas de todos los sensores"
    assert last_count > initial["stats"]["messages"], "No aumentaron las lecturas guardadas"
    print(f"{elapsed:.0f} s: {last_count - initial['stats']['messages']} lecturas nuevas, sin rechazos nuevos.")
    for identifier in sorted(sensors):
        print(f"{identifier}: {len(times[identifier])} minutos evaluados; {len(seen[identifier])} recepciones observadas.")
    if args.require_change:
        identifier = args.require_change
        result = results[identifier]
        version = state["ml"]["metadata"]["version"]
        path = read("/ai/profile-history", device=identifier, zone=result["zoneId"], version=version, limit=60)["items"]
        sequence = [item for item in path if min(times[identifier]) <= item["at"] <= max(times[identifier])]
        changes = [(a, b) for a, b in zip(sequence, sequence[1:])
                   if b["at"] - a["at"] == 60_000 and a["cluster"] != b["cluster"]]
        assert changes, "No se observó un cambio de grupo K-means en la ventana medida"
        for before, after in changes:
            print(f"{identifier}: perfil {before['cluster']} → {after['cluster']} (minuto UTC {time.strftime('%H:%M', time.gmtime(after['at'] / 1000))}).")


if __name__ == "__main__":
    main()
