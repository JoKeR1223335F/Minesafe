"""Prueba no invasiva de Proteus -> MQTT -> TimescaleDB -> SSE."""
import argparse
import json
import time

import httpx


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8000")
    parser.add_argument("--seconds", type=int, default=60)
    args = parser.parse_args()
    with httpx.Client(base_url=args.url, timeout=15) as client:
        health = client.get("/api/health").raise_for_status().json()
        assert health["storage"]["engine"] == "timescaledb", "La API no usa TimescaleDB"
        assert health["mqtt"]["connected"], "MQTT desconectado"
        started = time.monotonic()
        initial = None
        with client.stream("GET", "/api/telemetry/stream") as response:
            response.raise_for_status()
            for line in response.iter_lines():
                if not line.startswith("data: "):
                    continue
                state = json.loads(line[6:])
                if initial is None:
                    initial = state["stats"]["messages"]
                devices = [d for d in state["devices"] if d["source"] == "PROTEUS" and d["online"]]
                if state["stats"]["messages"] > initial and devices:
                    monitor = devices[0]
                    assert len(monitor["measurements"]) == 9
                    assert monitor["reading"]["hum"] is None and monitor["battery"] is None
                    latest = client.get("/api/telemetry", params={"device_id": monitor["id"], "limit": 1}).json()["items"][0]
                    assert latest["source"] == "PROTEUS"
                    print(json.dumps({"result": "ok", "device": monitor["id"], "source": monitor["source"],
                                      "measurements": monitor["measurements"], "messages_before": initial,
                                      "messages_after": state["stats"]["messages"], "transport": "MQTT -> TimescaleDB -> SSE",
                                      "topic": latest["topic"]}, indent=2, ensure_ascii=False))
                    return
                if time.monotonic() - started > args.seconds:
                    raise TimeoutError("No llegó una muestra nueva de Proteus durante la observación.")


if __name__ == "__main__":
    main()
