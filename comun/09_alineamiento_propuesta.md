# Alineamiento con la propuesta MineSafe Cloud

Fuente: [PROYECTO CLOUD (3).pdf](../PROYECTO%20CLOUD%20%283%29.pdf), 95 páginas. La propuesta describe un **piloto académico** para la operación minera de Shougang Hierro Perú en Marcona. Los diagramas de niveles subterráneos, las coordenadas del simulador y las tecnologías de red propuestas son modelos para el piloto; no acreditan una instalación o localización exacta en la operación existente.

## Requisitos y evidencia

| Referencia de la propuesta | Parte ejecutable | Evidencia o límite |
|---|---|---|
| Registro y asignación (p. 17, 74–80) | `public.workers`, comandos de alta, edición, área/turno y asignación | El código, nombre, área, cargo y turno se consultan en TimescaleDB. El turno no es un registro de asistencia. |
| Ubicación (p. 17) | Coordenadas con fuente e instante, zona en el plano, historial por trabajador | El simulador emite coordenadas ficticias; Proteus muestra zona configurada y coordenadas ausentes. Precisión subterránea sin validar. |
| Telemetría y calidad del aire (p. 17–18, 74–80) | `wearable_telemetry`/`sensor_telemetry` y payload normalizado | Incluye batería, diagnóstico, gas/oxígeno, temperatura, humedad, PM₂.₅ y ruido cuando están presentes. LEL sigue separado de CH₄. |
| Alertas y respuesta (p. 18) | Gases, O₂, batería, fallo, pérdida de comunicación, SOS. Histórico en `public.alerts` y detalle en `minesafe_api` | Reconocimiento, atención y cierre auditado. El SOS permanece abierto hasta cierre. Alertas locales a `shp/mina/alerts`; el ACK MQTT no equivale a recepción humana. |
| Emergencias e informes (p. 18–19) | Informe descargable por alerta crítica cerrada; cuenta, observación, acciones, trabajador identificado y última ubicación disponible | Una alerta ambiental sin identificación personal no declara trabajadores afectados. Los casos ML se muestran en Inicio y se guardan aparte. |
| Usuarios (p. 19) | Cuentas locales scrypt, sesiones revocables y roles validados por la API con `MINESAFE_REQUIRE_AUTH=true` | Administrador gestiona cuentas y configuración; Supervisor atiende alertas; Trabajador puede emitir su SOS. La demo local conserva su modo sin cuentas. |
| Continuidad híbrida (p. 27–29, 32–34) | Edge con broker/BD propios y cola transaccional hacia una réplica HTTPS opcional | Las reglas locales no esperan la nube. La cola reintenta tras una desconexión; no reemplaza persistencia ni redundancia ante pérdida del disco Edge. |
| Almacenamiento (p. 24–26, cap. VIII) | PostgreSQL + TimescaleDB compartido; hypertables y compresión a 7 días | `db/init.sql` instala retención de 12 meses sobre las dos series; exportador JSONL/gzip y manifiesto SHA-256. Programación de exportación remota y restauración bajo operación real quedan por validar. |
| Monitoreo (cap. X) | `/livez`, `/readyz`, `/api/health`, `/metrics`, logs y estado del tablero | Colas, conexiones, persistencia, CPU de proceso y estado MQTT. RAM/disco/red y latencias extremo a extremo se miden en la infraestructura; CloudWatch no está desplegado aquí. |
| Contenedores, escalabilidad y DR (caps. VI, XI–XIV) | Imagen API y manifiesto Kubernetes de una réplica; stacks AWS en Terraform | Una réplica mantiene un único escritor MQTT en el piloto. No se acredita HPA, failover, réplica multi-zona o VPN en operación. |

El banco de pruebas local conserva todo el reconocimiento y cierre aunque no tenga acceso externo. La réplica opcional recibe telemetría, cambios de alertas e informes de incidentes mediante un lote idempotente. Se confirma el lote al completar la transacción remota. Cuentas y credenciales no se replican por ese canal.

## Dimensionamiento y presupuestos

| Escenario | Wearables | Sensores | Caudal de prueba |
|---|---:|---:|---:|
| `base` | 1.200 / 10 s | 180 / 30 s | **126 msg/s** (a 60 s serían 123) |
| `pico` | 1.200 | 180 | **315 msg/s**, aceleración 2,5× para la prueba |
| `ano2` | 1.800 / 10 s | 260 / 30 s | 188,67 msg/s; presupuesto **~190** |
| `ano3` | 2.200 / 10 s | 350 / 30 s | 231,67 msg/s; presupuesto **~260**, incluye margen |

Dashboard concurrente según propuesta: **50–80 / 90–120 / 130–160** usuarios. Objetivo de procesamiento para alerta: **menos de 5 s**. Presupuesto de producción: **18–36 vCPU equivalentes** en pico, **40–72 GB RAM**, calidad **16 GB**, desarrollo **8 GB**. El manifiesto de piloto tiene recursos menores y no se usa para justificar capacidad de producción.

La estimación de la p. 25 reserva **11,2 GB/día**, **336 GB/30 días**, ~**4 TB/año** y ~**20 TB/5 años**. Con sus tamaños nominales hay ~10,78 GB/día: 200 alertas × 2 KB son **0,4 MB/día**, no 0,4 GB. Se conserva 11,2 GB como presupuesto con margen; índices, réplica y backups se dimensionan aparte. La propuesta menciona Hot 0–90 días en el resumen de capacidad y **12 meses Hot** en la política por tipo. Se toma ésta última como objetivo operativo para consultar las series; **500 GB–1 TB Hot** exige validar compresión o revisar presupuesto. La réplica geo y el rango **4–5 TB Cool/Archive en año 1** se presupuestan por separado.

Retención objetivo: trabajadores durante el vínculo, telemetría ambiental y ubicaciones **12 meses Hot y luego Archive**, alertas **5 años mínimo**, incidentes **permanentes**, mantenimiento **3 años**. La aplicación no purga automáticamente el histórico complementario antes de verificar la copia de archivo.

## Aceptación de continuidad

| Datos | RPO objetivo | Servicio | RTO objetivo |
|---|---:|---|---:|
| Alertas y eventos | ≤1 min | Motor de alertas | ≤5 min |
| Ubicaciones | ≤5 min | Ingesta IoT | ≤10 min |
| Sensores ambientales | ≤15 min | Dashboard | ≤15 min |
| Datos administrativos | ≤24 h | Reportes históricos | ≤4 h |
| Reportes consolidados | ≤24 h | DR completo | ≤1 h |

Para aceptación, ejecutar cargas base y pico con generadores en hosts separados, añadir 50–80 clientes SSE/WS, medir latencia desde el dispositivo hasta el aviso y reportar pérdidas y percentiles. Para DR, interrumpir **WAN**, **broker**, **BD**, **host Edge** y **zona cloud** por separado; medir último evento confirmado por el destino (RPO), tiempo hasta servicio útil (RTO), reenvíos deduplicados, backlog y recuperación desde un backup verificable. Una demora de sincronización de 2 s en el laboratorio no garantiza RPO ≤1 min durante una partición WAN. Los resultados y costos finales necesitan infraestructura, proveedor TimescaleDB administrado compatible, pruebas de restores y evidencias del entorno.

### Evidencia del piloto

- Prueba local con dos bases TimescaleDB temporales: el Edge emitió SOS por MQTT mientras la réplica estaba apagada. Acumuló cinco registros y, al iniciar la réplica, esta recibió las cuatro muestras y el SOS sin duplicarlos. Se verificó la exportación de las cuatro lecturas con manifiesto y el inicio de sesión y SOS propio en Angular.
- Dos ráfagas de **10 s** en el mismo equipo, con réplica activa: **1.268 muestras** persistidas en **17,9 s** desde que arrancó el generador base y **3.120 muestras** en **37,2 s** en pico. Se guardaron las muestras enviadas y quedó una cola temporal. Esta configuración no acredita el caudal de forma sostenida ni el objetivo de latencia bajo carga. La prueba no incluyó 50–80 dashboards concurrentes.
- **16 pruebas de Python** (incluida integración con TimescaleDB real), **9 de Angular** y compilación de Angular e imagen Docker correctas. El manifiesto se comprobó como YAML; en este equipo no hay un clúster Kubernetes conectado para aplicar las sondas o simular failover.

## Decisiones AS-IS / TO-BE

- El PDF menciona SAP ERP 6.0 con Oracle 19c en inventario y S/4HANA operativo desde **1 de enero de 2025** en diagnóstico. Separar la referencia de inventario anterior del estado posterior y confirmar convivencia antes de asignar interfaces. SAP queda como integración externa al prototipo.
- Core único, troncal Mina–San Nicolás, segmentación y continuidad se modelan como riesgos de diseño; los VLAN, UPS, energía y refrigeración del capítulo XIV no se simulan mediante Docker.
- El prototipo usa MQTT local y replicación HTTPS opcional. La ruta AWS **IoT Core → Kinesis → consumidores** es una alternativa TO-BE documentada en `minesafe-infra`; Redis solo sería caché. El almacén primario sigue siendo PostgreSQL con la extensión TimescaleDB, sin NoSQL obligatorio.
