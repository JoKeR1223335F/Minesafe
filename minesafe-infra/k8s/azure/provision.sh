#!/usr/bin/env bash
set -euo pipefail

: "${AZURE_SUBSCRIPTION:?Indica la suscripción de Azure}"
: "${RESOURCE_GROUP:?Indica el grupo de recursos}"
: "${ACR_NAME:?Indica un nombre de ACR globalmente único}"
: "${AAD_ADMIN_GROUP_ID:?Indica el ID de un grupo de administradores de Microsoft Entra}"
: "${AKS_SUBNET_ID:?Indica el ID de la subred existente para los nodos AKS}"
: "${AKS_IDENTITY_ID:?Indica el ID de la identidad administrada asignada por el usuario}"
: "${POD_CIDR:?Indica el rango IPv4 Overlay, sin solapamientos}"
: "${SERVICE_CIDR:?Indica el rango IPv4 para servicios internos}"
: "${DNS_SERVICE_IP:?Indica la IP de CoreDNS dentro de SERVICE_CIDR}"
: "${AKS_KUBECONFIG:?Indica un archivo kubeconfig dedicado, fuera del repositorio}"

CLUSTER_NAME="${CLUSTER_NAME:-minesafe-aks}"
LOCATION="${LOCATION:-brazilsouth}"
K8S_VERSION="${K8S_VERSION:-1.35}"
OUTBOUND_TYPE="${OUTBOUND_TYPE:-loadBalancer}"

case "$OUTBOUND_TYPE" in
  loadBalancer|userDefinedRouting) ;;
  *) echo "OUTBOUND_TYPE debe ser loadBalancer o userDefinedRouting." >&2; exit 2 ;;
esac

azure_cli=az
command -v "$azure_cli" >/dev/null 2>&1 || azure_cli=az.cmd
command -v "$azure_cli" >/dev/null 2>&1 || { echo "Falta Azure CLI en PATH." >&2; exit 1; }

azure() {
  # Git Bash no debe traducir los IDs ARM a rutas de Windows.
  MSYS2_ARG_CONV_EXCL='/subscriptions/;/Subscriptions/' "$azure_cli" "$@" --subscription "$AZURE_SUBSCRIPTION"
}

azure account show --output none
azure network vnet subnet show --ids "$AKS_SUBNET_ID" --output none
azure identity show --ids "$AKS_IDENTITY_ID" --output none

azure group create -n "$RESOURCE_GROUP" -l "$LOCATION" --output none
azure acr create -g "$RESOURCE_GROUP" -n "$ACR_NAME" --sku Standard \
  --role-assignment-mode rbac --admin-enabled false --output none
azure aks create -g "$RESOURCE_GROUP" -n "$CLUSTER_NAME" -l "$LOCATION" \
  --kubernetes-version "$K8S_VERSION" --tier Standard --nodepool-name system \
  --enable-private-cluster --disable-public-fqdn --private-dns-zone system --disable-local-accounts \
  --enable-aad --enable-azure-rbac --aad-admin-group-object-ids "$AAD_ADMIN_GROUP_ID" \
  --enable-oidc-issuer --enable-workload-identity \
  --enable-managed-identity --assign-identity "$AKS_IDENTITY_ID" \
  --network-plugin azure --network-plugin-mode overlay --network-dataplane cilium \
  --vnet-subnet-id "$AKS_SUBNET_ID" --pod-cidr "$POD_CIDR" \
  --service-cidr "$SERVICE_CIDR" --dns-service-ip "$DNS_SERVICE_IP" --outbound-type "$OUTBOUND_TYPE" \
  --node-vm-size Standard_D4ds_v5 --node-osdisk-size 80 --node-count 3 --zones 1 2 3 \
  --enable-cluster-autoscaler --min-count 3 --max-count 4 --ssh-access disabled \
  --attach-acr "$ACR_NAME" --output none

azure aks nodepool add -g "$RESOURCE_GROUP" --cluster-name "$CLUSTER_NAME" -n app --mode User \
  --vnet-subnet-id "$AKS_SUBNET_ID" \
  --node-vm-size Standard_D4ds_v5 --node-osdisk-size 80 --node-count 3 --zones 1 2 3 \
  --enable-cluster-autoscaler --min-count 3 --max-count 9 --ssh-access disabled --labels minesafe.io/pool=app --output none

azure aks nodepool add -g "$RESOURCE_GROUP" --cluster-name "$CLUSTER_NAME" -n analytics --mode User \
  --vnet-subnet-id "$AKS_SUBNET_ID" \
  --node-vm-size Standard_D8ds_v5 --node-osdisk-size 100 --node-count 1 --zones 1 2 3 \
  --enable-cluster-autoscaler --min-count 1 --max-count 3 --ssh-access disabled --labels minesafe.io/pool=analytics --output none

azure aks get-credentials -g "$RESOURCE_GROUP" -n "$CLUSTER_NAME" --context "$CLUSTER_NAME" \
  --file "$AKS_KUBECONFIG" --format exec
azure acr show -g "$RESOURCE_GROUP" -n "$ACR_NAME" --query loginServer -o tsv
