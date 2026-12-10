#!/usr/bin/env bash
# Prueba de humo reproducible en kind. No usa AWS, Azure ni recursos facturables.
# Requiere Docker, kind, kubectl y helm. Ejecutar desde Git Bash/WSL en Windows.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMP_ROOT="${TMPDIR:-${TEMP:-/tmp}}"
MODE="${MODE:-cloud}"
PROFILE="${PROFILE:-}"
NAMESPACE="${NAMESPACE:-minesafe-smoke}"
RELEASE="${RELEASE:-minesafe}"
CLUSTER="${CLUSTER:-minesafe-smoke-$RANDOM}"
KEEP="${KEEP:-0}"
KUBECONFIG_PATH="${KUBECONFIG_PATH:-$TMP_ROOT/minesafe-kind-$CLUSTER.yaml}"
API_IMAGE="${API_IMAGE:-minesafe-api:smoke}"
WEB_IMAGE="${WEB_IMAGE:-minesafe-web:smoke}"
MODELS_IMAGE="${MODELS_IMAGE:-minesafe-models:smoke}"
MODEL_FILE="$ROOT/servicios/minesafe-backend/artifacts/models.joblib"
LAB_HOST="${LAB_HOST:-minesafe-azure.localhost}"

[[ "$MODE" == "cloud" || "$MODE" == "edge" ]] || { echo "MODE debe ser cloud o edge." >&2; exit 2; }
[[ -z "$PROFILE" || ( "$PROFILE" == "azure" && "$MODE" == "cloud" ) ]] \
  || { echo "PROFILE=azure exige MODE=cloud." >&2; exit 2; }
for tool in docker kind kubectl helm; do
  command -v "$tool" >/dev/null 2>&1 || { echo "Falta $tool en PATH." >&2; exit 1; }
done
existing_clusters="$(kind get clusters)"
if grep -Fxq "$CLUSTER" <<<"$existing_clusters" || [[ -e "$KUBECONFIG_PATH" ]]; then
  echo "El clúster o kubeconfig ya existe; elige CLUSTER y KUBECONFIG_PATH nuevos." >&2
  exit 2
fi
if [[ "$PROFILE" == "azure" ]]; then
  command -v openssl >/dev/null || { echo "Falta openssl para generar TLS de laboratorio." >&2; exit 1; }
  [[ "$LAB_HOST" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]+$ ]] || { echo "LAB_HOST inválido." >&2; exit 2; }
  certificate_dir="$(mktemp -d "$TMP_ROOT/minesafe-tls-$CLUSTER.XXXXXX")"
fi

cleanup() {
  if [[ -n "${certificate_dir:-}" ]]; then
    rm -f "$certificate_dir/tls.key"
    if [[ "$KEEP" != "1" ]]; then
      rm -f "$certificate_dir/tls.crt"
      rmdir "$certificate_dir"
    fi
  fi
  if [[ "$KEEP" == "1" ]]; then
    echo "Clúster conservado: $CLUSTER (kubeconfig: $KUBECONFIG_PATH)"
    return
  fi
  kind delete cluster --name "$CLUSTER" --kubeconfig "$KUBECONFIG_PATH" >/dev/null 2>&1 || true
  rm -f "$KUBECONFIG_PATH"
}
trap cleanup EXIT

echo "==> Construyendo imágenes locales"
docker build -q -f "$ROOT/servicios/minesafe-backend/Dockerfile" -t "$API_IMAGE" "$ROOT"
docker build -q -f "$ROOT/vistas/MineSafe/Dockerfile" -t "$WEB_IMAGE" "$ROOT/vistas/MineSafe"
model_args=()
if [[ -s "$MODEL_FILE" ]]; then
  docker build -q -f "$ROOT/servicios/minesafe-backend/Dockerfile.models" -t "$MODELS_IMAGE" \
    "$ROOT/servicios/minesafe-backend/artifacts"
  model_args=(--set "images.models=$MODELS_IMAGE")
else
  echo "Aviso: no hay models.joblib; se desactiva analítica y el Edge arranca sin inferencia."
fi

echo "==> Creando clúster kind $CLUSTER"
kind create cluster --name "$CLUSTER" --kubeconfig "$KUBECONFIG_PATH" --wait 120s
export KUBECONFIG="$KUBECONFIG_PATH"
kubectl --kubeconfig "$KUBECONFIG_PATH" create namespace "$NAMESPACE"

echo "==> Cargando imágenes"
kind load docker-image --name "$CLUSTER" "$API_IMAGE" "$WEB_IMAGE"
[[ ${#model_args[@]} -eq 0 ]] || kind load docker-image --name "$CLUSTER" "$MODELS_IMAGE"

common=(
  --set ingress.enabled=false
  --set auth.secureCookie=false
  --set database.embedded.enabled=true
  --set-file database.embedded.initSql="$ROOT/servicios/minesafe-engine/db/init.sql"
  --set "images.api=$API_IMAGE"
  --set "images.web=$WEB_IMAGE"
)
[[ ${#model_args[@]} -eq 0 ]] || common+=("${model_args[@]}")
kube=(--kubeconfig "$KUBECONFIG_PATH" -n "$NAMESPACE")

kubectl --kubeconfig "$KUBECONFIG_PATH" -n "$NAMESPACE" create secret generic minesafe-db \
  --from-literal=password=minesafe-lab-only-2026 \
  --from-literal=dsn=postgresql://minesafe:minesafe-lab-only-2026@minesafe-database:5432/minesafe
kubectl --kubeconfig "$KUBECONFIG_PATH" -n "$NAMESPACE" create secret generic minesafe-sync \
  --from-literal=key=minesafe-smoke-key-2026-at-least-32-characters

if [[ "$MODE" == "cloud" ]]; then
  echo "==> Instalando perfil cloud"
  profile_values=()
  if [[ "$PROFILE" == "azure" ]]; then
    echo "==> Aplicando perfil Azure con Traefik y TLS local"
    kubectl label nodes --all minesafe.io/pool=app
    MSYS2_ARG_CONV_EXCL=/CN= openssl req -x509 -newkey rsa:2048 -sha256 -nodes -days 7 \
      -subj "/CN=$LAB_HOST" -addext "subjectAltName=DNS:$LAB_HOST" \
      -keyout "$certificate_dir/tls.key" -out "$certificate_dir/tls.crt" 2>/dev/null
    kubectl -n "$NAMESPACE" create secret tls minesafe-tls \
      --key="$certificate_dir/tls.key" --cert="$certificate_dir/tls.crt"
    helm upgrade --install traefik traefik --repo https://traefik.github.io/charts --version 43.1.0 \
      -n ingress-system --create-namespace -f "$ROOT/minesafe-infra/k8s/azure/traefik.yaml" \
      --set service.spec.type=ClusterIP --set deployment.replicas=1 --wait --timeout 5m
    MODE=cloud PROVIDER=azure INGRESS_ENABLED=true DATABASE_EMBEDDED=true STORAGE_CLASS=standard \
      REQUIRE_METRICS=false NAMESPACE="$NAMESPACE" bash "$ROOT/minesafe-infra/k8s/preflight.sh"
    profile_values=(-f "$ROOT/minesafe-infra/k8s/values/azure.yaml" --set database.embedded.storageClass=standard
                    --set nodeSelectors.analytics."minesafe\\.io/pool"=app
                    --set ingress.enabled=true --set auth.secureCookie=true --set-string "ingress.host=$LAB_HOST"
                    --set-string "auth.allowedOrigins[0]=https://$LAB_HOST:18443")
    # Azure habilita analítica de forma predeterminada; sigue siendo opcional en una copia limpia.
    [[ ${#model_args[@]} -gt 0 ]] || profile_values+=(--set workloads.analytics.enabled=false)
  fi
  extra=(--set workloads.web.hpa.enabled=false --set workloads.dashboard.hpa.enabled=false \
         --set workloads.dashboard.replicas=2)
  if [[ ${#model_args[@]} -gt 0 ]]; then
    extra+=(--set workloads.analytics.enabled=true)
  fi
  helm upgrade --install "$RELEASE" "$ROOT/minesafe-infra/k8s/chart" "${kube[@]}" "${common[@]}" "${profile_values[@]}" "${extra[@]}" \
    --wait --timeout 6m
else
  echo "==> Instalando perfil Edge con broker incluido"
  broker_config="$TMP_ROOT/minesafe-mosquitto-$CLUSTER.conf"
  cat >"$broker_config" <<'EOF'
listener 1883
allow_anonymous true
persistence true
persistence_location /mosquitto/data/
autosave_interval 30
EOF
  kubectl --kubeconfig "$KUBECONFIG_PATH" -n "$NAMESPACE" create secret generic minesafe-mqtt-client \
    --from-literal=username=edge --from-literal=password=edge-lab-only
  kubectl --kubeconfig "$KUBECONFIG_PATH" -n "$NAMESPACE" create secret generic minesafe-broker \
    --from-file=mosquitto.conf="$broker_config"
  rm -f "$broker_config"
  helm upgrade --install "$RELEASE" "$ROOT/minesafe-infra/k8s/chart" \
    "${kube[@]}" -f "$ROOT/minesafe-infra/k8s/values/edge.yaml" "${common[@]}" --wait --timeout 6m
fi

echo "==> Ejecutando helm test"
helm test "$RELEASE" "${kube[@]}" --timeout 120s

if [[ "$PROFILE" == "azure" ]]; then
  echo "==> Validando rutas por el Ingress TLS"
  kubectl -n "$NAMESPACE" exec -i "deploy/$RELEASE-dashboard" -- python -c '
import http.client
import json
import socket
import ssl
import sys

def request(method, path, body=None):
    connection = http.client.HTTPSConnection(sys.argv[1], timeout=10, context=tls)
    connection._create_connection = lambda _, timeout, source: socket.create_connection(
        ("traefik.ingress-system.svc.cluster.local", 443), timeout, source)
    try:
        connection.request(method, path, body=body, headers={"Content-Type": "application/json"})
        response = connection.getresponse()
        return response.status, response.read()
    finally:
        connection.close()

tls = ssl.create_default_context(cadata=sys.stdin.read())
status, body = request("GET", "/")
assert status == 200 and b"<app-root>" in body, ("Angular", status)
status, body = request("GET", "/api/session")
assert status == 200 and json.loads(body)["required"] is True, ("dashboard", status)
status, _ = request("POST", "/api/sync", b"[]")
assert status == 401, ("receptor", status)
print("Traefik TLS: Angular 200, sesión del dashboard 200, receptor sin clave 401")
' "$LAB_HOST" <"$certificate_dir/tls.crt"
fi

echo
echo "Prueba completada. Para abrir el tablero:"
if [[ "$PROFILE" == "azure" ]]; then
  echo "  kubectl --kubeconfig '$KUBECONFIG_PATH' -n ingress-system port-forward svc/traefik 18443:443"
  echo "  curl --resolve '$LAB_HOST:18443:127.0.0.1' --cacert '$certificate_dir/tls.crt' https://$LAB_HOST:18443/"
else
  echo "  kubectl --kubeconfig '$KUBECONFIG_PATH' -n $NAMESPACE port-forward svc/$RELEASE-web 8080:8080"
  echo "  kubectl --kubeconfig '$KUBECONFIG_PATH' -n $NAMESPACE port-forward svc/$RELEASE-$([[ "$MODE" == "edge" ]] && echo edge || echo dashboard) 8000:8000"
fi
[[ "$KEEP" == "1" ]] || echo "El clúster se eliminará al salir; usa KEEP=1 para conservarlo."
