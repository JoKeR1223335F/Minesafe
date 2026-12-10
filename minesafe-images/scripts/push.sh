#!/usr/bin/env bash
# Uso: ./scripts/push.sh <sim|engine|ai> <etiqueta>     Ej: ./scripts/push.sh engine v0.1.0
# Sube la imagen ya construida a ECR (los repositorios los crea el stack 15-registry).
set -euo pipefail
MOD="${1:?Uso: push.sh <sim|engine|ai> <etiqueta>}"
TAG="${2:?Falta la etiqueta (ej. v0.1.0)}"
REGION="${AWS_REGION:-us-east-1}"

case "$MOD" in
  sim)    REPO=shp-sim ;;
  engine) REPO=shp-data ;;
  ai)     REPO=shp-ai ;;
  *) echo "Modulo invalido: $MOD (usa sim, engine o ai)"; exit 1 ;;
esac

ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
REG="$ACCOUNT.dkr.ecr.$REGION.amazonaws.com"
REMOTE="$REG/minesafe/$REPO:$TAG"

aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REG"
docker tag "minesafe/$REPO:$TAG" "$REMOTE"
docker push "$REMOTE"
echo "==> Subida: $REMOTE"
