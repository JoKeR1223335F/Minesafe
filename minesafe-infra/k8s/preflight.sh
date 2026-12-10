#!/usr/bin/env bash
# Comprueba los prerrequisitos de clúster antes de instalar el chart MineSafe.
# No modifica el clúster ni imprime valores de Secret.
set -euo pipefail

NAMESPACE="${NAMESPACE:-minesafe}"
MODE="${MODE:-cloud}"
PROVIDER="${PROVIDER:-}"
INGRESS_ENABLED="${INGRESS_ENABLED:-true}"
INGRESS_CLASS="${INGRESS_CLASS:-traefik}"
TLS_SECRET="${TLS_SECRET:-minesafe-tls}"
DB_SECRET="${DB_SECRET:-minesafe-db}"
SYNC_SECRET="${SYNC_SECRET:-minesafe-sync}"
DATABASE_EMBEDDED="${DATABASE_EMBEDDED:-false}"
STORAGE_CLASS="${STORAGE_CLASS:-}"
MQTT_EMBEDDED="${MQTT_EMBEDDED:-false}"
BROKER_SECRET="${BROKER_SECRET:-minesafe-broker}"
MQTT_CLIENT_SECRET="${MQTT_CLIENT_SECRET:-minesafe-mqtt-client}"
PULL_SECRET="${PULL_SECRET:-}"
SYNC_ENABLED="${SYNC_ENABLED:-$([[ "$MODE" == "cloud" ]] && echo true || echo false)}"
REQUIRE_METRICS="${REQUIRE_METRICS:-$([[ "$MODE" == "cloud" ]] && echo true || echo false)}"

errors=0
warnings=0
ok() { printf '[OK]      %s\n' "$*"; }
warn() { printf '[AVISO]   %s\n' "$*"; warnings=$((warnings + 1)); }
fail() { printf '[FALTA]   %s\n' "$*"; errors=$((errors + 1)); }

need_secret_key() {
  local secret=$1 key=$2 escaped=${2//./\\.}
  if ! kubectl -n "$NAMESPACE" get secret "$secret" >/dev/null 2>&1; then
    fail "Secret/$secret no existe en el namespace $NAMESPACE."
    return
  fi
  if [[ -z "$(kubectl -n "$NAMESPACE" get secret "$secret" -o "jsonpath={.data.$escaped}" 2>/dev/null)" ]]; then
    fail "Secret/$secret no contiene la clave '$key'."
  fi
}

[[ "$MODE" == "cloud" || "$MODE" == "edge" ]] || { echo "MODE debe ser cloud o edge." >&2; exit 2; }

for tool in kubectl helm; do
  if command -v "$tool" >/dev/null 2>&1; then
    ok "$tool disponible ($($tool version --short 2>/dev/null || true))."
  else
    fail "Falta $tool en PATH."
  fi
done
[[ $errors -eq 0 ]] || { echo "Instala las herramientas que faltan y repite." >&2; exit 1; }

if kubectl version --request-timeout=8s >/dev/null 2>&1; then
  ok "Clúster accesible con el contexto actual ($(kubectl config current-context 2>/dev/null))."
else
  fail "No se puede contactar el clúster; revisa kubeconfig, VPN y certificados."
  echo "Corrige el acceso antes de continuar." >&2
  exit 1
fi

if [[ -n "$PROVIDER" ]]; then
  case "$PROVIDER" in
    aws|azure) ok "Proveedor declarado: $PROVIDER." ;;
    *) warn "PROVIDER='$PROVIDER' no es aws ni azure; solo informativo." ;;
  esac
fi

if kubectl get namespace "$NAMESPACE" >/dev/null 2>&1; then
  ok "Namespace/$NAMESPACE existe."
else
  fail "Crea el namespace: kubectl create namespace $NAMESPACE"
fi

need_secret_key "$DB_SECRET" dsn
if [[ "$SYNC_ENABLED" == "true" ]]; then
  need_secret_key "$SYNC_SECRET" key
  if [[ -n "$(kubectl -n "$NAMESPACE" get secret "$SYNC_SECRET" -o jsonpath='{.data.key}' 2>/dev/null)" ]]; then
    # 32 bytes en base64 ocupan al menos 44 caracteres.
    sync_key_b64=$(kubectl -n "$NAMESPACE" get secret "$SYNC_SECRET" -o jsonpath='{.data.key}' 2>/dev/null || true)
    if [[ ${#sync_key_b64} -lt 44 ]]; then
      fail "La clave de $SYNC_SECRET es demasiado corta; usa al menos 32 bytes aleatorios."
    else
      ok "Secret/$SYNC_SECRET contiene una clave de tamaño suficiente."
    fi
  fi
else
  ok "Replicación cloud desactivada; no se exige Secret/$SYNC_SECRET."
fi

if [[ "$INGRESS_ENABLED" == "true" ]]; then
  if kubectl get ingressclass "$INGRESS_CLASS" >/dev/null 2>&1; then
    ok "IngressClass/$INGRESS_CLASS disponible."
  else
    fail "No existe IngressClass/$INGRESS_CLASS; instala Traefik y su controlador."
  fi
  if kubectl -n "$NAMESPACE" get secret "$TLS_SECRET" >/dev/null 2>&1; then
    tls_type=$(kubectl -n "$NAMESPACE" get secret "$TLS_SECRET" -o jsonpath='{.type}' 2>/dev/null || true)
    if [[ "$tls_type" == "kubernetes.io/tls" ]] \
      && [[ -n "$(kubectl -n "$NAMESPACE" get secret "$TLS_SECRET" -o jsonpath='{.data.tls\.crt}' 2>/dev/null)" ]] \
      && [[ -n "$(kubectl -n "$NAMESPACE" get secret "$TLS_SECRET" -o jsonpath='{.data.tls\.key}' 2>/dev/null)" ]]; then
      ok "Secret/$TLS_SECRET es un certificado TLS válido para el Ingress."
    else
      fail "Secret/$TLS_SECRET debe ser de tipo kubernetes.io/tls y contener tls.crt/tls.key."
    fi
  else
    fail "Crea Secret/$TLS_SECRET con el certificado del DNS privado."
  fi
else
  warn "Ingress desactivado; no se valida TLS. No usar así en producción."
fi

if [[ "$DATABASE_EMBEDDED" == "true" ]]; then
  need_secret_key "$DB_SECRET" password
  if [[ -z "$STORAGE_CLASS" ]]; then
    fail "Con base incluida define STORAGE_CLASS (por ejemplo minesafe-gp3 o managed-csi-premium)."
  elif kubectl get storageclass "$STORAGE_CLASS" >/dev/null 2>&1; then
    ok "StorageClass/$STORAGE_CLASS disponible para la base incluida."
  else
    fail "No existe StorageClass/$STORAGE_CLASS."
  fi
else
  ok "Base externa declarada; el chart no creará StatefulSet de TimescaleDB."
fi

if [[ "$REQUIRE_METRICS" == "true" ]]; then
  if kubectl get --raw /apis/metrics.k8s.io/v1beta1 >/dev/null 2>&1; then
    ok "API de métricas disponible para HPA y kubectl top."
  else
    fail "Sin metrics-server el HPA no escala. Instálalo o usa REQUIRE_METRICS=false solo en laboratorio."
  fi
fi

if [[ "$MODE" == "edge" && "$MQTT_EMBEDDED" == "true" ]]; then
  need_secret_key "$BROKER_SECRET" mosquitto.conf
  need_secret_key "$MQTT_CLIENT_SECRET" username
  need_secret_key "$MQTT_CLIENT_SECRET" password
  ok "Secretos del broker y del cliente MQTT declarados."
fi

if [[ -n "$PULL_SECRET" ]]; then
  need_secret_key "$PULL_SECRET" .dockerconfigjson
fi

printf '\nResumen: %d error(es), %d aviso(s).\n' "$errors" "$warnings"
[[ $errors -eq 0 ]]
