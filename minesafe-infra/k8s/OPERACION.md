# Dimensionamiento, escalado y continuidad de MineSafe

**Punto de partida para ensayos**, no capacidad certificada. La propuesta usa **126 msg/s** base, **315 msg/s** en pico y **50–80** conexiones del tablero (hasta 130–160 proyectadas). El piloto anterior persistió las ráfagas de diez segundos en **17,9 s** (1.268 muestras base) y **37,2 s** (3.120 de pico). El clúster no convierte por sí solo al escritor actual en un pipeline que sostenga esas tasas.

## VMs y almacenamiento inicial

| Pool | AWS EC2 | Azure VM | vCPU / RAM por nodo | Nodos | Uso |
|---|---|---|---:|---:|---|
| Sistema | `m7i.xlarge` | `Standard_D4ds_v5` | 4 / 16 GiB | 3–4 | DNS, red y controladores; 80 GiB para SO |
| Aplicación | `m7i.xlarge` | `Standard_D4ds_v5` | 4 / 16 GiB | 3–9 | Traefik, Angular, API de lectura y receptor; 80 GiB para SO |
| Analítica | `m7i.2xlarge` | `Standard_D8ds_v5` | 8 / 32 GiB | 1–3 | Inferencia programada y trabajos auxiliares; 100 GiB para SO |

Arranque cloud: **7 nodos, 32 vCPU y 128 GiB brutos**, más la BD. Sistema y aplicación distribuidos en **3 zonas**. Mantener VMs bajo demanda en la ruta de operación; reservar Spot para trabajos reanudables. Un solo pod de analítica reprogramable entre zonas no es un servicio activo multi-zona.

| Datos | Configuración inicial |
|---|---|
| BD cloud | 4–8 vCPU, 32 GiB, SSD de **500 GiB–1 TiB** ampliable y standby en otra zona. Medir compresión, IOPS, commits, consultas y WAL; 12 meses Hot pueden requerir más capacidad. |
| VM Edge de piloto | Linux **8 vCPU / 32 GiB**, 80 GiB para SO y **500 GiB SSD** para TimescaleDB, WAL y cola; UPS y respaldo en segundo destino. Alternativa: 4 vCPU/16 GiB para la API/broker y 4 vCPU/16 GiB para la BD, sujeta a medición. |
| Edge con continuidad del sitio | Tres hosts/VMs de **8 vCPU / 32 GiB** en dominios de falla distintos, almacenamiento replicado y recuperación del broker ensayada. El chart de laboratorio no instala esta redundancia. |

El presupuesto de 11,2 GB/día da **33,6 GB crudos por 72 h** de carga base. Reservar margen para índices, copia normalizada, WAL y duplicación temporal en la cola; conservar 30 % libre. Dimensionar copias históricas y failover por separado del disco del piloto.

## Cómo escalar

| Situación | Acción |
|---|---|
| Turno normal (126 msg/s) | Consultas: **3 pods API**, **2 web** como mínimos. HPA con objetivo **60 %** de CPU solicitada, máximos **12 API / 8 web**. Autoscaler de nodo agrega VMs cuando hay pods sin capacidad para programarse. |
| Cambio de turno, simulacro o tronadura planificada | Precalentar a **6 nodos de aplicación** y **6–8 pods API** unos **15–20 min** antes (subir el piso del pool y `workloads.dashboard.hpa.min`). Diferir exportaciones y entrenamientos; proteger recursos del Edge y del receptor. Quitar el piso al estabilizar cola y latencia. |
| Emergencia con operadores concurrentes | Priorizar alertas e ingesta sobre histórico. Si hay **>40 conexiones por pod durante 2 min** o sube p95, elevar el piso del HPA; automatizar por conexiones requiere adaptador de métricas personalizado. Vigilar el tiempo SOS→tablero separadamente de CPU. |
| WAN saturada o interrumpida | Operación de alertas local. Vigilar edad de cola cloud (**>5 min**), disco (**70 % aviso / 85 % intervención**) y reintentos. Tras reconectar, las alertas tienen prioridad; el backlog de telemetría se drena paulatinamente. |
| Ampliación a más frentes | Validar la carga de 130–160 operadores. Aumentar BD y separar frentes por Edge; si un escritor no sostiene la carga, particionar por sitio con consumidores y DB dimensionados. Mantener una réplica por escritor de Edge, `sync` y `analytics`: el HPA del tablero no eleva capacidad de ingesta. |
| Turno bajo o mantenimiento | Mantener la base multi-zona. HPA baja **1 pod/min** tras **10 min** de estabilización. No reducir los mínimos de tolerancia a fallas mientras haya operación minera activa. |

Medir el ritmo **confirmado por TimescaleDB**, no solo el publicado por el simulador. Ejemplo de recuperación: 20 min a 126 msg/s dejan ~151.200 mensajes. Si se confirman 220/s mientras siguen entrando 126/s, quedan 94/s de margen y ~**27 min** para drenar la cola. Si ingreso ≥ capacidad de confirmación, el atraso no disminuye.

## RTO y RPO de diseño, por escenario

RTO es tiempo hasta volver a un servicio útil. RPO es pérdida potencial de datos confirmados; un registro pendiente de réplica provoca retraso y no necesariamente pérdida.

| Falla | RTO inicial | RPO inicial y condiciones |
|---|---|---|
| Pod web o dashboard | **30 s–2 min** para que los clientes reconecten con réplicas sanas. | **0** para commits de BD si ésta sigue disponible. |
| Pod de receptor o analítica | **1–5 min** con nodo sano, **5–15 min** si hay que reponer nodo o programar en otra zona. | **0** para lotes ya confirmados y BD íntegra. Hay visibilidad atrasada hasta vaciar la cola; ML requiere su ventana válida. |
| WAN interrumpida, Edge y LAN sanos | **Sin interrupción atribuible a la WAN** para alertas Edge. Cloud: duración del corte + **1–5 min** para volver a recibir, más el drenaje. | **0** de commits locales si disco y búfer sobreviven. QoS0 y datos que nunca alcanzaron el Edge pueden perderse. No hay un plazo cloud universal durante la partición. |
| Reinicio de broker/proceso Edge con volumen sano | **1–5 min** si el volumen y las imágenes están disponibles. | **0** de commits TimescaleDB. Hasta **30–60 s o más** de mensajes de broker pueden perderse ante corte eléctrico antes de persistir; QoS0 sin plazo garantizado. |
| BD cloud o zona indisponible | **2–10 min** con failover multi-zona ensayado; **30 min–2 h** como supuesto de restore para primario único. | **0** para commits replicados síncronamente; **1–5 min** como presupuesto con réplica asíncrona monitorizada. Con backup diario y sin WAL reciente, **hasta 24 h**. |
| Pérdida del disco/host Edge | **1–4 h** con repuesto, backup validado y restore ensayado. | **5–15 min** si se archiva WAL en segundo destino y PITR está probado; con backup diario, **hasta 24 h**. La réplica conserva solo lo ya entregado. |
| Caída regional cloud | **4–12 h** con región alternativa preparada; **12–48 h** si hay que aprovisionar y restaurar desde cero. El Edge sigue operativo si el sitio permanece sano. | **15–60 min** solo con copia regional frecuente y retraso medido; con backup diario, **hasta 24 h**. No hay failover interregional automático en el chart. |

### Aceptación antes de habilitar operación

Ejecutar carga sostenida base, ráfagas pico y 50–80 clientes SSE/WS. Medir tasas emitidas/confirmadas, backlog, latencias p95/p99 y **SOS→tablero Edge** durante la recuperación. Cortar WAN, terminar pods y drenar un nodo; ensayar falla de zona y restore desde backup/WAL en destino nuevo. Registrar último ID confirmado, tiempo hasta servicio útil y pérdida real. **RPO ≤1 min y RTO ≤5 min para alertas**, como pide el PDF, siguen siendo objetivos de aceptación a demostrar en campo.
