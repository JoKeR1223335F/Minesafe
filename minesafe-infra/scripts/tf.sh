#!/usr/bin/env bash
# Uso: ./scripts/tf.sh <stack> <comando terraform>   Ej: ./scripts/tf.sh 10-network apply
# Calcula el bucket de estado, hace init y ejecuta el comando en ese stack.
set -euo pipefail
STACK="${1:?Falta el stack (ej. 10-network)}"; shift
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REGION="${AWS_REGION:-us-east-1}"
ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
BUCKET="minesafe-tfstate-${ACCOUNT}"
cd "$ROOT/stacks/$STACK"
terraform init -input=false -reconfigure \
  -backend-config="bucket=${BUCKET}" \
  -backend-config="key=${STACK}.tfstate" \
  -backend-config="region=${REGION}"
terraform "$@"
