#!/usr/bin/env python3
"""
Genera el proyecto Proteus (.pdsprj) del Detector de Gases MQTT a partir del
sample oficial "MQTT Examples.pdsprj".

El sample original usa Visual Designer (TYPE="CHART") con dos Arduinos:
  * ARDUINO UNO_1: publica en MQTT (lo reemplazamos por el nodo detector)
  * ARDUINO UNO_2: se suscribe y muestra en el LCD (lo reemplazamos por el
    monitor de alertas)

El script:
  * compila ambos sketches a Debug.elf con el toolchain de Proteus,
  * convierte los proyectos de firmware a TYPE="SOURCE",
  * embebe los ELF compilados,
  * conserva el esquema (ROOT.DSN), los ESP8266 virtuales, el LCD y el resto
    del diseno original,
  * fija timestamps para que el ELF sea mas reciente que el .ino.

Uso:
    python tools/make_proteus_project.py
    python tools/make_proteus_project.py --no-build   # usa ELF existentes
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_proteus_firmware import DEFAULT_PROTEUS_ROOT, ProteusToolchain  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SAMPLE = (
    DEFAULT_PROTEUS_ROOT
    / "DATA"
    / "SAMPLES"
    / "Internet of Things"
    / "Arduino"
    / "MQTT Examples.pdsprj"
)
UNO1 = "ARDUINO UNO_1"
UNO2 = "ARDUINO UNO_2"
MQTT_MAX_PACKET_SIZE = "384"
FLEET_POINTS = ROOT.parents[2] / "vistas/MineSafe/src/app/core/marcona-data.json"


def transform_firmware_xml(xml: str, project_name: str) -> str:
    """Convierte el XML de Visual Designer a un proyecto SOURCE compilable."""
    xml = re.sub(r'TYPE="CHART"', 'TYPE="SOURCE"', xml, count=1)

    files = (
        ' <FILES ATTACH="1">\n'
        f'  <FILE ATTACH="1" GROUP="Source Files" NAME="{project_name}/main.ino"/>\n'
        f'  <FILE ATTACH="1" GROUP="Resource Files" '
        f'NAME="{project_name}/transport.js"/>\n'
        f'  <FILE ATTACH="1" GROUP="Firmware Files" '
        f'NAME="{project_name}/Debug/Debug.elf" FIRMWARE="1"/>\n'
        ' </FILES>'
    )
    xml = re.sub(r"<FILES.*?</FILES>", files, xml, count=1, flags=re.S)

    # El diagrama de bloques ya no se usa: sin BAGGAGE/SHEET no se regenera main.ino.
    xml = re.sub(r"<BAGGAGE>.*?</BAGGAGE>", "", xml, flags=re.S)
    xml = re.sub(r"<SHEET.*?</SHEET>", "", xml, flags=re.S)

    # El sketch usa streaming, pero dejamos el macro por si Proteus recompila.
    macro = (
        f'  <OPTION TOOL="APP" ID="MACRO" NAME="-T -D" '
        f'VALUE="MQTT_MAX_PACKET_SIZE={MQTT_MAX_PACKET_SIZE}"/>'
    )
    if f"MQTT_MAX_PACKET_SIZE={MQTT_MAX_PACKET_SIZE}" not in xml:
        xml = xml.replace(
            '  <OPTION DEFAULT="1" TOOL="APP" NAME="-U " VALUE="%DRIVERS_QUOTED_DIR%"/>',
            '  <OPTION DEFAULT="1" TOOL="APP" NAME="-U " VALUE="%DRIVERS_QUOTED_DIR%"/>\n'
            + macro,
            1,
        )
    return xml


def update_project_xml(xml: str, port: int, fleet: bool) -> str:
    title = "Flota virtual MQTT - MineSafe" if fleet else "Detector de Gases MQTT - MineSafe"
    xml = re.sub(
        r'<PROJECT TITLE="[^"]*"',
        f'<PROJECT TITLE="{title}"',
        xml,
        count=1,
    )
    xml = re.sub(
        r"<TEXT>.*?</TEXT>",
        f"<TEXT>Detector multigas con telemetria MQTT en el puerto {port}. "
        "Nodo detector + monitor LCD sobre ESP8266 virtual de Proteus.</TEXT>",
        xml,
        count=1,
        flags=re.S,
    )
    return xml


def write_zip_entry(
    zout: zipfile.ZipFile, name: str, data: bytes, date_time: tuple[int, ...]
) -> None:
    info = zipfile.ZipInfo(name, date_time=date_time)
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = 0o600 << 16
    zout.writestr(info, data)


def build_project(
    sample: Path,
    out: Path,
    elf1: Path,
    elf2: Path,
    backup: bool = True,
    port: int = 1883,
    fleet: bool = False,
) -> dict:
    if not sample.is_file():
        raise FileNotFoundError(f"No existe el sample: {sample}")
    for elf in (elf1, elf2):
        if not elf.is_file():
            raise FileNotFoundError(f"No existe el ELF: {elf}")

    if out.exists() and backup:
        shutil.copy2(out, out.with_suffix(out.suffix + ".bak"))
    out.parent.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(sample, "r") as zin:
        items = {info.filename: zin.read(info.filename) for info in zin.infolist()}

    if "ROOT.DSN" not in items:
        raise ValueError("El sample no contiene ROOT.DSN (esquema).")

    # Sustituye los .ino y los XML de firmware de cada Arduino.
    for project, elf, sketch_name in (
        (UNO1, elf1, "detector_proteus.ino"),
        (UNO2, elf2, "monitor_proteus.ino"),
    ):
        xml_name = f"FIRMWARE/{project}.XML"
        if xml_name not in items:
            raise ValueError(f"Falta {xml_name} en el sample")

        # El .ino ya lo reemplazamos por el que genero el build (mismo nombre
        # de archivo que el sketch, pero dentro del proyecto Proteus se llama
        # main.ino).
        ino_path = elf.parent.parent / "main.ino"
        if not ino_path.is_file():
            raise FileNotFoundError(f"Falta el fuente compilado: {ino_path}")
        items[f"FIRMWARE/{project}/main.ino"] = ino_path.read_bytes()

        xml = items[xml_name].decode("utf-8")
        items[xml_name] = transform_firmware_xml(xml, project).encode("utf-8")

        # Limpia cualquier ELF/objeto previo y embebe el nuevo.
        for name in list(items):
            if name.startswith(f"FIRMWARE/{project}/Debug/"):
                del items[name]
        items[f"FIRMWARE/{project}/Debug/Debug.elf"] = elf.read_bytes()

    if "PROJECT.XML" in items:
        items["PROJECT.XML"] = update_project_xml(
            items["PROJECT.XML"].decode("utf-8"), port, fleet
        ).encode("utf-8")

    # Timestamps: .ino viejo, ELF nuevo.
    old = (2026, 12, 5, 11, 0, 0)
    new = (2026, 12, 5, 12, 30, 0)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zout:
        for name, data in items.items():
            date_time = new if name.lower().endswith(".elf") else old
            write_zip_entry(zout, name, data, date_time)

    info = {
        "source_sample": str(sample),
        "output": str(out),
        "elf_uno1": str(elf1),
        "elf_uno2": str(elf2),
        "entries": sorted(items),
        "mqtt_max_packet_size": MQTT_MAX_PACKET_SIZE,
        "mqtt_port": port,
        "fleet": fleet,
    }
    out.with_suffix(out.suffix + ".build.json").write_text(
        json.dumps(info, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return info


def configured_sketch(source: Path, folder: Path, defines: list[str]) -> Path:
    folder.mkdir(parents=True)
    configured = folder / source.name
    configured.write_text("\n".join(defines) + "\n" + source.read_text(encoding="utf-8"), encoding="utf-8")
    for header in source.parent.glob("*.h"):
        shutil.copy2(header, folder)
    return configured


def main() -> int:
    parser = argparse.ArgumentParser(description="Genera el .pdsprj del detector")
    parser.add_argument("--sample", type=Path, default=DEFAULT_SAMPLE)
    parser.add_argument(
        "--out", type=Path, default=ROOT / "proteus" / "Detector_Gases_MQTT.pdsprj"
    )
    parser.add_argument(
        "--ino1",
        type=Path,
        default=ROOT / "firmware" / "proteus_mqtt" / "detector_proteus.ino",
    )
    parser.add_argument(
        "--ino2",
        type=Path,
        default=ROOT / "firmware" / "proteus_mqtt" / "monitor_proteus.ino",
    )
    parser.add_argument("--build-dir", type=Path, default=ROOT / "build" / "proteus")
    parser.add_argument(
        "--no-build",
        action="store_true",
        help="No compila; usa build/proteus/{detector,monitor}/.../Debug.elf",
    )
    parser.add_argument("--proteus-root", type=Path, default=DEFAULT_PROTEUS_ROOT)
    parser.add_argument("--mqtt-port", type=int, default=1883, help="Puerto del broker MQTT")
    parser.add_argument("--fleet", action="store_true", help="Incluye flota VSM y perfiles fijos de laboratorio")
    args = parser.parse_args()
    if not 1 <= args.mqtt_port <= 65535:
        parser.error("--mqtt-port debe estar entre 1 y 65535")
    if args.no_build and (args.fleet or args.mqtt_port != 1883):
        parser.error("Recompila el firmware al configurar la flota o el puerto")
    if args.fleet and args.out.resolve() == (ROOT / "proteus/Detector_Gases_MQTT.pdsprj").resolve():
        parser.error("Indica una copia de laboratorio con --out para conservar el banco original")

    detector_dir = args.build_dir / "detector" / "ARDUINO_UNO_1"
    monitor_dir = args.build_dir / "monitor" / "ARDUINO_UNO_2"

    if not args.no_build:
        tc = ProteusToolchain(args.proteus_root)
        common = [f"#define MINESAFE_MQTT_PORT {args.mqtt_port}"]
        detector = common.copy()
        if args.fleet:
            points = json.loads(FLEET_POINTS.read_text(encoding="utf-8"))["fleet"]
            positions = ", ".join(
                f"{{{round(point['latitude'] * 1_000_000)}L, {round(point['longitude'] * 1_000_000)}L}}"
                for point in points
            )
            detector.append(f"#define MINESAFE_FLEET_POSITIONS {{{positions}}}")
        with tempfile.TemporaryDirectory(prefix="minesafe-vsm-") as temp:
            inputs = Path(temp)
            print("Compilando firmware del detector...")
            elf1, size1 = tc.build(configured_sketch(args.ino1, inputs / "detector", detector),
                                   args.build_dir / "detector", UNO1)
            print("Compilando firmware del monitor LCD...")
            elf2, size2 = tc.build(configured_sketch(args.ino2, inputs / "monitor", common),
                                   args.build_dir / "monitor", UNO2)
        print(size1)
        print(size2)
    else:
        elf1 = detector_dir / "Debug" / "Debug.elf"
        elf2 = monitor_dir / "Debug" / "Debug.elf"

    info = build_project(args.sample, args.out, elf1, elf2, port=args.mqtt_port, fleet=args.fleet)
    print(f"\nProyecto generado: {info['output']}")
    print(f"Entradas: {len(info['entries'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
