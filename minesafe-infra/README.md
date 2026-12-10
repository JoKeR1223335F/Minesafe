# minesafe-infra

**Ruta Kubernetes:** [EKS, AKS y Edge](k8s/README.md). Ver también [tamaños de VM, escalado y RTO/RPO](k8s/OPERACION.md).

Diseño AWS de MineSafe Cloud con Terraform, por capas (un estado por capa).
La [matriz de alineamiento](../comun/09_alineamiento_propuesta.md) separa esta
arquitectura TO-BE del piloto ejecutable. Estos stacks no constituyen un
despliegue ni una prueba de RPO/RTO.

```
Internet -> WAF -> ALB ------------------> nodos EKS (shp-web, NodePort 30080)
Internet -> WAF -> API Gateway -> VPC Link -> NLB -> nodos EKS (shp-api, NodePort 30081)
Edge (Mosquitto) -> IoT Core -> reglas -> Kinesis (telemetria / alertas) -> consumidores en EKS
EKS -> PostgreSQL/TimescaleDB | Redis (caché opcional) | EFS (modelos) | S3 (archivo) | CloudWatch
```

| Stack | Crea |
|---|---|
| bootstrap | Bucket S3 con el estado de Terraform |
| 10-network | VPC, subredes publica/app/datos, NAT, endpoint S3 |
| 20-storage | S3 (Hot/Cool/Archive), EFS |
| 30-data | ElastiCache Redis. TimescaleDB se conecta mediante DSN a una instancia compatible externa a este stack. |
| 40-eks | EKS, nodos, add-ons EBS/EFS CSI |
| 50-iot | IoT Core, reglas, Kinesis, certificado del edge |
| 60-edge | ALB, NLB, API Gateway, WAF |
| 70-observability | Logs, alarmas, dashboard |

## Uso (desde la carpeta minesafe-infra)

Para el piloto local, construir desde la raíz:

```text
docker build -f servicios/minesafe-backend/Dockerfile -t minesafe-api:local .
```

`k8s/20-api-piloto.yaml` contiene el Deployment y Service de una réplica.
Requiere cargar la imagen en el clúster o configurar la referencia de registro
y provisionar `Secret/minesafe-api-config` con el DSN de TimescaleDB y la
configuración del broker (o de réplica HTTPS). El modelo entrenado se monta
por separado. Para producción, validar la extensión TimescaleDB en el servicio
administrado elegido y dimensionar según **126 msg/s** base, **315 msg/s** pico
y 50–80 usuarios. Las cifras de producción no son los recursos del manifiesto local.

La ruta de integración del piloto es HTTP con un búfer transaccional Edge.
La ruta IoT Core/Kinesis del diagrama requiere consumidores y gestión de
certificados de campo antes de utilizarla. El stream de alertas tiene 72 h de
retención y se particiona por ID de alerta; S3 gestiona la clase de objetos
exportados, independiente de los 12 meses de consulta en TimescaleDB.

### Terraform para el entorno AWS propuesto

```
cd bootstrap && terraform init && terraform apply && cd ..
./scripts/tf.sh 10-network plan
./scripts/tf.sh 10-network apply
```
Repite con 20-storage, 30-data, 40-eks, 50-iot, 60-edge y 70-observability, en ese orden.

## Destruir (orden inverso, para dejar de pagar)

70-observability, 60-edge, 50-iot, 40-eks, 30-data, 20-storage, 10-network:
`./scripts/tf.sh <stack> destroy`

Lo mas caro por hora: EKS, nodos, NAT Gateway, ElastiCache y los balanceadores.
El bucket de datos (20-storage) puede requerir vaciarse antes de destruirse.

## Notas de seguridad

- Restringe `api_allowed_cidrs` (stack 40-eks) a tu IP publica.
- La llave privada del certificado IoT queda en el estado remoto cifrado. Nunca la subas a git.
- El ALB escucha solo en HTTP 80. Para HTTPS agrega un certificado de ACM y un listener 443.
- Los umbrales y datos de salud/ubicacion de trabajadores: anonimiza antes de enviarlos a la nube.
