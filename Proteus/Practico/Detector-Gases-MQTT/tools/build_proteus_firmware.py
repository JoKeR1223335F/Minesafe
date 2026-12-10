#!/usr/bin/env python3
"""
Compila un sketch .ino a Debug.elf usando el toolchain AVR que viene con
Proteus (mksketch + make + avr-g++, con los drivers de VSM Studio).

Este script permite generar el firmware del proyecto Proteus sin abrir la
GUI de VSM Studio. Es equivalente a la compilacion que hace Proteus cuando
el proyecto es de tipo SOURCE.

Uso:
    python tools/build_proteus_firmware.py \
        --sketch firmware/proteus_mqtt/detector_proteus.ino \
        --output build/proteus/detector \
        --name "ARDUINO UNO_1"

Salida:
    <output>/ARDUINO_UNO_1/Debug/Debug.elf
"""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

DEFAULT_PROTEUS_ROOT = Path(
    r"C:\Program Files (x86)\Labcenter Electronics\Proteus 8 Professional"
)

# Macros que necesita el firmware del detector:
#   - BRIDGE_BAUDRATE=115200 : baudrate del bridge ESP8266 virtual
#   - MQTT_MAX_PACKET_SIZE=384 : recepcion de alertas + topic en el monitor
#     (el detector reduce su buffer a 192 y transmite el JSON por streaming)
#   - MQTT_DEBUG=1 : trazas del driver MQTT en la consola del bridge
DEFAULT_MACROS = (
    "MQTT_DEBUG=1",
    "BRIDGE_BAUDRATE=115200",
    "MQTT_MAX_PACKET_SIZE=384",
)


def run(
    cmd: list[str],
    cwd: Path,
    env: dict[str, str] | None = None,
    timeout: int = 600,
    quiet: bool = False,
) -> subprocess.CompletedProcess:
    if not quiet:
        printable = " ".join(f'"{c}"' if " " in c else c for c in cmd)
        print(f"+ {printable}", flush=True)
    result = subprocess.run(
        cmd,
        cwd=str(cwd),
        env=env,
        text=True,
        capture_output=True,
        timeout=timeout,
    )
    if result.returncode != 0:
        print(result.stdout, file=sys.stderr)
        print(result.stderr, file=sys.stderr)
        raise RuntimeError(f"Fallo el comando (codigo {result.returncode}): {cmd[0]}")
    return result


class ProteusToolchain:
    def __init__(self, proteus_root: Path = DEFAULT_PROTEUS_ROOT) -> None:
        self.root = proteus_root
        self.arduino = self.root / "Tools" / "ARDUINO"
        self.drivers = self.root / "DATA" / "VSM Studio" / "drivers" / "arduino"
        self.avr_bin = self.arduino / "hardware" / "tools" / "avr" / "bin"
        self.mksketch = self.arduino / "mksketch.exe"
        self.make = self.root / "Tools" / "MAKE" / "make.exe"
        self.gpp = self.avr_bin / "avr-g++.exe"
        self.size = self.avr_bin / "avr-size.exe"
        self._check()

    def _check(self) -> None:
        missing = [
            path
            for path in (self.mksketch, self.make, self.gpp, self.drivers)
            if not path.exists()
        ]
        if missing:
            raise FileNotFoundError(
                "No se encontro el toolchain de Proteus:\n  "
                + "\n  ".join(str(p) for p in missing)
            )

    def base_env(self) -> dict[str, str]:
        env = os.environ.copy()
        env["PATH"] = (
            f"{self.avr_bin}{os.pathsep}{self.make.parent}{os.pathsep}"
            f"{env.get('PATH', '')}"
        )
        return env

    def mksketch_args(self) -> list[str]:
        args = [
            str(self.mksketch),
            "-A",
            str(self.arduino),
            "-C",
            "pro328",
            "-N",
            "atmega328p",
            "-F",
            "16000000",
            "-U",
            str(self.drivers),
            "-T",
            "-std=gnu++11",
            "-T",
            "-fno-threadsafe-statics",
        ]
        for macro in DEFAULT_MACROS:
            args += ["-T", f"-D {macro}"]
        return args

    def build(
        self,
        sketch: Path,
        build_root: Path,
        project_name: str = "ARDUINO UNO_1",
        clean: bool = True,
    ) -> tuple[Path, str]:
        sketch = sketch.resolve()
        if not sketch.is_file():
            raise FileNotFoundError(f"No existe el sketch: {sketch}")

        safe_name = project_name.replace(" ", "_")
        build_dir = (build_root / safe_name).resolve()
        if clean and build_dir.exists():
            shutil.rmtree(build_dir)
        build_dir.mkdir(parents=True, exist_ok=True)
        (build_dir / "Debug").mkdir(exist_ok=True)
        shutil.copy2(sketch, build_dir / "main.ino")
        # Copia encabezados locales del sketch (p. ej. detector_samples.h)
        for header in sketch.parent.glob("*.h"):
            shutil.copy2(header, build_dir / header.name)

        env = self.base_env()

        # 1) Genera arduino/Makefile + libs.inc con las dependencias del sketch
        run(self.mksketch_args() + ["main.ino"], build_dir, env)
        # 2) Genera main.cpp a partir del .ino
        run(self.mksketch_args() + ["-O", "main.cpp", "main.ino"], build_dir, env)

        # 3) Compila el core de Arduino + drivers VSM
        run(
            [str(self.make), "-f", "arduino/Makefile", "AR=avr-ar", "CC=avr-gcc"],
            build_dir,
            env,
            timeout=900,
        )

        # 4) Compila el sketch
        compile_cmd = [
            str(self.gpp),
            "-w",
            "-ffunction-sections",
            "-fdata-sections",
            "-DARDUINO_ARCH_AVR",
            "-DF_CPU=16000000",
            "-DARDUINO=181",
            "-mmcu=atmega328p",
            "-I",
            str(self.arduino / "hardware" / "arduino" / "avr" / "cores" / "arduino"),
            "-std=gnu++11",
            "-fno-threadsafe-statics",
        ]
        for macro in DEFAULT_MACROS:
            compile_cmd += ["-D", macro]
        compile_cmd += [
            "-I",
            str(
                self.arduino
                / "hardware"
                / "arduino"
                / "avr"
                / "variants"
                / "eightanaloginputs"
            ),
            "-Os",
            "@arduino/libs.inc",
            "-I",
            ".",
            "-c",
            "main.cpp",
            "-o",
            "Debug/main.o",
        ]
        run(compile_cmd, build_dir, env)

        # 5) Enlaza el ELF final
        run(
            [
                str(self.gpp),
                "-Wl,--gc-sections",
                "-mmcu=atmega328p",
                "-o",
                "Debug/Debug.elf",
                "Debug/main.o",
                "arduino/arduino.a",
                "-lm",
            ],
            build_dir,
            env,
        )

        elf = build_dir / "Debug" / "Debug.elf"
        size = run([str(self.size), str(elf)], build_dir, env, quiet=True)
        return elf, size.stdout.strip()


def main() -> int:
    parser = argparse.ArgumentParser(description="Compila un sketch para Proteus VSM")
    parser.add_argument("--sketch", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--name", default="ARDUINO UNO_1")
    parser.add_argument("--proteus-root", type=Path, default=DEFAULT_PROTEUS_ROOT)
    parser.add_argument("--keep-build", action="store_true")
    args = parser.parse_args()

    toolchain = ProteusToolchain(args.proteus_root)
    elf, size = toolchain.build(
        sketch=args.sketch,
        build_root=args.output,
        project_name=args.name,
        clean=not args.keep_build,
    )
    print(f"\nELF generado: {elf}")
    print(f"Tamano:\n{size}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
