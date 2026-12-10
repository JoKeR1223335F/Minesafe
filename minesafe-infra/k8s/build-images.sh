#!/usr/bin/env bash
set -euo pipefail

: "${REGISTRY:?Indica el registro autenticado sin barra final}"
: "${IMAGE_TAG:?Indica una etiqueta para esta versión, por ejemplo el SHA del commit}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
MODEL_DIR="$ROOT/servicios/minesafe-backend/artifacts"
if [[ "${BUILD_MODELS:-1}" == 1 && ! -s "$MODEL_DIR/models.joblib" ]]; then
  echo "Falta models.joblib; entrena primero o define BUILD_MODELS=0." >&2
  exit 1
fi

docker buildx build --platform linux/amd64 --push -t "$REGISTRY/minesafe-api:$IMAGE_TAG" \
  -f "$ROOT/servicios/minesafe-backend/Dockerfile" "$ROOT"
docker buildx build --platform linux/amd64 --push -t "$REGISTRY/minesafe-web:$IMAGE_TAG" \
  "$ROOT/vistas/MineSafe"
if [[ "${BUILD_MODELS:-1}" == 1 ]]; then
  docker buildx build --platform linux/amd64 --push -t "$REGISTRY/minesafe-models:$IMAGE_TAG" \
    -f "$ROOT/servicios/minesafe-backend/Dockerfile.models" "$MODEL_DIR"
fi
