# minesafe-infra

Infraestructura AWS de MineSafe Cloud con Terraform, por capas (un estado por capa).

```
Internet -> WAF -> ALB ------------------> nodos EKS (shp-web, NodePort 30080)
Internet -> WAF -> API Gateway -> VPC Link -> NLB -> nodos EKS (shp-api, NodePort 30081)
Edge (Mosquitto) -> IoT Core -> reglas -> Kinesis (telemetria / alertas) -> consumidores en EKS
EKS -> Redis (datos) | EFS (modelos) | EBS (TimescaleDB) | S3 (data lake) | CloudWatch
```

| Stack | Crea |
|---|---|
| bootstrap | Bucket S3 con el estado de Terraform |
| 10-network | VPC, subredes publica/app/datos, NAT, endpoint S3 |
| 20-storage | S3 (Hot/Cool/Archive), EFS |
| 30-data | ElastiCache Redis |
| 40-eks | EKS, nodos, add-ons EBS/EFS CSI |
| 50-iot | IoT Core, reglas, Kinesis, certificado del edge |
| 60-edge | ALB, NLB, API Gateway, WAF |
| 70-observability | Logs, alarmas, dashboard |

## Uso (desde la carpeta minesafe-infra)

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
