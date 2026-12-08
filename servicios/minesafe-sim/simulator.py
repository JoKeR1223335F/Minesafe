#!/usr/bin/env python3
"""
MineSafe Cloud - Simulador de telemetría IoT (gases + wearables)

Publica por MQTT mensajes con los mismos campos de las tablas
wearable_telemetry y sensor_telemetry (Cap. VIII).

Carga por defecto: 1200 wearables cada 10 s (120 msg/s) + 100 sensores
cada 15 s (~7 msg/s) = ~127 msg/s, equivalente a los ~126 msg/s del proyecto.
Con --speed 2 se llega a ~254 msg/s (proyección de ~260 msg/s).

Topics:
  shp/mina/wearable/<device_id>
  shp/mina/sensor/<sensor_id>

Uso:
  pip install paho-mqtt
  python simulator.py --host localhost                  # carga completa
  python simulator.py --workers 20 --sensors 5          # prueba pequeña
  python simulator.py --dry-run --duration 5            # sin broker, imprime JSON
  python simulator.py --force-event co --workers 5      # fuerza una alerta de CO
"""
import argparse
import json
import random
import sys
import time
import uuid
from datetime import datetime, timezone

# Zonas operativas (coordenadas aproximadas, referenciales)
ZONES = {
    "Mina":        (-15.3500, -75.1500),
    "San Nicolas": (-15.3300, -75.1700),
    "San Juan":    (-15.3600, -75.1300),
}
ZONE_NAMES = list(ZONES)

# Tipos de evento anómalo que se pueden inyectar
EVENTS = ("co", "h2s", "o2_drop")


def now_iso():
    return datetime.now(timezone.utc).isoformat()


class Wearable:
    def __init__(self, rng):
        self.rng = rng
        self.worker_id = str(uuid.UUID(int=rng.getrandbits(128), version=4))
        self.device_id = str(uuid.UUID(int=rng.getrandbits(128), version=4))
        self.zone = rng.choice(ZONE_NAMES)
        lat, lon = ZONES[self.zone]
        self.lat = lat + rng.uniform(-0.01, 0.01)
        self.lon = lon + rng.uniform(-0.01, 0.01)
        self.battery = rng.uniform(40, 100)
        self.co, self.h2s, self.o2 = 3.0, 0.5, 20.9
        self.temp = rng.uniform(22, 30)
        self.hr = rng.randint(65, 95)
        self.event = None
        self.event_left = 0
        self.topic = f"shp/mina/wearable/{self.device_id}"
        self.interval = 10.0

    def start_event(self, kind):
        self.event = kind
        self.event_left = self.rng.randint(4, 8)

    def step(self, event_prob):
        r = self.rng
        # Movimiento (random walk) y desgaste de batería
        self.lat += r.uniform(-0.0003, 0.0003)
        self.lon += r.uniform(-0.0003, 0.0003)
        self.battery = max(0.0, self.battery - 0.01)
        self.temp += r.uniform(-0.2, 0.2)
        self.hr = max(55, min(130, self.hr + r.randint(-3, 3)))

        # Valores base con ruido
        self.co = max(0.0, 3.0 + r.gauss(0, 1.0))
        self.h2s = max(0.0, 0.5 + r.gauss(0, 0.2))
        self.o2 = 20.9 + r.gauss(0, 0.1)

        # Inicio aleatorio de evento
        if self.event is None and r.random() < event_prob:
            self.start_event(r.choice(EVENTS))

        # Efecto del evento activo
        if self.event:
            if self.event == "co":
                self.co = r.uniform(40, 120)          # umbral ref. ~25 ppm
            elif self.event == "h2s":
                self.h2s = r.uniform(12, 40)          # umbral ref. ~10 ppm
            elif self.event == "o2_drop":
                self.o2 = r.uniform(15.0, 19.0)       # mínimo ref. 19.5 %
            self.hr = min(150, self.hr + r.randint(2, 8))
            self.event_left -= 1
            if self.event_left <= 0:
                self.event = None

    def payload(self):
        if self.event:
            status = "alert"
        elif self.battery < 15:
            status = "low_battery"
        else:
            status = "ok"
        return {
            "time": now_iso(),
            "worker_id": self.worker_id,
            "device_id": self.device_id,
            "latitude": round(self.lat, 6),
            "longitude": round(self.lon, 6),
            "zone": self.zone,
            "battery": int(self.battery),
            "gas_co": round(self.co, 2),
            "gas_h2s": round(self.h2s, 2),
            "gas_o2": round(self.o2, 2),
            "temperature": round(self.temp, 1),
            "heart_rate": self.hr,
            "status": status,
        }


class Sensor:
    def __init__(self, rng):
        self.rng = rng
        self.sensor_id = str(uuid.UUID(int=rng.getrandbits(128), version=4))
        self.zone = rng.choice(ZONE_NAMES)
        self.topic = f"shp/mina/sensor/{self.sensor_id}"
        self.interval = 15.0
        self.event = None
        self.event_left = 0

    def start_event(self, kind):
        self.event = kind
        self.event_left = self.rng.randint(4, 8)

    def step(self, event_prob):
        r = self.rng
        self.co = max(0.0, 2.0 + r.gauss(0, 0.8))
        self.h2s = max(0.0, 0.3 + r.gauss(0, 0.15))
        self.ch4 = max(0.0, 0.2 + r.gauss(0, 0.05))
        self.o2 = 20.9 + r.gauss(0, 0.1)
        self.temp = 26 + r.gauss(0, 1.5)
        self.hum = max(0, min(100, 55 + r.gauss(0, 5)))
        self.pm25 = max(0.0, 20 + r.gauss(0, 6))
        self.noise = max(30.0, 75 + r.gauss(0, 5))

        if self.event is None and r.random() < event_prob:
            self.start_event(r.choice(EVENTS))
        if self.event:
            if self.event == "co":
                self.co = r.uniform(40, 120)
            elif self.event == "h2s":
                self.h2s = r.uniform(12, 40)
            elif self.event == "o2_drop":
                self.o2 = r.uniform(15.0, 19.0)
            self.event_left -= 1
            if self.event_left <= 0:
                self.event = None

    def payload(self):
        return {
            "time": now_iso(),
            "sensor_id": self.sensor_id,
            "zone": self.zone,
            "gas_co": round(self.co, 2),
            "gas_h2s": round(self.h2s, 2),
            "gas_ch4": round(self.ch4, 3),
            "o2_level": round(self.o2, 2),
            "temperature": round(self.temp, 1),
            "humidity": round(self.hum, 1),
            "pm25": round(self.pm25, 1),
            "noise": round(self.noise, 1),
        }


def parse_args():
    p = argparse.ArgumentParser(description="Simulador de telemetría MineSafe Cloud")
    p.add_argument("--host", default="localhost", help="Broker MQTT")
    p.add_argument("--port", type=int, default=1883)
    p.add_argument("--workers", type=int, default=1200, help="Nº de wearables")
    p.add_argument("--sensors", type=int, default=100, help="Nº de sensores ambientales")
    p.add_argument("--speed", type=float, default=1.0,
                   help="Multiplicador de frecuencia (2.0 ≈ 260 msg/s)")
    p.add_argument("--event-prob", type=float, default=0.002,
                   help="Prob. de iniciar un evento anómalo por mensaje")
    p.add_argument("--force-event", choices=EVENTS,
                   help="Fuerza un evento en el primer wearable al iniciar")
    p.add_argument("--duration", type=int, default=0, help="Segundos (0 = infinito)")
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--qos", type=int, choices=(0, 1), default=1)
    p.add_argument("--dry-run", action="store_true",
                   help="No conecta al broker; imprime los mensajes")
    return p.parse_args()


def main():
    args = parse_args()
    rng = random.Random(args.seed)

    wearables = [Wearable(rng) for _ in range(args.workers)]
    sensors = [Sensor(rng) for _ in range(args.sensors)]
    entities = wearables + sensors

    if args.force_event and wearables:
        wearables[0].start_event(args.force_event)
        print(f"[sim] Evento forzado '{args.force_event}' en {wearables[0].device_id}")

    client = None
    if not args.dry_run:
        import paho.mqtt.client as mqtt
        client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2,
                             client_id=f"minesafe-sim-{uuid.uuid4().hex[:8]}")
        client.max_inflight_messages_set(1000)
        client.max_queued_messages_set(0)
        client.connect(args.host, args.port, keepalive=60)
        client.loop_start()
        print(f"[sim] Conectado a {args.host}:{args.port}")

    t0 = time.monotonic()
    # Escalonar el primer envío para evitar ráfagas sincronizadas
    due = {id(e): t0 + rng.uniform(0, e.interval / args.speed) for e in entities}
    sent, last_report, last_sent = 0, t0, 0

    print(f"[sim] {len(wearables)} wearables + {len(sensors)} sensores "
          f"(~{(len(wearables)/10 + len(sensors)/15) * args.speed:.0f} msg/s). Ctrl+C para detener.")
    try:
        while True:
            now = time.monotonic()
            if args.duration and now - t0 >= args.duration:
                break
            for e in entities:
                if now >= due[id(e)]:
                    e.step(args.event_prob)
                    msg = json.dumps(e.payload())
                    if client:
                        client.publish(e.topic, msg, qos=args.qos)
                    else:
                        print(e.topic, msg)
                    sent += 1
                    due[id(e)] += e.interval / args.speed
            if now - last_report >= 5:
                rate = (sent - last_sent) / (now - last_report)
                print(f"[sim] enviados={sent}  tasa={rate:.1f} msg/s")
                last_report, last_sent = now, sent
            time.sleep(0.02)
    except KeyboardInterrupt:
        pass
    finally:
        if client:
            client.loop_stop()
            client.disconnect()
        print(f"[sim] Fin. Total enviados: {sent}")


if __name__ == "__main__":
    sys.exit(main())
