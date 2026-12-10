#!/usr/bin/env bash
# Uso: ./scripts/build.sh <sim|engine|ai> <etiqueta>     Ej: ./scripts/build.sh engine v0.1.0
# Copia SOLO el codigo necesario a una carpeta temporal (sin .venv ni datos) y construye la imagen.
# No modifica minesafe-sim, minesafe-engine ni minesafe-ai.
set -euo pipefail
MOD="${1:?Uso: build.sh <sim|engine|ai> <etiqueta>}"
TAG="${2:?Falta la etiqueta (ej. v0.1.0)}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"

case "$MOD" in
  sim)    REPO=shp-sim ;;
  engine) REPO=shp-data ;;
  ai)     REPO=shp-ai ;;
  *) echo "Modulo invalido: $MOD (usa sim, engine o ai)"; exit 1 ;;
esac

# Busca minesafe-<modulo> en: $MINESAFE_SRC, <raiz>/servicios y <raiz>
SRC=""
for base in "${MINESAFE_SRC:-}" "$ROOT/servicios" "$ROOT"; do
  if [ -n "$base" ] && [ -d "$base/minesafe-$MOD" ]; then
    SRC="$base/minesafe-$MOD"
    break
  fi
done
if [ -z "$SRC" ]; then
  echo "No encuentro minesafe-$MOD en $ROOT/servicios ni en $ROOT."
  echo "Indica la carpeta con: MINESAFE_SRC=/ruta/a/carpeta ./scripts/build.sh $MOD $TAG"
  exit 1
fi
echo "==> Codigo fuente: $SRC"

CTX="$(mktemp -d)"
trap 'rm -rf "$CTX"' EXIT
mkdir "$CTX/src"
cp "$SRC"/*.py "$CTX/src/"

if [ "$MOD" = "ai" ]; then
  if [ -d "$SRC/models" ]; then
    cp -r "$SRC/models" "$CTX/src/models"
  else
    echo "AVISO: no hay $SRC/models. Ejecuta train.py antes o monta los modelos por EFS."
  fi
fi

# Mismas versiones que tu venv (importante: los .joblib de scikit-learn exigen la misma version)
if [ -x "$SRC/.venv/bin/python" ]; then
  PYV="$("$SRC/.venv/bin/python" -c 'import sys; print(f"{sys.version_info[0]}.{sys.version_info[1]}")')"
  "$SRC/.venv/bin/python" -m pip freeze > "$CTX/requirements.lock"
else
  echo "AVISO: no hay .venv en $SRC; uso requirements.txt y Python 3.12"
  PYV="3.12"
  cp "$SRC/requirements.txt" "$CTX/requirements.lock"
fi

echo "==> Construyendo minesafe/$REPO:$TAG (Python $PYV)"
docker build --build-arg PYV="$PYV" \
  -f "$HERE/$MOD/Dockerfile" \
  -t "minesafe/$REPO:$TAG" "$CTX"
echo "==> Listo: minesafe/$REPO:$TAG"
