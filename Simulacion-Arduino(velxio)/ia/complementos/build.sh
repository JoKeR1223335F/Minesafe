#!/usr/bin/env bash
set -Eeuo pipefail

declare -A CASOS=(
  [caso0]="Caso0.vlx"
  [p1]="minesafe-p1-voladura.vlx"
  [p2]="minesafe-p2-h2s.vlx"
  [p3]="minesafe-p3-metano.vlx"
  [p4]="minesafe-p4-deficiencia-o2.vlx"
  [p5]="minesafe-p5-incendio.vlx"
  [p6]="minesafe-p6-ventilacion-diesel.vlx"
)

for tag in caso0 p1 p2 p3 p4 p5 p6; do
  archivo="${CASOS[$tag]}"

  if [[ ! -f "$archivo" ]]; then
    echo "ERROR: No existe el archivo $archivo" >&2
    exit 1
  fi

  echo ">>> Construyendo minesafe-$tag desde $archivo"

  docker build \
    --build-arg "VLX_FILE=$archivo" \
    -t "minesafe-$tag:latest" .
done

echo
echo ">>> Imágenes construidas:"
docker images --format '{{.Repository}}:{{.Tag}}' | grep '^minesafe-' || true
