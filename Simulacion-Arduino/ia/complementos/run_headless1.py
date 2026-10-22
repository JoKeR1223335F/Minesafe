#!/usr/bin/env python3
import sys
import os
import json
import uuid
import asyncio
import urllib.parse

import requests
import websockets


BASE = os.getenv("VELXIO_URL", "http://velxio").rstrip("/")
BOARD_ID = os.getenv("BOARD_ID", "esp32")
FQBN = os.getenv("FQBN", "esp32:esp32:esp32")
DURACION = int(os.getenv("DURACION", "60"))


def cargar_vlx(path):
    """Carga un proyecto exportado desde Velxio."""
    with open(path, encoding="utf-8") as f:
        vlx = json.load(f)

    if vlx.get("format") != "velxio-project":
        raise ValueError(
            "El archivo no es un proyecto Velxio válido."
        )

    boards = vlx.get("boards", [])
    groups = vlx.get("fileGroups", {})

    if not boards:
        raise ValueError("El proyecto no contiene placas.")

    board_id = vlx.get("activeBoardId")
    board = next(
        (b for b in boards if b.get("id") == board_id),
        boards[0]
    )

    group_id = board.get("activeFileGroupId")
    files = groups.get(group_id, [])

    if not isinstance(files, list) or not files:
        raise ValueError(
            f"No hay archivos para el grupo {group_id!r}. "
            f"Grupos disponibles: {list(groups.keys())}"
        )

    normalized = []

    for file_data in files:
        if (
            not isinstance(file_data, dict)
            or "name" not in file_data
            or "content" not in file_data
        ):
            raise ValueError(
                f"Archivo con formato inesperado: {file_data!r}"
            )

        normalized.append({
            "name": file_data["name"],
            "content": file_data["content"]
        })

    print(
        f"Proyecto: {vlx.get('name', 'sin nombre')} | "
        f"Placa: {board.get('name', board.get('id'))} | "
        f"Archivos: {[f['name'] for f in normalized]}",
        flush=True
    )

    return vlx, normalized


def compilar(files):
    """Envía los archivos a la API de compilación de Velxio."""
    url = f"{BASE}/api/compile/"

    print(f"Compilando mediante {url}...", flush=True)

    response = requests.post(
        url,
        json={
            "files": files,
            "board_fqbn": FQBN
        },
        timeout=900
    )

    if not response.ok:
        raise RuntimeError(
            f"Error de compilación HTTP {response.status_code}: "
            f"{response.text[:1500]}"
        )

    try:
        result = response.json()
    except ValueError as exc:
        raise RuntimeError(
            f"La API no devolvió JSON: {response.text[:1000]}"
        ) from exc

    firmware = (
        result.get("bin_payload")
        or result.get("firmware_b64")
    )

    if not firmware:
        raise RuntimeError(
            "No se encontró el firmware esperado en la respuesta. "
            f"Respuesta: {json.dumps(result)[:1500]}"
        )

    print("Firmware recibido correctamente.", flush=True)
    return firmware


async def simular(fw_b64, sensores, idx):
    """Inicia una simulación ESP32 y muestra los mensajes recibidos."""
    sid = urllib.parse.quote(
        f"{uuid.uuid4()}::{BOARD_ID}",
        safe=""
    )

    ws_base = (
        BASE.replace("https://", "wss://")
        .replace("http://", "ws://")
    )
    ws_url = f"{ws_base}/api/simulation/ws/{sid}"

    print(f"[inst{idx}] Conectando a {ws_url}", flush=True)

    async with websockets.connect(
        ws_url,
        max_size=None,
        open_timeout=30
    ) as ws:
        await ws.send(json.dumps({
            "type": "start_esp32",
            "data": {
                "board": "esp32",
                "firmware_b64": fw_b64,
                "sensors": sensores,
                "wifi_enabled": True
            }
        }))

        print(f"[inst{idx}] Simulación iniciada.", flush=True)

        async def leer():
            async for raw in ws:
                try:
                    message = json.loads(raw)
                except json.JSONDecodeError:
                    print(
                        f"\n[inst{idx}] Mensaje no JSON: {raw}",
                        flush=True
                    )
                    continue

                kind = message.get("type")
                data = message.get("data", {})

                if kind == "serial_output":
                    print(
                        f"[inst{idx}] {data.get('data', '')}",
                        end="",
                        flush=True
                    )

                elif kind == "gpio_change":
                    print(
                        f"\n[inst{idx}] "
                        f"GPIO{data.get('pin')}={data.get('state')}",
                        flush=True
                    )

                elif kind in ("system", "error"):
                    print(
                        f"\n[inst{idx}] [{kind}] {data}",
                        flush=True
                    )

        try:
            await asyncio.wait_for(
                leer(),
                timeout=DURACION
            )
        except asyncio.TimeoutError:
            print(
                f"\n[inst{idx}] Tiempo de simulación agotado.",
                flush=True
            )
        finally:
            try:
                await ws.send(json.dumps({
                    "type": "stop_esp32"
                }))
            except Exception as exc:
                print(
                    f"\n[inst{idx}] Error al detener: {exc}",
                    flush=True
                )


async def main(firmware, sensores, n):
    await asyncio.gather(
        *(simular(firmware, sensores, i) for i in range(n))
    )


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(
            "Uso: run_headless.py proyecto.vlx [segundos] [instancias]",
            file=sys.stderr
        )
        sys.exit(1)

    try:
        if len(sys.argv) > 2:
            DURACION = int(sys.argv[2])

        n = int(sys.argv[3]) if len(sys.argv) > 3 else 1

        if DURACION <= 0 or n <= 0:
            raise ValueError(
                "Los segundos y el número de instancias deben ser positivos."
            )

        _, files = cargar_vlx(sys.argv[1])
        firmware = compilar(files)
        asyncio.run(main(firmware, [], n))

    except KeyboardInterrupt:
        print("\nEjecución interrumpida.", flush=True)
        sys.exit(130)

    except Exception as exc:
        print(
            f"ERROR: {type(exc).__name__}: {exc}",
            file=sys.stderr,
            flush=True
        )
        sys.exit(1)
