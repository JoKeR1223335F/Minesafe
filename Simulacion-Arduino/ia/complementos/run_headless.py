#!/usr/bin/env python3
"""Ejecuta un caso ESP32 de Velxio sin UI. Uso: run_headless.py caso.vlx [segundos]"""
import asyncio, json, sys, uuid, urllib.parse
import requests, websockets

BASE = "http://localhost"          # dentro del contenedor (nginx :80). Desde el host: http://localhost:3080
BOARD_ID = "esp32"
FQBN = "esp32:esp32:esp32"
DURACION = int(sys.argv[2]) if len(sys.argv) > 2 else 60

def cargar_vlx(path):
    vlx = json.load(open(path, encoding="utf-8"))
    # SUPOSICIÓN: ajusta tras `jq 'keys' caso.vlx`
    files = vlx.get("files") or vlx.get("code") or []
    return vlx, [{"name": f["name"], "content": f["content"]} for f in files]

def compilar(files):
    # SUPOSICIÓN: verifica body y respuesta en DevTools (petición /api/compile/)
    r = requests.post(f"{BASE}/api/compile/",
                      json={"files": files, "board_fqbn": FQBN}, timeout=900)
    r.raise_for_status()
    j = r.json()
    fw = j.get("bin_payload") or j.get("firmware_b64")
    if not fw:
        raise SystemExit(f"Compilación sin firmware: {json.dumps(j)[:500]}")
    return fw

async def simular(fw_b64, sensores):
    sid = urllib.parse.quote(f"{uuid.uuid4()}::{BOARD_ID}", safe="")
    ws_url = BASE.replace("http", "ws") + f"/api/simulation/ws/{sid}"
    async with websockets.connect(ws_url, max_size=None) as ws:
        await ws.send(json.dumps({"type": "start_esp32", "data": {
            "board": "esp32",
            "firmware_b64": fw_b64,
            "sensors": sensores,
            "wifi_enabled": True,
        }}))
        async def leer():
            async for raw in ws:
                m = json.loads(raw); t, d = m["type"], m["data"]
                if t == "serial_output":   print(d["data"], end="", flush=True)
                elif t == "gpio_change":   print(f"\n[GPIO{d['pin']}={d['state']}]")
                elif t in ("system", "error"): print(f"\n[{t}] {d}")
        try:
            await asyncio.wait_for(leer(), timeout=DURACION)
        except asyncio.TimeoutError:
            pass
        await ws.send(json.dumps({"type": "stop_esp32"}))

if __name__ == "__main__":
    vlx, files = cargar_vlx(sys.argv[1])
    asyncio.run(simular(compilar(files), sensores=[]))
