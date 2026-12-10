# Azure AKS: red interna y puesta en marcha de MineSafe

El **Edge en la mina** recibe MQTT y ejecuta las reglas, las alertas y el SOS. **AKS** recibe lotes HTTPS y ofrece consulta y analítica. El Ingress interno de AKS y la API privada de administración de Kubernetes tienen IP/DNS y permisos diferentes. El navegador nunca necesita acceder a la API de Kubernetes.

## 1. Direccionamiento y rutas

Ejemplo para discutir con TI/OT. Sustituir todos los rangos por asignaciones aprobadas sin solapamiento con la mina, otras VNets emparejadas, VPN, redes de pods y servicios.

```text
MINA                                     AZURE — VNet privada
Sensores → gateway → MQTT → Edge
                             ├─ Tablero local (NOC)
                             └─ Cola → VPN → LB interno:443 → Traefik
                                                              ├─ /           → Web Angular
                                                              ├─ /api        → Dashboard ──┐
                                                              └─ /api/sync   → Receptor  ──┼→ TimescaleDB
                                                                               Analítica ──┘
Administrador → VPN/red privada → API de Kubernetes (FQDN distinto al de Traefik)
```

| Segmento | Ejemplo | Alcance |
|---|---|---|
| VLAN IoT y VLAN Edge/NOC de la mina | Redes existentes, separadas por firewall | Sensores → gateway → broker Edge; operadores → tablero Edge. Ni MQTT ni PostgreSQL de la mina se anuncian como servicios de Azure. |
| Hub Azure | `10.239.0.0/16`; `GatewaySubnet` `10.239.0.0/27` | VPN IPsec sitio a sitio, resolver DNS y perímetro según diseño corporativo. Se puede usar un hub existente. |
| VNet spoke de AKS | `10.240.0.0/16` | Peering con el hub, tránsito del gateway cuando aplique y rutas de ida y retorno. |
| Subred de nodos/entrada | `10.240.10.0/24`; ejemplo de IP privada del LB: `10.240.10.50` | Pools sistema/app/analítica y por defecto el frontend del LB interno. Si se usa una subred de entrada distinta, debe estar en la misma VNet y la identidad debe poder administrarla. |
| Subred de datos | `10.240.20.0/24` | BD externa privada compatible. Dimensionar/rediseñar según el servicio de datos; no exponer 5432 públicamente. |
| Pods Azure CNI Overlay | `10.244.0.0/16` | IP por pod; no anunciar este rango a la mina. Fuera del clúster las conexiones originadas por los pods suelen verse con IP de nodo por SNAT, salvo transformaciones de la ruta. |
| Servicios Kubernetes y CoreDNS | `10.250.0.0/16`; `10.250.0.10` | IP virtual `ClusterIP` y resolución `.svc.cluster.local`. Ni las IP de pods ni los `ClusterIP` son endpoints accesibles desde la mina. |

| Flujo | Destino y puerto | Qué comprobar |
|---|---|---|
| Gateway IoT → Edge | Broker local, TCP 8883 para MQTT/TLS | ACL por gateway, certificado y persistencia. TCP 1883 solo en laboratorio aislado. |
| NOC → Edge | HTTPS 443 al DNS local | Sin WAN, funciona mientras el Edge, la LAN y sus dependencias locales estén sanos. |
| Edge → Azure | HTTPS 443, `https://<dns-privado>/api/sync` | DNS y ruta por VPN, TLS/SNI, clave compartida, cola y confirmación. Azure no necesita abrir sesiones hacia el broker de la mina. |
| Supervisión → Azure | HTTPS 443 al mismo host, paths `/` y `/api` | LB interno → Traefik TLS → Angular o dashboard. `/api/sync` llega solo al receptor por coincidencia exacta y prioridad. |
| Administración → plano de control | HTTPS 443 al FQDN privado de AKS | Estación en la VNet o conectada por VPN/peering y DNS privado, identidad Entra y RBAC. Este FQDN no es el del tablero. |
| Traefik → servicios internos | Web `8080`; dashboard/sync `8000` | DNS y EndpointSlices de cada `Service`; no publicar esos puertos fuera del clúster. |
| Dashboard, sync y analytics → BD | TCP 5432 al FQDN privado | Permitir desde los orígenes efectivos de AKS; `sslmode=verify-full` con CA confiable para una BD externa. |
| Nodos → registros y dependencias AKS | HTTPS 443 más las salidas oficiales que exija AKS | En el ejemplo, `outboundType=loadBalancer` puede crear una IP pública **de salida**. Para salida por firewall corporativo, configurar primero UDR, DNS y NAT/salida y luego usar `OUTBOUND_TYPE=userDefinedRouting`. |

Crear un registro **A** del DNS del tablero hacia la IP privada de Traefik, o sobre un IP estático aprobado usando `service.beta.kubernetes.io/azure-load-balancer-ipv4`. En DNS corporativo reenviar las zonas privadas requeridas a Azure DNS Private Resolver (o mecanismo aprobado); probar desde la mina, no solo desde el clúster. AKS crea una zona privada administrada para su propia API. No confundir esa zona con el DNS de la aplicación ni con el de PostgreSQL. Conservar permiso para la sonda de salud del Load Balancer en el NSG. La red privada, la segmentación y los permisos no aparecen automáticamente por instalar el chart: NSG, VPN, DNS, rutas y políticas de red deben aplicarse y comprobarse en el entorno real.

## 2. Aprovisionar AKS privado y ACR

Herramientas: [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli-windows), [`kubelogin`](https://learn.microsoft.com/azure/aks/kubelogin-authentication), Docker con Buildx, Helm 3 y `kubectl` compatible con la versión del clúster. Ejecutar los bloques Bash desde Git Bash/WSL en Windows. Si se usa la CLI portátil en Git Bash y el archivo en `PATH` es `az.cmd`, usar `az.cmd` en los comandos interactivos (o definir `az() { command az.cmd "$@"; }`); `provision.sh` reconoce ambos nombres.

1. Iniciar sesión con `az login` y comprobar `az account list -o table`. Confirmar suscripción, costos y permisos para crear AKS/ACR y asignar el acceso de extracción del registro. Reservar cuota para siete nodos iniciales: 32 vCPU, más holgura para escalado; `az aks get-versions`, `az vm list-skus` y `az vm list-usage` permiten verificar región, versión, zonas, SKU y cuota. Brasil Sur es un ejemplo de región.
2. Preparar VNet, subred, peering/VPN, DNS y salida. Crear una identidad administrada asignada por el usuario y concederle **Network Contributor** sobre la VNet dedicada (o granularidad aprobada que incluya acciones sobre la subred y el LB). La cuenta que crea el clúster debe poder asignar esa identidad y el rol `AcrPull` al kubelet; esperar propagación de roles. El script usa ACR Standard con el modelo de permisos de registro RBAC; para ACR con ABAC se necesita la asignación de roles de repositorio por separado. El registro Standard del ejemplo tiene autenticación Entra y puede usar el endpoint público de **ACR**, sin exponer el plano de control ni el tablero. Para Private Link en ACR, preparar ACR Premium, endpoint, DNS y una estación de publicación con ruta privada.
3. Definir los valores del entorno y ejecutar [`provision.sh`](provision.sh). El script **crea recursos facturables**; funciona sobre una subred e identidad ya preparadas y deja `kubeconfig` dedicado. No aprovisiona VPN, DNS del tablero, BD ni Key Vault. Si un paso falla, inspeccionar los recursos que ya quedaron creados y resolver la causa antes de relanzar.

```bash
export AZURE_SUBSCRIPTION='<id-suscripcion>' RESOURCE_GROUP='<rg-aks>' LOCATION=brazilsouth
export CLUSTER_NAME=minesafe-aks ACR_NAME='<nombre-global-acr>' K8S_VERSION='<version-disponible>'
export AAD_ADMIN_GROUP_ID='<object-id-grupo-entra>'
export AKS_SUBNET_ID='<resource-id-subred-nodos>' AKS_IDENTITY_ID='<resource-id-identidad>'
export POD_CIDR='10.244.0.0/16' SERVICE_CIDR='10.250.0.0/16' DNS_SERVICE_IP='10.250.0.10'
export AKS_KUBECONFIG="$HOME/.kube/minesafe-aks.yaml"
mkdir -p "$HOME/.kube"
bash minesafe-infra/k8s/azure/provision.sh
export KUBECONFIG="$AKS_KUBECONFIG"
kubelogin convert-kubeconfig -l azurecli
kubectl get nodes -L minesafe.io/pool,topology.kubernetes.io/zone
kubectl top nodes
```

La creación en Azure puede finalizar incluso si no hay ruta al endpoint privado desde la estación. Antes de Helm, resolver el `privateFqdn` (visible con `az aks show`) y verificar `kubectl get nodes` desde la red autorizada. El grupo Entra de administración **de infraestructura** no equivale a una cuenta **de la aplicación MineSafe**.

## 3. Publicar imágenes, instalar Traefik y cargar la BD

```bash
export REGISTRY="$(az acr show --subscription "$AZURE_SUBSCRIPTION" -g "$RESOURCE_GROUP" \
  -n "$ACR_NAME" --query loginServer -o tsv)"
az acr login --subscription "$AZURE_SUBSCRIPTION" -n "$ACR_NAME"
export IMAGE_TAG='<version-inmutable>'
bash minesafe-infra/k8s/build-images.sh

helm repo add traefik https://traefik.github.io/charts
helm upgrade --install traefik traefik/traefik --version 43.1.0 \
  -n ingress-system --create-namespace -f minesafe-infra/k8s/azure/traefik.yaml --wait --timeout 10m
kubectl -n ingress-system get svc traefik
kubectl create namespace minesafe
```

Registrar la IP privada asignada al Service y emitir TLS para el nombre privado del tablero. Preparar `minesafe-tls` (`tls.crt`/`tls.key`), `minesafe-sync` (`key`, aleatoria de al menos 32 caracteres, misma en Edge) y `minesafe-db` (`dsn`). Usar Key Vault o archivos de aprovisionamiento protegidos, sin dejar valores en git ni en la línea de comandos. Para la CA del servidor PostgreSQL usar `database.caSecret` si corresponde. Ver [creación de Secrets y cuentas](../README.md#publicar-y-desplegar).

| Ruta de BD | Uso |
|---|---|
| **Evaluación en AKS** | Base embebida del chart: iniciar con un PVC de Azure Disk `managed-csi-premium`, `password` adicional en `minesafe-db` y DSN hacia `minesafe-database:5432` en el namespace. Pasar `--set database.embedded.enabled=true --set-file database.embedded.initSql=servicios/minesafe-engine/db/init.sql` y usar `DATABASE_EMBEDDED=true STORAGE_CLASS=managed-csi-premium` en preflight. Es un primario único, sin respaldo/HA automáticos. |
| **Operación** | TimescaleDB privado con edición compatible, gestionado o autogestionado en VM, con HA/PITR, pruebas de restore y DBA. Validar el `init.sql` completo, incluida compresión/retención, en una base descartable. Inicializar con el DBA o con el bootstrap explícito del chart si el usuario dispone de permisos. |

**Compatibilidad importante:** [Microsoft documenta TimescaleDB Apache-2 en Flexible Server](https://learn.microsoft.com/azure/postgresql/migrate/migration-service/concepts-migration-extensions#timescaledb-migration). Que `pg_extension` muestre `timescaledb` **no basta**: `init.sql` del proyecto requiere `timescaledb.compress`, `add_compression_policy` y `add_retention_policy`. Flexible Server no es un reemplazo directo del esquema actual con todas esas políticas; si se elige, adaptar y validar el esquema/retención por separado antes de usarlo. El laboratorio utiliza la imagen de TimescaleDB compatible del repositorio.

```bash
export MINESAFE_HOST='<dns-privado-del-tablero>'
MODE=cloud PROVIDER=azure NAMESPACE=minesafe bash minesafe-infra/k8s/preflight.sh
helm upgrade --install minesafe minesafe-infra/k8s/chart -n minesafe \
  -f minesafe-infra/k8s/values/azure.yaml \
  --set-string "ingress.host=$MINESAFE_HOST" \
  --set-string "images.web=$REGISTRY/minesafe-web:$IMAGE_TAG" \
  --set-string "images.api=$REGISTRY/minesafe-api:$IMAGE_TAG" \
  --set-string "images.models=$REGISTRY/minesafe-models:$IMAGE_TAG" \
  --wait --timeout 10m
kubectl -n minesafe exec -it deploy/minesafe-dashboard -- \
  python -m minesafe_api.manage_accounts administrador --role Administrador
helm test minesafe -n minesafe
```

### Perfil de evaluación en AKS de un nodo

Con una cuota inferior a los 32 vCPU del piloto multi-pool, se admite evaluar con **AKS Free**, un nodo x86-64 de 4 vCPU y 16 GiB, y ACR Basic. Usar `values/azure-pilot.yaml` **en lugar de** `values/azure.yaml`; el perfil instala una réplica por rol, sin HPA ni selectores de pool, con TimescaleDB embebido en un PVC de 32 GiB de Azure Disk. Conservar `--set-file database.embedded.initSql=servicios/minesafe-engine/db/init.sql`, las tres imágenes, los Secrets y el DNS/TLS privado. Para Traefik, añadir `--set deployment.replicas=1 --set nodeSelector=null` al comando anterior y mantener el Load Balancer interno. En este perfil ejecutar el preflight con `DATABASE_EMBEDDED=true STORAGE_CLASS=managed-csi REQUIRE_METRICS=false`.

La API de un clúster privado puede administrarse desde la red autorizada. Para una instalación pequeña, [AKS Run Command](https://learn.microsoft.com/azure/aks/access-private-cluster) permite ejecutar Helm y kubectl desde Azure CLI adjuntando el chart y sus valores. Con Azure RBAC se verifica tanto el permiso ARM para invocar el comando como la autorización del operador dentro de Kubernetes. La instalación del chart requiere permisos sobre recursos como namespaces y `PriorityClass`; asignar el rol `Azure Kubernetes Service RBAC Cluster Admin` al operador autorizado con alcance del clúster de evaluación, si no lo tiene. Run Command no conecta por sí solo el Edge ni el navegador al Ingress privado. El nodo, ACR, los discos y la red consumen recursos facturables aunque el plano de control sea Free. Un solo nodo tampoco permite validar HA ni garantizar capacidad de operación.

Como referencia, la [tarifa minorista de Azure](https://prices.azure.com/api/retail/prices) para `Standard_D4s_v4` Linux en Brasil Sur fue **USD 0,306/h** en la consulta del 9 de diciembre de 2026: aproximadamente USD 7,34 por 24 horas solo para la VM. Verificar el consumo efectivo y los créditos de Azure for Students en Cost Management.

Para reproducir este perfil en un grupo **ya creado y vacío**, con región, SKU y versión comprobados, y sin solapamientos entre rangos:

```bash
az acr create -g "$RESOURCE_GROUP" -n "$ACR_NAME" -l "$LOCATION" \
  --sku Basic --admin-enabled false --role-assignment-mode rbac
az aks create -g "$RESOURCE_GROUP" -n "$CLUSTER_NAME" -l "$LOCATION" \
  --tier free --kubernetes-version "$K8S_VERSION" --node-count 1 --nodepool-name system \
  --node-vm-size "$PILOT_VM_SIZE" --os-sku AzureLinux --node-osdisk-size 64 --max-pods 40 \
  --network-plugin azure --network-plugin-mode overlay --network-dataplane cilium \
  --pod-cidr "$POD_CIDR" --service-cidr "$SERVICE_CIDR" --dns-service-ip "$DNS_SERVICE_IP" \
  --enable-managed-identity --enable-aad --enable-azure-rbac --disable-local-accounts \
  --enable-private-cluster --disable-public-fqdn --attach-acr "$ACR_NAME"
```

## 4. Aceptación de extremo a extremo

1. Verificar `kubectl -n minesafe get pods,svc,ingress,endpointslices,pvc,hpa`. Confirmar IP privada de Traefik, endpoints sanos, HPA con métricas y pods de consulta distribuidos. El test Helm valida rutas internas, no sustituye la prueba por VPN.
2. Desde una red autorizada verificar resolución privada, certificado y `https://<dns-privado>/`; iniciar sesión, consultar `/api/state` y verificar el stream SSE. Un `POST` a `/api/sync` sin autorización y con JSON válido debe llegar al receptor y responder **401**; no debe devolver el 404 del tablero.
3. Desde el Edge configurar `sync.cloudUrl` y su CA de confianza. Publicar una muestra de prueba, revisar confirmación de lote y comprobar que aparece una sola vez en la vista cloud. Intentar una acción operativa con usuario autorizado en la réplica: **403**. Comprobar que el Edge conserva las alertas al simular un corte WAN en un entorno aislado.
4. Medir carga real, frescura, recuperación y restauración antes de habilitar operación. Referencias: [AKS privado](https://learn.microsoft.com/azure/aks/private-clusters), [Azure CNI Overlay](https://learn.microsoft.com/azure/aks/azure-cni-overlay), [LB interno](https://learn.microsoft.com/azure/aks/internal-lb), [red privada de PostgreSQL](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-networking-private).

## 5. Alternativa local equivalente para validar el chart

```bash
PROFILE=azure MODE=cloud KEEP=1 bash minesafe-infra/k8s/smoke-kind.sh
```

El ensayo usa kind, un nodo y almacén `standard`; aplica `values/azure.yaml`, Traefik y TLS de laboratorio, con HPA apagado y sin VIP de Azure. Comprueba los tres destinos del Ingress además de los `Service` internos. El script imprime la ruta del `kubeconfig`, el certificado local y el port-forward hacia Traefik en 18443. Con `KEEP=1` se puede abrir `https://minesafe-azure.localhost:18443/inicio` desde el mismo equipo, con el port-forward activo y el certificado de laboratorio verificado. Si no se especifica `KEEP=1`, kind se elimina al finalizar.

**Evidencia del 9 de diciembre de 2026:** un clúster kind v1.34.0 ejecutó las siete réplicas de aplicación/BD del laboratorio (dos web, dos dashboard, un receptor, un pod de analítica y una BD) más Traefik. Pasaron el preflight y `helm test`. Por el Ingress HTTPS se comprobó Angular, login de mismo origen, cookie `Secure`, SSE, una confirmación de lote sin duplicado ante reenvío y bloqueo `403` de una acción operativa.

**Prueba híbrida local:** con el canal de réplica interrumpido, un Edge conectado al broker MQTT y a TimescaleDB emitió CO crítico y SOS por API y MQTT y conservó tres elementos en cola en ese instante. Al restablecer el canal, se vació la cola: kind recibió 33 lecturas únicas, dos alertas y el incidente; la réplica rechazó la orden operativa (`403`). La analítica produjo tres pronósticos (CO, H₂S y O₂) a partir de 32 minutos de datos simulados. Este ensayo no valida VPN, Azure Load Balancer, Cilium, Azure Disk CSI ni alta disponibilidad de AKS.

## 6. Piloto en Azure for Students

El 9 de diciembre de 2026 se creó `minesafe-aks-pilot` en `minesafe-aks-pilot-rg` (Brasil Sur), con API privada, AKS Free 1.36.6 y un nodo `Standard_D4s_v4`. El registro `minesafepilot739daf.azurecr.io` recibió las imágenes de web, backend y modelos con la etiqueta `pilot-20261209`; el kubelet tiene `AcrPull`. El grupo `minesafe-aks-pilot-nodes-rg` contiene la infraestructura administrada por AKS.

`minesafe` contiene Angular, la API de consulta, el receptor de sincronización, la analítica y TimescaleDB. La base utiliza `data-minesafe-database-0` de 32 GiB con `managed-csi`. Traefik está en `ingress-system` y sirve `https://minesafe-aks-pilot.internal` mediante TLS del piloto. El usuario de aplicación `piloto` es independiente del rol Azure RBAC. En la estación de validación se guardaron la credencial y la clave de sincronización cifradas para el usuario de Windows en `%LOCALAPPDATA%\MineSafe\AKS-Pilot`, junto con la CA pública del piloto.

**Aceptación en AKS real:** los cinco pods de MineSafe y Traefik quedaron listos, el PVC quedó vinculado y `helm test` pasó. Desde AKS se verificó DNS privado a `10.224.0.6`, TLS con la CA del piloto, Angular y el mapa, login, cookie `Secure`, SSE, rechazo `401` sin clave de réplica y rechazo `403` de órdenes operativas.

**Edge local → AKS:** se interrumpió el canal HTTPS del Edge de laboratorio. El Edge mantuvo el procesamiento y emitió las alertas de CO crítico y SOS por API y MQTT. Al reconectar, AKS confirmó 33 lecturas únicas, las dos alertas y el incidente; la cola del Edge quedó en cero. La analítica de AKS generó pronósticos de CO, H₂S y O₂ sobre 32 muestras consecutivas de un sensor simulado, una por minuto. Una segunda tanda replicó las 24 ubicaciones virtuales de Proteus. Para esta prueba externa se usó un acceso TLS temporal restringido a la IP de la estación; se eliminó al terminar y Traefik quedó en el balanceador interno.

La operación continua requiere la ruta privada, resolución DNS y confianza de CA desde la red autorizada del Edge. El piloto de un nodo no acredita VPN de la mina, HA, carga sostenida ni restauración en campo.

**Ejecución desde Proteus VSM (10 de diciembre de 2026):** el [circuito del banco](../../../Proteus/Practico/Detector-Gases-MQTT/README.md#ejecución-del-circuito-conectado-a-minesafe) publicó por MQTT desde los Arduinos virtuales. Se cotejaron tres lecturas nuevas de `GAS-DETECTOR-001`, origen `PROTEUS`, en Edge y AKS por `message_id` y contenido. El receptor quedó de nuevo detrás del balanceador interno una vez concluida la prueba.

**Flota y reportes por zona:** Helm desplegó la revisión 4 con la navegación por zona, el filtro de situaciones y la captura de estado. En una transferencia de aceptación por el Ingress privado se confirmaron 404 eventos de la sesión VSM, con 24 ubicaciones y nueve pronósticos calculados sobre tres sensores fijos. La transferencia conserva los tiempos del Edge; cuando dejan de llegar muestras, el pronóstico deja de ser vigente y las situaciones cerradas permanecen en la vista **Todos**. El arranque portátil y la prueba de navegador se documentan en [requisitos y arranque](../../../comun/REQUISITOS_Y_ARRANQUE.md).

**Evolución de K-means:** la revisión 5 (`continuidad-kmeans-20261210`) pasó `helm test` y conservó la entrada privada. Se verificaron el acceso protegido a `/api/ai/profile-history` y cinco evaluaciones históricas de los tres sensores fijos VSM. La validación de lecturas e inferencia continuas se realizó en Edge; el enlace permanente de sincronización con AKS sigue sujeto a la ruta privada, DNS y CA ya descritos.
