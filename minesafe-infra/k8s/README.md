# Despliegue de MineSafe en Kubernetes

El [chart Helm](chart) usa las mismas imágenes en **AWS EKS**, **Azure AKS** y el **Edge local**. Los dos proveedores son alternativas de despliegue, no un failover entre nubes.

```text
IoT → MQTT → Edge: reglas + TimescaleDB local → tablero y alertas locales
                     │
                     └── cola durable por HTTPS → Ingress cloud
                             /api/sync → receptor (1 réplica) ───┐
                             /api     → dashboard (HPA) ─────────┼→ TimescaleDB cloud
                             /        → Angular (HPA)           │
                                        analítica (1 réplica) ───┘
```

Cloud es de consulta: emitir y atender emergencias sigue siendo responsabilidad del Edge, incluso si falla la WAN. El Ingress mantiene Angular y `/api` bajo el mismo origen para sesiones, SSE y WebSocket. El receptor usa un Ingress propio con prioridad mayor para que `/api/sync` no sea capturado por el prefijo `/api`. El receptor es el único servicio con la clave de sincronización. Las réplicas del dashboard comparten sesiones y resultados de analítica en TimescaleDB.

## Elegir proveedor

| Componente | AWS | Azure |
|---|---|---|
| Clúster | EKS, [`aws/cluster.yaml`](aws/cluster.yaml) con `eksctl` | AKS, [`azure/provision.sh`](azure/provision.sh) con Azure CLI |
| Registro de imágenes | ECR | ACR |
| Entrada por VPN/red privada | NLB interno + Traefik | Load Balancer interno + Traefik |
| TimescaleDB cloud | PostgreSQL administrado **compatible con TimescaleDB** y endpoint privado, externo al chart | Mismo requisito de compatibilidad y alcance |
| Disco del laboratorio | EBS gp3 cifrado ([`storage.yaml`](aws/storage.yaml)) | Azure Disk CSI `managed-csi-premium` |
| Archivo y respaldo | S3 versionado | Azure Blob con versionado |

Revisar CIDR para evitar solapamiento con la mina, DNS, certificados, cuotas vCPU, zonas disponibles y versiones admitidas antes de aprovisionar. AWS usa los CIDR autorizados en su perfil; AKS usa un plano de control privado y acceso por VNet/VPN. El acceso al balanceador de aplicaciones requiere red privada.

### AWS EKS

1. Copiar `aws/cluster.yaml`; sustituir el CIDR de ejemplo y ajustar región, zonas, nombre y versión con `aws eks describe-cluster-versions`. Ejecutar `eksctl create cluster -f <archivo-ajustado>`. Usar esta ruta **o** el stack `40-eks` del diseño anterior, no ambos para el mismo clúster.
2. Instalar el [AWS Load Balancer Controller](https://docs.aws.amazon.com/eks/latest/userguide/lbc-helm.html) con su propio rol. Proporcionar región y `vpcId` al instalarlo: los pods no usan IMDS de los nodos. Metrics Server y EBS CSI están declarados en el archivo de EKS.
3. Instalar Cluster Autoscaler con el ServiceAccount OIDC del archivo. Elegir `AUTOSCALER_TAG` con la misma versión menor que Kubernetes. Verificar en los ASG los tags `k8s.io/cluster-autoscaler/enabled` y `k8s.io/cluster-autoscaler/$CLUSTER_NAME`.

   ```bash
   helm repo add autoscaler https://kubernetes.github.io/autoscaler
   helm upgrade --install cluster-autoscaler autoscaler/cluster-autoscaler -n kube-system \
     --set "autoDiscovery.clusterName=$CLUSTER_NAME" --set "awsRegion=$AWS_REGION" \
     --set rbac.serviceAccount.create=false --set rbac.serviceAccount.name=cluster-autoscaler \
     --set "image.tag=$AUTOSCALER_TAG"
   ```

4. Crear en ECR los repositorios `minesafe-api`, `minesafe-web` y `minesafe-models`. Autenticar Docker:
   `aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$REGISTRY"`.
   Aplicar `aws/storage.yaml` si se usará la BD incluida.

### Azure AKS

Seguir el [procedimiento de AKS privado](azure/DESPLIEGUE.md): VNet/subred e identidad previas, rangos explícitos para nodos/pods/servicios, `provision.sh`, acceso por Entra, ACR, Traefik interno y validación desde la mina. Revisar la compatibilidad funcional de la BD; Flexible Server ofrece la edición Apache-2 y no reemplaza directamente el esquema actual con políticas de TimescaleDB.

## Comprobación previa y prueba local

Antes de instalar en un clúster real, crear namespace y Secrets y ejecutar el preflight. No imprime valores secretos; comprueba herramientas, acceso, IngressClass, TLS, StorageClass y métricas:

```bash
NAMESPACE=minesafe MODE=cloud PROVIDER=aws INGRESS_ENABLED=true \
DATABASE_EMBEDDED=false REQUIRE_METRICS=true \
bash minesafe-infra/k8s/preflight.sh
```

Con la base incluida añadir `DATABASE_EMBEDDED=true STORAGE_CLASS=<clase>`. En Edge añadir `MODE=edge MQTT_EMBEDDED=true`; si además replica a cloud, `SYNC_ENABLED=true`. El preflight no sustituye la comprobación de la extensión TimescaleDB ni el ensayo de backup/restore en el proveedor.

Para reproducir el recorrido funcional sin cuentas cloud, con Docker, kind, kubectl y helm (Git Bash/WSL en Windows):

```bash
MODE=cloud bash minesafe-infra/k8s/smoke-kind.sh
MODE=edge bash minesafe-infra/k8s/smoke-kind.sh
PROFILE=azure MODE=cloud KEEP=1 bash minesafe-infra/k8s/smoke-kind.sh
```

El script construye API, Angular y modelos, crea un clúster kind aislado, instala el chart, espera los pods, ejecuta `helm test` y elimina el clúster. `KEEP=1` lo conserva e imprime el kubeconfig y los `port-forward`. No sustituye las pruebas de carga, HA, WAN ni de la base administrada.

## Publicar y desplegar

Desde la raíz del repositorio, con Docker Buildx y acceso al registro:

```bash
export REGISTRY=<registro-sin-barra-final> IMAGE_TAG=<sha-o-version-inmutable>
bash minesafe-infra/k8s/build-images.sh
```

El bundle `models.joblib` se publica separado de la API. Si no existe, entrenarlo según el [manual del backend](../../servicios/minesafe-backend/README.md) o usar `BUILD_MODELS=0` y desactivar `workloads.analytics.enabled`. Evitar reutilizar tags de versiones.

```bash
export PROVIDER=aws  # o azure
helm repo add traefik https://traefik.github.io/charts
helm upgrade --install traefik traefik/traefik --version 43.1.0 -n ingress-system --create-namespace \
  -f "minesafe-infra/k8s/$PROVIDER/traefik.yaml"
kubectl -n ingress-system get svc traefik
```

- Configurar el DNS privado del tablero y el `Secret/minesafe-tls` con su certificado y clave. Debe ser confiable para los navegadores y para el Edge. El balanceador privado no reemplaza el control de acceso por VPN o firewall.
- Crear el namespace `minesafe` y los Secrets antes del chart. `minesafe-db` necesita `dsn` (URI PostgreSQL privada con `sslmode=verify-full`); `minesafe-sync` necesita `key` (secreto aleatorio de al menos 32 caracteres, igual en Edge). Mantenerlos fuera de git, idealmente sincronizados desde Secrets Manager/Key Vault. Usar `database.caSecret` con `ca.crt` si el proveedor entrega una CA específica, o el almacén del sistema indicado por el DSN.
- Para una BD externa nueva, verificar `SELECT extversion FROM pg_extension WHERE extname='timescaledb'`. El DBA puede ejecutar `servicios/minesafe-engine/db/init.sql`; `--set database.bootstrapExternal=true` permite ejecutar el bootstrap en la **primera instalación** si la cuenta tiene permisos. No usar una instancia de RDS/Azure Flexible Server sin comprobar compatibilidad con la extensión.
- Laboratorio: `--set database.embedded.enabled=true --set-file database.embedded.initSql=servicios/minesafe-engine/db/init.sql`, sin bootstrap externo. `minesafe-db` necesita además `password` y el host del DSN es `minesafe-database`. El PVC de este laboratorio tiene una sola réplica de BD.

```bash
export MINESAFE_HOST=<host-privado>
helm upgrade --install minesafe minesafe-infra/k8s/chart -n minesafe \
  -f "minesafe-infra/k8s/values/$PROVIDER.yaml" \
  --set-string "ingress.host=$MINESAFE_HOST" \
  --set-string "images.web=$REGISTRY/minesafe-web:$IMAGE_TAG" \
  --set-string "images.api=$REGISTRY/minesafe-api:$IMAGE_TAG" \
  --set-string "images.models=$REGISTRY/minesafe-models:$IMAGE_TAG" \
  --wait --timeout 10m

kubectl -n minesafe exec -it deploy/minesafe-dashboard -- \
  python -m minesafe_api.manage_accounts administrador --role Administrador

helm test minesafe -n minesafe
```

Verificar zonas de los pods, `kubectl get hpa` con métricas, `/api/health`, login, SSE, WebSocket y la llegada de un lote a `/api/sync`. Las sondas y `/metrics` quedan dentro del clúster. Las [reglas Prometheus opcionales](monitoring/prometheus-rules.yaml) necesitan Prometheus Operator y descubrimiento de `/metrics`.

### Edge local

Instalar en K3s/Kubernetes del sitio con `-f minesafe-infra/k8s/values/edge.yaml`; definir el DNS del sitio, un certificado y Secrets separados. Crear el primer administrador en `deploy/minesafe-edge`. El broker incluido es `minesafe-mqtt`: requiere `Secret/minesafe-broker` con `mosquitto.conf` y los archivos allí referidos. `minesafe-mqtt-client` contiene `username` y `password`. Ejemplo de laboratorio aislado:

```conf
listener 1883
allow_anonymous false
password_file /mqtt-config/passwords
persistence true
persistence_location /mosquitto/data/
autosave_interval 30
```

En campo usar TLS y ACL por gateway. Se puede usar un broker externo con `--set mqtt.embedded.enabled=false --set-string mqtt.host=<dns-broker> --set mqtt.port=8883 --set-string mqtt.caSecret=<secret-ca>` (contiene `ca.crt`). Si se usa el broker incluido, acceder mediante un endpoint de la LAN IoT; `ClusterIP` no es un endpoint para equipos de campo. No exponer MQTT por el Ingress HTTP.

Activar la réplica con `--set-string sync.cloudUrl=https://<dns-cloud>` y `Secret/minesafe-sync`; sin URL el Edge funciona de forma autónoma. Si se utiliza una CA privada en la entrada cloud, indicar `sync.caSecret` con su `ca.crt` y confiar en ella también desde los clientes autorizados. Ensayar que un SOS se publica localmente cortando la WAN, verificar el incremento de la cola y observar la confirmación remota al recuperar la red.

Ver [tamaños de VM, políticas de escalado y RTO/RPO](OPERACION.md).

## Validación local registrada

El 9 de diciembre de 2026 se instaló el perfil cloud en un clúster kind aislado con Kubernetes v1.34.0 y Helm 3.19.0: base TimescaleDB incluida, `sync`, dos réplicas de `dashboard`, `analytics`, `web` y el bundle de modelos. `helm test` terminó en `Succeeded`; el Ingress sirvió Angular, autenticación de mismo origen y `/api/state`; `/api/sync` llegó al receptor y confirmó un lote; una orden operativa en cloud respondió **403** y la inferencia compartida figuraba disponible.

En otro clúster kind se instaló el perfil **Edge** con TimescaleDB, Mosquitto y los modelos incluidos. Un mensaje publicado en `shp/mina/sensor/EDGE-SMOKE-01` se persistió y apareció en `/api/telemetry` con medidas válidas; el estado mostró MQTT conectado, modo operativo y ML disponible, y un cambio de umbral desde el Edge respondió **200**. `preflight.sh` verificó los prerrequisitos de ese despliegue y `helm test` terminó en `Succeeded`.

También pasaron el esquema oficial de `eksctl`, `helm lint --strict` de AWS, Azure y Edge, 17 pruebas del backend y 9 pruebas de Angular. Esta evidencia demuestra el empaquetado y el recorrido funcional en un solo nodo; **no acredita** capacidad sostenida, alta disponibilidad multi-zona, RTO/RPO de campo ni el despliegue en cuentas reales de AWS o Azure. Los clústeres temporales se eliminaron después de las pruebas y no se aprovisionaron recursos facturables.
